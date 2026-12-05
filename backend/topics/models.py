from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


class TopicQuerySet(models.QuerySet):
    def visible_to(self, user):
        return self.filter(Q(owner=None) | Q(owner=user))


class Topic(models.Model):
    """A public topic has no owner; custom topics belong to one user."""

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE)
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="children")
    title = models.CharField(max_length=120)
    description = models.CharField(max_length=300, blank=True)
    emoji = models.CharField(max_length=16, default="📘")
    # Other names people search for, such as "AI" or "ML", separated by commas.
    keywords = models.CharField(max_length=200, blank=True)
    optional = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)

    objects = TopicQuerySet.as_manager()

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint("owner", "parent", Lower("title"), name="unique_topic", nulls_distinct=False)
        ]

    def depth(self):
        node, depth = self, 0
        while node.parent_id:
            node, depth = node.parent, depth + 1
        return depth
