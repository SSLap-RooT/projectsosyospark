'use client';
import { AdminAssignmentsPage } from './admin-assignments-page';

import type { CommunityApplication, CommunityRole } from '@sosyospark/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { formatDateTime } from '../../components/format';
import {
  EmptyBlock,
  ErrorBlock,
  InlineAlert,
  PageContainer,
  PageHeader,
  Panel,
  PanelBody,
  PanelHead,
  RetryButton,
  RowSkeleton,
  StatusTag,
  UserAvatar,
} from '../../components/ui';
import { listDistricts, listProvinces } from '../auth/api';
import { publicUserPath } from '../auth/routes';
import { fetchMyGroups } from '../groups/groups-api';
import { type Locale, getMessages } from '../locale';
import {
  COMMUNITY_ROLES,
  createCommunityApplication,
  decideCommunityApplication,
  fetchAdminCommunityApplications,
  fetchMyCommunityApplications,
} from './governance-api';

const copy = {
  tr: {
    title: 'Yönetici Başvuruları',
    lead: 'Grup sözcüsü, il veya ilçe yöneticisi olmak için başvur. İl ve ilçe yönetim yetkileri yalnız süper admin onayıyla, başvurduğun bölge için atanır.',
    apply: 'Başvuru oluştur',
    mine: 'Başvurularım',
    role: 'Rol',
    group: 'Grup',
    province: 'İl',
    district: 'İlçe',
    statement: 'Gerekçe',
    experience: 'Deneyim (isteğe bağlı)',
    submit: 'Başvur',
    submitting: 'Gönderiliyor',
    empty: 'Henüz başvurun yok.',
    emptyAdmin: 'Bekleyen yönetici başvurusu yok.',
    pending: 'Bekliyor',
    approved: 'Onaylandı',
    rejected: 'Reddedildi',
    withdrawn: 'Geri çekildi',
    approve: 'Onayla',
    reject: 'Reddet',
    rejectReason: 'Red gerekçesi',
    applicationsListed: 'başvuru listelendi',
    unknownStatus: 'Bilinmeyen durum',
    error: 'Başvuru tamamlanamadı.',
    loadError: 'Başvurular yüklenemedi.',
    submitted: 'Başvurun alındı ve incelemeye iletildi.',
    noGroup: 'Önce bir gruba katılmalısın.',
    roles: {
      group_representative: 'Grup Sözcüsü',
      province_representative: 'İl Yöneticisi',
      district_representative: 'İlçe Yöneticisi',
    } as Record<CommunityRole, string>,
  },
  en: {
    title: 'Manager applications',
    lead: 'Apply to become a group spokesperson or a province/district manager. Regional management access requires super admin approval and is limited to the requested region.',
    apply: 'New application',
    mine: 'My applications',
    role: 'Role',
    group: 'Group',
    province: 'Province',
    district: 'District',
    statement: 'Statement',
    experience: 'Experience (optional)',
    submit: 'Apply',
    submitting: 'Submitting',
    empty: 'You have no applications yet.',
    emptyAdmin: 'No pending manager applications.',
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Rejected',
    withdrawn: 'Withdrawn',
    approve: 'Approve',
    reject: 'Reject',
    rejectReason: 'Rejection reason',
    applicationsListed: 'applications listed',
    unknownStatus: 'Unknown status',
    error: 'The application could not be completed.',
    loadError: 'Applications could not be loaded.',
    submitted: 'Your application was received and submitted for review.',
    noGroup: 'Join a group first.',
    roles: {
      group_representative: 'Group spokesperson',
      province_representative: 'Province representative',
      district_representative: 'District representative',
    } as Record<CommunityRole, string>,
  },
  de: {
    title: 'Verwalterbewerbungen',
    lead: 'Bewirb dich als Gruppensprecher oder Provinz-/Bezirksverwalter. Regionale Verwaltungsrechte erfordern die Freigabe durch einen Super-Admin und gelten nur für die beantragte Region.',
    apply: 'Neue Bewerbung',
    mine: 'Meine Bewerbungen',
    role: 'Rolle',
    group: 'Gruppe',
    province: 'Provinz',
    district: 'Bezirk',
    statement: 'Begründung',
    experience: 'Erfahrung (optional)',
    submit: 'Bewerben',
    submitting: 'Wird gesendet',
    empty: 'Du hast noch keine Bewerbungen.',
    emptyAdmin: 'Keine offenen Verwalterbewerbungen.',
    pending: 'Ausstehend',
    approved: 'Genehmigt',
    rejected: 'Abgelehnt',
    withdrawn: 'Zurückgezogen',
    approve: 'Genehmigen',
    reject: 'Ablehnen',
    rejectReason: 'Ablehnungsgrund',
    applicationsListed: 'Bewerbungen gelistet',
    unknownStatus: 'Unbekannter Status',
    error: 'Die Bewerbung konnte nicht abgeschlossen werden.',
    loadError: 'Bewerbungen konnten nicht geladen werden.',
    submitted: 'Deine Bewerbung wurde empfangen und zur Prüfung weitergeleitet.',
    noGroup: 'Tritt zuerst einer Gruppe bei.',
    roles: {
      group_representative: 'Gruppensprecher',
      province_representative: 'Provinzvertreter',
      district_representative: 'Bezirksvertreter',
    } as Record<CommunityRole, string>,
  },
} as const;

function statusLabel(locale: Locale, status: CommunityApplication['status']) {
  const t = copy[locale];
  if (status === 'pending') return t.pending;
  if (status === 'approved') return t.approved;
  if (status === 'rejected') return t.rejected;
  return t.withdrawn;
}

function statusTone(status: CommunityApplication['status']) {
  if (status === 'approved') return 'success' as const;
  if (status === 'rejected') return 'danger' as const;
  if (status === 'pending') return 'warning' as const;
  return 'neutral' as const;
}

function scopeLabel(item: CommunityApplication) {
  return item.group?.name ?? item.district?.name ?? item.province?.name ?? '';
}

export function CommunityApplicationsPage({ locale }: { locale: Locale }) {
  const t = copy[locale];
  const [applications, setApplications] = useState<CommunityApplication[] | null>(null);
  const [groups, setGroups] = useState<{ slug: string; name: string }[]>([]);
  const [provinces, setProvinces] = useState<{ id: string; name: string }[]>([]);
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [role, setRole] = useState<CommunityRole>('group_representative');
  const [provinceId, setProvinceId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setApplications(await fetchMyCommunityApplications());
    } catch {
      setApplications([]);
      setError(t.loadError);
    }
  }

  useEffect(() => {
    void load();
    void fetchMyGroups({ limit: 30 })
      .then((result) =>
        setGroups(result.groups.map((item) => ({ slug: item.slug, name: item.name }))),
      )
      .catch(() => setGroups([]));
    void listProvinces()
      .then((result) =>
        setProvinces(result.provinces.map((item) => ({ id: item.id, name: item.name }))),
      )
      .catch(() => setProvinces([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!provinceId) {
      setDistricts([]);
      return;
    }
    void listDistricts(provinceId)
      .then((result) =>
        setDistricts(result.districts.map((item) => ({ id: item.id, name: item.name }))),
      )
      .catch(() => setDistricts([]));
  }, [provinceId]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setSubmitted(false);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const application = await createCommunityApplication({
        role,
        statement: String(form.get('statement') ?? ''),
        experience: String(form.get('experience') ?? '') || null,
        ...(role === 'group_representative'
          ? { groupSlug: String(form.get('groupSlug') ?? '') }
          : {}),
        ...(role === 'province_representative' ? { provinceId } : {}),
        ...(role === 'district_representative'
          ? { provinceId, districtId: String(form.get('districtId') ?? '') }
          : {}),
      });
      formElement.reset();
      setApplications((current) => [application, ...(current ?? [])]);
      setSubmitted(true);
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader title={t.title} lead={t.lead} />
      <Panel>
        <PanelHead title={t.apply} />
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void onSubmit(event)}>
            <label className="ss-label">
              {t.role}
              <select
                className="ss-control"
                value={role}
                onChange={(event) => setRole(event.target.value as CommunityRole)}
              >
                {COMMUNITY_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {t.roles[item]}
                  </option>
                ))}
              </select>
            </label>
            {role === 'group_representative' ? (
              <label className="ss-label">
                {t.group}
                <select
                  className="ss-control"
                  name="groupSlug"
                  required
                  disabled={groups.length === 0}
                >
                  {groups.length === 0 ? <option value="">{t.noGroup}</option> : null}
                  {groups.map((group) => (
                    <option key={group.slug} value={group.slug}>
                      {group.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {role !== 'group_representative' ? (
              <label className="ss-label">
                {t.province}
                <select
                  className="ss-control"
                  value={provinceId}
                  onChange={(event) => setProvinceId(event.target.value)}
                  required
                >
                  <option value="">{t.province}</option>
                  {provinces.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {role === 'district_representative' ? (
              <label className="ss-label">
                {t.district}
                <select className="ss-control" name="districtId" required>
                  {districts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="ss-label">
              {t.statement}
              <textarea className="ss-control" name="statement" required minLength={20} rows={4} />
            </label>
            <label className="ss-label">
              {t.experience}
              <textarea className="ss-control" name="experience" rows={3} />
            </label>
            {error ? <InlineAlert>{error}</InlineAlert> : null}
            {submitted ? <InlineAlert tone="success">{t.submitted}</InlineAlert> : null}
            <button
              className="ss-button ss-button--primary"
              type="submit"
              disabled={busy || (role === 'group_representative' && groups.length === 0)}
            >
              {busy ? t.submitting : t.submit}
            </button>
          </form>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHead title={t.mine} />
        {applications === null ? (
          <PanelBody>
            <RowSkeleton count={3} />
          </PanelBody>
        ) : applications.length === 0 ? (
          <PanelBody>
            <EmptyBlock title={t.empty} description={t.lead} />
          </PanelBody>
        ) : (
          <ul className="ss-rows">
            {applications.map((item) => (
              <li key={item.publicId} className="ss-row">
                <div>
                  <strong>{t.roles[item.role]}</strong>
                  <p className="ss-head__lead" style={{ margin: 0 }}>
                    {scopeLabel(item)}
                  </p>
                </div>
                <StatusTag tone={statusTone(item.status)}>
                  {statusLabel(locale, item.status)}
                </StatusTag>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PageContainer>
  );
}

export function AdminCommunityApplicationsPage({
  locale,
  role,
}: {
  locale: Locale;
  role?: CommunityRole;
}) {
  const [tab, setTab] = useState<'applications' | 'assignments'>('applications');
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'assignments')
      setTab('assignments');
  }, []);
  const labels =
    locale === 'tr'
      ? ['Başvurular', 'Atanmış yöneticiler']
      : locale === 'en'
        ? ['Applications', 'Assigned managers']
        : ['Bewerbungen', 'Ernannte Verwalter'];
  return (
    <div className="ss-stack">
      <div className="ss-chips" role="group" aria-label={labels[1]}>
        {(['applications', 'assignments'] as const).map((item, index) => (
          <button
            key={item}
            className={`ss-chip${tab === item ? ' is-active' : ''}`}
            aria-pressed={tab === item}
            onClick={() => setTab(item)}
          >
            {labels[index]}
          </button>
        ))}
      </div>
      {tab === 'applications' ? (
        <CommunityApplicationsQueue locale={locale} {...(role ? { role } : {})} />
      ) : (
        <AdminAssignmentsPage locale={locale} {...(role ? { role } : {})} />
      )}
    </div>
  );
}

function CommunityApplicationsQueue({ locale, role }: { locale: Locale; role?: CommunityRole }) {
  const t = copy[locale];
  const [items, setItems] = useState<CommunityApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Gerekçe satır bazlı tutulur; tek state paylaşılırsa bir başvuruya yazılan
  // metin bütün satırlara taşınır.
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    try {
      const result = await fetchAdminCommunityApplications(role);
      setItems(result.applications);
    } catch {
      // Liste boşaltılmaz: hata durumunda "yeniden dene" ekranı gösterilebilsin.
      setItems(null);
      setError(t.loadError);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  async function decide(publicId: string, action: 'approve' | 'reject') {
    if (busy) return;
    const reason = (reasons[publicId] ?? '').trim();
    if (action === 'reject' && !reason) {
      setError(t.rejectReason);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await decideCommunityApplication(publicId, action, action === 'reject' ? reason : undefined);
      // Karar verilen başvuruyu listeden düşür.
      setItems((current) => current?.filter((item) => item.publicId !== publicId) ?? current);
      setReasons((current) => {
        const next = { ...current };
        delete next[publicId];
        return next;
      });
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (error && items === null) {
    return (
      <ErrorBlock
        title={t.loadError}
        description={error}
        actions={
          <RetryButton label={getMessages(locale).shell.retry} onClick={() => void load()} />
        }
      />
    );
  }
  if (items === null) return <RowSkeleton count={4} />;

  const messages = getMessages(locale);

  return (
    <div className="ss-stack">
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {items.length === 0 ? (
        <EmptyBlock title={t.emptyAdmin} description={t.lead} />
      ) : (
        <>
          <p className="ss-caption">
            {items.length} {t.applicationsListed}
          </p>
          <ul className="ss-rows">
            {items.map((item) => (
              <li key={item.publicId} className="ss-row">
                <UserAvatar
                  name={item.applicant.displayName}
                  href={publicUserPath(locale, item.applicant.username)}
                  size="md"
                />
                <div>
                  <strong>
                    {item.applicant.displayName} @{item.applicant.username}
                  </strong>
                  <p className="ss-row__meta">
                    {t.roles[item.role]} · {scopeLabel(item)}
                  </p>
                  <p className="ss-row__meta">
                    {item.applicant.districtName ?? item.applicant.provinceName} ·{' '}
                    {messages.states[item.applicant.accountStatus] ?? t.unknownStatus} ·{' '}
                    {formatDateTime(item.createdAt, locale)}
                  </p>
                  <p className="ss-row__meta">
                    {t.statement}: {item.statement}
                  </p>
                  {item.experience ? (
                    <p className="ss-row__meta">
                      {t.experience}: {item.experience}
                    </p>
                  ) : null}
                </div>
                <div className="ss-btn-row">
                  <label className="ss-label ss-label--inline">
                    <span className="ss-sr-only">{t.rejectReason}</span>
                    <input
                      className="ss-control"
                      value={reasons[item.publicId] ?? ''}
                      onChange={(event) =>
                        setReasons((current) => ({
                          ...current,
                          [item.publicId]: event.target.value,
                        }))
                      }
                      placeholder={t.rejectReason}
                      disabled={busy}
                      suppressHydrationWarning
                    />
                  </label>
                  <button
                    type="button"
                    className="ss-button ss-button--primary ss-button--sm"
                    disabled={busy}
                    onClick={() => void decide(item.publicId, 'approve')}
                  >
                    {t.approve}
                  </button>
                  <button
                    type="button"
                    className="ss-button ss-button--secondary ss-button--sm"
                    disabled={busy}
                    onClick={() => void decide(item.publicId, 'reject')}
                  >
                    {t.reject}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
