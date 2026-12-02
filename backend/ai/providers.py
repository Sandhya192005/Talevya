import base64
import logging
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
        try:
            response = self.client.responses.parse(
                model=settings.OPENAI_MODEL,
                instructions=SYSTEM,
                input=[{"role": "user", "content": content}],
                text_format=schema,
                store=False,
            )
        except openai.AuthenticationError as exc:
            log.error("AI authentication failed")
            raise AIError("The AI key was rejected. Check the server settings.") from exc
        except openai.RateLimitError as exc:
            log.warning("AI rate limit or quota reached")
            raise AIError("The AI service is busy or out of credit. Please try later.") from exc
        except openai.APITimeoutError as exc:
            raise AIError("The AI took too long. Please try again.") from exc
        except openai.APIStatusError as exc:
            log.error("AI request failed with status %s", exc.status_code)
            raise AIError("The AI service returned an error. Please try again.") from exc
        except openai.APIConnectionError as exc:
            raise AIError("The AI service could not be reached.") from exc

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

    def _cast(self, ctx):
        return (ctx.cast + ["🦊 Fox", "🔧 Wrench"])[:2]

    def TextLesson(self, ctx):
        a, b = self._cast(ctx)
        return schemas.TextLesson(
            title=f"The tale of {ctx.title}",
            story=[
                f"🌄 One morning, {a} faced a puzzle called {ctx.title}.",
                f"✨ With the help of {b}, the work was split into small steps.",
                "🎉 Each step did one job well, and the village understood the whole.",
            ],
            technical_explanation=[f"(Sample content) {ctx.title} is explained here when real AI is enabled."],
            mapping=[
                schemas.Mapping(element=a, emoji=a[0], technical="The operator", explanation="Starts the work."),
                schemas.Mapping(element=b, emoji=b[0], technical="The tool", explanation="Does the work."),
            ],
            key_points=["Break work into steps.", "Give each part one job."],
            real_world_examples=["A delivery team sharing tasks."],
        )

    def VoiceLesson(self, ctx):
        names = [c.split(" ", 1)[-1] for c in self._cast(ctx)]
        return schemas.VoiceLesson(
            title=f"Listening to {ctx.title}",
            segments=[
                schemas.Segment(
                    narration=f"Part {i}. {names[0]} and {names[1]} explore {ctx.title}.",
                    simpler="Think of it as friends sharing a job.",
                    checkpoint_question="Who is exploring in this part?",
                )
                for i in (1, 2, 3)
            ],
            technical_summary="This is sample content until real AI is enabled.",
        )

    def VideoLesson(self, ctx):
        cast = self._cast(ctx)
        places = ["forest", "city", "castle", "lab", "night"]
        motions = ["bounce", "slide_right", "grow", "spin", "shake"]
        return schemas.VideoLesson(
            title=f"{ctx.title}: the animated tale",
            scenes=[
                schemas.Scene(
                    background=place,
                    caption=f"Scene {i + 1}: {ctx.title}"[:90],
                    narration=f"In scene {i + 1}, our heroes discover another part of {ctx.title}.",
                    actors=[
                        schemas.Actor(
                            emoji=c.split(" ", 1)[0],
                            label=c.split(" ", 1)[-1],
                            x=30 + 40 * n,
                            y=60,
                            motion=motions[(i + n) % 5],
                        )
                        for n, c in enumerate(cast)
                    ],
                    duration_seconds=5,
                )
                for i, place in enumerate(places)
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
                schemas.Subtopic(
                    title=f"{ctx.title}: {part}"[:120], description=f"Sample subtopic on {part.lower()}."
                )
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
