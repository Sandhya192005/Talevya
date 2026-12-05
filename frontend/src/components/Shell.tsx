import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import type { Topic, User } from '../api/types';
import { Teacher } from '../features/video/Teacher';
import { useAction, useLoad } from '../lib/hooks';
import { searchTopics } from '../lib/topicSearch';

/** The Talevya mark from the design: an open book with coloured pages fanning up into a crystal spark. */
export function Logo({ size = 120 }: { size?: number }) {
  const g = (id: string, a: string, b: string, horizontal = false) => (
    <linearGradient id={`tl-${id}`} x1={horizontal ? 0 : 0} y1={horizontal ? 0 : 1} x2={horizontal ? 1 : 0} y2="0">
      <stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} />
    </linearGradient>
  );
  const petal = (len: number) => `M0 0C-7-14-6-${len - 14} 0-${len} 6-${len - 14} 7-14 0 0z`;
  return (
    <svg className="logo-mark" viewBox="0 0 120 92" width={size} height={(size * 92) / 120} aria-hidden>
      <defs>
        <linearGradient id="tl-crystal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#67e8f9" /><stop offset=".55" stopColor="#38bdf8" /><stop offset="1" stopColor="#2563eb" />
        </linearGradient>
        {g('blue', '#e0f2fe', '#38bdf8')}{g('cyan', '#ecfeff', '#22d3ee')}{g('violet', '#f5f3ff', '#8b5cf6')}{g('lilac', '#fdf4ff', '#c084fc')}
        {g('warm', '#f97316', '#fde68a', true)}
        <linearGradient id="tl-mint" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor="#5eead4" /><stop offset="1" stopColor="#fef9c3" /></linearGradient>
      </defs>
      <g transform="translate(60 66)">
        <path d={petal(36)} fill="url(#tl-cyan)" transform="rotate(-64) scale(.85)" />
        <path d={petal(42)} fill="url(#tl-blue)" transform="rotate(-42)" />
        <path d={petal(46)} fill="url(#tl-cyan)" transform="rotate(-20)" />
        <path d={petal(46)} fill="url(#tl-lilac)" transform="rotate(20)" />
        <path d={petal(42)} fill="url(#tl-violet)" transform="rotate(42)" />
        <path d={petal(36)} fill="url(#tl-lilac)" transform="rotate(64) scale(.85)" />
      </g>
      <path d="M60 4l7 20-7 26-7-26z" fill="url(#tl-crystal)" />
      <path d="M60 4l7 20h-14z" fill="#fff" opacity=".35" />
      <circle cx="40" cy="20" r="2.6" fill="#fb923c" /><circle cx="82" cy="17" r="2.6" fill="#f472b6" />
      <circle cx="29" cy="44" r="2" fill="#fb923c" /><circle cx="92" cy="40" r="1.8" fill="#c084fc" />
      <path d="M10 66c16-8 34-9 50 0v8c-16-8-34-8-50-1z" fill="url(#tl-warm)" />
      <path d="M110 66c-16-8-34-9-50 0v8c16-8 34-8 50-1z" fill="url(#tl-mint)" />
      <path d="M14 64c14-7 31-7 46 1M106 64c-14-7-31-7-46 1" stroke="#fff" strokeWidth="1.4" fill="none" opacity=".8" />
      <path d="M6 72c18-8 38-8 54 3 16-11 36-11 54-3v6c-18-7-38-6-54 4-16-10-36-11-54-4z" fill="#3730a3" />
      <path d="M56 77c2 3 6 3 8 0" stroke="#312e81" strokeWidth="2" fill="none" />
    </svg>
  );
}

const ICONS: Record<string, string> = {
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  sparkles: 'M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z',
  book: 'M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14',
  chart: 'M5 20V11M10 20V5M15 20v-7M20 20v-4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
};
export function NavIcon({ name, size = 22 }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[name]} /></svg>
  );
}

const NAV = [
  { to: '/', icon: 'home', label: 'Home' },
  { to: '/explore', icon: 'compass', label: 'Explore Topics' },
  { to: '/scan', icon: 'scan', label: 'Scan & Learn' },
  { to: '/history', icon: 'book', label: 'My Lessons' },
  { to: '/progress', icon: 'chart', label: 'My Progress' },
  { to: '/profile', icon: 'user', label: 'My Profile' },
];

/** Finds a topic as you type; Enter opens it, or starts a new topic with that name. */
export function Search({ big = false, placeholder = 'Search any topic… (e.g. Docker, Python, AI)', children }: {
  big?: boolean; placeholder?: string; children?: ReactNode;
}) {
  const { data } = useLoad<Topic[]>('/topics/?all=1');
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const action = useAction();
  const go = useNavigate();
  const mac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform);
  const q = text.trim().toLowerCase();
  const matches = useMemo(() => (q ? searchTopics(data ?? [], q) : []), [data, q]);
  const areaOf = useMemo(() => new Map((data ?? []).map((t) => [t.id, t.title])), [data]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const pick = (t: Topic) => { setText(''); setOpen(false); go(`/topics/${t.id}`); };
  const create = () => {
    setOpen(false);
    action.run(async () => {
      const t = await api.post<Topic>('/topics/', { title: text.trim() });
      setText('');
      go(`/topics/${t.id}`);
    });
  };
  const submit = () => {
    const best = matches[0];
    if (best) pick(best);
    else create();
  };
  return (
    <form className={big ? 'search big' : 'search'} role="search" onSubmit={(e) => { e.preventDefault(); if (q) submit(); }}>
      <NavIcon name="search" size={20} />
      <input ref={input} aria-label="Search any topic" placeholder={placeholder} maxLength={120}
        value={text} onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} disabled={action.busy} />
      {children ?? <kbd>{mac ? '⌘' : 'Ctrl'} K</kbd>}
      {open && q && (
        <ul className="search-list" role="listbox" aria-label="Matching topics">
          {matches.map((t) => (
            <li key={t.id}><button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(t)}>
              <span aria-hidden>{t.emoji}</span> {t.title}
              {t.parent !== null && areaOf.get(t.parent) && <span className="search-area"> · {areaOf.get(t.parent)}</span>}
            </button></li>
          ))}
          <li><button type="button" className="new" onMouseDown={(e) => e.preventDefault()} onClick={create}>Learn “{text.trim()}” as a new topic</button></li>
        </ul>
      )}
      {action.error && <span className="search-error" role="alert">{action.error}</span>}
    </form>
  );
}

function UserMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const name = user.name || user.email;
  return (
    <div className="user-menu">
      <button className="user-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="user-initial" style={user.color ? { background: user.color } : undefined} aria-hidden>{name.charAt(0).toUpperCase()}</span>
        <span className="user-name"><span className="hello">Hello, </span>{name.split(' ')[0]}</span>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {open && (
        <div className="user-pop">
          <span className="muted small">{user.email}</span>
          <Link className="button ghost" to="/profile" onClick={() => setOpen(false)}>My profile</Link>
          <button className="ghost" onClick={onSignOut}>Sign out</button>
        </div>
      )}
    </div>
  );
}

export function Shell({ user, onSignOut, children }: { user: User; onSignOut: () => void; children: ReactNode }) {
  // The home page has its own large search in the hero.
  const home = useLocation().pathname === '/';
  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="logo" to="/">
          <Logo />
          <span className="logo-name">Talevya</span>
          <span className="logo-tag">Imagine. Discover. Understand.</span>
        </Link>
        <nav aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className="side-link">
              <NavIcon name={n.icon} /> <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <Link className="side-buddy" to="/progress" aria-label="Keep learning: see my progress">
          <span className="buddy-bubble">Keep learning!</span>
          <span className="buddy-figure" aria-hidden><Teacher role="robot" pose="explain" talking={false} name="Nova" /></span>
        </Link>
      </aside>
      <div className="shell-main">
        <div className="topbar">
          {home ? <span /> : <Search />}
          <UserMenu user={user} onSignOut={onSignOut} />
        </div>
        {children}
      </div>
    </div>
  );
}
