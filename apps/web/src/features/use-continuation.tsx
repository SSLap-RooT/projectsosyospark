'use client';
import { useEffect, useState, useRef } from 'react';
import type { Locale } from './locale';
export function useContinuation(locale: Locale) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  function start(next?: string) {
    const id = ++sequence.current;
    if (!next) setCursor(null);
    setBusy(true);
    setFailed(false);
    return {
      active: () => id === sequence.current,
      done: (value?: string | null) => {
        if (id === sequence.current) {
          setCursor(value ?? null);
          setBusy(false);
        }
      },
      fail: () => {
        if (id === sequence.current) {
          setFailed(true);
          setBusy(false);
        }
      },
    };
  }
  function more(load: (value: string) => Promise<void>) {
    if (!cursor) return null;
    return (
      <button
        type="button"
        className="ss-button ss-button--secondary"
        disabled={busy}
        onClick={() => void load(cursor)}
      >
        {busy
          ? '…'
          : failed
            ? locale === 'tr'
              ? 'Yüklenemedi, tekrar dene'
              : locale === 'de'
                ? 'Erneut versuchen'
                : 'Retry'
            : locale === 'tr'
              ? 'Daha fazla göster'
              : locale === 'de'
                ? 'Mehr anzeigen'
                : 'Show more'}
      </button>
    );
  }
  return { start, more };
}
