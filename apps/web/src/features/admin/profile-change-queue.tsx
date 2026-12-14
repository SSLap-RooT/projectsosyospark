'use client';

import { useCallback, useEffect, useState } from 'react';
import { profileChangeQueueSchema } from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { Panel, PanelBody } from '../../components/ui';

const path = '/api/v1/admin/users/profile-changes/';
const copy = {
  tr: {
    title: 'Profil değişikliği talepleri',
    approve: 'Onayla',
    reject: 'Reddet',
    refresh: 'Yenile',
    empty: 'Bekleyen talep yok.',
    error: 'İşlem tamamlanamadı. Listeyi yenile.',
    taken:
      'Kullanıcı adı artık uygun değil. Talebi reddedip yeni bir ad istenmesini sağlayabilirsin.',
    fields: { firstName: 'Ad', lastName: 'Soyad', username: 'Kullanıcı adı' },
  },
  en: {
    title: 'Profile change requests',
    approve: 'Approve',
    reject: 'Reject',
    refresh: 'Refresh',
    empty: 'No pending requests.',
    error: 'Request failed. Refresh the list.',
    taken: 'Username unavailable. Reject this request so the user can choose another.',
    fields: { firstName: 'First name', lastName: 'Last name', username: 'Username' },
  },
  de: {
    title: 'Profiländerungen',
    approve: 'Genehmigen',
    reject: 'Ablehnen',
    refresh: 'Aktualisieren',
    empty: 'Keine offenen Anfragen.',
    error: 'Vorgang fehlgeschlagen. Liste aktualisieren.',
    taken: 'Benutzername nicht verfügbar. Ablehnen, damit ein neuer Name gewählt werden kann.',
    fields: { firstName: 'Vorname', lastName: 'Nachname', username: 'Benutzername' },
  },
};
type Row = ReturnType<typeof profileChangeQueueSchema.parse>['requests'][number];

export function ProfileChangeQueue({
  locale,
  onChanged,
}: {
  locale: Locale;
  onChanged: () => void;
}) {
  const t = copy[locale];
  const [rows, setRows] = useState<Row[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(path + 'pending', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error();
      setRows(profileChangeQueueSchema.parse(await res.json()).requests);
    } catch {
      setRows([]);
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }, [t]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function decide(row: Row, decision: 'approve' | 'reject') {
    if (busy || !window.confirm('@' + row.current.username + ' · ' + t[decision] + '?')) return;
    setBusy(true);
    try {
      const res = await fetch(path + row.id, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      if (res.status === 409) {
        setError(t.taken);
        return;
      }
      if (!res.ok) throw new Error();
      await refresh();
      onChanged();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel>
      <PanelBody>
        <details>
          <summary style={{ cursor: 'pointer', paddingBlock: 12 }}>
            {t.title} · {rows.length === 100 ? '100+' : rows.length}
          </summary>
          <button
            className="ss-button ss-button--secondary"
            disabled={busy}
            onClick={() => void refresh()}
          >
            {t.refresh}
          </button>
          {error ? <p role="alert">{error}</p> : !busy && !rows.length ? <p>{t.empty}</p> : null}
          {rows.map((row) => (
            <section key={row.id} style={{ paddingBlock: 14, overflowWrap: 'anywhere' }}>
              <strong>@{row.current.username}</strong> ·{' '}
              {new Date(row.requestedAt).toLocaleString(locale)}
              {(['firstName', 'lastName', 'username'] as const).map((key) =>
                row.proposed[key] ? (
                  <p key={key}>
                    {t.fields[key]} · <bdi>{row.current[key]}</bdi> →{' '}
                    <strong>
                      <bdi>{row.proposed[key]}</bdi>
                    </strong>
                  </p>
                ) : null,
              )}
              <div className="ss-cluster">
                <button
                  className="ss-button ss-button--primary"
                  disabled={busy}
                  onClick={() => void decide(row, 'approve')}
                >
                  {t.approve}
                </button>
                <button
                  className="ss-button ss-button--secondary"
                  disabled={busy}
                  onClick={() => void decide(row, 'reject')}
                >
                  {t.reject}
                </button>
              </div>
            </section>
          ))}
        </details>
      </PanelBody>
    </Panel>
  );
}
