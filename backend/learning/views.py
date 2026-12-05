import json
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Prefetch
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Profile
from ai import prompts, schemas
from ai.jobs import run_once
from ai.prompts import Context
from ai.providers import get_provider
from ai.requests import AIThrottle
from learning.models import Character, ChatMessage, Diagram, LearningSession, Lesson, Level, Picture
from learning.serializers import (
    AskSerializer,
    CharacterSerializer,
    DiagramSerializer,
    LevelSerializer,
    MessageSerializer,
    NewSessionSerializer,
    ReviseSerializer,
    SessionSerializer,
    SimplifySerializer,
)

HISTORY = 8


def get_session(request, pk):
    return get_object_or_404(LearningSession, pk=pk, user=request.user)


def context(session):
    return Context(
        title=session.title,
        parent=session.parent_title,
        source=session.source_text,
        cast=[f"{c.name} ({c.get_kind_display()})" for c in session.characters.all()],
        level=session.level,
    )


def lessons_at_level(session):
    return {x.mode: x.content for x in session.lessons.filter(level=session.level)}


def validated(serializer_class, request):
    s = serializer_class(data=request.data)
    s.is_valid(raise_exception=True)
    return s.validated_data


class CharacterList(APIView):
    def get(self, request):
        return Response(CharacterSerializer(Character.objects.all(), many=True).data)


# Only each lesson's mode, not its content, for lists and totals.
MODES = Prefetch("lessons", queryset=Lesson.objects.only("id", "session_id", "mode"))


class ProgressView(APIView):
    """Dashboard totals, counted from what the learner has actually done."""

    def get(self, request):
        # The browser sends its offset from UTC in minutes, so days match the learner's own calendar.
        try:
            offset = timedelta(minutes=-max(-840, min(840, int(request.query_params.get("tz", 0)))))
        except ValueError:
            offset = timedelta()
        sessions = list(LearningSession.objects.filter(user=request.user).prefetch_related(MODES))
        done = [(s, {lesson.mode for lesson in s.lessons.all()}) for s in sessions]
        asked = ChatMessage.objects.filter(session__user=request.user, role="learner")
        lessons = sum(len(modes) for _, modes in done)
        questions = asked.count()

        times = [s.created_at for s in sessions] + list(asked.values_list("created_at", flat=True))
        days = {(t + offset).date() for t in times}
        today = (timezone.now() + offset).date()
        day, streak = (today if today in days else today - timedelta(days=1)), 0
        while day in days:
            streak, day = streak + 1, day - timedelta(days=1)

        # The last seven days, oldest first, for the weekly chart.
        since = timezone.now() - timedelta(days=8)
        made = Lesson.objects.filter(session__user=request.user, created_at__gte=since).values_list(
            "created_at", flat=True
        )
        week = {today - timedelta(days=i): {"lessons": 0, "questions": 0} for i in range(6, -1, -1)}
        for kind, stamps in (
            ("lessons", made),
            ("questions", asked.filter(created_at__gte=since).values_list("created_at", flat=True)),
        ):
            for t in stamps:
                if (d := (t + offset).date()) in week:
                    week[d][kind] += 1

        return Response(
            {
                "topics_started": len({s.title for s in sessions}),
                "topics_completed": len({s.title for s, modes in done if len(modes) == 3}),
                "lessons": lessons,
                "questions": questions,
                "streak": streak,
                "points": lessons * 10 + questions * 5,
                "overall": round(100 * lessons / (3 * len(sessions))) if sessions else 0,
                "week": [{"day": d.isoformat(), **counts} for d, counts in week.items()],
            }
        )


class SessionList(APIView):
    def get(self, request):
        sessions = LearningSession.objects.filter(user=request.user).prefetch_related("characters", MODES)[:100]
        return Response(SessionSerializer(sessions, many=True).data)

    def post(self, request):
        s = NewSessionSerializer(data=request.data, user=request.user)
        s.is_valid(raise_exception=True)
        topic, scan = s.validated_data.get("topic"), s.validated_data.get("scan")
        profile_level = Profile.objects.filter(user=request.user).values_list("level", flat=True).first()
        level = s.validated_data.get("level") or profile_level or Level.BEGINNER
        with transaction.atomic():
            session = LearningSession.objects.create(
                user=request.user,
                topic=topic,
                scan=scan,
                title=(topic or scan).title,
                parent_title=topic.parent.title if topic and topic.parent else "",
                source_text=scan.text if scan else "",
                level=level,
            )
            session.characters.set(s.validated_data["characters"])
        return Response(SessionSerializer(session).data, status=201)


def detail(session):
    data = SessionSerializer(session).data
    data["source_text"] = session.source_text
    data["concepts"] = session.scan.concepts if session.scan else []
    data["lessons"] = lessons_at_level(session)
    # Which modes are ready at each level, so the learner can see what they can compare.
    made = {level: [] for level in Level.values}
    for level, mode in session.lessons.values_list("level", "mode"):
        made[level].append(mode)
    data["made"] = {level: sorted(modes) for level, modes in made.items()}
    data["diagrams"] = DiagramSerializer(session.diagrams.all(), many=True).data
    data["messages"] = MessageSerializer(session.messages.all(), many=True).data
    pictures = session.pictures.filter(level=session.level).values_list("scene", "line")
    data["pictures"] = [f"{s}:{n}" for s, n in pictures]
    return data


class SessionDetail(APIView):
    def get(self, request, pk):
        return Response(detail(get_session(request, pk)))

    def patch(self, request, pk):
        """Switch the difficulty level; lessons already made at other levels are kept."""
        session = get_session(request, pk)
        session.level = validated(LevelSerializer, request)["level"]
        session.save(update_fields=["level"])
        return Response(detail(session))

    def delete(self, request, pk):
        get_session(request, pk).delete()
        return Response(status=204)


class AIView(APIView):
    throttle_classes = [AIThrottle]


class LessonView(AIView):
    def post(self, request, pk, mode):
        if mode not in schemas.LESSONS:
            raise Http404
        session = get_session(request, pk)
        level = session.level
        lesson = session.lessons.filter(mode=mode, level=level).first()
        if lesson:
            return Response(lesson.content)
        ctx = context(session)

        def call():
            return get_provider().generate_json(schemas.LESSONS[mode], prompts.lesson(ctx, mode), ctx)

        def save(output):
            return Lesson.objects.create(session=session, mode=mode, level=level, content=output.model_dump()).content

        return Response(run_once(request.user, f"lesson:{session.pk}:{level}:{mode}", call, save), status=201)


def answer(request, session, rid, message, kind, reference=""):
    ctx = context(session)
    lessons = lessons_at_level(session)
    diagram = session.diagrams.last()
    material = json.dumps({"lessons": lessons, "diagram": diagram.content if diagram else None})
    recent = list(session.messages.order_by("-id")[:HISTORY])[::-1]
    history = [{"role": m.role, "text": m.text} for m in recent]

    def call():
        prompt = prompts.ask(ctx, material, history, message, kind, reference)
        return get_provider().generate_json(schemas.Answer, prompt, ctx)

    def save(output):
        learner = f"Explain this more simply: {message}" if kind == "simplify" else message
        ChatMessage.objects.create(session=session, role="learner", text=learner)
        reply = ChatMessage.objects.create(session=session, role="teacher", text=output.answer)
        return MessageSerializer(reply).data

    return Response(run_once(request.user, f"ask:{session.pk}:{rid}", call, save), status=201)


class AskView(AIView):
    def post(self, request, pk):
        session = get_session(request, pk)
        d = validated(AskSerializer, request)
        return answer(request, session, d["request_id"], d["message"], d["kind"], d["reference"])


class SimplifyView(AIView):
    def post(self, request, pk):
        session = get_session(request, pk)
        d = validated(SimplifySerializer, request)
        return answer(request, session, d["request_id"], d["text"], "simplify")


def add_version(session, output, request_text=""):
    # Locking the session keeps version numbers in order when two revisions finish together.
    LearningSession.objects.select_for_update().get(pk=session.pk)
    last = session.diagrams.last()
    diagram = Diagram.objects.create(
        session=session,
        version=last.version + 1 if last else 1,
        request=request_text,
        content=output.model_dump(),
    )
    return DiagramSerializer(diagram).data


class DiagramView(AIView):
    def post(self, request, pk):
        session = get_session(request, pk)
        diagram = session.diagrams.last()
        if diagram:
            return Response(DiagramSerializer(diagram).data)
        ctx = context(session)
        result = run_once(
            request.user,
            f"diagram:{session.pk}",
            lambda: get_provider().generate_json(schemas.DiagramSpec, prompts.diagram(ctx), ctx),
            lambda output: add_version(session, output),
        )
        return Response(result, status=201)


class ReviseView(AIView):
    def post(self, request, pk):
        session = get_session(request, pk)
        d = validated(ReviseSerializer, request)
        current = get_object_or_404(Diagram, session=session, version=d["version"])
        ctx = context(session)

        def call():
            prompt = prompts.revise_diagram(ctx, current.content, d["request"])
            return get_provider().generate_json(schemas.DiagramSpec, prompt, ctx)

        result = run_once(
            request.user,
            f"revise:{session.pk}:{d['request_id']}",
            call,
            lambda output: add_version(session, output, d["request"]),
        )
        return Response(result, status=201)


PICTURES_PER_VIDEO = 16


class PictureThrottle(AIThrottle):
    """Pictures come in bursts of a dozen per video, so they have their own, larger allowance."""

    def allow_request(self, request, view):
        if request.method != "POST":
            return True
        view.throttle_scope = "pictures"
        return super(AIThrottle, self).allow_request(request, view)


class PictureView(APIView):
    """The doodle for one line of the video, drawn by the AI the first time it is asked for."""

    throttle_classes = [PictureThrottle]

    @staticmethod
    def level(request, session):
        """Pictures belong to the video of one level; the page names it so a level switch cannot mix them up."""
        level = request.query_params.get("level") or session.level
        if level not in Level.values:
            raise ValidationError("Unknown level.")
        return level

    def get(self, request, pk, scene, line):
        session = get_session(request, pk)
        level = self.level(request, session)
        picture = get_object_or_404(Picture, session=session, level=level, scene=scene, line=line)
        response = HttpResponse(bytes(picture.image), content_type="image/webp")
        response["Cache-Control"] = "private, max-age=86400"
        return response

    def post(self, request, pk, scene, line):
        session = get_session(request, pk)
        level = self.level(request, session)
        video = session.lessons.filter(mode="video", level=level).first()
        scenes = video.content.get("scenes", []) if video else []
        lines = scenes[scene].get("lines", []) if scene < len(scenes) else []
        description = (lines[line].get("picture") or "").strip() if line < len(lines) else ""
        if not description:
            raise ValidationError("This line has no picture to draw.")
        pictures = session.pictures.filter(level=level)
        if pictures.filter(scene=scene, line=line).exists():
            return Response({"scene": scene, "line": line})
        if pictures.count() >= PICTURES_PER_VIDEO:
            raise ValidationError("This video already has all its pictures.")

        def call():
            return get_provider().make_picture(description)

        def save(image):
            try:
                with transaction.atomic():
                    Picture.objects.create(session=session, level=level, scene=scene, line=line, image=image)
            except IntegrityError:
                pass
            return {"scene": scene, "line": line}

        return Response(run_once(request.user, f"picture:{session.pk}:{level}:{scene}:{line}", call, save), status=201)
