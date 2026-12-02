import io
import uuid
from unittest.mock import patch

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from ai.providers import FakeProvider
from ai.schemas import PageScan
from learning.models import Character
from scans.models import Scan


def picture(fmt="PNG"):
    out = io.BytesIO()
    Image.new("RGB", (40, 40), "white").save(out, fmt)
    return SimpleUploadedFile(f"page.{fmt.lower()}", out.getvalue())


def send(client, image, rid=None):
    return client.post("/api/scans/", {"image": image, "request_id": rid or str(uuid.uuid4())}, format="multipart")


@pytest.mark.parametrize("fmt", ["PNG", "JPEG", "WEBP"])
def test_scan_then_learn(client, fmt):
    scan = send(client, picture(fmt))
    assert scan.status_code == 201 and "Photosynthesis" in scan.data["text"]
    body = {"scan": scan.data["id"], "characters": [Character.objects.first().pk]}
    session = client.post("/api/sessions/", body, format="json").data
    client.patch(f"/api/scans/{scan.data['id']}/", {"text": "Corrected"}, format="json")
    assert "Photosynthesis" in client.get(f"/api/sessions/{session['id']}/").data["source_text"]
    for mode in ("text", "voice", "video"):
        assert client.post(f"/api/sessions/{session['id']}/lessons/{mode}/").status_code == 201


def test_provider_receives_clean_jpeg(client):
    with patch.object(FakeProvider, "read_image", autospec=True, side_effect=FakeProvider.read_image) as read:
        send(client, picture())
    assert read.call_args.args[1][:3] == b"\xff\xd8\xff"


def test_rejects_bad_files(client, settings):
    assert send(client, SimpleUploadedFile("page.png", b"not an image")).status_code == 400
    assert send(client, picture("GIF")).status_code == 400
    settings.MAX_SCAN_BYTES = 10
    assert send(client, picture()).status_code == 400
    assert Scan.objects.count() == 0


def test_unreadable_page(client):
    blank = PageScan(readable=False, title="", text="", concepts=[])
    with patch.object(FakeProvider, "read_image", return_value=blank):
        assert send(client, picture()).status_code == 422
    assert Scan.objects.count() == 0


def test_same_request_is_scanned_once(client):
    rid = str(uuid.uuid4())
    assert send(client, picture(), rid).data == send(client, picture(), rid).data
    assert Scan.objects.count() == 1


def test_scans_are_private(client, stranger):
    pk = send(client, picture()).data["id"]
    assert stranger.get(f"/api/scans/{pk}/").status_code == 404
    assert stranger.patch(f"/api/scans/{pk}/", {"text": "x"}, format="json").status_code == 404
    body = {"scan": pk, "characters": [Character.objects.first().pk]}
    assert stranger.post("/api/sessions/", body, format="json").status_code == 400
