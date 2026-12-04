import type { Gender } from '../../lib/speech';
import type { Guide, VideoLesson } from '../../api/types';

/** Videos saved before the diagram style are offered for re-creation instead. */
export const isExplainer = (lesson: VideoLesson) =>
  Array.isArray(lesson.guides) && lesson.scenes.every((s) => Array.isArray(s.lines) && Array.isArray(s.parts));

export const guideOf = (lesson: VideoLesson, id: string): Guide | undefined => lesson.guides.find((g) => g.id === id);

/** Natural pitches only: each guide sounds a little different without sounding like a cartoon. */
const PITCH: Record<string, number> = { mentor: 1, robot: 0.92, educator: 0.96, explorer: 1.05 };
export const pitchFor = (role?: string) => (role ? PITCH[role] ?? 1 : 0.98);

/** Maya speaks with a woman's voice, Arjun and Leo with a man's; Nova uses any voice the others are not using. */
const GENDER: Record<string, Gender> = { mentor: 'female', educator: 'male', explorer: 'male' };
export const genderOf = (role?: string): Gender | undefined => (role ? GENDER[role] : undefined);

/** Reading time when the voice is off. */
export const readingMs = (line: string) => Math.max(2500, line.split(/\s+/).length * 380 + 900);

/** When each scene starts, as an estimate of the spoken time, for the timestamp chip. */
export function sceneStarts(lesson: VideoLesson): number[] {
  const starts: number[] = [];
  let at = 0;
  lesson.scenes.forEach((s) => {
    starts.push(at);
    at += s.lines.reduce((n, l) => n + readingMs(l.text), 0);
  });
  return starts;
}

export const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
