import { motion } from 'framer-motion';
import { useMemo } from 'react';
import type { Scene } from '../../api/types';
import { describe, family, highlighted, place, shown, TILE } from './diagram';
import { Icon } from './icons';

const FAMILIES: Record<string, [string, string]> = {
  compute: ['#60a5fa', '#1d4ed8'], data: ['#a78bfa', '#6d28d9'], network: ['#22d3ee', '#0e7490'],
  people: ['#fbbf24', '#d97706'], security: ['#fb7185', '#be123c'], ops: ['#34d399', '#047857'],
};
const ZONE_ICONS: Record<string, string> = {
  machine: 'laptop', server: 'server', cloud: 'cloud', cluster: 'network', network: 'globe',
  before: 'bug', after: 'check', real_world: 'truck', group: 'package',
};
const EASE = [0.2, 0, 0, 1] as const;

/**
 * An architecture diagram that builds as the guides speak: parts pop in when mentioned,
 * links draw themselves, and small packets travel along them to show data moving.
 */
export function SceneDiagram({ scene, line, reduced, topic = '' }: { scene: Scene; line: number; reduced: boolean; topic?: string }) {
  const at = useMemo(() => place(scene), [scene]);
  const hot = highlighted(scene, line, topic);
  // A part being talked about is always on screen, even if the script forgot to bring it in.
  const on = new Set([...shown(scene, line), ...hot]);
  const named = scene.parts.filter((p) => hot.has(p.id)).map((p) => p.label);
  const { box } = at;
  const appear = (delay = 0) => (reduced ? { initial: false as const } : {
    initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0.55, delay, ease: EASE },
  });
  return (
    <svg className="x-diagram" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet"
      role="img" aria-label={`${describe(scene)}${named.length ? ` Highlighted: ${named.join(', ')}.` : ''}`}>
      <defs>
        {Object.entries(FAMILIES).map(([f, [top, bottom]]) => (
          <linearGradient key={f} id={`tile-${f}`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} />
          </linearGradient>
        ))}
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill="#2563eb" />
        </marker>
        <marker id="arrow-bad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0L10 5L0 10z" fill="#ef4444" />
        </marker>
        <filter id="lift" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1e3a8a" floodOpacity=".28" />
        </filter>
      </defs>

      {scene.zones.map((z) => {
        const r = at.zones[z.id];
        const visible = scene.parts.some((p) => p.zone === z.id && on.has(p.id));
        if (!visible) return null;
        return (
          <motion.g key={z.id} className={`zone z-${z.style}`} {...(reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.6 } })}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="20" />
            <g className="zone-tab">
              <rect x={r.x + 12} y={r.y - 13} width={r.tab} height="26" rx="13" />
              <Icon name={ZONE_ICONS[z.style] ?? 'package'} size={15} x={r.x + 21} y={r.y - 7.5} />
              <text x={r.x + 41} y={r.y + 4.5}>{r.label}</text>
              {r.label !== z.label && <title>{z.label}</title>}
            </g>
          </motion.g>
        );
      })}

      {at.links.map((l, i) => {
        if (!on.has(l.source) || !on.has(l.target)) return null;
        const broken = l.style === 'broken';
        return (
          <g key={i} className={`link l-${l.style}${hot.size ? (hot.has(l.source) && hot.has(l.target) ? ' hot' : ' dim') : ''}`}>
            <motion.path d={l.d} markerEnd={broken ? 'url(#arrow-bad)' : 'url(#arrow)'}
              markerStart={l.style === 'sync' ? 'url(#arrow)' : undefined}
              initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: EASE }} />
            {!reduced && !broken && [0, 1].map((n) => (
              <circle key={n} className="packet" r="4.5">
                <animateMotion dur="2.4s" begin={`${0.8 + n * 1.2}s`} repeatCount="indefinite" path={l.d}
                  {...(l.style === 'sync' && n === 1 ? { keyPoints: '1;0', keyTimes: '0;1', calcMode: 'linear' } : {})} />
              </circle>
            ))}
            {broken && (
              <motion.g className="fail" {...appear(0.6)} style={{ transformOrigin: `${l.mid.x}px ${l.mid.y}px` }}>
                <circle cx={l.mid.x} cy={l.mid.y + (l.label ? l.h / 2 + 11 : 0)} r="10" />
                <path d={`M${l.mid.x - 4},${l.mid.y + (l.label ? l.h / 2 + 11 : 0) - 4}l8,8m0,-8l-8,8`} />
              </motion.g>
            )}
            {l.label && (
              <motion.g className="link-label" {...appear(0.4)} style={{ transformOrigin: `${l.mid.x}px ${l.mid.y}px` }}>
                <rect x={l.mid.x - l.w / 2} y={l.mid.y - l.h / 2} width={l.w} height={l.h} rx="10" />
                <text x={l.mid.x} y={l.mid.y + 4 - (7 * (l.lines.length - 1))}>
                  {l.lines.map((t, n) => <tspan key={n} x={l.mid.x} dy={n ? 14 : 0}>{t}</tspan>)}
                </text>
              </motion.g>
            )}
          </g>
        );
      })}

      {scene.parts.map((p, i) => {
        if (!on.has(p.id)) return null;
        const { x, y } = at.parts[p.id];
        const left = x - TILE / 2;
        const top = y - TILE / 2;
        return (
          <motion.g key={p.id} className={hot.has(p.id) ? 'part focus' : hot.size ? 'part dim' : 'part'} {...appear(i * 0.05)}
            style={{ transformOrigin: `${x}px ${y}px` }}>
            {hot.has(p.id) && <rect className="halo" x={left - 7} y={top - 7} width={TILE + 14} height={TILE + 14} rx="22" />}
            <rect className="plinth" x={left + 3} y={top + 7} width={TILE} height={TILE} rx="16" />
            <rect x={left} y={top} width={TILE} height={TILE} rx="16" fill={`url(#tile-${family(p.icon)})`} filter="url(#lift)" />
            <rect className="gloss" x={left + 5} y={top + 4} width={TILE - 10} height={TILE / 2.6} rx="11" />
            <g className="glyph"><Icon name={p.icon} size={34} x={x - 17} y={y - 17} /></g>
            <text className="part-label" x={x} y={y + TILE / 2 + 19}>
              {at.parts[p.id].lines.map((t, n) => <tspan key={n} x={x} dy={n ? 16 : 0}>{t}</tspan>)}
            </text>
          </motion.g>
        );
      })}
    </svg>
  );
}
