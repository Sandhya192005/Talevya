from django.db import migrations

# Professional teaching guides replace the earlier animal, cartoon and fantasy characters.
GUIDES = [
    ("Maya", "🧑‍💻", "mentor"),
    ("Nova", "🤖", "robot"),
    ("Arjun", "🎓", "educator"),
    ("Leo", "🧭", "explorer"),
]


def replace(apps, schema_editor):
    Character = apps.get_model("learning", "Character")
    Character.objects.all().delete()
    for name, emoji, kind in GUIDES:
        Character.objects.create(name=name, emoji=emoji, kind=kind)


class Migration(migrations.Migration):
    dependencies = [("learning", "0003_picture_alter_character_kind")]
    operations = [migrations.RunPython(replace, migrations.RunPython.noop)]
