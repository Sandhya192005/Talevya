import { useId, type ReactNode } from 'react';

/** The chosen teacher as a full-body figure that walks to the board, draws, points and turns to the learner. */
export const POSES = ['idle', 'draw', 'point', 'explain', 'ask', 'think', 'cheer'] as const;
export type Pose = (typeof POSES)[number];

export const asPose = (action: string | undefined, fallback: Pose): Pose =>
  (POSES as readonly string[]).includes(action ?? '') ? (action as Pose) : fallback;

/** Drawing and pointing happen at the board; everything else faces the learner. */
export const spotOf = (pose: Pose) => (pose === 'draw' || pose === 'point' ? 'board' : 'front');

const DOING: Record<Pose, string> = {
  idle: 'waiting', draw: 'drawing on the board', point: 'pointing at the board', explain: 'explaining to you',
  ask: 'asking you a question', think: 'thinking', cheer: 'cheering',
};

/** Soft outlines in a deep indigo rather than black, so the figures sit well on the app's colours. */
const ink = { stroke: '#2e2a6b', strokeWidth: 2.2, strokeLinejoin: 'round' as const };

type Look = {
  top: [string, string]; sleeve: string; cuff: string; hand: string; legs: string; shoes: string; sole: string;
  skin?: string; hair?: string; iris?: string;
};
const LOOKS: Record<string, Look> = {
  robot: { top: ['#ffffff', '#dbe4ff'], sleeve: '#eef2ff', cuff: '#ffffff', hand: '#60a5fa', legs: '#e0e7ff', shoes: '#6366f1', sole: '#4338ca' },
  mentor: {
    top: ['#8b5cf6', '#5b47e0'], sleeve: '#7c3aed', cuff: '#a78bfa', hand: '#f6c9a8', legs: '#3b5bdb', shoes: '#ffffff', sole: '#a78bfa',
    skin: '#f6c9a8', hair: '#2b1d16', iris: '#6b3e1f',
  },
  educator: {
    top: ['#475569', '#334155'], sleeve: '#3f4c63', cuff: '#52627d', hand: '#c68b62', legs: '#1f2937', shoes: '#78350f', sole: '#451a03',
    skin: '#c68b62', hair: '#24170f', iris: '#3b2414',
  },
  explorer: {
    top: ['#22c55e', '#15803d'], sleeve: '#16a34a', cuff: '#4ade80', hand: '#f0c29e', legs: '#1e40af', shoes: '#f8fafc', sole: '#94a3b8',
    skin: '#f0c29e', hair: '#7c4a24', iris: '#4a7c2a',
  },
};

/** Short arms with small hands, so the teacher gestures without reaching across the picture. */
function Arm({ side, look }: { side: 'l' | 'r'; look: Look }) {
  const x = side === 'l' ? 64 : 136;
  return (
    <g className={`arm arm-${side}`}>
      <rect x={x - 8} y="124" width="16" height="48" rx="8" fill={look.sleeve} {...ink} />
      <g className="fore">
        <rect x={x - 7} y="164" width="14" height="40" rx="7" fill={look.cuff} {...ink} />
        {side === 'l' && (
          <>
            <g className="marker">
              <rect x={x - 4} y="203" width="8" height="26" rx="2.5" fill="#ec4899" {...ink} strokeWidth={1.8} />
              <path d={`M${x - 2.5} 229h5l-2.5 7z`} fill="#2e2a6b" />
            </g>
            <g className="stick">
              <path d={`M${x} 208V300`} stroke="#6b4f3a" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx={x} cy="302" r="4" fill="#fbbf24" />
            </g>
          </>
        )}
        <circle cx={x} cy="206" r="7.5" fill={look.hand} {...ink} strokeWidth={2} />
      </g>
    </g>
  );
}

/** Nova: a glossy, rounded robot with a glowing visor, happy eyes and cheek lights. */
function RobotHead({ id }: { id: string }) {
  return (
    <>
      <rect x="90" y="100" width="20" height="18" rx="5" fill="#c7d2fe" {...ink} />
      <path d="M100 30V15" stroke="#2e2a6b" strokeWidth="3" strokeLinecap="round" />
      <circle className="bulb" cx="100" cy="11" r="7" fill={`url(#${id}-bulb)`} {...ink} />
      <circle cx="97.5" cy="8.5" r="2" fill="#fff" opacity=".9" />
      <rect x="44" y="56" width="18" height="26" rx="9" fill={`url(#${id}-ear)`} {...ink} />
      <rect x="138" y="56" width="18" height="26" rx="9" fill={`url(#${id}-ear)`} {...ink} />
      <rect x="54" y="26" width="92" height="82" rx="36" fill={`url(#${id}-shell)`} {...ink} />
      <path d="M68 38q14-8 32-8" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".9" />
      <rect x="64" y="44" width="72" height="48" rx="22" fill={`url(#${id}-visor)`} />
      <g className="eyes" stroke="#67e8f9" strokeWidth="5" fill="none" strokeLinecap="round">
        <path d="M79 69q7-9 14 0M107 69q7-9 14 0" />
      </g>
      <ellipse cx="74" cy="80" rx="5" ry="3" fill="#f472b6" opacity=".85" />
      <ellipse cx="126" cy="80" rx="5" ry="3" fill="#f472b6" opacity=".85" />
      <path className="mouth" d="M93 79q7 6 14 0" stroke="#67e8f9" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    </>
  );
}

const HAIR_BACK: Record<string, ReactNode> = {
  mentor: <path d="M68 64C64 30 84 22 100 22s37 8 32 42l6 44c-8 9-20 4-24-8H86c-4 12-16 17-24 8z" fill="#2b1d16" {...ink} />,
};
const HAIR_FRONT: Record<string, (id: string) => ReactNode> = {
  mentor: () => (
    <>
      <path d="M71 62c0-24 15-33 31-32 17 1 28 13 27 31-6-9-14-14-22-16-4 7-14 13-36 17z" fill="#2b1d16" />
      <path d="M86 36q12-6 26-2" stroke="#6b4a3a" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M121 40l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#fbbf24" stroke="#b45309" strokeWidth="1" />
      <g fill="none" stroke="#7c3aed" strokeWidth="1.8"><circle cx="89" cy="69" r="9.5" /><circle cx="111" cy="69" r="9.5" /><path d="M98.5 69h3" /></g>
    </>
  ),
  educator: () => <path d="M72 62c-2-23 12-33 28-33s30 10 28 33c-5-12-15-18-28-18s-23 6-28 18z" fill="#24170f" {...ink} strokeWidth={1.8} />,
  explorer: () => (
    <>
      <g fill="#7c4a24" {...ink} strokeWidth={1.8}>
        <circle cx="80" cy="44" r="9" /><circle cx="92" cy="36" r="10" /><circle cx="107" cy="35" r="10" /><circle cx="120" cy="43" r="9" />
      </g>
      <path d="M70 70c0-47 60-47 60 0" stroke="#2e2a6b" strokeWidth="5" fill="none" />
      <rect x="64" y="60" width="12" height="20" rx="5" fill="#6366f1" {...ink} strokeWidth={1.8} />
      <rect x="124" y="60" width="12" height="20" rx="5" fill="#6366f1" {...ink} strokeWidth={1.8} />
    </>
  ),
};

/** A friendly face: big eyes with highlights, rosy cheeks and a smile. */
function PersonHead({ role, look, id }: { role: string; look: Look; id: string }) {
  return (
    <>
      {HAIR_BACK[role]}
      <rect x="92" y="92" width="16" height="24" rx="7" fill={look.skin} {...ink} strokeWidth={2} />
      <ellipse cx="72" cy="70" rx="5" ry="7" fill={look.skin} {...ink} strokeWidth={1.8} />
      <ellipse cx="128" cy="70" rx="5" ry="7" fill={look.skin} {...ink} strokeWidth={1.8} />
      <ellipse cx="100" cy="66" rx="28" ry="31" fill={look.skin} {...ink} />
      <ellipse cx="90" cy="52" rx="12" ry="7" fill="#fff" opacity=".18" />
      <g className="eyes">
        <ellipse cx="89" cy="69" rx="6" ry="7" fill="#fff" />
        <ellipse cx="111" cy="69" rx="6" ry="7" fill="#fff" />
        <circle cx="89" cy="70" r="4.8" fill={look.iris} /><circle cx="111" cy="70" r="4.8" fill={look.iris} />
        <circle cx="89" cy="70.5" r="2.4" fill="#1e1b4b" /><circle cx="111" cy="70.5" r="2.4" fill="#1e1b4b" />
        <circle cx="91" cy="67.6" r="1.8" fill="#fff" /><circle cx="113" cy="67.6" r="1.8" fill="#fff" />
        <circle cx="87.4" cy="72.4" r=".9" fill="#fff" /><circle cx="109.4" cy="72.4" r=".9" fill="#fff" />
        <path d="M82 63q7-5 14 0M104 63q7-5 14 0" stroke="#1e1b4b" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </g>
      <path d="M83 57q6-4 12-1M105 56q6-3 12 1" stroke={look.hair} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <ellipse cx="80" cy="80" rx="6" ry="3.5" fill="#fb7185" opacity=".45" />
      <ellipse cx="120" cy="80" rx="6" ry="3.5" fill="#fb7185" opacity=".45" />
      <path className="mouth" d="M93 82q7 7 14 0z" fill="#be185d" stroke="#2e2a6b" strokeWidth="1.6" strokeLinejoin="round" />
      {HAIR_FRONT[role]?.(id)}
    </>
  );
}

function Outfit({ role }: { role: string }) {
  if (role === 'robot') {
    return (
      <>
        <rect x="80" y="136" width="40" height="30" rx="10" fill="#1e1b4b" />
        <path className="core" d="M100 159c-9-6-12-10-12-14a5 5 0 0 1 12-2 5 5 0 0 1 12 2c0 4-3 8-12 14z" fill="#f472b6" />
        <path d="M82 184h36M88 194h24" stroke="#a5b4fc" strokeWidth="3" strokeLinecap="round" />
      </>
    );
  }
  if (role === 'educator') {
    return (
      <>
        <path d="M88 117l12 22 12-22z" fill="#f8fafc" {...ink} strokeWidth={1.8} />
        <path d="M100 124l-4 6 4 22 4-22z" fill="#b91c1c" />
      </>
    );
  }
  if (role === 'explorer') return <path d="M100 120v86" stroke="#bbf7d0" strokeWidth="2.5" />;
  // Maya's hoodie: strings, a pocket and a small star.
  return (
    <>
      <path d="M92 120l-2 20M108 120l2 20" stroke="#ede9fe" strokeWidth="2" strokeLinecap="round" />
      <circle cx="90" cy="141" r="2" fill="#ede9fe" /><circle cx="110" cy="141" r="2" fill="#ede9fe" />
      <path d="M78 176h44v18a6 6 0 0 1-6 6H84a6 6 0 0 1-6-6z" fill="#000" opacity=".12" />
      <path d="M100 150l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#fde68a" />
    </>
  );
}

export function Teacher({ role, pose, talking, name }: { role: string; pose: Pose; talking: boolean; name: string }) {
  const kind = role in LOOKS ? role : 'mentor';
  const look = LOOKS[kind];
  const spot = spotOf(pose);
  // Gradient ids must be unique when several teachers are on one page.
  const id = `t${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <div className={`teacher pose-${pose} at-${spot}${talking ? ' talking' : ''}`} data-pose={pose} data-role={kind}
      role="img" aria-label={`${name} is ${DOING[pose]}`}>
      <svg viewBox="0 0 200 320" overflow="visible" aria-hidden>
        <defs>
          <linearGradient id={`${id}-top`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={look.top[0]} /><stop offset="1" stopColor={look.top[1]} /></linearGradient>
          <linearGradient id={`${id}-shell`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dbe4ff" /></linearGradient>
          <linearGradient id={`${id}-visor`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#312e81" /><stop offset="1" stopColor="#0f172a" /></linearGradient>
          <linearGradient id={`${id}-ear`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a5f3fc" /><stop offset="1" stopColor="#6366f1" /></linearGradient>
          <radialGradient id={`${id}-bulb`}><stop offset="0" stopColor="#fdf2f8" /><stop offset="1" stopColor="#ec4899" /></radialGradient>
        </defs>
        <ellipse className="shadow" cx="100" cy="304" rx="50" ry="7" fill="#1e1b4b" opacity=".14" />
        <g className="body">
          {/* Remounted when the teacher changes place, so the legs take a few steps. */}
          <g key={spot} className="legs">
            <g className="leg leg-l">
              <rect x="80" y="196" width="18" height="92" rx="9" fill={look.legs} {...ink} />
              <path d="M70 290a8 8 0 0 1 8-10h20v14H70z" fill={look.shoes} {...ink} />
              <path d="M70 294h28" stroke={look.sole} strokeWidth="3" />
            </g>
            <g className="leg leg-r">
              <rect x="102" y="196" width="18" height="92" rx="9" fill={look.legs} {...ink} />
              <path d="M102 280h20a8 8 0 0 1 8 10v4h-28z" fill={look.shoes} {...ink} />
              <path d="M102 294h28" stroke={look.sole} strokeWidth="3" />
            </g>
          </g>
          <rect x="63" y="112" width="74" height="96" rx={kind === 'robot' ? 30 : 22} fill={`url(#${id}-top)`} {...ink} />
          <path d="M72 124q6-6 16-7" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".45" />
          <Outfit role={kind} />
          <Arm side="l" look={look} />
          <Arm side="r" look={look} />
          <g className="head">{kind === 'robot' ? <RobotHead id={id} /> : <PersonHead role={kind} look={look} id={id} />}</g>
        </g>
        <g className="bubble ask-bubble">
          <circle cx="168" cy="14" r="20" fill="#fff" {...ink} />
          <path d="M160 22l-12 14 18-8" fill="#fff" {...ink} />
          <text x="168" y="23" textAnchor="middle" fontSize="26" fontWeight="800" fill="#7c3aed">?</text>
        </g>
        <g className="bubble think-bubble" fill="#fff" {...ink}>
          <circle cx="40" cy="40" r="5" />
          <circle cx="28" cy="20" r="8" />
          <ellipse cx="2" cy="-6" rx="22" ry="14" />
        </g>
        <g className="bubble cheer-bubble" fill="#fde047" {...ink} strokeWidth={1.8}>
          <path d="M22 40l5 10 11 2-8 7 2 11-10-5-10 5 2-11-8-7 11-2z" />
          <path d="M176 30l4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1z" />
        </g>
      </svg>
      <span className="teacher-tag">{name}</span>
    </div>
  );
}
