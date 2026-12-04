import type { ReactNode } from 'react';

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

const ink = { stroke: '#0f172a', strokeWidth: 3, strokeLinejoin: 'round' as const };

type Look = { top: string; sleeve: string; cuff: string; hand: string; legs: string; shoes: string; skin?: string; hair?: string };
const LOOKS: Record<string, Look> = {
  robot: { top: '#f1f5f9', sleeve: '#e2e8f0', cuff: '#f8fafc', hand: '#3b82f6', legs: '#cbd5e1', shoes: '#2563eb' },
  mentor: { top: '#1e3a8a', sleeve: '#1e3a8a', cuff: '#1e40af', hand: '#e8b48e', legs: '#334155', shoes: '#0f172a', skin: '#e8b48e', hair: '#1c1917' },
  educator: { top: '#334155', sleeve: '#334155', cuff: '#3f4c63', hand: '#c68b62', legs: '#1f2937', shoes: '#78350f', skin: '#c68b62', hair: '#24170f' },
  explorer: { top: '#166534', sleeve: '#166534', cuff: '#14532d', hand: '#f0c29e', legs: '#1e40af', shoes: '#f8fafc', skin: '#f0c29e', hair: '#7c4a24' },
};

/** Short arms with small hands, so the teacher gestures without reaching across the picture. */
function Arm({ side, look }: { side: 'l' | 'r'; look: Look }) {
  const x = side === 'l' ? 64 : 136;
  return (
    <g className={`arm arm-${side}`}>
      <rect x={x - 7.5} y="124" width="15" height="48" rx="7.5" fill={look.sleeve} {...ink} />
      <g className="fore">
        <rect x={x - 6.5} y="164" width="13" height="40" rx="6.5" fill={look.cuff} {...ink} />
        {side === 'l' && (
          <>
            <g className="marker">
              <rect x={x - 4} y="203" width="8" height="26" rx="2.5" fill="#2563eb" {...ink} strokeWidth={2} />
              <path d={`M${x - 2.5} 229h5l-2.5 7z`} fill="#0f172a" />
            </g>
            <g className="stick">
              <path d={`M${x} 208V300`} stroke="#3f2d24" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx={x} cy="302" r="3.5" fill="#f59e0b" />
            </g>
          </>
        )}
        <circle cx={x} cy="206" r="7" fill={look.hand} {...ink} strokeWidth={2.5} />
      </g>
    </g>
  );
}

function RobotHead() {
  return (
    <>
      <rect x="90" y="102" width="20" height="18" fill="#94a3b8" {...ink} strokeWidth={2.5} />
      <path d="M100 30V14" stroke="#0f172a" strokeWidth="3" />
      <circle className="bulb" cx="100" cy="11" r="6.5" fill="#3b82f6" {...ink} strokeWidth={2.5} />
      <circle cx="53" cy="68" r="10" fill="#3b82f6" {...ink} />
      <circle cx="147" cy="68" r="10" fill="#3b82f6" {...ink} />
      <rect x="56" y="28" width="88" height="80" rx="32" fill="#f8fafc" {...ink} />
      <rect x="66" y="44" width="68" height="46" rx="21" fill="#0f172a" />
      <g className="eyes" stroke="#22d3ee" strokeWidth="4.5" fill="none" strokeLinecap="round">
        <path d="M80 67q6-8 12 0M108 67q6-8 12 0" />
      </g>
      <rect className="mouth" x="91" y="77" width="18" height="4" rx="2" fill="#22d3ee" />
    </>
  );
}

const HAIR_BACK: Record<string, ReactNode> = {
  mentor: <path d="M71 62C68 32 86 24 100 24s33 8 30 38l4 40c-9 7-18 0-20-10H86c-2 10-11 17-20 10z" fill="#1c1917" {...ink} />,
};
const HAIR_FRONT: Record<string, ReactNode> = {
  mentor: (
    <>
      <path d="M73 60c2-22 16-30 30-29 14 1 25 11 24 28-12-10-32-14-54 1z" fill="#1c1917" />
      <g fill="none" stroke="#0f172a" strokeWidth="2"><circle cx="90" cy="67" r="7" /><circle cx="110" cy="67" r="7" /><path d="M97 67h6" /></g>
    </>
  ),
  educator: <path d="M73 62c-2-22 12-32 27-32s29 9 27 32c-5-12-14-18-27-18s-22 6-27 18z" fill="#24170f" {...ink} strokeWidth={2} />,
  explorer: (
    <>
      <g fill="#7c4a24" {...ink} strokeWidth={2}>
        <circle cx="80" cy="44" r="9" /><circle cx="92" cy="36" r="10" /><circle cx="107" cy="35" r="10" /><circle cx="120" cy="43" r="9" />
      </g>
      <path d="M71 70c0-46 58-46 58 0" stroke="#0f172a" strokeWidth="5" fill="none" />
      <rect x="65" y="60" width="11" height="20" rx="4" fill="#0f172a" />
      <rect x="124" y="60" width="11" height="20" rx="4" fill="#0f172a" />
    </>
  ),
};

function PersonHead({ role, look }: { role: string; look: Look }) {
  return (
    <>
      {HAIR_BACK[role]}
      <rect x="92" y="94" width="16" height="24" rx="6" fill={look.skin} {...ink} strokeWidth={2.5} />
      <ellipse cx="73" cy="70" rx="5" ry="7" fill={look.skin} {...ink} strokeWidth={2} />
      <ellipse cx="127" cy="70" rx="5" ry="7" fill={look.skin} {...ink} strokeWidth={2} />
      <ellipse cx="100" cy="66" rx="27" ry="31" fill={look.skin} {...ink} />
      <g className="eyes" fill="#1f2937"><circle cx="90" cy="67" r="3" /><circle cx="110" cy="67" r="3" /></g>
      <path d="M84 58q6-4 12 0M104 58q6-4 12 0" stroke={look.hair} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <rect className="mouth" x="93" y="81" width="14" height="4" rx="2" fill="#8a3b24" />
      {HAIR_FRONT[role]}
    </>
  );
}

function Outfit({ role }: { role: string }) {
  if (role === 'robot') {
    return (
      <>
        <circle className="core" cx="100" cy="150" r="11" fill="#22d3ee" {...ink} strokeWidth={2.5} />
        <path d="M80 182h40M86 192h28" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
      </>
    );
  }
  if (role === 'educator') {
    return (
      <>
        <path d="M88 117l12 22 12-22z" fill="#f8fafc" {...ink} strokeWidth={2} />
        <path d="M100 124l-4 6 4 22 4-22z" fill="#b91c1c" />
      </>
    );
  }
  if (role === 'explorer') return <path d="M100 120v86" stroke="#bbf7d0" strokeWidth="2.5" />;
  return <path d="M92 120l-2 22M108 120l2 22" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />;
}

export function Teacher({ role, pose, talking, name }: { role: string; pose: Pose; talking: boolean; name: string }) {
  const kind = role in LOOKS ? role : 'mentor';
  const look = LOOKS[kind];
  const spot = spotOf(pose);
  return (
    <div className={`teacher pose-${pose} at-${spot}${talking ? ' talking' : ''}`} data-pose={pose} data-role={kind}
      role="img" aria-label={`${name} is ${DOING[pose]}`}>
      <svg viewBox="0 0 200 320" overflow="visible" aria-hidden>
        <ellipse className="shadow" cx="100" cy="304" rx="52" ry="8" fill="#0f172a" opacity=".12" />
        <g className="body">
          {/* Remounted when the teacher changes place, so the legs take a few steps. */}
          <g key={spot} className="legs">
            <g className="leg leg-l">
              <rect x="79" y="196" width="18" height="92" rx="8" fill={look.legs} {...ink} />
              <rect x="70" y="282" width="31" height="14" rx="7" fill={look.shoes} {...ink} />
            </g>
            <g className="leg leg-r">
              <rect x="103" y="196" width="18" height="92" rx="8" fill={look.legs} {...ink} />
              <rect x="99" y="282" width="31" height="14" rx="7" fill={look.shoes} {...ink} />
            </g>
          </g>
          <rect x="64" y="114" width="72" height="94" rx={kind === 'robot' ? 26 : 20} fill={look.top} {...ink} />
          <Outfit role={kind} />
          <Arm side="l" look={look} />
          <Arm side="r" look={look} />
          <g className="head">{kind === 'robot' ? <RobotHead /> : <PersonHead role={kind} look={look} />}</g>
        </g>
        <g className="bubble ask-bubble">
          <circle cx="168" cy="14" r="20" fill="#fff" {...ink} />
          <path d="M160 22l-12 14 18-8" fill="#fff" {...ink} />
          <text x="168" y="23" textAnchor="middle" fontSize="26" fontWeight="800" fill="#2563eb">?</text>
        </g>
        <g className="bubble think-bubble" fill="#fff" {...ink}>
          <circle cx="40" cy="40" r="5" />
          <circle cx="28" cy="20" r="8" />
          <ellipse cx="2" cy="-6" rx="22" ry="14" />
        </g>
        <g className="bubble cheer-bubble" fill="#fde047" {...ink} strokeWidth={2}>
          <path d="M22 40l5 10 11 2-8 7 2 11-10-5-10 5 2-11-8-7 11-2z" />
          <path d="M176 30l4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1z" />
        </g>
      </svg>
      <span className="teacher-tag">{name}</span>
    </div>
  );
}
