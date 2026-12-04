import json

from django.db import IntegrityError, transaction
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from ai import prompts, schemas
from ai.jobs import run_once
from ai.prompts import Context
from ai.providers import get_provider
from ai.requests import AIThrottle
from learning.models import Character, ChatMessage, Diagram, LearningSession, Lesson, Picture
from learning.serializers import (
    AskSerializer,
    CharacterSerializer,
    DiagramSerializer,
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
    )


def validated(serializer_class, request):
    s = serializer_class(data=request.data)
    s.is_valid(raise_exception=True)
    return s.validated_data


class CharacterList(APIView):
    def get(self, request):
        return Response(CharacterSerializer(Character.objects.all(), many=True).data)


class SessionList(APIView):
    def get(self, request):
        sessions = LearningSession.objects.filter(user=request.user).prefetch_related("characters")[:100]
        return Response(SessionSerializer(sessions, many=True).data)

    def post(self, request):
        s = NewSessionSerializer(data=request.data, user=request.user)
        s.is_valid(raise_exception=True)
        topic, scan = s.validated_data.get("topic"), s.validated_data.get("scan")
        with transaction.atomic():
            session = LearningSession.objects.create(
                user=request.user,
                topic=topic,
                scan=scan,
                title=(topic or scan).title,
                parent_title=topic.parent.title if topic and topic.parent else "",
                source_text=scan.text if scan else "",
            )
            session.characters.set(s.validated_data["characters"])
        return Response(SessionSerializer(session).data, status=201)


class SessionDetail(APIView):
    def get(self, request, pk):
        session = get_session(request, pk)
        data = SessionSerializer(session).data
        data["source_text"] = session.source_text
        data["concepts"] = session.scan.concepts if session.scan else []
        data["lessons"] = {x.mode: x.content for x in session.lessons.all()}
        data["diagrams"] = DiagramSerializer(session.diagrams.all(), many=True).data
        data["messages"] = MessageSerializer(session.messages.all(), many=True).data
        data["pictures"] = [f"{s}:{n}" for s, n in session.pictures.values_list("scene", "line")]
        return Response(data)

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
        lesson = session.lessons.filter(mode=mode).first()
        if lesson:
            return Response(lesson.content)
        ctx = context(session)

        def call():
            return get_provider().generate_json(schemas.LESSONS[mode], prompts.lesson(ctx, mode), ctx)

        def save(output):
            return Lesson.objects.create(session=session, mode=mode, content=output.model_dump()).content

        return Response(run_once(request.user, f"lesson:{session.pk}:{mode}", call, save), status=201)


def answer(request, session, rid, message, kind, reference=""):
    ctx = context(session)
    lessons = {x.mode: x.content for x in session.lessons.all()}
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

    def get(self, request, pk, scene, line):
        picture = get_object_or_404(Picture, session=get_session(request, pk), scene=scene, line=line)
        response = HttpResponse(bytes(picture.image), content_type="image/webp")
        response["Cache-Control"] = "private, max-age=86400"
        return response

    def post(self, request, pk, scene, line):
        session = get_session(request, pk)
        video = session.lessons.filter(mode="video").first()
        scenes = video.content.get("scenes", []) if video else []
        lines = scenes[scene].get("lines", []) if scene < len(scenes) else []
        description = (lines[line].get("picture") or "").strip() if line < len(lines) else ""
        if not description:
            raise ValidationError("This line has no picture to draw.")
        if session.pictures.filter(scene=scene, line=line).exists():
            return Response({"scene": scene, "line": line})
        if session.pictures.count() >= PICTURES_PER_VIDEO:
            raise ValidationError("This video already has all its pictures.")

        def call():
            return get_provider().make_picture(description)

        def save(image):
            try:
                with transaction.atomic():
                    Picture.objects.create(session=session, scene=scene, line=line, image=image)
            except IntegrityError:
                pass
            return {"scene": scene, "line": line}

        return Response(run_once(request.user, f"picture:{session.pk}:{scene}:{line}", call, save), status=201)
