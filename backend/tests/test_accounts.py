import pytest
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db
NEW = {"name": "Asha", "email": "Asha@Example.com", "password": "Str0ng-pass-9"}


def test_register_login_logout():
    c = APIClient()
    assert c.post("/api/auth/register/", NEW, format="json").status_code == 201
    assert c.get("/api/auth/me/").data["user"]["email"] == "asha@example.com"
    assert c.post("/api/auth/logout/").status_code == 204
    assert c.get("/api/auth/me/").data["user"] is None
    login = {"email": "ASHA@example.com", "password": NEW["password"]}
    assert c.post("/api/auth/login/", login, format="json").status_code == 200


def test_rejects_duplicate_weak_and_wrong():
    c = APIClient()
    c.post("/api/auth/register/", NEW, format="json")
    assert c.post("/api/auth/register/", NEW, format="json").status_code == 400
    weak = NEW | {"email": "x@example.com", "password": "12345"}
    assert "password" in APIClient().post("/api/auth/register/", weak, format="json").data
    wrong = {"email": NEW["email"], "password": "nope"}
    assert APIClient().post("/api/auth/login/", wrong, format="json").status_code == 400


def test_login_requires_csrf_token():
    c = APIClient(enforce_csrf_checks=True)
    assert c.post("/api/auth/login/", {"email": "a@b.co", "password": "x"}, format="json").status_code == 403


def test_login_is_rate_limited():
    c = APIClient()
    body = {"email": "a@b.co", "password": "x"}
    codes = [c.post("/api/auth/login/", body, format="json").status_code for _ in range(21)]
    assert codes[-1] == 429


@pytest.mark.parametrize("url", ["/api/topics/", "/api/characters/", "/api/sessions/", "/api/scans/"])
def test_private_pages_need_login(url):
    assert APIClient().get(url).status_code == 403


def test_health():
    assert APIClient().get("/api/health/").json()["status"] == "ok"


def test_profile_starts_simple_and_saves_changes(client, stranger):
    p = client.get("/api/auth/profile/").data
    assert p["email"] == "a@example.com" and p["level"] == "beginner" and p["interests"] == []
    change = {
        "name": "Sandhya",
        "role": "Student",
        "level": "intermediate",
        "goal": "Get a DevOps job",
        "bio": "I like learning with stories.",
        "interests": ["Docker", " docker ", "Python", ""],
        "color": "#0d9488",
    }
    p = client.patch("/api/auth/profile/", change, format="json").data
    assert p["name"] == "Sandhya" and p["role"] == "Student" and p["interests"] == ["Docker", "Python"]
    assert client.get("/api/auth/me/").data["user"]["name"] == "Sandhya"
    assert stranger.get("/api/auth/profile/").data["role"] == ""
    bad = client.patch("/api/auth/profile/", {"level": "wizard", "color": "red"}, format="json")
    assert bad.status_code == 400 and {"level", "color"} <= set(bad.data)
    assert client.patch("/api/auth/profile/", {"interests": ["x"] * 13}, format="json").status_code == 400
    assert APIClient().get("/api/auth/profile/").status_code == 403


def test_change_password_needs_the_current_one():
    c = APIClient()
    c.post("/api/auth/register/", NEW, format="json")
    wrong = c.post("/api/auth/password/", {"current": "nope", "new": "An0ther-pass-7"}, format="json")
    assert wrong.status_code == 400 and "current" in wrong.data
    weak = c.post("/api/auth/password/", {"current": NEW["password"], "new": "123"}, format="json")
    assert "new" in weak.data
    ok = c.post("/api/auth/password/", {"current": NEW["password"], "new": "An0ther-pass-7"}, format="json")
    assert ok.status_code == 204
    assert c.get("/api/auth/me/").data["user"]["email"] == "asha@example.com"
    again = {"email": NEW["email"], "password": "An0ther-pass-7"}
    assert APIClient().post("/api/auth/login/", again, format="json").status_code == 200
