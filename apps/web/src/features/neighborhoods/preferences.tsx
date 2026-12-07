'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Panel, PanelBody, PanelHead } from '../../components/ui';
import type {
  NeighborhoodPlace,
  NeighborhoodState,
  NeighborhoodPost,
  NeighborhoodRequest,
} from '@sosyospark/contracts';
import type { Locale } from '../locale';
import { authPath, publicUserPath } from '../auth/routes';
import { api, changed, hoodPath, label, tr } from './shared';
import { useNeighborhoodData } from './hook';
import styles from './surface.module.css';

const place = (n: NeighborhoodPlace) => n.name + (n.town ? ' · ' + n.town : '');
export function NeighborhoodSettings({ locale: l }: { locale: Locale }) {
  const {
    value: s,
    error,
    reload,
  } = useNeighborhoodData<NeighborhoodState>('neighborhood/settings');
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(''),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const choices = useNeighborhoodData<NeighborhoodPlace[]>(open ? 'neighborhood/choices' : null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFailed(false);
    try {
      await api('neighborhood/selection', {
        id: Number(f.get('id')),
        ...(s?.current ? { reason: String(f.get('reason')).trim() } : {}),
      });
      setOpen(false);
      changed();
    } catch {
      setFailed(true);
      reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel id="mahalle">
      <PanelHead
        title={tr(l, 'Mahallem', 'My neighborhood', 'Meine Nachbarschaft')}
        description={tr(
          l,
          'Kayıtlı il ve ilçendeki mahalleni buradan seçebilirsin.',
          'Choose a neighborhood in your registered province and district here.',
          'Wähle hier eine Nachbarschaft in deiner eingetragenen Provinz und deinem Bezirk.',
        )}
      />
      <PanelBody className={styles.stream ?? ''}>
        {error && (
          <button onClick={reload}>{tr(l, 'Tekrar dene', 'Retry', 'Erneut versuchen')}</button>
        )}
        {s && (
          <>
            <small>{s.district}</small>
            <strong>
              {s.current
                ? place(s.current)
                : tr(
                    l,
                    'Henüz mahalle seçilmedi',
                    'No neighborhood selected',
                    'Noch nicht ausgewählt',
                  )}
            </strong>
            <p>
              {s.current
                ? tr(
                    l,
                    'Mahalle değişikliği talebin yönetici onayıyla uygulanır.',
                    'Neighborhood changes take effect after administrator approval.',
                    'Änderungen der Nachbarschaft gelten nach Genehmigung durch die Verwaltung.',
                  )
                : tr(
                    l,
                    'İlk mahalle seçimin kaydettiğinde hemen geçerli olur.',
                    'Your first neighborhood selection takes effect as soon as you save it.',
                    'Deine erste Nachbarschaftsauswahl gilt sofort nach dem Speichern.',
                  )}
            </p>
            {s.pending ? (
              <p role="status">
                {tr(l, 'Onay bekleniyor', 'Pending approval', 'Genehmigung ausstehend')} ·{' '}
                {s.pending}
              </p>
            ) : (
              <>
                {s.lastDecision && (
                  <small>
                    {s.lastDecision === 'cancelled'
                      ? tr(
                          l,
                          'Konum değiştiği için önceki talep kapatıldı.',
                          'Previous request closed after location change.',
                          'Antrag nach Standortwechsel geschlossen.',
                        )
                      : s.lastDecision === 'approved'
                        ? tr(
                            l,
                            'Son talep onaylandı',
                            'Last request approved',
                            'Letzter Antrag genehmigt',
                          )
                        : tr(
                            l,
                            'Son talep reddedildi',
                            'Last request declined',
                            'Letzter Antrag abgelehnt',
                          )}
                  </small>
                )}
                {!open && (
                  <button
                    className={
                      'ss-button ' + (s.current ? 'ss-button--secondary' : 'ss-button--primary')
                    }
                    onClick={() => {
                      setSearch('');
                      setOpen(true);
                    }}
                  >
                    {s.current
                      ? tr(
                          l,
                          'Mahalle değişikliği iste',
                          'Request neighborhood change',
                          'Änderung beantragen',
                        )
                      : tr(
                          l,
                          'Mahallemi Belirle',
                          'Select my neighborhood',
                          'Nachbarschaft wählen',
                        )}
                  </button>
                )}
              </>
            )}
            {open && !s.pending && (
              <form className={styles.form} onSubmit={submit}>
                <label>
                  {tr(l, 'Mahalle ara', 'Search neighborhoods', 'Nachbarschaft suchen')}
                  <input
                    className="ss-control"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <label>
                  {tr(l, 'Mahalle', 'Neighborhood', 'Nachbarschaft')}
                  <select name="id" className="ss-control" required defaultValue="">
                    <option value="">—</option>
                    {choices.value
                      ?.filter(
                        (n) =>
                          n.id !== s.current?.id &&
                          place(n).toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr')),
                      )
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {place(n)}
                        </option>
                      ))}
                  </select>
                </label>
                {choices.error && (
                  <button type="button" onClick={choices.reload}>
                    {tr(l, 'Listeyi tekrar yükle', 'Retry list', 'Liste neu laden')}
                  </button>
                )}
                {s.current && (
                  <label>
                    {tr(l, 'Değişiklik gerekçesi', 'Reason for change', 'Grund')}
                    <textarea
                      className="ss-control"
                      name="reason"
                      minLength={3}
                      maxLength={250}
                      required
                    />
                  </label>
                )}
                <div className={styles.actions}>
                  <button disabled={busy} className="ss-button ss-button--primary">
                    {s.current
                      ? tr(l, 'Onaya gönder', 'Submit request', 'Antrag senden')
                      : tr(l, 'Kaydet', 'Save', 'Speichern')}
                  </button>
                  <button
                    type="button"
                    className="ss-button ss-button--ghost"
                    onClick={() => setOpen(false)}
                  >
                    {tr(l, 'Vazgeç', 'Cancel', 'Abbrechen')}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
        {failed && (
          <p role="alert">
            {tr(
              l,
              'Seçim kaydedilemedi. Konumunu ve bekleyen talebini kontrol et.',
              'Could not save. Check your location and pending request.',
              'Auswahl fehlgeschlagen. Bitte Standort und Antrag prüfen.',
            )}
          </p>
        )}
      </PanelBody>
    </Panel>
  );
}
export function NeighborhoodCard({ locale: l }: { locale: Locale }) {
  const state = useNeighborhoodData<NeighborhoodState>('neighborhood/settings'),
    posts = useNeighborhoodData<NeighborhoodPost[]>(
      state.value?.eligible ? 'neighborhood/posts?limit=3' : null,
    );
  const s = state.value;
  if (!s) return null;
  return (
    <section className="rail-card">
      <div className="rail-card__head">
        <h2>{tr(l, 'Mahallem', 'My neighborhood', 'Meine Nachbarschaft')}</h2>
        <small>{s.current && place(s.current)}</small>
      </div>
      <div className={styles.body}>
        {s.eligible &&
          posts.value?.map((p) => (
            <Link className={styles.preview} key={p.id} href={hoodPath(l) + '#n-' + p.id}>
              <small>{label(l, p.category)}</small>
              {p.title}
            </Link>
          ))}
        {s.eligible && posts.value?.length === 0 && (
          <small>
            {tr(
              l,
              'Mahallende henüz paylaşım yok.',
              'No neighborhood posts yet.',
              'Noch keine Beiträge.',
            )}
          </small>
        )}
        <Link
          className="ss-button ss-button--primary ss-button--sm"
          href={s.eligible ? hoodPath(l) : authPath(l, 'locationSettings') + '#mahalle'}
        >
          {s.eligible
            ? tr(l, 'Mahallemi Gör', 'View my neighborhood', 'Nachbarschaft öffnen')
            : tr(l, 'Mahallemi Belirle', 'Select my neighborhood', 'Nachbarschaft wählen')}
        </Link>
      </div>
    </section>
  );
}
export function NeighborhoodQueue({ locale: l }: { locale: Locale }) {
  const q = useNeighborhoodData<NeighborhoodRequest[]>('admin/neighborhood/requests'),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  async function decide(id: string, approve: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      await api('admin/neighborhood/requests/' + id, { approve });
      changed();
    } catch {
      setFailed(true);
      q.reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rail-card">
      <div className="rail-card__head">
        <h2>
          {tr(
            l,
            'Mahalle değişikliği talepleri',
            'Neighborhood change requests',
            'Anträge auf Nachbarschaftswechsel',
          )}
        </h2>
      </div>
      <div className={styles.body}>
        {q.error || failed ? (
          <button onClick={q.reload}>{tr(l, 'Tekrar dene', 'Retry', 'Erneut versuchen')}</button>
        ) : null}
        {q.value?.length === 0 && (
          <p>
            {tr(
              l,
              'Bekleyen mahalle talebi yok.',
              'No pending requests.',
              'Keine offenen Anträge.',
            )}
          </p>
        )}
        {q.value?.map((r) => (
          <article key={r.id}>
            <Link href={publicUserPath(l, r.username)}>@{r.username}</Link>
            <small> · {r.district}</small>
            <h3>
              {r.previous} → {r.requested}
            </h3>
            <p>{r.reason}</p>
            <div className={styles.actions}>
              <button
                disabled={busy}
                onClick={() => void decide(r.id, true)}
                className="ss-button ss-button--primary"
              >
                {tr(l, 'Onayla', 'Approve', 'Genehmigen')}
              </button>
              <button
                disabled={busy}
                onClick={() => void decide(r.id, false)}
                className="ss-button ss-button--secondary"
              >
                {tr(l, 'Reddet', 'Decline', 'Ablehnen')}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
