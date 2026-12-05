from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from ai import prompts, schemas
from ai.jobs import run_once
from ai.prompts import Context
from ai.providers import get_provider
from ai.requests import AIThrottle
from topics.models import Topic

MAX_DEPTH = 3


class TopicSerializer(serializers.ModelSerializer):
    custom = serializers.SerializerMethodField()

    class Meta:
        model = Topic
        fields = ["id", "title", "description", "emoji", "keywords", "optional", "parent", "custom"]

    def get_custom(self, obj):
        return obj.owner_id is not None


class NewTopicSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=120)


def children(topic, user):
    return TopicSerializer(topic.children.visible_to(user), many=True).data


def by_keyword(user, text):
    """A topic known by another name, such as "AI" for Artificial Intelligence; top-level areas first."""
    wanted = text.strip().lower()
    candidates = Topic.objects.visible_to(user).filter(keywords__icontains=wanted)
    candidates = sorted(candidates, key=lambda t: (t.parent_id is not None, t.position, t.id))
    return next((t for t in candidates if wanted in (k.strip().lower() for k in t.keywords.split(","))), None)


class TopicList(APIView):
    def get(self, request):
        topics = Topic.objects.visible_to(request.user)
        # The search bar and dashboard want every topic at every level; the explore page wants the top level.
        if not request.query_params.get("all"):
            topics = topics.filter(parent=None)
        return Response(TopicSerializer(topics[:2000], many=True).data)

    def post(self, request):
        s = NewTopicSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        title = s.validated_data["title"]
        match = Topic.objects.visible_to(request.user).filter(title__iexact=title)
        topic = match.order_by("parent_id").first() or by_keyword(request.user, title)
        if topic is None:
            try:
                with transaction.atomic():
                    topic = Topic.objects.create(owner=request.user, title=title)
            except IntegrityError:
                topic = match.get()
        return Response(TopicSerializer(topic).data, status=201)


class TopicDetail(APIView):
    def get(self, request, pk):
        topic = get_object_or_404(Topic.objects.visible_to(request.user), pk=pk)
        data = TopicSerializer(topic).data
        data["subtopics"] = children(topic, request.user)
        data["parent_title"] = topic.parent.title if topic.parent else ""
        data["can_suggest"] = topic.depth() < MAX_DEPTH
        return Response(data)


class SubtopicView(APIView):
    throttle_classes = [AIThrottle]

    def post(self, request, pk):
        topic = get_object_or_404(Topic.objects.visible_to(request.user), pk=pk)
        existing = children(topic, request.user)
        if existing:
            return Response(existing)
        if topic.depth() >= MAX_DEPTH:
            raise serializers.ValidationError({"detail": "This topic is already specific enough."})
        ctx = Context(title=topic.title, parent=topic.parent.title if topic.parent else "")

        def call():
            return get_provider().generate_json(schemas.Subtopics, prompts.subtopics(ctx), ctx)

        def save(output):
            seen = set()
            for i, item in enumerate(output.items):
                title = item.title.strip()[:120]
                if title and title.lower() not in seen:
                    seen.add(title.lower())
                    Topic.objects.create(
                        owner=request.user,
                        parent=topic,
                        title=title,
                        description=item.description[:300],
                        position=i,
                    )
            return children(topic, request.user)

        return Response(run_once(request.user, f"subtopics:{topic.pk}", call, save), status=201)
