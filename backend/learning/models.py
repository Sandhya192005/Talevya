from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone


class Character(models.Model):
    """A teaching guide who presents the lessons."""

    class Kind(models.TextChoices):
        MENTOR = "mentor", "Tech Mentor"
        ROBOT = "robot", "AI Robot"
        EDUCATOR = "educator", "Digital Educator"
        EXPLORER = "explorer", "Tech Explorer"

    name = models.CharField(max_length=60, unique=True)
    emoji = models.CharField(max_length=16)
    kind = models.CharField(max_length=12, choices=Kind)

    class Meta:
        ordering = ["id"]


class Level(models.TextChoices):
    """How deep a lesson goes. Lessons made at each level are kept, so they can be compared."""

    BEGINNER = "beginner", "Beginner"
    INTERMEDIATE = "intermediate", "Moderate"
    ADVANCED = "advanced", "Advanced"


class LearningSession(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    topic = models.ForeignKey("topics.Topic", null=True, on_delete=models.CASCADE)
    scan = models.ForeignKey("scans.Scan", null=True, on_delete=models.CASCADE)
    title = models.CharField(max_length=120)
    parent_title = models.CharField(max_length=120, blank=True)
    # A copy, so later corrections to a scan do not contradict lessons already made.
    source_text = models.TextField(blank=True)
    characters = models.ManyToManyField(Character)
    # The level the learner is viewing now; new sessions start at the level in their profile.
    level = models.CharField(max_length=12, choices=Level, default=Level.INTERMEDIATE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(topic=None, scan__isnull=False) | Q(topic__isnull=False, scan=None),
                name="session_has_one_source",
            )
        ]


class Lesson(models.Model):
    session = models.ForeignKey(LearningSession, on_delete=models.CASCADE, related_name="lessons")
    mode = models.CharField(max_length=5, choices=[(m, m) for m in ("text", "voice", "video")])
    level = models.CharField(max_length=12, choices=Level, default=Level.INTERMEDIATE)
    content = models.JSONField()
    # Lessons made before this field existed count as made when it was added.
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["session", "level", "mode"], name="one_lesson_per_level")]


class Diagram(models.Model):
    session = models.ForeignKey(LearningSession, on_delete=models.CASCADE, related_name="diagrams")
    version = models.PositiveIntegerField()
    request = models.CharField(max_length=1000, blank=True)
    content = models.JSONField()

    class Meta:
        ordering = ["version"]
        constraints = [models.UniqueConstraint(fields=["session", "version"], name="unique_diagram_version")]


class ChatMessage(models.Model):
    session = models.ForeignKey(LearningSession, on_delete=models.CASCADE, related_name="messages")
    role = models.CharField(max_length=10, choices=[(r, r) for r in ("learner", "teacher")])
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]


class Picture(models.Model):
    """An AI-drawn doodle for one spoken line of a session's video."""

    session = models.ForeignKey(LearningSession, on_delete=models.CASCADE, related_name="pictures")
    level = models.CharField(max_length=12, choices=Level, default=Level.INTERMEDIATE)
    scene = models.PositiveSmallIntegerField()
    line = models.PositiveSmallIntegerField(default=0)
    image = models.BinaryField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["session", "level", "scene", "line"], name="one_picture_per_line")
        ]
