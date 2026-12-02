import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

const text = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** Loads data for a page. */
export function useLoad<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path });
  useEffect(() => {
    let live = true;
    api.get<T>(path).then(
      (data) => live && setState({ path, data }),
      (e) => live && setState({ path, error: text(e) }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  const setData = useCallback((data: T) => setState({ path, data }), [path]);
  const current = state.path === path ? state : { path };
  return { data: current.data, error: current.error, setData };
}

/** Runs an action with busy and error states. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(text(e));
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}
