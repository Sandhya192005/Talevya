import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api/client';
import type { User } from './api/types';
import { ErrorNote, Loading } from './components/ui';
import { useLoad } from './lib/hooks';
import { AuthPage } from './pages/AuthPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { ScanPage } from './pages/ScanPage';
import { TopicPage } from './pages/TopicPage';

const SessionPage = lazy(() => import('./pages/SessionPage').then((m) => ({ default: m.SessionPage })));

export function App() {
  const { data, error, setData } = useLoad<{ user: User | null }>('/auth/me/');
  if (!data) return error ? <main><ErrorNote text={error} /></main> : <Loading />;
  if (!data.user) return <AuthPage onUser={(user) => setData({ user })} />;
  // A full reload clears everything the previous user had on screen.
  const signOut = () => api.post('/auth/logout/').finally(() => window.location.assign('/'));
  return (
    <BrowserRouter>
      <header>
        <Link className="brand" to="/">📖 Talevya</Link>
        <nav>
          <Link to="/scan">Scan</Link>
          <Link to="/history">History</Link>
          <button className="link" onClick={signOut}>Sign out</button>
        </nav>
      </header>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/topics/:id" element={<TopicPage />} />
          <Route path="/sessions/:id" element={<SessionPage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
