from topics.models import Topic


def test_devops_subtopics(client):
    devops = Topic.objects.get(title="DevOps")
    data = client.get(f"/api/topics/{devops.pk}/").data
    titles = [t["title"] for t in data["subtopics"]]
    assert titles[:6] == ["Linux", "Docker", "Kubernetes", "Nginx", "CI/CD", "AWS"]
    assert {"Jenkins", "Helm", "Site Reliability Engineering"} <= set(titles)
    assert data["subtopics"][5]["optional"] is True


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
    client.post("/api/topics/", {"title": "Black holes"})
    top = [t["title"] for t in client.get("/api/topics/").data]
    everything = [t["title"] for t in client.get("/api/topics/?all=1").data]
    assert "Docker" not in top and {"DevOps", "Docker", "Kubernetes", "Black holes"} <= set(everything)
    assert "Black holes" not in [t["title"] for t in stranger.get("/api/topics/?all=1").data]


def test_every_main_technology_area_is_in_the_catalogue(client):
    areas = {t["title"] for t in client.get("/api/topics/").data}
    assert {
        "DevOps",
        "Artificial Intelligence",
        "Data Science",
        "Programming Languages",
        "Web Development",
        "Mobile Development",
        "Databases",
        "Cloud Computing",
        "Computer Networks",
        "Cybersecurity",
        "Operating Systems",
        "Computer Science Fundamentals",
        "Software Engineering",
        "Blockchain",
        "Internet of Things",
        "Emerging Technologies",
        "Game Development",
        "UI and UX Design",
    } <= areas
    everything = client.get("/api/topics/?all=1").data
    assert len(everything) > 150
    ai = next(t for t in everything if t["title"] == "Artificial Intelligence")
    assert "AI" in ai["keywords"]
    learning = next(t for t in everything if t["title"] == "Machine Learning")
    assert learning["parent"] == ai["id"] and "ML" in learning["keywords"]


def test_typing_another_name_opens_the_real_topic(client):
    for typed, title in [
        ("AI", "Artificial Intelligence"),
        ("ml", "Machine Learning"),
        ("K8s", "Kubernetes"),
        ("JS", "JavaScript"),
        ("Postgres", "PostgreSQL"),
    ]:
        data = client.post("/api/topics/", {"title": typed}, format="json").data
        assert data["title"] == title and data["custom"] is False
    # Part of a name is not another name: "A" is not "AI".
    assert client.post("/api/topics/", {"title": "A"}, format="json").data["custom"] is True
