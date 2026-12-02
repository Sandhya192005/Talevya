export type User = { id: number; email: string; name: string };
export type Topic = {
  id: number; title: string; description: string; emoji: string; optional: boolean; parent: number | null;
};
export type TopicDetail = Topic & { subtopics: Topic[]; parent_title: string; can_suggest: boolean };
export type Character = { id: number; name: string; emoji: string; kind: string };
export type TextLesson = {
  title: string; story: string[]; technical_explanation: string[];
  mapping: { element: string; emoji: string; technical: string; explanation: string }[];
  key_points: string[]; real_world_examples: string[];
};
export type VoiceLesson = {
  title: string; technical_summary: string;
  segments: { narration: string; simpler: string; checkpoint_question: string }[];
};
export type Actor = { emoji: string; label: string; x: number; y: number; motion: string };
export type Scene = {
  background: string; caption: string; narration: string; actors: Actor[]; duration_seconds: number;
};
export type VideoLesson = { title: string; scenes: Scene[] };
export type DiagramContent = {
  title: string; summary: string;
  nodes: { id: string; label: string; kind: string; explanation: string }[];
  edges: { source: string; target: string; label: string }[];
};
export type Diagram = { version: number; request: string; content: DiagramContent };
export type Message = { id: number; role: 'learner' | 'teacher'; text: string };
export type Mode = 'text' | 'voice' | 'video';
export type SessionSummary = {
  id: number; title: string; topic: number | null; scan: number | null; characters: Character[]; created_at: string;
};
export type Session = SessionSummary & {
  source_text: string; concepts: string[]; diagrams: Diagram[]; messages: Message[];
  lessons: { text?: TextLesson; voice?: VoiceLesson; video?: VideoLesson };
};
export type Scan = { id: number; title: string; text: string; concepts: string[] };
