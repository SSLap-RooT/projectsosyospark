'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@sosyospark/ui';
import { postLikesResponseSchema } from '@sosyospark/contracts';
import { UserAvatar } from '../../components/ui';
import { publicUserPath } from '../auth/routes';
import type { Locale } from '../locale';

export function PostLikesDialog({
  id,
  locale,
  onClose,
}: {
  id: string;
  locale: Locale;
  onClose: () => void;
}) {
  const [users, setUsers] = useState<
      { username: string; displayName: string; avatarUrl: string | null }[]
    >([]),
    [cursor, setCursor] = useState<string | null>(null),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    void load(undefined, controller.signal);
    return () => controller.abort();
    // The dialog is keyed by post id and is removed on close.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  async function load(next?: string, signal?: AbortSignal) {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch(
        `/api/v1/posts/${encodeURIComponent(id)}/likes?limit=30${next ? `&cursor=${encodeURIComponent(next)}` : ''}`,
        { credentials: 'include', cache: 'no-store', ...(signal ? { signal } : {}) },
      );
      if (!response.ok) {
        if ([401, 403, 404, 410].includes(response.status)) {
          setUsers([]);
          setCursor(null);
        }
        throw new Error('unavailable');
      }
      const data = postLikesResponseSchema.parse(await response.json());
      if (signal?.aborted) return;
      setUsers((old) =>
        next
          ? [...new Map([...old, ...data.users].map((user) => [user.username, user])).values()]
          : data.users,
      );
      setCursor(data.nextCursor);
    } catch {
      if (!signal?.aborted) setError(true);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        locale === 'tr'
          ? 'Beğenenler'
          : locale === 'en'
            ? 'People who liked this'
            : 'Gefällt diesen Personen'
      }
      closeLabel={locale === 'tr' ? 'Kapat' : 'Close'}
    >
      <div className="ss-stack">
        {users.map((user) => (
          <Link key={user.username} className="ss-row" href={publicUserPath(locale, user.username)}>
            <UserAvatar name={user.displayName} src={user.avatarUrl} size="md" />
            <span>{user.displayName}</span>
          </Link>
        ))}
        {busy ? <p role="status">{locale === 'tr' ? 'Yükleniyor' : 'Loading'}</p> : null}
        {error ? (
          <button
            type="button"
            className="ss-button"
            onClick={() => void load(cursor ?? undefined)}
          >
            {locale === 'tr' ? 'Tekrar dene' : 'Retry'}
          </button>
        ) : null}
        {cursor && !error ? (
          <button
            type="button"
            className="ss-button"
            disabled={busy}
            onClick={() => void load(cursor)}
          >
            {locale === 'tr' ? 'Daha fazla' : 'Load more'}
          </button>
        ) : null}
        {!busy && !error && !users.length ? (
          <p>{locale === 'tr' ? 'Henüz beğenen yok.' : 'No likes yet.'}</p>
        ) : null}
      </div>
    </Dialog>
  );
}
