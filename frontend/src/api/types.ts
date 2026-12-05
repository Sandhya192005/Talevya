export type User = { id: number; email: string; name: string; color?: string };
export type Level = 'beginner' | 'intermediate' | 'advanced';
export type Profile = {
  name: string; email: string; joined: string; role: string; level: Level; goal: string; bio: string;
  interests: string[]; color: string; colors: string[];
};
export type Topic = {
  id: number; title: string; description: string; emoji: string; optional: boolean; parent: number | null;
  custom?: boolean; keywords?: string;
};
export type TopicDetail = Topic & { subtopics: Topic[]; parent_title: string; can_suggest: boolean };
export type Character = { id: number; name: string; emoji: string; kind: string; role: string };
export type Point = { title: string; detail: string };
export type TextLesson = {
  title: string; hook: string; definition: string; formula: string[];
  analogy: { name: string; explanation: string; pairs: { everyday: string; technical: string }[] };
  before: string[]; after: string[]; steps: Point[]; scenario: string[]; applications: Point[]; key_points: string[];
};
export type VoiceLesson = {
  title: string; technical_summary: string;
  segments: { narration: string; simpler: string; checkpoint_question: string }[];
};
export type Guide = { id: string; name: string; role: string };
export type Zone = { id: string; label: string; style: string };
export type Part = { id: string; label: string; icon: string; zone: string };
export type Link = { source: string; target: string; label: string; style: string };
export type Line = { speaker: string; text: string; show: string[]; focus: string; picture: string; action?: string };
export type Check = { question: string; options: string[]; answer: number; explain: string };
export type Scene = {
  kind: string; heading: string; caption: string; highlight: string; zones: Zone[]; parts: Part[]; links: Link[];
  guide: string; lines: Line[]; checks?: Check[];
};
export type VideoLesson = { title: string; guides: Guide[]; scenes: Scene[]; quiz?: Check[] };
export type DiagramContent = {
  title: string; summary: string;
  nodes: { id: string; label: string; kind: string; explanation: string }[];
  edges: { source: string; target: string; label: string }[];
};
export type Diagram = { version: number; request: string; content: DiagramContent };
export type Message = { id: number; role: 'learner' | 'teacher'; text: string };
export type Mode = 'text' | 'voice' | 'video';
export const asMode = (v: string | null): Mode | undefined => (v === 'text' || v === 'voice' || v === 'video' ? v : undefined);
export type SessionSummary = {
  id: number; title: string; topic: number | null; scan: number | null; characters: Character[]; created_at: string;
  modes?: Mode[]; level?: Level;
};
export type Progress = {
  topics_started: number; topics_completed: number; lessons: number; questions: number; streak: number; points: number;
  overall: number;
  week?: { day: string; lessons: number; questions: number }[];
};
export type Session = SessionSummary & {
  source_text: string; concepts: string[]; diagrams: Diagram[]; messages: Message[]; pictures?: string[];
  lessons: { text?: TextLesson; voice?: VoiceLesson; video?: VideoLesson };
  /** The modes already made at each level. */
  made?: Partial<Record<Level, Mode[]>>;
};
export type Scan = { id: number; title: string; text: string; concepts: string[] };
