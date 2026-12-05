from rest_framework import serializers

from learning.models import Character, ChatMessage, Diagram, LearningSession, Level
from scans.models import Scan
from topics.models import Topic


class CharacterSerializer(serializers.ModelSerializer):
    class Meta:
        model = Character
        fields = ["id", "name", "emoji", "kind", "role"]

    role = serializers.CharField(source="get_kind_display", read_only=True)


class DiagramSerializer(serializers.ModelSerializer):
    class Meta:
        model = Diagram
        fields = ["version", "request", "content"]


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = ["id", "role", "text"]


class SessionSerializer(serializers.ModelSerializer):
    characters = CharacterSerializer(many=True, read_only=True)
    modes = serializers.SerializerMethodField()

    class Meta:
        model = LearningSession
        fields = ["id", "title", "topic", "scan", "characters", "level", "created_at", "modes"]

    def get_modes(self, obj):
        """The lesson modes already made for this session, to show how far the learner has got."""
        return sorted({lesson.mode for lesson in obj.lessons.all()})


class NewSessionSerializer(serializers.Serializer):
    topic = serializers.PrimaryKeyRelatedField(queryset=Topic.objects.none(), required=False)
    scan = serializers.PrimaryKeyRelatedField(queryset=Scan.objects.none(), required=False)
    characters = serializers.PrimaryKeyRelatedField(queryset=Character.objects.all(), many=True, allow_empty=False)
    level = serializers.ChoiceField(choices=Level.choices, required=False)

    def __init__(self, *args, user, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["topic"].queryset = Topic.objects.visible_to(user)
        self.fields["scan"].queryset = Scan.objects.filter(user=user)

    def validate_characters(self, value):
        if len(set(value)) > 2:
            raise serializers.ValidationError("Choose up to 2 guides.")
        return value

    def validate(self, data):
        if ("topic" in data) == ("scan" in data):
            raise serializers.ValidationError("Choose either a topic or a scan.")
        return data


class LevelSerializer(serializers.Serializer):
    level = serializers.ChoiceField(choices=Level.choices)


class AskSerializer(serializers.Serializer):
    request_id = serializers.UUIDField()
    message = serializers.CharField(max_length=1500)
    kind = serializers.ChoiceField(choices=["question", "answer"], default="question")
    reference = serializers.CharField(max_length=2000, required=False, allow_blank=True, default="")


class SimplifySerializer(serializers.Serializer):
    request_id = serializers.UUIDField()
    text = serializers.CharField(max_length=3000)


class ReviseSerializer(serializers.Serializer):
    request_id = serializers.UUIDField()
    request = serializers.CharField(max_length=1000)
    version = serializers.IntegerField(min_value=1)
