from django.conf import settings
from django.db import models


class Profile(models.Model):
    LEVELS = [("beginner", "Beginner"), ("intermediate", "Intermediate"), ("advanced", "Advanced")]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    role = models.CharField(max_length=80, blank=True)
    level = models.CharField(max_length=12, choices=LEVELS, default="beginner")
    goal = models.CharField(max_length=160, blank=True)
    bio = models.TextField(max_length=400, blank=True)
    interests = models.JSONField(default=list, blank=True)
    color = models.CharField(max_length=7, default="#5b47e0")

    def __str__(self):
        return f"Profile of {self.user}"
