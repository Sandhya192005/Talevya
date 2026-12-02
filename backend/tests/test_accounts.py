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
