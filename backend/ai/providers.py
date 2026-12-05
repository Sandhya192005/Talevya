import base64
import io
import logging
from contextlib import contextmanager
from functools import lru_cache
from typing import Protocol

import openai
from django.conf import settings
from pydantic import BaseModel, ValidationError

from ai import schemas
from ai.errors import AIError, AIRefused
from ai.prompts import PAGE, SYSTEM, Context

log = logging.getLogger(__name__)


class AIProvider(Protocol):
    def generate_json[T: BaseModel](self, schema: type[T], prompt: str, ctx: Context) -> T: ...

    def read_image(self, jpeg: bytes) -> schemas.PageScan: ...

    def make_picture(self, description: str) -> bytes: ...


PICTURE = (
    "A hand-drawn whiteboard doodle for a tech explainer video for teenagers and adults: confident black ink "
    "outlines on a plain white background, flat colour accents in blue (#2563eb) and warm yellow, simple rounded "
    "shapes, expressive adult characters, plenty of white space, landscape composition. Show: {description}. "
    "Do not include any text, letters, numbers, logos, brand mascots, real people or watermarks."
)


@contextmanager
def service_errors():
    """Turns OpenAI SDK failures into short messages a learner can act on."""
    try:
        yield
    except openai.AuthenticationError as exc:
        log.error("AI authentication failed")
        raise AIError("The AI key was rejected. Check the server settings.") from exc
    except openai.RateLimitError as exc:
        log.warning("AI rate limit or quota reached")
        raise AIError("The AI service is busy or out of credit. Please try later.") from exc
    except openai.APITimeoutError as exc:
        raise AIError("The AI took too long. Please try again.") from exc
    except openai.BadRequestError as exc:
        if getattr(exc, "code", None) == "moderation_blocked":
            raise AIRefused("The AI declined to draw this picture.") from exc
        log.error("AI request was rejected with status %s", exc.status_code)
        raise AIError("The AI service returned an error. Please try again.") from exc
    except openai.APIStatusError as exc:
        log.error("AI request failed with status %s", exc.status_code)
        raise AIError("The AI service returned an error. Please try again.") from exc
    except openai.APIConnectionError as exc:
        raise AIError("The AI service could not be reached.") from exc


class OpenAIProvider:
    def __init__(self):
        if not settings.OPENAI_API_KEY:
            raise AIError("The AI key is not set up on the server.")
        # Our own retry below covers bad output; SDK retries are off so two tries fit in the request limit.
        self.client = openai.OpenAI(
            api_key=settings.OPENAI_API_KEY, base_url=settings.OPENAI_BASE_URL, timeout=80, max_retries=0
        )

    def generate_json(self, schema, prompt, ctx):
        return self._parse(schema, prompt)

    def read_image(self, jpeg):
        url = "data:image/jpeg;base64," + base64.b64encode(jpeg).decode()
        content = [{"type": "input_text", "text": PAGE}, {"type": "input_image", "image_url": url}]
        return self._parse(schemas.PageScan, content)

    def make_picture(self, description):
        with service_errors():
            result = self.client.images.generate(
                model=settings.OPENAI_IMAGE_MODEL,
                prompt=PICTURE.format(description=description[:600]),
                size="1536x1024",
                quality="low",
                output_format="webp",
                output_compression=80,
                n=1,
            )
        data = result.data[0].b64_json if result.data else None
        if not data:
            raise AIError("The AI did not return a picture. Please try again.")
        return base64.b64decode(data)

    def _parse(self, schema, content):
        for attempt in range(2):
            try:
                return self._call(schema, content)
            except ValidationError as exc:
                log.warning(
                    "Invalid AI output for %s, attempt %s: %s",
                    schema.__name__,
                    attempt + 1,
                    exc.errors(include_input=False, include_url=False, include_context=False),
                )
        raise AIError("The AI gave an unusable answer. Please try again.")

    def _call(self, schema, content):
        with service_errors():
            response = self.client.responses.parse(
                model=settings.OPENAI_MODEL,
                instructions=SYSTEM,
                input=[{"role": "user", "content": content}],
                text_format=schema,
                store=False,
            )

        for output in response.output:
            if output.type == "message":
                for item in output.content:
                    if item.type == "refusal":
                        raise AIRefused("The AI declined this topic. Please try a different one.")
        if response.output_parsed is None:
            log.warning("AI response had no parsed output, status %s", response.status)
            raise AIError("The AI answer was incomplete. Please try again.")
        return response.output_parsed


class FakeProvider:
    """Free sample content for tests and for trying the app without a key."""

    def generate_json(self, schema, prompt, ctx):
        return getattr(self, schema.__name__)(ctx)

    def read_image(self, jpeg):
        return schemas.PageScan(
            readable=True,
            title="Sample page: Photosynthesis",
            text="Photosynthesis is how plants use sunlight, water and carbon dioxide to make sugar and oxygen.",
            concepts=["Sunlight", "Carbon dioxide", "Sugar and oxygen"],
        )

    def make_picture(self, description):
        """A free stand-in doodle: ink outlines with blue and yellow, varied by the description."""
        from PIL import Image, ImageDraw

        n = sum(map(ord, description)) % 3
        image = Image.new("RGB", (768, 512), "white")
        draw = ImageDraw.Draw(image)
        ink = {"outline": "#0f172a", "width": 6}
        boxes = [(120 + i * 190, 200 - (i == n) * 40, 270 + i * 190, 330 - (i == n) * 40) for i in range(3)]
        for i, box in enumerate(boxes):
            draw.rounded_rectangle(box, radius=22, fill="#2563eb" if i == n else "#dbeafe", **ink)
        for left, right in zip(boxes, boxes[1:], strict=False):
            draw.line([(left[2] + 8, 265), (right[0] - 12, 265)], fill="#0f172a", width=6)
            draw.polygon([(right[0] - 8, 265), (right[0] - 26, 254), (right[0] - 26, 276)], fill="#0f172a")
        draw.ellipse((600, 60, 680, 140), fill="#fde047", **ink)
        out = io.BytesIO()
        image.save(out, "WEBP", quality=80)
        return out.getvalue()

    def _guides(self, ctx):
        return (ctx.cast + ["Maya (Tech Mentor)", "Nova (AI Robot)"])[:2]

    def TextLesson(self, ctx):
        t = ctx.title
        label = f"Sample {ctx.level} lesson" if ctx.level else "Sample content"
        a, b = (g.split(" (")[0] for g in self._guides(ctx))
        return schemas.TextLesson(
            title=f"{t}, explained",
            hook=f"({label}) {t} solves a problem every team meets sooner or later.",
            definition=f"{t} is explained here in full when real AI is enabled.",
            formula=["Your code", "Its settings", "Its dependencies", f"{t}"],
            analogy=schemas.Analogy(
                name="A shipping container",
                explanation="Goods are packed once and moved by ship, train or truck without being unpacked.",
                pairs=[
                    schemas.Pair(everyday="The goods", technical="Your application"),
                    schemas.Pair(everyday="The container", technical="The package that holds it"),
                    schemas.Pair(everyday="Ships and trucks", technical="Laptops, servers and the cloud"),
                ],
            ),
            before=["Different setups on every machine", "Missing dependencies", "It works on my machine"],
            after=["One package everywhere", "Same behaviour in every environment", "Faster releases"],
            steps=[
                schemas.Point(title="Describe", detail="Write down what the app needs."),
                schemas.Point(title="Build", detail="Package the app with everything it needs."),
                schemas.Point(title="Run", detail="Start the same package anywhere."),
            ],
            scenario=[
                f"{a}: The release works on my laptop but fails on the server.",
                f"{b}: Then we ship the environment along with the code.",
                f"{a}: Same package, same result. Release done.",
            ],
            applications=[
                schemas.Point(title="Web apps", detail="Teams ship the same build from testing to production."),
                schemas.Point(title="Data science", detail="Notebooks run with the exact same libraries."),
            ],
            key_points=["Package once, run anywhere.", "Environments stop drifting.", "Releases become routine."],
        )

    def VoiceLesson(self, ctx):
        a, b = (g.split(" (")[0] for g in self._guides(ctx))
        return schemas.VoiceLesson(
            title=f"{ctx.title}: the podcast",
            segments=[
                schemas.Segment(
                    narration=f"Part {i}. {a} and {b} break down {ctx.title}, one idea at a time.",
                    simpler="Put simply: package it once and it behaves the same everywhere.",
                    checkpoint_question="What problem does this part solve?",
                )
                for i in (1, 2, 3)
            ],
            technical_summary="This is sample content until real AI is enabled.",
        )

    def VideoLesson(self, ctx):
        t = ctx.title
        acts = ("draw", "point", "explain", "ask", "think", "cheer")
        roles = {
            "Tech Mentor": "mentor",
            "AI Robot": "robot",
            "Digital Educator": "educator",
            "Tech Explorer": "explorer",
        }
        guides = []
        for i, g in enumerate(self._guides(ctx)):
            name, _, role = g.partition(" (")
            guides.append(schemas.Guide(id=f"g{i + 1}", name=name, role=roles.get(role.rstrip(")"), "mentor")))
        ids = {g.id for g in guides}

        def scene(kind, heading, guide, lines, zones=(), parts=(), links=(), caption="", highlight="", act=""):
            return schemas.Scene(
                kind=kind,
                heading=heading,
                caption=caption,
                highlight=highlight,
                zones=[schemas.Zone(id=i, label=label, style=style) for i, label, style in zones],
                parts=[schemas.Part(id=i, label=label, icon=icon, zone=zone) for i, label, icon, zone in parts],
                links=[schemas.Link(source=a, target=b, label=label, style=style) for a, b, label, style in links],
                guide=guide if guide in ids else "g1",
                lines=[
                    schemas.Line(
                        speaker=guide if guide in ids else "g1",
                        text=tx,
                        show=list(show),
                        focus=focus,
                        picture=f"A doodle of: {tx}",
                        action=acts[int(act[j])] if j < len(act) else "draw",
                    )
                    for j, (_, tx, show, focus) in enumerate(lines)
                ],
            )

        return schemas.VideoLesson(
            title=f"{t} in 60 seconds",
            guides=guides,
            scenes=[
                scene(
                    "title",
                    f"What is {t}?",
                    "g1",
                    [
                        ("g1", f"{t} in sixty seconds. Watch the pictures, skip the jargon.", [], ""),
                        ("g1", "Sample mode. With real AI, every picture is drawn for your topic.", [], ""),
                    ],
                    parts=[
                        ("code", "Your app", "code", ""),
                        ("box", "Container", "container", ""),
                        ("cloud", "Anywhere", "cloud", ""),
                    ],
                    links=[("code", "box", "pack", "flow"), ("box", "cloud", "run", "flow")],
                    highlight="In 60 seconds",
                    act="05",
                ),
                scene(
                    "diagram",
                    "The problem",
                    "g1",
                    [
                        ("g1", "Your app works on your laptop.", ["dev"], "dev"),
                        ("g1", "Then it hits the server, with different versions, and breaks.", ["srv"], "srv"),
                        (
                            "g2",
                            f"With {t}, the app ships inside a container, so both sides match.",
                            ["img", "srv2"],
                            "img",
                        ),
                    ],
                    zones=[("before", "Before", "before"), ("after", "After", "after")],
                    parts=[
                        ("dev", "Your laptop", "laptop", "before"),
                        ("srv", "Server", "server", "before"),
                        ("dev2", "Your laptop", "laptop", "after"),
                        ("img", "Container", "container", "after"),
                        ("srv2", "Server", "server", "after"),
                    ],
                    links=[
                        ("dev", "srv", "deploy", "broken"),
                        ("dev2", "img", "pack", "flow"),
                        ("img", "srv2", "run", "flow"),
                    ],
                    caption="It worked on my machine",
                    act="043",
                ),
                scene(
                    "diagram",
                    "What goes in the box",
                    "g2",
                    [
                        ("g2", "Code, libraries and settings.", ["code", "libs", "conf"], ""),
                        ("g2", "Packed together into one image.", ["image"], "image"),
                        ("g1", "That image becomes a running container.", ["run"], "run"),
                    ],
                    zones=[("build", "Docker image", "group")],
                    parts=[
                        ("code", "Code", "code", ""),
                        ("libs", "Libraries", "library", ""),
                        ("conf", "Settings", "settings", ""),
                        ("image", "Image", "container", "build"),
                        ("run", "Container", "rocket", ""),
                    ],
                    links=[
                        ("code", "image", "", "flow"),
                        ("libs", "image", "", "flow"),
                        ("conf", "image", "", "flow"),
                        ("image", "run", "start", "flow"),
                    ],
                    caption="App + Code + Dependencies = Image",
                    act="012",
                ),
                scene(
                    "analogy",
                    "Like a shipping container",
                    "g1",
                    [
                        (
                            "g1",
                            "Goods go into a container and travel by ship anywhere.",
                            ["goods", "crate", "ship"],
                            "crate",
                        ),
                        ("g2", "Your app goes into an image and runs on any server.", ["app", "img", "host"], "img"),
                    ],
                    act="03",
                    zones=[("world", "Real world", "real_world"), ("tech", f"With {t}", "group")],
                    parts=[
                        ("goods", "Goods", "truck", "world"),
                        ("crate", "Container", "container", "world"),
                        ("ship", "Ship", "ship", "world"),
                        ("app", "Your app", "code", "tech"),
                        ("img", "Image", "container", "tech"),
                        ("host", "Any server", "server", "tech"),
                    ],
                    links=[
                        ("goods", "crate", "packed", "flow"),
                        ("crate", "ship", "carried", "flow"),
                        ("app", "img", "built", "flow"),
                        ("img", "host", "runs", "flow"),
                    ],
                ),
                scene(
                    "diagram",
                    "How it runs in production",
                    "g2",
                    [
                        ("g2", "You build the image on your laptop.", ["dev", "image"], "image"),
                        ("g2", "Push it to a registry in the cloud.", ["registry"], "registry"),
                        ("g1", "Servers pull it and start as many containers as traffic needs.", ["c1", "c2"], "c2"),
                        ("g1", "Users never notice. They just get a fast app.", ["users"], "users"),
                    ],
                    zones=[
                        ("laptop", "Developer laptop", "machine"),
                        ("cloud", "Cloud", "cloud"),
                        ("prod", "Production server", "server"),
                    ],
                    parts=[
                        ("dev", "Code", "code", "laptop"),
                        ("image", "Image", "container", "laptop"),
                        ("registry", "Registry", "database", "cloud"),
                        ("c1", "Container 1", "container", "prod"),
                        ("c2", "Container 2", "container", "prod"),
                        ("users", "Users", "user", ""),
                    ],
                    links=[
                        ("dev", "image", "build", "flow"),
                        ("image", "registry", "push", "flow"),
                        ("registry", "c1", "pull", "flow"),
                        ("registry", "c2", "pull", "flow"),
                        ("c1", "users", "serve", "sync"),
                        ("c2", "users", "serve", "sync"),
                    ],
                    caption="Build, push, pull, run",
                    act="0124",
                ),
                scene(
                    "summary",
                    "The takeaway",
                    "g2",
                    [
                        ("g2", f"{t}: build once, run anywhere.", [], ""),
                        ("g1", "That's it. Now go ship something.", [], ""),
                    ],
                    parts=[("a", "Build", "gear", ""), ("b", "Ship", "container", ""), ("c", "Run", "rocket", "")],
                    links=[("a", "b", "", "flow"), ("b", "c", "", "flow")],
                    highlight="Build once, run anywhere",
                    act="05",
                ),
            ],
            quiz=[
                schemas.Check(question=q, options=list(opts), answer=a, explain=why)
                for q, opts, a, why in (
                    (
                        "Why did the app break on the server?",
                        ["The code had a typo", "The server had different versions", "The laptop was too slow"],
                        1,
                        "The code was fine. The server simply had different versions of what the app depends on.",
                    ),
                    (
                        "What goes into an image?",
                        ["Only your code", "Code, libraries and settings", "The whole server"],
                        1,
                        "An image packs your code together with its libraries and settings, so nothing is missing.",
                    ),
                    (
                        "What is a running image called?",
                        ["A container", "A server", "A library"],
                        0,
                        "Starting an image gives you a container: the app actually running.",
                    ),
                    (
                        "In the shipping comparison, what plays the part of the container ship?",
                        ["Your code", "The image", "Any server that runs it"],
                        2,
                        "Like a ship carrying any container, any server can run the same image.",
                    ),
                    (
                        f"What is the main promise of {t}?",
                        ["Faster laptops", "Build once, run anywhere", "No more code reviews"],
                        1,
                        "The same package behaves the same on every machine, from your laptop to the cloud.",
                    ),
                )
            ],
        )

    def DiagramSpec(self, ctx):
        return schemas.DiagramSpec(
            title=f"{ctx.title} architecture",
            summary="Sample diagram.",
            nodes=[
                schemas.Node(id="user", label="User", kind="user", explanation="Sends a request."),
                schemas.Node(id="app", label=ctx.title[:40], kind="service", explanation="Handles the request."),
                schemas.Node(id="db", label="Database", kind="database", explanation="Stores the data."),
            ],
            edges=[
                schemas.Edge(source="user", target="app", label="request"),
                schemas.Edge(source="app", target="db", label="reads and writes"),
            ],
        )

    def Subtopics(self, ctx):
        return schemas.Subtopics(
            items=[
                schemas.Subtopic(title=f"{ctx.title}: {part}"[:120], description=f"Sample subtopic on {part.lower()}.")
                for part in ("Basics", "Core ideas", "In practice")
            ]
        )

    def Answer(self, ctx):
        return schemas.Answer(answer=f"Sample answer about {ctx.title}. Enable real AI for a full reply.")


@lru_cache
def _build(name):
    if name == "openai":
        return OpenAIProvider()
    if name == "fake":
        return FakeProvider()
    raise AIError(f"Unknown AI provider: {name}")


def get_provider() -> AIProvider:
    return _build(settings.AI_PROVIDER)
