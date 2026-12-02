from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Mapping(Strict):
    element: str
    emoji: str
    technical: str
    explanation: str


class TextLesson(Strict):
    title: str
    story: list[str] = Field(min_length=3, max_length=10)
    technical_explanation: list[str] = Field(min_length=1, max_length=8)
    mapping: list[Mapping] = Field(min_length=2, max_length=12)
    key_points: list[str] = Field(min_length=2, max_length=8)
    real_world_examples: list[str] = Field(min_length=1, max_length=5)


class Segment(Strict):
    narration: str
    simpler: str
    checkpoint_question: str


class VoiceLesson(Strict):
    title: str
    segments: list[Segment] = Field(min_length=3, max_length=8)
    technical_summary: str


class Actor(Strict):
    emoji: str
    label: str
    x: int = Field(ge=0, le=100)
    y: int = Field(ge=0, le=100)
    motion: Literal["still", "bounce", "slide_left", "slide_right", "grow", "spin", "shake"]


class Scene(Strict):
    background: Literal["forest", "city", "space", "ocean", "castle", "lab", "desert", "night"]
    caption: str
    narration: str
    actors: list[Actor] = Field(min_length=1, max_length=5)
    duration_seconds: int = Field(ge=3, le=30)


class VideoLesson(Strict):
    title: str
    scenes: list[Scene] = Field(min_length=5, max_length=8)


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
