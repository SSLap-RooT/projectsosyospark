'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from './shared';
export function useNeighborhoodData<T>(path: string | null) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ path: string; value: T | null; error: boolean } | null>(
    null,
  );
  const reload = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    if (path)
      void api<T>(path)
        .then((value) => {
          if (live) setResult({ path, value, error: false });
        })
        .catch(() => {
          if (live) setResult({ path, value: null, error: true });
        });
    return () => {
      live = false;
    };
  }, [path, version]);
  useEffect(() => {
    window.addEventListener('neighborhood-updated', reload);
    return () => window.removeEventListener('neighborhood-updated', reload);
  }, [reload]);
  return {
    value: result?.path === path ? result?.value : null,
    error: result?.path === path && result.error,
    reload,
  };
}
