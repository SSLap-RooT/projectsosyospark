'use client';

import type { CommunityRole } from '@sosyospark/contracts';
import { Dialog } from '@sosyospark/ui';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { formatDateTime } from '../../components/format';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import type { Locale } from '../locale';
import { authPath } from '../auth/routes';
import { fetchAdminAssignments, revokeAdminAssignment } from './governance-api';

const copy = {
  tr: {
    title: 'Atanmış yöneticiler',
    lead: 'Yalnız başvuruları değil, yürürlükteki atamaları ve kaldırılmış yetkileri de inceleyin.',
    search: 'Kişi, grup veya bölge ara',
    include: 'Kaldırılan yetkileri de göster',
    filter: 'Ara',
    empty: 'Bu filtrelerle atama bulunamadı.',
    error: 'Atamalar yüklenemedi veya işlem tamamlanamadı.',
    active: 'Yetki aktif',
    revoked: 'Yetki kaldırılmış',
    revoke: 'Yetkiyi kaldır',
    reason: 'Yetki kaldırma gerekçesi',
    confirm: 'Onayla ve yetkiyi kaldır',
    cancel: 'Vazgeç',
    saved: 'Yetki kaldırıldı. Hesap ve grup sahipliği korunuyor.',
    warning:
      'Bu işlem seçilen yönetim yetkisini kaldırır; hesabı silmez. Grup sahipliği ve bağımsız yönetici atamaları korunur.',
    legacy:
      'Bu eski atamanın grup içi rol kökeni kaydedilmemiş. Platform temsilciliğini kaldırırken aşağıdaki seçenekle grup içi yönetimi de kaldırabilirsiniz.',
    groupRole: 'Grup içi yönetici yetkisini de kaldır (sahiplik korunur)',
    more: 'Daha fazla yükle',
    group_representative: 'Grup temsilcisi',
    province_representative: 'İl yöneticisi',
    district_representative: 'İlçe yöneticisi',
  },
  en: {
    title: 'Assigned managers',
    lead: 'Review active assignments and revoked permissions, not just applications.',
    search: 'Search person, group or region',
    include: 'Include revoked assignments',
    filter: 'Search',
    empty: 'No matching assignments.',
    error: 'Assignments could not be loaded or the operation failed.',
    active: 'Active permission',
    revoked: 'Revoked permission',
    revoke: 'Revoke permission',
    reason: 'Reason for revocation',
    confirm: 'Confirm and revoke',
    cancel: 'Cancel',
    saved: 'Permission revoked. The account and group ownership are preserved.',
    warning:
      'This removes the selected management permission, not the account. Group ownership and independently assigned administrator roles are preserved.',
    legacy:
      'The origin of this older group role was not recorded. You can explicitly remove group management as well.',
    groupRole: 'Also remove group management (ownership is preserved)',
    more: 'Load more',
    group_representative: 'Group representative',
    province_representative: 'Province manager',
    district_representative: 'District manager',
  },
  de: {
    title: 'Ernannte Verwalter',
    lead: 'Aktive und entzogene Befugnisse zusätzlich zu Bewerbungen prüfen.',
    search: 'Person, Gruppe oder Region suchen',
    include: 'Entzogene Befugnisse einschließen',
    filter: 'Suchen',
    empty: 'Keine passenden Ernennungen.',
    error: 'Ernennungen konnten nicht geladen oder geändert werden.',
    active: 'Befugnis aktiv',
    revoked: 'Befugnis entzogen',
    revoke: 'Befugnis entziehen',
    reason: 'Begründung',
    confirm: 'Bestätigen und entziehen',
    cancel: 'Abbrechen',
    saved: 'Befugnis entzogen. Konto und Gruppeneigentum bleiben erhalten.',
    warning:
      'Nur die gewählte Verwaltungsbefugnis wird entfernt. Konto, Gruppeneigentum und unabhängig vergebene Administratorrollen bleiben erhalten.',
    legacy:
      'Die Herkunft dieser älteren Gruppenrolle wurde nicht erfasst. Die Gruppenverwaltung kann ausdrücklich mit entfernt werden.',
    groupRole: 'Auch Gruppenverwaltung entfernen (Eigentum bleibt erhalten)',
    more: 'Mehr laden',
    group_representative: 'Gruppenvertretung',
    province_representative: 'Provinzverwalter',
    district_representative: 'Bezirksverwalter',
  },
};

type Assignment = Awaited<ReturnType<typeof fetchAdminAssignments>>['assignments'][number];

export function AdminAssignmentsPage({ locale, role }: { locale: Locale; role?: CommunityRole }) {
  const text = copy[locale];
  const [items, setItems] = useState<Assignment[] | null>(null);
  const [query, setQuery] = useState({ q: '', includeRevoked: false });
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<Assignment | null>(null);
  const generation = useRef(0);
  const load = useCallback(
    async (cursor?: string) => {
      const current = ++generation.current;
      setBusy(true);
      setError(false);
      try {
        const result = await fetchAdminAssignments({
          ...query,
          ...(role ? { role } : {}),
          ...(cursor ? { cursor } : {}),
        });
        if (current !== generation.current) return;
        setItems((previous) =>
          cursor && previous ? [...previous, ...result.assignments] : result.assignments,
        );
        setNextCursor(result.nextCursor ?? null);
      } catch {
        if (current === generation.current) setError(true);
      } finally {
        if (current === generation.current) setBusy(false);
      }
    },
    [query, role],
  );
  useEffect(() => {
    setItems(null);
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);
  async function revoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(false);
    setNotice(false);
    try {
      await revokeAdminAssignment(selected.publicId, {
        reason: String(form.get('reason') ?? ''),
        source: selected.source ?? 'community',
        removeGroupManagement: Boolean(form.get('removeGroupManagement')),
      });
      setSelected(null);
      setNotice(true);
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ss-stack">
      <Panel>
        <PanelHead title={text.title} description={text.lead} />
        <PanelBody>
          <form
            className="ss-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              setQuery({
                q: String(form.get('q') ?? ''),
                includeRevoked: Boolean(form.get('includeRevoked')),
              });
            }}
          >
            <label className="ss-label">
              {text.search}
              <input name="q" type="search" maxLength={120} />
            </label>
            <label className="ss-check">
              <input type="checkbox" name="includeRevoked" />
              {text.include}
            </label>
            <button className="ss-button ss-button--primary" disabled={busy}>
              {text.filter}
            </button>
          </form>
        </PanelBody>
      </Panel>
      {notice ? <InlineAlert tone="success">{text.saved}</InlineAlert> : null}
      {error ? (
        <ErrorBlock
          title={text.error}
          actions={
            <button className="ss-button" onClick={() => void load()}>
              {text.filter}
            </button>
          }
        />
      ) : null}
      {items === null && busy ? (
        <RowSkeleton />
      ) : items?.length === 0 ? (
        <EmptyBlock title={text.empty} />
      ) : null}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !busy) setSelected(null);
        }}
        title={`${text.revoke}: ${selected?.user?.displayName ?? ''}`}
        closeLabel={text.cancel}
      >
        {selected ? (
          <>
            {error ? <InlineAlert tone="danger">{text.error}</InlineAlert> : null}
            <p>{text.warning}</p>
            <form className="ss-form" onSubmit={(event) => void revoke(event)}>
              <label className="ss-label">
                {text.reason}
                <textarea name="reason" required minLength={3} maxLength={1000} />
              </label>
              {selected.role === 'group_representative' && selected.groupRoleManaged === null ? (
                <>
                  <InlineAlert>{text.legacy}</InlineAlert>
                  <label className="ss-check">
                    <input type="checkbox" name="removeGroupManagement" />
                    {text.groupRole}
                  </label>
                </>
              ) : null}
              <div className="ss-form__actions">
                <button className="ss-button ss-button--primary" disabled={busy}>
                  {text.confirm}
                </button>
                <button
                  type="button"
                  className="ss-button ss-button--secondary"
                  disabled={busy}
                  onClick={() => setSelected(null)}
                >
                  {text.cancel}
                </button>
              </div>
            </form>
          </>
        ) : null}
      </Dialog>
      {items?.map((item) => (
        <Panel key={`${item.source}:${item.publicId}`}>
          <PanelHead
            title={item.user?.displayName || item.user?.username || item.publicId}
            description={[
              item.user?.username ? `@${item.user.username}` : '',
              text[item.role],
              item.group?.name,
              item.province?.name,
              item.district?.name,
            ]
              .filter(Boolean)
              .join(' · ')}
          />
          <PanelBody>
            <p>{formatDateTime(item.createdAt, locale)}</p>
            <div className="ss-toolbar">
              <StatusTag tone={item.active ? 'success' : 'neutral'}>
                {item.active ? text.active : text.revoked}
              </StatusTag>
              {item.active ? (
                <button
                  className="ss-button ss-button--secondary"
                  disabled={busy}
                  onClick={() => {
                    setSelected(item);
                    setNotice(false);
                  }}
                >
                  {text.revoke}
                </button>
              ) : null}
            </div>
            {item.role !== 'group_representative' && item.user ? (
              <a
                className="ss-button ss-button--ghost"
                href={`${authPath(locale, 'adminActivity')}?actorUserId=${encodeURIComponent(item.user.userId)}`}
              >
                {locale === 'tr'
                  ? 'Yönetici işlem geçmişi'
                  : locale === 'en'
                    ? 'Manager activity history'
                    : 'Verwalteraktivitäten'}
              </a>
            ) : null}
          </PanelBody>
        </Panel>
      ))}
      {nextCursor ? (
        <button
          className="ss-button ss-button--secondary"
          disabled={busy}
          onClick={() => void load(nextCursor)}
        >
          {text.more}
        </button>
      ) : null}
    </div>
  );
}
