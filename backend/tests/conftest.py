import pytest
from django.contrib.auth.models import User
from django.core.cache import cache
from rest_framework.test import APIClient

from learning.models import Character
from topics.models import Topic


@pytest.fixture(autouse=True)
def fake_ai(settings):
    settings.AI_PROVIDER = "fake"
    cache.clear()


@pytest.fixture
def user(db):
    return User.objects.create_user("a@example.com", "a@example.com", "Str0ng-pass-9")


@pytest.fixture
def client(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


@pytest.fixture
def stranger(db):
    c = APIClient()
    c.force_authenticate(User.objects.create_user("b@example.com", "b@example.com", "Str0ng-pass-9"))
    return c


@pytest.fixture
def session(client):
    return client.post(
        "/api/sessions/",
        {
            "topic": Topic.objects.get(title="Docker").pk,
            "characters": [Character.objects.get(name=n).pk for n in ("Maya", "Nova")],
        },
        format="json",
    ).data
