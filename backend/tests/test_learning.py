import uuid
from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone

from ai.errors import AIError
from ai.models import GenerationJob
from ai.providers import FakeProvider
from learning.models import Character, ChatMessage, Diagram
from topics.models import Topic


def rid():
    return str(uuid.uuid4())


@pytest.mark.parametrize(("mode", "part"), [("text", "mapping"), ("voice", "segments"), ("video", "scenes")])
def test_lesson_modes_are_generated_once(client, session, mode, part):
    url = f"/api/sessions/{session['id']}/lessons/{mode}/"
    first = client.post(url)
    assert first.status_code == 201 and first.data[part]
    with patch.object(FakeProvider, "generate_json") as call:
        assert client.post(url).data == first.data
        call.assert_not_called()


def test_story_uses_selected_characters(client, session):
    story = client.post(f"/api/sessions/{session['id']}/lessons/text/").data
    assert "Fox" in story["story"][0] and "Sword" in story["story"][1]


def test_unknown_mode(client, session):
    assert client.post(f"/api/sessions/{session['id']}/lessons/smell/").status_code == 404


def test_failed_lesson_can_be_retried(client, session):
    url = f"/api/sessions/{session['id']}/lessons/text/"
    with patch.object(FakeProvider, "generate_json", side_effect=AIError("Try again.")):
        failed = client.post(url)
    assert failed.status_code == 502 and failed.data["detail"] == "Try again."
    assert client.post(url).status_code == 201


def test_running_job_conflicts_until_stale(client, user, session):
    key = f"lesson:{session['id']}:text"
    job = GenerationJob.objects.create(user=user, key=key, started_at=timezone.now())
    url = f"/api/sessions/{session['id']}/lessons/text/"
    running = client.post(url)
    assert running.status_code == 409 and running.data["code"] == "in_progress"
    job.started_at -= timedelta(minutes=11)
    job.save()
    assert client.post(url).status_code == 201


def test_repeated_question_is_not_billed_twice(client, session):
    url = f"/api/sessions/{session['id']}/ask/"
    body = {"request_id": rid(), "message": "Why?"}
    first = client.post(url, body, format="json")
    assert client.post(url, body, format="json").data == first.data
    assert ChatMessage.objects.count() == 2


def test_checkpoint_answer_and_simplify(client, session):
    base = f"/api/sessions/{session['id']}"
    body = {"request_id": rid(), "message": "The fox", "kind": "answer", "reference": "Who?"}
    assert client.post(f"{base}/ask/", body, format="json").status_code == 201
    simple = {"request_id": rid(), "text": "Containers isolate processes."}
    assert client.post(f"{base}/simplify/", simple, format="json").data["role"] == "teacher"


def test_diagram_versions(client, session):
    base = f"/api/sessions/{session['id']}/diagram"
    assert client.post(f"{base}/").data["version"] == 1
    body = {"request_id": rid(), "request": "Add a cache", "version": 1}
    assert client.post(f"{base}/revise/", body, format="json").data["version"] == 2
    assert client.post(f"{base}/revise/", body, format="json").data["version"] == 2
    assert Diagram.objects.count() == 2
    assert client.post(f"{base}/").data["version"] == 2
    missing = {"request_id": rid(), "request": "x", "version": 9}
    assert client.post(f"{base}/revise/", missing, format="json").status_code == 404


def test_strangers_cannot_reach_a_session(stranger, session):
    base = f"/api/sessions/{session['id']}"
    ask = {"request_id": rid(), "message": "Hi"}
    assert stranger.get(f"{base}/").status_code == 404
    assert stranger.delete(f"{base}/").status_code == 404
    assert stranger.post(f"{base}/lessons/text/").status_code == 404
    assert stranger.post(f"{base}/ask/", ask, format="json").status_code == 404
    assert stranger.post(f"{base}/simplify/", ask, format="json").status_code == 404
    assert stranger.post(f"{base}/diagram/").status_code == 404
    assert stranger.post(f"{base}/diagram/revise/", ask, format="json").status_code == 404
    assert stranger.get("/api/sessions/").data == []


def test_history_and_delete(client, session):
    assert client.get("/api/sessions/").data[0]["title"] == "Docker"
    assert client.get(f"/api/sessions/{session['id']}/").data["lessons"] == {}
    assert client.delete(f"/api/sessions/{session['id']}/").status_code == 204
    assert client.get("/api/sessions/").data == []


def test_session_validation(client, stranger):
    chars = list(Character.objects.values_list("pk", flat=True))
    topic = Topic.objects.get(title="Docker").pk
    private = stranger.post("/api/topics/", {"title": "Secret"}, format="json").data["id"]
    for body in (
        {"characters": chars[:1]},
        {"topic": topic, "characters": []},
        {"topic": topic, "characters": chars[:6]},
        {"topic": private, "characters": chars[:1]},
    ):
        assert client.post("/api/sessions/", body, format="json").status_code == 400


def test_ai_requests_are_rate_limited(client, session):
    url = f"/api/sessions/{session['id']}/lessons/text/"
    codes = [client.post(url).status_code for _ in range(61)]
    assert codes[59] == 200 and codes[60] == 429
