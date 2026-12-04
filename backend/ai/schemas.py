from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Pair(Strict):
    everyday: str
    technical: str


class Analogy(Strict):
    name: str
    explanation: str
    pairs: list[Pair] = Field(min_length=2, max_length=6)


class Point(Strict):
    title: str
    detail: str


class TextLesson(Strict):
    title: str
    hook: str
    definition: str
    formula: list[str] = Field(min_length=2, max_length=5)
    analogy: Analogy
    before: list[str] = Field(min_length=2, max_length=5)
    after: list[str] = Field(min_length=2, max_length=5)
    steps: list[Point] = Field(min_length=3, max_length=6)
    scenario: list[str] = Field(min_length=2, max_length=5)
    applications: list[Point] = Field(min_length=2, max_length=4)
    key_points: list[str] = Field(min_length=3, max_length=6)


class Segment(Strict):
    narration: str
    simpler: str
    checkpoint_question: str


class VoiceLesson(Strict):
    title: str
    segments: list[Segment] = Field(min_length=3, max_length=8)
    technical_summary: str


ICONS = Literal[
    "code",
    "library",
    "settings",
    "container",
    "server",
    "cloud",
    "laptop",
    "database",
    "network",
    "lock",
    "user",
    "file",
    "gear",
    "pipeline",
    "browser",
    "key",
    "bug",
    "chip",
    "rocket",
    "check",
    "ship",
    "truck",
    "chart",
    "globe",
    "shield",
    "queue",
    "phone",
    "balancer",
]


class Guide(Strict):
    id: str
    name: str
    role: Literal["mentor", "robot", "educator", "explorer"]


class Zone(Strict):
    """A boundary that groups parts of a diagram: where they run, or a before/after panel."""

    id: str
    label: str
    style: Literal["machine", "server", "cloud", "cluster", "network", "before", "after", "real_world", "group"]


class Part(Strict):
    id: str
    label: str
    icon: ICONS
    zone: str


class Link(Strict):
    source: str
    target: str
    label: str
    style: Literal["flow", "sync", "broken"]


class Line(Strict):
    speaker: str
    text: str
    show: list[str] = Field(max_length=6)
    focus: str
    picture: str
    action: Literal["draw", "point", "explain", "ask", "think", "cheer"]


class Check(Strict):
    """A question the teacher stops to ask the learner."""

    question: str
    options: list[str] = Field(min_length=2, max_length=4)
    answer: int
    explain: str


class Scene(Strict):
    kind: Literal["title", "diagram", "analogy", "summary"]
    heading: str
    caption: str
    highlight: str
    zones: list[Zone] = Field(max_length=4)
    parts: list[Part] = Field(max_length=9)
    links: list[Link] = Field(max_length=10)
    guide: str
    lines: list[Line] = Field(min_length=1, max_length=5)
    checks: list[Check] = Field(max_length=1)

    @model_validator(mode="after")
    def check_diagram(self):
        zones = {z.id for z in self.zones}
        parts = {p.id for p in self.parts}
        if len(zones) != len(self.zones) or len(parts) != len(self.parts) or zones & parts:
            raise ValueError("zone and part ids must be unique")
        if any(p.zone not in zones | {""} for p in self.parts):
            raise ValueError("a part's zone must be one of the zones, or empty")
        if any(z not in {p.zone for p in self.parts} for z in zones):
            raise ValueError("every zone must hold at least one part")
        if any(link.source not in parts or link.target not in parts for link in self.links):
            raise ValueError("links must join parts")
        for line in self.lines:
            if any(i not in parts for i in line.show) or line.focus not in parts | {""}:
                raise ValueError("show and focus must name parts")
        if any(not 0 <= c.answer < len(c.options) for c in self.checks):
            raise ValueError("a check's answer must be the index of one of its options")
        if self.kind in ("diagram", "analogy") and (len(self.parts) < 2 or not self.links):
            raise ValueError("a diagram scene needs at least two parts and one link")
        return self


class VideoLesson(Strict):
    title: str
    guides: list[Guide] = Field(min_length=1, max_length=2)
    scenes: list[Scene] = Field(min_length=4, max_length=8)

    @model_validator(mode="after")
    def check_scenes(self):
        ids = {g.id for g in self.guides}
        if len(ids) != len(self.guides) or "narrator" in ids:
            raise ValueError("guide ids must be unique and not 'narrator'")
        if self.scenes[0].kind != "title" or self.scenes[-1].kind != "summary":
            raise ValueError("the video must open with a title scene and end with a summary scene")
        for s in self.scenes:
            if s.guide not in ids | {""}:
                raise ValueError("a scene's guide must be one of the guides, or empty")
            if any(line.speaker not in ids | {"narrator"} for line in s.lines):
                raise ValueError("every speaker must be a guide or 'narrator'")
        if sum(s.kind == "diagram" for s in self.scenes) < 2:
            raise ValueError("the video needs at least two diagram scenes")
        if sum(len(s.checks) for s in self.scenes) < 2:
            raise ValueError("the teacher must stop to ask at least two questions")
        return self


class Node(Strict):
    id: str
    label: str
    kind: Literal["user", "service", "database", "storage", "network", "tool", "process"]
    explanation: str


class Edge(Strict):
    source: str
    target: str
    label: str


class DiagramSpec(Strict):
    title: str
    summary: str
    nodes: list[Node] = Field(min_length=2, max_length=16)
    edges: list[Edge] = Field(min_length=1, max_length=30)

    @model_validator(mode="after")
    def check_references(self):
        ids = [n.id for n in self.nodes]
        if len(ids) != len(set(ids)):
            raise ValueError("node ids must be unique")
        if any(e.source not in ids or e.target not in ids for e in self.edges):
            raise ValueError("every edge must join existing nodes")
        return self


class Subtopic(Strict):
    title: str
    description: str


class Subtopics(Strict):
    items: list[Subtopic] = Field(min_length=3, max_length=8)


class Answer(Strict):
    answer: str


class PageScan(Strict):
    readable: bool
    title: str
    text: str
    concepts: list[str] = Field(max_length=8)


LESSONS = {"text": TextLesson, "voice": VoiceLesson, "video": VideoLesson}
