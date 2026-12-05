import type { Topic } from '../api/types';

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9+#.]+/).filter(Boolean);

/**
 * How well a topic matches what the learner typed; lower is better, null is no match.
 * Other names count ("AI" finds Artificial Intelligence), and very short searches only match the start of a
 * word, so "ai" does not find "Email".
 */
export function rank(topic: Topic, typed: string): number | null {
  const q = typed.trim().toLowerCase();
  if (!q) return null;
  const title = topic.title.toLowerCase();
  const names = (topic.keywords ?? '').split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
  if (title === q) return 0;
  if (names.includes(q)) return 1;
  if (title.startsWith(q)) return 2;
  if (words(title).some((w) => w.startsWith(q))) return 3;
  if (names.some((n) => n.startsWith(q) || words(n).some((w) => w.startsWith(q)))) return 4;
  if (q.length >= 3 && title.includes(q)) return 5;
  if (q.length >= 4 && topic.description.toLowerCase().includes(q)) return 6;
  return null;
}

/** The best matches, main subject areas before their topics when equally good. */
export function searchTopics(topics: Topic[], typed: string, limit = 8): Topic[] {
  return topics
    .map((t) => ({ t, r: rank(t, typed) }))
    .filter((x): x is { t: Topic; r: number } => x.r !== null)
    .sort((a, b) => a.r - b.r || Number(a.t.parent !== null) - Number(b.t.parent !== null) || a.t.title.length - b.t.title.length)
    .slice(0, limit)
    .map((x) => x.t);
}
