import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api/client';
import type { User } from './api/types';
import { Shell } from './components/Shell';
import { ErrorNote, Loading } from './components/ui';
import { useLoad } from './lib/hooks';
import { AuthPage } from './pages/AuthPage';
import { HistoryPage } from './pages/HistoryPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExplorePage } from './pages/ExplorePage';
import { ProfilePage } from './pages/ProfilePage';
import { ProgressPage } from './pages/ProgressPage';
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
      <Shell user={data.user} onSignOut={signOut}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/profile" element={<ProfilePage onUser={(u) => setData({ user: { ...data.user!, ...u } })} />} />
          <Route path="/topics/:id" element={<TopicPage />} />
          <Route path="/sessions/:id" element={<SessionPage />} />
          <Route path="/scan" element={<ScanPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      </Shell>
    </BrowserRouter>
  );
}
