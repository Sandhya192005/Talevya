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


@pytest.mark.parametrize(("mode", "part"), [("text", "analogy"), ("voice", "segments"), ("video", "scenes")])
def test_lesson_modes_are_generated_once(client, session, mode, part):
    url = f"/api/sessions/{session['id']}/lessons/{mode}/"
    first = client.post(url)
    assert first.status_code == 201 and first.data[part]
    with patch.object(FakeProvider, "generate_json") as call:
        assert client.post(url).data == first.data
        call.assert_not_called()


def test_lessons_use_the_chosen_guides(client, session):
    text = client.post(f"/api/sessions/{session['id']}/lessons/text/").data
    assert text["scenario"][0].startswith("Maya:") and text["scenario"][1].startswith("Nova:")
    video = client.post(f"/api/sessions/{session['id']}/lessons/video/").data
    assert [(g["name"], g["role"]) for g in video["guides"]] == [("Maya", "mentor"), ("Nova", "robot")]


def test_guides_replace_the_old_characters(client):
    guides = client.get("/api/characters/").data
    assert [(g["name"], g["role"]) for g in guides] == [
        ("Maya", "Tech Mentor"),
        ("Nova", "AI Robot"),
        ("Arjun", "Digital Educator"),
        ("Leo", "Tech Explorer"),
    ]


def test_every_line_gets_its_own_picture(client, session, monkeypatch):
    url = f"/api/sessions/{session['id']}/pictures/"
    post = lambda path: client.post(url + path, {"request_id": rid()}, format="json")  # noqa: E731
    assert post("0/0/").status_code == 400  # no video yet
    client.post(f"/api/sessions/{session['id']}/lessons/video/")
    assert post("0/0/").status_code == 201 and post("1/2/").status_code == 201
    assert post("0/0/").status_code == 200  # already drawn: no second charge
    assert post("9/0/").status_code == 400 and post("0/9/").status_code == 400
    image = client.get(url + "1/2/")
    assert image["Content-Type"] == "image/webp" and bytes(image.content)[:4] == b"RIFF"
    assert sorted(client.get(f"/api/sessions/{session['id']}/").data["pictures"]) == ["0:0", "1:2"]
    monkeypatch.setattr("learning.views.PICTURES_PER_VIDEO", 2)
    assert post("2/0/").status_code == 400


def test_pictures_are_private(client, session, stranger):
    client.post(f"/api/sessions/{session['id']}/lessons/video/")
    assert stranger.get(f"/api/sessions/{session['id']}/pictures/0/0/").status_code == 404
    assert stranger.post(f"/api/sessions/{session['id']}/pictures/0/0/", {"request_id": rid()}).status_code == 404


def test_unknown_mode(client, session):
    assert client.post(f"/api/sessions/{session['id']}/lessons/smell/").status_code == 404


def test_failed_lesson_can_be_retried(client, session):
    url = f"/api/sessions/{session['id']}/lessons/text/"
    with patch.object(FakeProvider, "generate_json", side_effect=AIError("Try again.")):
        failed = client.post(url)
    assert failed.status_code == 502 and failed.data["detail"] == "Try again."
    assert client.post(url).status_code == 201


def test_running_job_conflicts_until_stale(client, user, session):
    key = f"lesson:{session['id']}:beginner:text"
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
        {"topic": topic, "characters": chars[:3]},
        {"topic": private, "characters": chars[:1]},
    ):
        assert client.post("/api/sessions/", body, format="json").status_code == 400


def test_ai_requests_are_rate_limited(client, session):
    url = f"/api/sessions/{session['id']}/lessons/text/"
    codes = [client.post(url).status_code for _ in range(61)]
    assert codes[59] == 200 and codes[60] == 429


def test_progress_counts_what_the_learner_did(client, session, stranger):
    empty = stranger.get("/api/progress/").data
    week = empty.pop("week")
    assert len(week) == 7 and all(d["lessons"] == d["questions"] == 0 for d in week)
    assert empty == {
        "topics_started": 0,
        "topics_completed": 0,
        "lessons": 0,
        "questions": 0,
        "streak": 0,
        "points": 0,
        "overall": 0,
    }
    url = f"/api/sessions/{session['id']}"
    for mode in ("text", "voice"):
        client.post(f"{url}/lessons/{mode}/", {"request_id": rid()}, format="json")
    client.post(f"{url}/ask/", {"request_id": rid(), "message": "Why?"}, format="json")
    assert client.get("/api/sessions/").data[0]["modes"] == ["text", "voice"]
    progress = client.get("/api/progress/?tz=-330").data
    today = progress.pop("week")[-1]
    assert today["lessons"] == 2 and today["questions"] == 1
    assert progress == {
        "topics_started": 1,
        "topics_completed": 0,
        "lessons": 2,
        "questions": 1,
        "streak": 1,
        "points": 25,
        "overall": 67,
    }
    client.post(f"{url}/lessons/video/", {"request_id": rid()}, format="json")
    assert client.get("/api/progress/?tz=bad").data["topics_completed"] == 1


def test_new_sessions_start_at_the_profile_level(client, session):
    assert session["level"] == "beginner"  # no profile yet
    client.patch("/api/auth/profile/", {"level": "advanced"}, format="json")
    docker = Topic.objects.get(title="Docker").pk
    maya = Character.objects.get(name="Maya").pk
    made = client.post("/api/sessions/", {"topic": docker, "characters": [maya]}, format="json").data
    assert made["level"] == "advanced"
    chosen = client.post(
        "/api/sessions/", {"topic": docker, "characters": [maya], "level": "intermediate"}, format="json"
    )
    assert chosen.data["level"] == "intermediate"


def test_each_level_gets_its_own_lesson_written_for_that_level(client, session):
    base = f"/api/sessions/{session['id']}"
    prompts = []
    real = FakeProvider.generate_json

    def spy(self, schema, prompt, ctx):
        prompts.append(prompt)
        return real(self, schema, prompt, ctx)

    with patch.object(FakeProvider, "generate_json", spy):
        beginner = client.post(f"{base}/lessons/text/").data
        switched = client.patch(base + "/", {"level": "advanced"}, format="json")
        assert switched.status_code == 200 and switched.data["level"] == "advanced"
        assert switched.data["lessons"] == {}  # the advanced lesson is not made yet
        advanced = client.post(f"{base}/lessons/text/").data
    assert "BEGINNER" in prompts[0] and "ADVANCED" not in prompts[0]
    assert "ADVANCED" in prompts[1] and "BEGINNER" not in prompts[1]
    assert "beginner" in beginner["hook"] and "advanced" in advanced["hook"]

    # Switching back shows the first lesson again, without paying for it twice.
    with patch.object(FakeProvider, "generate_json") as call:
        back = client.patch(base + "/", {"level": "beginner"}, format="json").data
        assert back["lessons"]["text"] == beginner
        assert client.post(f"{base}/lessons/text/").data == beginner
        call.assert_not_called()
    assert back["made"] == {"beginner": ["text"], "intermediate": [], "advanced": ["text"]}


def test_unknown_levels_are_refused(client, session, stranger):
    base = f"/api/sessions/{session['id']}"
    assert client.patch(base + "/", {"level": "expert"}, format="json").status_code == 400
    assert client.get(f"{base}/pictures/0/0/?level=expert").status_code == 400
    assert stranger.patch(base + "/", {"level": "advanced"}, format="json").status_code == 404


def test_pictures_belong_to_the_video_of_their_level(client, session):
    base = f"/api/sessions/{session['id']}"
    client.post(f"{base}/lessons/video/")
    assert client.post(f"{base}/pictures/0/0/?level=beginner", {"request_id": rid()}, format="json").status_code == 201
    client.patch(base + "/", {"level": "advanced"}, format="json")
    assert client.get(f"{base}/").data["pictures"] == []
    assert client.post(f"{base}/pictures/0/0/", {"request_id": rid()}, format="json").status_code == 400  # no video
    assert client.get(f"{base}/pictures/0/0/?level=beginner").status_code == 200
    assert client.get(f"{base}/pictures/0/0/?level=advanced").status_code == 404
