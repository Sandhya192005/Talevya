import type { ReactNode } from 'react';

export const ROLES: Record<string, { title: string; about: string }> = {
  mentor: { title: 'Tech Mentor', about: 'A senior engineer who explains with real examples from work.' },
  robot: { title: 'AI Robot', about: 'A precise assistant that breaks ideas into clear steps.' },
  educator: { title: 'Digital Educator', about: 'A teacher who makes the definitions stick.' },
  explorer: { title: 'Tech Explorer', about: 'A curious practitioner who asks the questions you are thinking.' },
};

const BG: Record<string, string> = { mentor: '#dbeafe', robot: '#e0f2fe', educator: '#ede9fe', explorer: '#dcfce7' };

const shoulders = 'M18 124C20 94 38 84 60 84s40 10 42 40z';
const face = (skin: string) => (
  <>
    <rect x="52" y="64" width="16" height="22" rx="7" fill={skin} />
    <ellipse cx="60" cy="50" rx="18" ry="21" fill={skin} />
    <circle cx="53" cy="51" r="2" fill="#1f2937" />
    <circle cx="67" cy="51" r="2" fill="#1f2937" />
    <path d="M49 44.5q4-2.5 8 0M63 44.5q4-2.5 8 0" stroke="#3f2d24" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path className="mouth" d="M54 60q6 4.5 12 0" stroke="#8a3b24" strokeWidth="2" fill="none" strokeLinecap="round" />
  </>
);

const PEOPLE: Record<string, ReactNode> = {
  mentor: (
    <>
      <path d="M40 54c-4-22 8-32 20-32 15 0 25 10 21 32l3 30c-6 4-12-2-13-10H48c-1 8-7 14-13 10z" fill="#1c1917" />
      <path d={shoulders} fill="#1e3a8a" />
      <path d="M50 86l-2 18M70 86l2 18" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" />
      <text x="60" y="114" textAnchor="middle" fontSize="9" fontWeight="700" fill="#e2e8f0" fontFamily="monospace">&lt;/&gt;</text>
      {face('#e8b48e')}
      <path d="M42 46c3-15 13-20 22-18 9 2 15 9 15 18-8-7-20-10-37 0z" fill="#1c1917" />
      <g stroke="#111827" strokeWidth="1.4" fill="none"><circle cx="53" cy="51" r="5.5" /><circle cx="67" cy="51" r="5.5" /><path d="M58.5 51h3" /></g>
    </>
  ),
  educator: (
    <>
      <path d={shoulders} fill="#334155" />
      <path d="M50 84l10 18 10-18z" fill="#f8fafc" />
      <path d="M50 84l10 18-14 22M70 84l-10 18 14 22" stroke="#1e293b" strokeWidth="1.5" fill="none" />
      {face('#c68b62')}
      <path d="M41 46c-1-16 9-22 19-22 12 0 20 7 19 22-5-8-13-11-21-10-7 1-13 4-17 10z" fill="#24170f" />
    </>
  ),
  explorer: (
    <>
      <path d={shoulders} fill="#166534" />
      <path d="M50 84l10 10 10-10" stroke="#bbf7d0" strokeWidth="2" fill="none" />
      {face('#f0c29e')}
      <g fill="#7c4a24">
        <circle cx="46" cy="36" r="7" /><circle cx="54" cy="30" r="8" /><circle cx="64" cy="29" r="8" /><circle cx="73" cy="35" r="7" /><circle cx="42" cy="44" r="5" /><circle cx="78" cy="43" r="5" />
      </g>
      <path d="M39 50c0-30 42-30 42 0" stroke="#0f172a" strokeWidth="3.5" fill="none" />
      <rect x="35" y="46" width="7" height="12" rx="3" fill="#0f172a" />
      <rect x="78" y="46" width="7" height="12" rx="3" fill="#0f172a" />
      <path d="M38 58q2 8 12 8" stroke="#0f172a" strokeWidth="2" fill="none" />
    </>
  ),
  robot: (
    <>
      <path d="M28 124c0-24 13-36 32-36s32 12 32 36z" fill="#f1f5f9" stroke="#cbd5e1" />
      <circle cx="60" cy="106" r="5" fill="#22d3ee" />
      <rect x="53" y="74" width="14" height="14" rx="4" fill="#94a3b8" />
      <path d="M60 26V15" stroke="#94a3b8" strokeWidth="3" />
      <circle cx="60" cy="13" r="4.5" fill="#3b82f6" />
      <circle cx="29" cy="51" r="7" fill="#3b82f6" />
      <circle cx="91" cy="51" r="7" fill="#3b82f6" />
      <rect x="30" y="24" width="60" height="54" rx="25" fill="#f8fafc" stroke="#cbd5e1" />
      <rect x="38" y="35" width="44" height="30" rx="15" fill="#0f172a" />
      <g className="eyes" stroke="#22d3ee" strokeWidth="3.2" fill="none" strokeLinecap="round">
        <path d="M47 52q4-6 8 0M65 52q4-6 8 0" />
      </g>
    </>
  ),
};

export function GuideAvatar({ role, size = 56, talking = false }: { role: string; size?: number; talking?: boolean }) {
  const kind = role in PEOPLE ? role : 'mentor';
  return (
    <svg className={talking ? 'avatar talking' : 'avatar'} viewBox="0 0 120 120" width={size} height={size} aria-hidden>
      <clipPath id={`clip-${kind}`}><circle cx="60" cy="60" r="60" /></clipPath>
      <g clipPath={`url(#clip-${kind})`}>
        <rect width="120" height="120" fill={BG[kind]} />
        {PEOPLE[kind]}
      </g>
    </svg>
  );
}

/** The role a guide plays, from its id in the catalogue or from the AI's video plan. */
export const roleTitle = (role: string) => ROLES[role]?.title ?? 'Guide';
