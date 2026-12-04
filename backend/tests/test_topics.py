from topics.models import Topic


def test_devops_subtopics(client):
    devops = Topic.objects.get(title="DevOps")
    data = client.get(f"/api/topics/{devops.pk}/").data
    assert [t["title"] for t in data["subtopics"]] == ["Linux", "Docker", "Kubernetes", "Nginx", "CI/CD", "AWS"]
    assert data["subtopics"][-1]["optional"] is True


def test_custom_topic_is_private_and_reused(client, stranger):
    first = client.post("/api/topics/", {"title": "Black holes"}, format="json").data
    again = client.post("/api/topics/", {"title": "black HOLES"}, format="json").data
    assert first["id"] == again["id"]
    assert stranger.get(f"/api/topics/{first['id']}/").status_code == 404
    assert stranger.post(f"/api/topics/{first['id']}/subtopics/").status_code == 404


def test_typing_a_known_topic_uses_it(client):
    data = client.post("/api/topics/", {"title": "docker"}, format="json").data
    assert data["custom"] is False


def test_suggested_subtopics_are_private_and_made_once(client, stranger):
    docker = Topic.objects.get(title="Docker")
    first = client.post(f"/api/topics/{docker.pk}/subtopics/")
    assert first.status_code == 201 and len(first.data) == 3
    assert client.post(f"/api/topics/{docker.pk}/subtopics/").data == first.data
    assert stranger.get(f"/api/topics/{docker.pk}/").data["subtopics"] == []


def test_subtopic_depth_is_limited(client, user):
    node = None
    for i in range(4):
        node = Topic.objects.create(owner=user, parent=node, title=f"Level {i}")
    assert client.post(f"/api/topics/{node.pk}/subtopics/").status_code == 400


def test_all_topics_include_every_level_for_search(client, stranger):
    client.post("/api/topics/", {"title": "Rust"})
    top = [t["title"] for t in client.get("/api/topics/").data]
    everything = [t["title"] for t in client.get("/api/topics/?all=1").data]
    assert "Docker" not in top and {"DevOps", "Docker", "Kubernetes", "Rust"} <= set(everything)
    assert "Rust" not in [t["title"] for t in stranger.get("/api/topics/?all=1").data]
