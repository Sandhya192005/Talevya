from django.db import migrations

DEVOPS = [
    ("Linux", "🐧", "The operating system most servers run.", False),
    ("Docker", "🐳", "Package apps into containers that run anywhere.", False),
    ("Kubernetes", "☸️", "Run and heal many containers at scale.", False),
    ("Nginx", "🚦", "Serve websites and direct traffic.", False),
    ("CI/CD", "🔁", "Test and release software automatically.", False),
    ("AWS", "☁️", "Rent computing from Amazon's cloud.", True),
]


def seed(apps, schema_editor):
    Topic = apps.get_model("topics", "Topic")
    devops = Topic.objects.create(
        title="DevOps", emoji="🚀", description="Build, release and run software smoothly."
    )
    for i, (title, emoji, description, optional) in enumerate(DEVOPS):
        Topic.objects.create(
            parent=devops, title=title, emoji=emoji, description=description, optional=optional, position=i
        )


def unseed(apps, schema_editor):
    apps.get_model("topics", "Topic").objects.filter(owner=None).delete()


class Migration(migrations.Migration):
    dependencies = [("topics", "0001_initial")]
    operations = [migrations.RunPython(seed, unseed)]
