import { graphlib, layout } from '@dagrejs/dagre';
import type { Link, Part, Scene } from '../../api/types';

export const TILE = 64;
const LABEL_BELOW = 24;
const ZONE_SIDE = 16;
const ZONE_TOP = 34;
const MARGIN = 16;
const PART_LINE = 16;
const LINK_LINE = 14;
const PART_CHARS = 14;
const LINK_CHARS = 13;
const ZONE_CHARS = 30;
const MIN_W = 440;
const MIN_H = 250;

/** Splits a label into at most two short lines, ending with … if it is still too long. */
export function wrap(text: string, max: number, lines = 2): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (!cur) cur = w;
    else if (`${cur} ${w}`.length <= max) cur = `${cur} ${w}`;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  if (out.length <= lines) return out;
  const kept = out.slice(0, lines);
  kept[lines - 1] = `${`${kept[lines - 1]} ${out.slice(lines).join(' ')}`.slice(0, max - 1).trimEnd()}…`;
  return kept;
}
const longest = (lines: string[]) => Math.max(0, ...lines.map((l) => l.length));

export type Placed = {
  parts: Record<string, { x: number; y: number; lines: string[] }>;
  zones: Record<string, { x: number; y: number; w: number; h: number; label: string; tab: number }>;
  links: (Link & { d: string; mid: { x: number; y: number }; lines: string[]; w: number; h: number })[];
  box: { x: number; y: number; w: number; h: number };
};

/** A smooth path through dagre's bend points. */
function path(points: { x: number; y: number }[]) {
  if (points.length < 3) return `M${points[0].x},${points[0].y}L${points[points.length - 1].x},${points[points.length - 1].y}`;
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const m = { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 };
    d += `Q${points[i].x},${points[i].y} ${m.x},${m.y}`;
  }
  const last = points[points.length - 1];
  return `${d}L${last.x},${last.y}`;
}

/** Lays a scene out left to right, with each zone drawn around the parts that run inside it. */
export function place(scene: Scene): Placed {
  const g = new graphlib.Graph({ compound: true, multigraph: true });
  g.setGraph({ rankdir: 'LR', nodesep: 50, ranksep: 78, marginx: 0, marginy: 0 });
  const partLines = Object.fromEntries(scene.parts.map((p) => [p.id, wrap(p.label, PART_CHARS)]));
  const linkLines = scene.links.map((l) => wrap(l.label, LINK_CHARS));
  const below = (id: string) => LABEL_BELOW + PART_LINE * ((partLines[id]?.length || 1) - 1);
  g.setDefaultEdgeLabel(() => ({}));
  scene.zones.forEach((z) => g.setNode(z.id, {}));
  scene.parts.forEach((p) => {
    g.setNode(p.id, { width: TILE, height: TILE });
    if (p.zone) g.setParent(p.id, p.zone);
  });
  scene.links.forEach((l, i) => g.setEdge(l.source, l.target, {
    width: l.label ? longest(linkLines[i]) * 7 + 16 : 0, height: 20 + LINK_LINE * (linkLines[i].length - 1), labelpos: 'c',
  }, String(i)));
  layout(g);

  const parts: Placed['parts'] = {};
  scene.parts.forEach((p) => { const n = g.node(p.id); parts[p.id] = { x: n.x, y: n.y, lines: partLines[p.id] }; });
  const zones: Placed['zones'] = {};
  scene.zones.forEach((z) => {
    const members = scene.parts.filter((p) => p.zone === z.id);
    const inside = members.map((p) => parts[p.id]);
    let left = Math.min(...inside.map((p) => p.x)) - TILE / 2 - ZONE_SIDE - 20;
    let right = Math.max(...inside.map((p) => p.x)) + TILE / 2 + ZONE_SIDE + 20;
    const top = Math.min(...inside.map((p) => p.y)) - TILE / 2 - ZONE_TOP;
    const bottom = Math.max(...members.map((p) => parts[p.id].y + TILE / 2 + below(p.id))) + 8;
    // The zone is at least as wide as its name tab, so the name never runs past the edge.
    const label = z.label.length > ZONE_CHARS ? `${z.label.slice(0, ZONE_CHARS - 1).trimEnd()}…` : z.label;
    const tab = label.length * 7.4 + 38;
    const short = tab + 28 - (right - left);
    if (short > 0) { left -= short / 2; right += short / 2; }
    zones[z.id] = { x: left, y: top, w: right - left, h: bottom - top, label, tab };
  });
  const links = scene.links.map((l, i) => {
    const e = g.edge({ v: l.source, w: l.target, name: String(i) });
    const pts = e.points ?? [parts[l.source], parts[l.target]];
    const lines = linkLines[i];
    return {
      ...l, d: path(pts), lines, w: longest(lines) * 7 + 16, h: 20 + LINK_LINE * (lines.length - 1),
      mid: { x: e.x ?? pts[Math.floor(pts.length / 2)].x, y: e.y ?? pts[Math.floor(pts.length / 2)].y },
    };
  });

  const xs: number[] = [];
  const ys: number[] = [];
  scene.parts.forEach((sp) => {
    const p = parts[sp.id];
    const half = Math.max(TILE / 2 + 12, (longest(p.lines) * 7.6) / 2 + 6);
    xs.push(p.x - half, p.x + half);
    ys.push(p.y - TILE / 2, p.y + TILE / 2 + below(sp.id));
  });
  Object.values(zones).forEach((z) => { xs.push(z.x, z.x + z.w); ys.push(z.y, z.y + z.h); });
  links.forEach((l) => { xs.push(l.mid.x - l.w / 2, l.mid.x + l.w / 2); ys.push(l.mid.y - l.h / 2 - 2, l.mid.y + l.h / 2 + 2); });
  let x = Math.min(...xs) - MARGIN;
  let y = Math.min(...ys) - MARGIN;
  let w = Math.max(...xs) + MARGIN - x;
  let h = Math.max(...ys) + MARGIN - y;
  // A small diagram keeps a normal size, centred, instead of zooming in until it spills off the board.
  if (w < MIN_W) { x -= (MIN_W - w) / 2; w = MIN_W; }
  if (h < MIN_H) { y -= (MIN_H - h) / 2; h = MIN_H; }
  return { parts, zones, links, box: { x, y, w, h } };
}

/** Which parts are on screen by a given line: those never introduced are there from the start. */
export function shown(scene: Scene, line: number): Set<string> {
  const introduced = new Set(scene.lines.flatMap((l) => l.show));
  const on = new Set(scene.parts.map((p) => p.id).filter((id) => !introduced.has(id)));
  scene.lines.slice(0, line + 1).forEach((l) => l.show.forEach((id) => on.add(id)));
  return on;
}

const GROUPS: Record<string, string[]> = {
  compute: ['server', 'container', 'chip', 'gear', 'settings', 'rocket', 'package'],
  data: ['database', 'file', 'library', 'queue'],
  network: ['cloud', 'network', 'globe', 'balancer', 'browser'],
  people: ['user', 'laptop', 'phone'],
  security: ['lock', 'key', 'shield', 'bug'],
};
/** Colour family for a component, so similar parts look alike across scenes. */
export const family = (icon: string) => Object.entries(GROUPS).find(([, icons]) => icons.includes(icon))?.[0] ?? 'ops';

/** What the diagram says, for screen readers. */
export function describe(scene: Scene) {
  const name = (id: string) => scene.parts.find((p) => p.id === id)?.label ?? id;
  const links = scene.links.map((l) => `${name(l.source)} ${l.label || 'to'} ${name(l.target)}${l.style === 'broken' ? ' (fails)' : ''}`);
  return `Diagram: ${scene.parts.map((p) => p.label).join(', ')}. ${links.join('; ')}.`;
}

const STOP = new Set(['about', 'after', 'their', 'there', 'these', 'those', 'other', 'every', 'where', 'which', 'while', 'using', 'first', 'second', 'third', 'into']);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim().split(' ').filter(Boolean);
/** A word and its simple plural or singular, so "containers" names a "Container". */
const forms = (w: string) => [w, `${w}s`, `${w}es`, w.endsWith('y') ? `${w.slice(0, -1)}ies` : '', w.endsWith('s') ? w.slice(0, -1) : ''];
const has = (text: string[], phrase: string[]) => text.some((_, i) =>
  phrase.every((w, j) => (j === phrase.length - 1 ? forms(w).includes(text[i + j]) : text[i + j] === w)));

/** A label's words without a trailing number, so "Container 1" and "Container 2" are both containers. */
const labelWords = (label: string) => {
  const w = words(label);
  while (w.length > 1 && /^\d+$/.test(w[w.length - 1])) w.pop();
  return w;
};

/**
 * The parts a line is about, so the highlight follows what is said. A part counts when the sentence names its
 * label, or the main (last) word of it when no other part's label ends the same way: "the engine" names
 * "Docker Engine", but "Docker" alone does not, as it is usually just the topic. Parts that have not appeared
 * yet are left alone, so the diagram still builds in order. When the sentence names no visible part, the
 * AI's focus is used.
 */
export function highlighted(scene: Scene, line: number, topic = ''): Set<string> {
  const l = scene.lines[line];
  if (!l) return new Set();
  const text = words(l.text);
  const common = new Set(words(topic));
  const owners = new Map<string, number>();
  scene.parts.forEach((p) => new Set(labelWords(p.label)).forEach((w) => owners.set(w, (owners.get(w) ?? 0) + 1)));
  // A longer word that only one box has, like "substitute" in "Substitute player", names that box too.
  const telling = (w: string) => w.length >= 5 && !STOP.has(w) && !common.has(w) && owners.get(w) === 1;
  const main = (label: string) => labelWords(label).at(-1) ?? '';
  const counts = new Map<string, number>();
  scene.parts.forEach((p) => counts.set(main(p.label), (counts.get(main(p.label)) ?? 0) + 1));
  const visible = shown(scene, line);
  const named = scene.parts.filter((p) => {
    if (!visible.has(p.id)) return false;
    const label = labelWords(p.label);
    if (label.length && has(text, label)) return true;
    const word = main(p.label);
    if (label.length > 1 && word.length >= 4 && !common.has(word) && counts.get(word) === 1 && has(text, [word])) return true;
    return label.some((w) => telling(w) && has(text, [w]));
  });
  // Two boxes with the same name (a laptop before and after): when the sentence says just one ("your laptop",
  // not "containers"), the AI's focus says which one is meant.
  const pick = named.find((p) => p.id === l.focus);
  const word = pick ? main(pick.label) : '';
  const plural = !!word && forms(word).slice(1).some((f) => f && f !== word && text.includes(f));
  const chosen = plural ? undefined : pick;
  const same = (p: Part) => chosen && p !== chosen && labelWords(p.label).join(' ') === labelWords(chosen.label).join(' ');
  if (named.length) return new Set(named.filter((p) => !same(p)).map((p) => p.id));
  return new Set(scene.parts.some((p) => p.id === l.focus) ? [l.focus] : []);
}
