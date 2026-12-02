from django.db import migrations

CAST = {
    "animal": "🦊 Fox,🦌 Deer,🦁 Lion,🐘 Elephant,🦉 Owl,🐢 Turtle",
    "cartoon": "🤖 Beep the Robot,🍄 Mushy the Mushroom,👻 Giggles the Ghost,🧸 Captain Cuddles",
    "superhero": "🦸 Captain Cloud,🦸‍♀️ Star Guardian,🥷 Shadow Ninja,⚡ Bolt Runner",
    "fantasy": "🧙 Wizard,🐉 Dragon,🧝 Elf,🧚 Fairy,🦄 Unicorn",
    "weapon": "🗡️ Sword,🏹 Bow,🛡️ Shield,🪄 Magic Wand",
    "tool": "🔧 Wrench,🧭 Compass,🔑 Key,🔭 Telescope",
    "vehicle": "🚂 Train,🚀 Rocket,🚢 Ship,🚁 Helicopter",
}


def seed(apps, schema_editor):
    Character = apps.get_model("learning", "Character")
    for kind, items in CAST.items():
        for item in items.split(","):
            emoji, name = item.split(" ", 1)
            Character.objects.create(kind=kind, emoji=emoji, name=name)


def unseed(apps, schema_editor):
    apps.get_model("learning", "Character").objects.all().delete()


class Migration(migrations.Migration):
    dependencies = [("learning", "0001_initial")]
    operations = [migrations.RunPython(seed, unseed)]
