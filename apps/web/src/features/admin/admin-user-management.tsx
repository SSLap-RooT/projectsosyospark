'use client';

import { isFixedBadgeRequirement } from '@sosyospark/contracts';
import { Tabs } from '@sosyospark/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { formatDateTime } from '../../components/format';
import {
  InlineAlert,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
  UserAvatar,
} from '../../components/ui';
import { getMessages, type Locale } from '../locale';
import {
  assignAdminUserBadge,
  createSanction,
  fetchAdminBadges,
  fetchAdminPremiumPlans,
  fetchAdminUserManagement,
  fetchAdminUserPosts,
  grantAdminUserPremium,
  removeAdminUserBadge,
  removeAdminUserPost,
  revokeAdminUserPremium,
  revokeSanction,
  sendAdminUserSystemMessage,
} from './admin-api';
import { adminErrorText } from './admin-error';
import { JudicialExport } from './account-controls';
import { useIsSuperAdmin } from './admin-role';

type Detail = Awaited<ReturnType<typeof fetchAdminUserManagement>>;
type ManagedPost = Awaited<ReturnType<typeof fetchAdminUserPosts>>['posts'][number];
type Plan = Awaited<ReturnType<typeof fetchAdminPremiumPlans>>[number];
type Badge = Awaited<ReturnType<typeof fetchAdminBadges>>[number];
type Confirmation =
  | { type: 'ban' }
  | { type: 'unban'; sanctionPublicId: string }
  | { type: 'revoke-premium' }
  | { type: 'remove-badge'; badgePublicId: string }
  | { type: 'remove-post'; postPublicId: string }
  | null;

const labels = {
  tr: {
    close: 'Detayı kapat',
    general: 'Genel',
    message: 'Mesaj gönder',
    membership: 'Üyelik',
    badges: 'Rozetler',
    sanctions: 'Yaptırımlar',
    posts: 'Paylaşımlar',
    email: 'E-posta',
    id: 'Kullanıcı Kimliği',
    created: 'Hesap tarihi',
    role: 'Rol',
    status: 'Durum',
    accountKind: 'Hesap türü',
    roleStandard: 'Standart kullanıcı',
    roleDistrictAdmin: 'İlçe yöneticisi',
    roleProvinceAdmin: 'İl yöneticisi',
    roleSuperAdmin: 'Süper yönetici',
    statusActive: 'Aktif',
    statusSuspended: 'Askıya alınmış',
    statusDisabled: 'Devre dışı',
    kindMember: 'Bireysel üye',
    kindBusiness: 'İşletme',
    kindInstitution: 'Kurum',
    sourcePurchase: 'Satın alma',
    sourceAdmin: 'Yönetim tarafından',
    planMonthly: 'Aylık plan',
    planYearly: 'Yıllık plan',
    daySuffix: 'gün',
    subject: 'Başlık',
    body: 'Mesaj',
    send: 'Sistem Mesajı Gönder',
    sent: 'Sistem mesajı gönderildi.',
    plan: 'Plan',
    starts: 'Başlangıç',
    ends: 'Bitiş',
    source: 'Kaynak',
    reason: 'Sebep',
    selectPlan: 'Plan seçin',
    grant: 'Premium Tanımla',
    granted: 'Premium üyelik tanımlandı.',
    revokePremium: 'Premium üyeliği sonlandır',
    premiumSuperAdminOnly:
      'Premium üyelik tanımlama ve sonlandırma yalnız süper yöneticiye açıktır.',
    premiumMemberOnly: 'Premium üyelik yalnız bireysel hesaplara tanımlanabilir.',
    premiumRevoked: 'Premium üyelik sonlandırıldı.',
    noMembership: 'Aktif premium üyelik yok.',
    selectBadge: 'Rozet seçin',
    assignBadge: 'Rozet Ekle',
    badgeAssigned: 'Rozet verildi.',
    badgeRemoved: 'Rozet geri alındı.',
    remove: 'Geri al',
    noBadges: 'Kullanıcının rozeti yok.',
    ban: 'Kullanıcıyı Yasakla',
    unban: 'Yasağı Kaldır',
    sanctionType: 'Yasak türü',
    suspension: 'Askıya alma',
    permanent: 'Kalıcı kapatma',
    permanentSuperAdminOnly:
      'Kalıcı kapatma yalnız süper yönetici tarafından verilebilir ve kaldırılabilir.',
    expires: 'Bitiş (isteğe bağlı)',
    banDone: 'Kullanıcı yasaklandı.',
    unbanDone: 'Yasak kaldırıldı.',
    noSanctions: 'Aktif yaptırım yok.',
    deletePost: 'Paylaşımı Sil',
    postDeleted: 'Paylaşım kaldırıldı.',
    confirmPost: 'Bu paylaşımı silmek istediğinize emin misiniz?',
    loadMore: 'Daha fazla',
    noPosts: 'Kullanıcının paylaşımı yok.',
    confirm: 'Onayla',
    cancel: 'İptal',
    error: 'İşlem tamamlanamadı.',
    loading: 'Yükleniyor',
    reasonPlaceholder: 'İşlem gerekçesi',
  },
  en: {
    close: 'Close details',
    general: 'General',
    message: 'Send message',
    membership: 'Membership',
    badges: 'Badges',
    sanctions: 'Sanctions',
    posts: 'Posts',
    email: 'Email',
    id: 'User ID',
    created: 'Created',
    role: 'Role',
    status: 'Status',
    accountKind: 'Account type',
    roleStandard: 'Standard user',
    roleDistrictAdmin: 'District manager',
    roleProvinceAdmin: 'Province manager',
    roleSuperAdmin: 'Super admin',
    statusActive: 'Active',
    statusSuspended: 'Suspended',
    statusDisabled: 'Disabled',
    kindMember: 'Individual member',
    kindBusiness: 'Business',
    kindInstitution: 'Institution',
    sourcePurchase: 'Purchase',
    sourceAdmin: 'Granted by admin',
    planMonthly: 'Monthly plan',
    planYearly: 'Yearly plan',
    daySuffix: 'days',
    subject: 'Subject',
    body: 'Message',
    send: 'Send System Message',
    sent: 'System message sent.',
    plan: 'Plan',
    starts: 'Starts',
    ends: 'Ends',
    source: 'Source',
    reason: 'Reason',
    selectPlan: 'Select plan',
    grant: 'Grant Premium',
    granted: 'Premium membership granted.',
    revokePremium: 'End premium membership',
    premiumSuperAdminOnly: 'Only a super admin can grant or end premium membership.',
    premiumMemberOnly: 'Premium membership can only be granted to individual accounts.',
    premiumRevoked: 'Premium membership ended.',
    noMembership: 'No active premium membership.',
    selectBadge: 'Select badge',
    assignBadge: 'Add Badge',
    badgeAssigned: 'Badge assigned.',
    badgeRemoved: 'Badge removed.',
    remove: 'Remove',
    noBadges: 'The user has no badges.',
    ban: 'Ban User',
    unban: 'Lift Ban',
    sanctionType: 'Ban type',
    suspension: 'Suspension',
    permanent: 'Permanent closure',
    permanentSuperAdminOnly: 'Permanent closure can only be issued and revoked by a super admin.',
    expires: 'Ends (optional)',
    banDone: 'User banned.',
    unbanDone: 'Ban lifted.',
    noSanctions: 'No active sanctions.',
    deletePost: 'Delete Post',
    postDeleted: 'Post removed.',
    confirmPost: 'Are you sure you want to delete this post?',
    loadMore: 'Load more',
    noPosts: 'The user has no posts.',
    confirm: 'Confirm',
    cancel: 'Cancel',
    error: 'Action could not be completed.',
    loading: 'Loading',
    reasonPlaceholder: 'Reason for this action',
  },
  de: {
    close: 'Details schließen',
    general: 'Allgemein',
    message: 'Nachricht senden',
    membership: 'Mitgliedschaft',
    badges: 'Abzeichen',
    sanctions: 'Sanktionen',
    posts: 'Beiträge',
    email: 'E-Mail',
    id: 'Nutzerkennung',
    created: 'Erstellt',
    role: 'Rolle',
    status: 'Status',
    accountKind: 'Kontotyp',
    roleStandard: 'Standardnutzer',
    roleDistrictAdmin: 'Bezirksverwalter',
    roleProvinceAdmin: 'Provinzverwalter',
    roleSuperAdmin: 'Super-Admin',
    statusActive: 'Aktiv',
    statusSuspended: 'Gesperrt',
    statusDisabled: 'Deaktiviert',
    kindMember: 'Einzelmitglied',
    kindBusiness: 'Unternehmen',
    kindInstitution: 'Institution',
    sourcePurchase: 'Kauf',
    sourceAdmin: 'Von Verwaltung gewährt',
    planMonthly: 'Monatstarif',
    planYearly: 'Jahrestarif',
    daySuffix: 'Tage',
    subject: 'Betreff',
    body: 'Nachricht',
    send: 'Systemnachricht senden',
    sent: 'Systemnachricht gesendet.',
    plan: 'Tarif',
    starts: 'Beginn',
    ends: 'Ende',
    source: 'Quelle',
    reason: 'Grund',
    selectPlan: 'Tarif auswählen',
    grant: 'Premium gewähren',
    granted: 'Premium-Mitgliedschaft gewährt.',
    revokePremium: 'Premium beenden',
    premiumSuperAdminOnly:
      'Nur ein Super-Admin kann Premium-Mitgliedschaften vergeben oder beenden.',
    premiumMemberOnly: 'Premium-Mitgliedschaften können nur für private Konten vergeben werden.',
    premiumRevoked: 'Premium-Mitgliedschaft beendet.',
    noMembership: 'Keine aktive Premium-Mitgliedschaft.',
    selectBadge: 'Abzeichen auswählen',
    assignBadge: 'Abzeichen hinzufügen',
    badgeAssigned: 'Abzeichen vergeben.',
    badgeRemoved: 'Abzeichen entfernt.',
    remove: 'Entfernen',
    noBadges: 'Keine Abzeichen vorhanden.',
    ban: 'Nutzer sperren',
    unban: 'Sperre aufheben',
    sanctionType: 'Sperrtyp',
    suspension: 'Sperrung',
    permanent: 'Dauerhafte Schließung',
    permanentSuperAdminOnly:
      'Die dauerhafte Schließung kann nur von einem Super-Admin vergeben und aufgehoben werden.',
    expires: 'Ende (optional)',
    banDone: 'Nutzer gesperrt.',
    unbanDone: 'Sperre aufgehoben.',
    noSanctions: 'Keine aktiven Sanktionen.',
    deletePost: 'Beitrag löschen',
    postDeleted: 'Beitrag entfernt.',
    confirmPost: 'Diesen Beitrag wirklich löschen?',
    loadMore: 'Mehr laden',
    noPosts: 'Keine Beiträge vorhanden.',
    confirm: 'Bestätigen',
    cancel: 'Abbrechen',
    error: 'Aktion konnte nicht abgeschlossen werden.',
    loading: 'Wird geladen',
    reasonPlaceholder: 'Begründung',
  },
} as const;

export function AdminUserManagement({
  locale,
  userId,
  onClose,
}: {
  locale: Locale;
  userId: string;
  onClose: () => void;
}) {
  const t = labels[locale];
  const messages = getMessages(locale);
  const isSuperAdmin = useIsSuperAdmin();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [catalog, setCatalog] = useState<Badge[]>([]);
  const [posts, setPosts] = useState<ManagedPost[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actionPending = useRef(false);
  const postsPending = useRef(false);
  const [postsLoading, setPostsLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [subject, setSubject] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [planId, setPlanId] = useState('');
  const [premiumReason, setPremiumReason] = useState('');
  const [badgeId, setBadgeId] = useState('');
  const [badgeReason, setBadgeReason] = useState('');
  const [banType, setBanType] = useState<'suspension' | 'permanent_closure'>('suspension');
  const [banExpiresAt, setBanExpiresAt] = useState('');
  const [confirmation, setConfirmation] = useState<Confirmation>(null);

  const loadDetail = useCallback(async () => {
    setError(null);
    try {
      setDetail(await fetchAdminUserManagement(userId));
    } catch {
      setError(t.error);
    }
  }, [t.error, userId]);

  useEffect(() => {
    setDetail(null);
    setPosts(null);
    setFeedback(null);
    setError(null);
    void Promise.all([
      loadDetail(),
      fetchAdminPremiumPlans()
        .then(setPlans)
        .catch(() => setPlans([])),
      fetchAdminBadges()
        .then(setCatalog)
        .catch(() => setCatalog([])),
    ]);
  }, [loadDetail, userId]);

  const loadPosts = useCallback(
    async (cursor?: string) => {
      if (postsPending.current || actionPending.current) return;
      postsPending.current = true;
      setPostsLoading(true);
      try {
        const response = await fetchAdminUserPosts(userId, {
          limit: 10,
          ...(cursor ? { cursor } : {}),
        });
        setPosts((current) => (cursor ? [...(current ?? []), ...response.posts] : response.posts));
        setNextCursor(response.nextCursor);
      } catch {
        setError(t.error);
        setPosts((current) => current ?? []);
      } finally {
        postsPending.current = false;
        setPostsLoading(false);
      }
    },
    [t.error, userId],
  );

  async function run(action: () => Promise<unknown>, success: string, refresh = true) {
    if (actionPending.current || postsPending.current) return false;
    actionPending.current = true;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await action();
      if (refresh) await loadDetail();
      setFeedback(success);
      setConfirmation(null);
      return true;
    } catch (caught) {
      // Arka ucun `code` değeri yerelleştirilmiş metne çevrilir; ham İngilizce
      // mesaj yöneticiye gösterilmez.
      setError(adminErrorText(locale, caught, t.error));
      return false;
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }

  const assignedSlugs = useMemo(
    () => new Set(detail?.badges.map((badge) => badge.slug) ?? []),
    [detail],
  );
  const removableBadgeIds = useMemo(
    () => new Map(catalog.map((badge) => [badge.slug, badge.publicId])),
    [catalog],
  );
  const blockingSanction = detail?.activeSanctions.find(
    (item) => item.sanctionType === 'suspension' || item.sanctionType === 'permanent_closure',
  );

  if (!detail)
    return (
      <Panel>
        <PanelHead
          title={t.loading}
          actions={
            <button className="ss-button ss-button--ghost ss-button--sm" onClick={onClose}>
              {t.close}
            </button>
          }
        />
        {error ? (
          <PanelBody>
            <InlineAlert>{error}</InlineAlert>
          </PanelBody>
        ) : (
          <RowSkeleton count={4} />
        )}
      </Panel>
    );

  const roleLabel =
    detail.role === 'super_admin'
      ? t.roleSuperAdmin
      : detail.role === 'province_admin'
        ? t.roleProvinceAdmin
        : detail.role === 'district_admin'
          ? t.roleDistrictAdmin
          : t.roleStandard;
  const accountStatusLabel =
    detail.accountStatus === 'suspended'
      ? t.statusSuspended
      : detail.accountStatus === 'disabled'
        ? t.statusDisabled
        : t.statusActive;
  const accountKindLabel =
    detail.accountKind === 'business'
      ? t.kindBusiness
      : detail.accountKind === 'institution'
        ? t.kindInstitution
        : t.kindMember;

  const general = (
    <div className="adm-user-grid">
      <Info label={t.email} value={detail.email} />
      <Info label={t.id} value={detail.publicId} />
      <Info label={t.created} value={formatDateTime(detail.createdAt, locale)} />
      <Info label={t.role} value={roleLabel} />
      <Info label={t.status} value={accountStatusLabel} />
      <Info label={t.accountKind} value={accountKindLabel} />
    </div>
  );

  const message = (
    <form
      className="adm-user-form"
      onSubmit={(event) => {
        event.preventDefault();
        void run(
          () => sendAdminUserSystemMessage(userId, { subject, body: messageBody }),
          t.sent,
          false,
        ).then((succeeded) => {
          if (!succeeded) return;
          setSubject('');
          setMessageBody('');
        });
      }}
    >
      <label className="ss-label">
        {t.subject}
        <input
          className="ss-control"
          maxLength={180}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
        />
      </label>
      <label className="ss-label">
        {t.body}
        <textarea
          className="ss-control"
          rows={6}
          maxLength={8000}
          value={messageBody}
          onChange={(event) => setMessageBody(event.target.value)}
        />
      </label>
      <button
        className="ss-button ss-button--primary"
        disabled={busy || !subject.trim() || !messageBody.trim()}
      >
        {t.send}
      </button>
    </form>
  );

  const membership = (
    <div className="adm-user-stack">
      {detail.membership ? (
        <div className="adm-user-grid">
          <Info
            label={t.plan}
            value={detail.membership.planCode === 'yearly' ? t.planYearly : t.planMonthly}
          />
          <Info label={t.starts} value={formatDateTime(detail.membership.startsAt, locale)} />
          <Info label={t.ends} value={formatDateTime(detail.membership.expiresAt, locale)} />
          <Info
            label={t.source}
            value={detail.membership.source === 'purchase' ? t.sourcePurchase : t.sourceAdmin}
          />
        </div>
      ) : (
        <p className="ss-muted">{t.noMembership}</p>
      )}
      {/* Premium uçları yalnız süper yöneticiye ve yalnız bireysel hesaplara
          açıktır; aksi hâlde düğme her denemede 403/404 alır. */}
      {!isSuperAdmin ? <InlineAlert>{t.premiumSuperAdminOnly}</InlineAlert> : null}
      {isSuperAdmin && detail.accountKind !== 'member' ? (
        <InlineAlert>{t.premiumMemberOnly}</InlineAlert>
      ) : null}
      <div className="adm-user-form adm-user-form--compact">
        <label className="ss-label">
          {t.plan}
          <select
            className="ss-control"
            value={planId}
            onChange={(event) => setPlanId(event.target.value)}
          >
            <option value="">{t.selectPlan}</option>
            {plans
              .filter((plan) => plan.active)
              .map((plan) => (
                <option key={plan.publicId} value={plan.publicId}>
                  {plan.code === 'yearly' ? t.planYearly : t.planMonthly} · {plan.durationDays}{' '}
                  {t.daySuffix}
                </option>
              ))}
          </select>
        </label>
        <label className="ss-label">
          {t.reason}
          <input
            className="ss-control"
            maxLength={1000}
            value={premiumReason}
            onChange={(event) => setPremiumReason(event.target.value)}
          />
        </label>
        <div className="ss-btn-row">
          <button
            type="button"
            className="ss-button ss-button--primary"
            disabled={
              busy ||
              !isSuperAdmin ||
              detail.accountKind !== 'member' ||
              !planId ||
              !premiumReason.trim()
            }
            onClick={() =>
              void run(
                () =>
                  grantAdminUserPremium(userId, { planPublicId: planId, reason: premiumReason }),
                t.granted,
              )
            }
          >
            {t.grant}
          </button>
          {detail.membership ? (
            <button
              type="button"
              className="ss-button ss-button--danger"
              disabled={busy || !isSuperAdmin}
              onClick={() => setConfirmation({ type: 'revoke-premium' })}
            >
              {t.revokePremium}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  const badgeContent = (
    <div className="adm-user-stack">
      <div className="adm-user-badges">
        {detail.badges.length ? (
          detail.badges.map((badge) => (
            <div className="adm-user-badge" key={badge.slug}>
              <div>
                <strong>{badge.name[locale]}</strong>
                <small>{badge.source}</small>
              </div>
              {removableBadgeIds.get(badge.slug) ? (
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  disabled={busy}
                  onClick={() =>
                    setConfirmation({
                      type: 'remove-badge',
                      badgePublicId: removableBadgeIds.get(badge.slug)!,
                    })
                  }
                >
                  {t.remove}
                </button>
              ) : null}
            </div>
          ))
        ) : (
          <p className="ss-muted">{t.noBadges}</p>
        )}
      </div>
      <div className="adm-user-form adm-user-form--compact">
        <label className="ss-label">
          {t.selectBadge}
          <select
            className="ss-control"
            value={badgeId}
            onChange={(event) => setBadgeId(event.target.value)}
          >
            <option value="">{t.selectBadge}</option>
            {catalog
              .filter(
                (badge) =>
                  badge.active &&
                  !assignedSlugs.has(badge.slug) &&
                  // Otomatik rozetler elle atanamaz; sunucu bunları
                  // BADGE_AUTOMATIC_REQUIREMENT ile reddeder. Seçicide
                  // gösterilirse yönetici her denemede hata alır.
                  !isFixedBadgeRequirement(badge.requirementType),
              )
              .map((badge) => (
                <option key={badge.publicId} value={badge.publicId}>
                  {badge.name[locale]}
                </option>
              ))}
          </select>
        </label>
        <label className="ss-label">
          {t.reason}
          <input
            className="ss-control"
            maxLength={1000}
            value={badgeReason}
            onChange={(event) => setBadgeReason(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="ss-button ss-button--primary"
          disabled={busy || !badgeId}
          onClick={() =>
            void run(
              () =>
                assignAdminUserBadge(userId, {
                  badgePublicId: badgeId,
                  ...(badgeReason.trim() ? { reason: badgeReason.trim() } : {}),
                }),
              t.badgeAssigned,
            )
          }
        >
          {t.assignBadge}
        </button>
      </div>
    </div>
  );

  const sanctions = (
    <div className="adm-user-stack">
      {detail.activeSanctions.length ? (
        detail.activeSanctions.map((sanction) => (
          <div className="adm-user-sanction" key={sanction.publicId}>
            <div>
              <StatusTag tone="danger">
                {sanction.sanctionType === 'permanent_closure' ? t.permanent : t.suspension}
              </StatusTag>
              <p>{sanction.adminNote}</p>
              <small>
                {formatDateTime(sanction.startsAt, locale)}
                {sanction.expiresAt ? ` — ${formatDateTime(sanction.expiresAt, locale)}` : ''}
              </small>
            </div>
            {sanction.sanctionType === 'suspension' ||
            sanction.sanctionType === 'permanent_closure' ? (
              <div className="adm-user-sanction__action">
                <button
                  type="button"
                  className="ss-button ss-button--secondary ss-button--sm"
                  /* Kalıcı kapatmayı yalnız süper yönetici kaldırabilir; diğer
                     yöneticiler için düğme her denemede 403 dönerdi. */
                  disabled={
                    busy || (sanction.sanctionType === 'permanent_closure' && !isSuperAdmin)
                  }
                  onClick={() =>
                    setConfirmation({ type: 'unban', sanctionPublicId: sanction.publicId })
                  }
                >
                  {t.unban}
                </button>
                {sanction.sanctionType === 'permanent_closure' && !isSuperAdmin ? (
                  <small className="ss-muted">{t.permanentSuperAdminOnly}</small>
                ) : null}
              </div>
            ) : null}
          </div>
        ))
      ) : (
        <p className="ss-muted">{t.noSanctions}</p>
      )}
      <button
        type="button"
        className="ss-button ss-button--danger"
        disabled={busy || Boolean(blockingSanction)}
        onClick={() => setConfirmation({ type: 'ban' })}
      >
        {t.ban}
      </button>
    </div>
  );

  const postContent = (
    <div className="adm-user-stack">
      {posts === null ? (
        <RowSkeleton count={3} />
      ) : posts.length === 0 ? (
        <p className="ss-muted">{t.noPosts}</p>
      ) : (
        <div className="adm-user-posts">
          {posts.map((post) => (
            <article className="adm-user-post" key={post.publicId}>
              {post.mediaThumbnailUrl ? (
                <img src={post.mediaThumbnailUrl} alt="" loading="lazy" />
              ) : null}
              <div>
                <div className="ss-btn-row">
                  <StatusTag tone={post.status === 'deleted' ? 'danger' : 'neutral'}>
                    {messages.states[post.status] ?? post.status}
                  </StatusTag>
                  <StatusTag>{messages.states[post.kind] ?? post.kind}</StatusTag>
                </div>
                <p>{post.body || '—'}</p>
                <small>
                  {formatDateTime(post.publishedAt, locale)} ·{' '}
                  {post.event?.title ??
                    post.group?.name ??
                    post.organization?.name ??
                    messages.states[post.scope] ??
                    post.scope}
                </small>
              </div>
              {post.status !== 'deleted' ? (
                <button
                  type="button"
                  className="ss-button ss-button--danger ss-button--sm"
                  disabled={busy}
                  onClick={() =>
                    setConfirmation({ type: 'remove-post', postPublicId: post.publicId })
                  }
                >
                  {t.deletePost}
                </button>
              ) : null}
            </article>
          ))}
        </div>
      )}
      {nextCursor ? (
        <button
          type="button"
          className="ss-button ss-button--secondary"
          disabled={busy || postsLoading}
          onClick={() => void loadPosts(nextCursor)}
        >
          {t.loadMore}
        </button>
      ) : null}
    </div>
  );

  const confirmationTitle =
    confirmation?.type === 'remove-post'
      ? t.confirmPost
      : confirmation?.type === 'ban'
        ? t.ban
        : confirmation?.type === 'unban'
          ? t.unban
          : confirmation?.type === 'revoke-premium'
            ? t.revokePremium
            : t.remove;

  return (
    <Panel className="adm-user-detail">
      <PanelHead
        title={
          <span className="adm-user-title">
            <UserAvatar
              name={`${detail.firstName} ${detail.lastName}`}
              src={detail.avatarUrl}
              size="lg"
            />
            <span>
              {detail.firstName} {detail.lastName}
              <small>@{detail.username}</small>
            </span>
          </span>
        }
        actions={
          <>
            <StatusTag tone={detail.membership ? 'premium' : 'neutral'}>
              {detail.membership ? 'Premium' : accountStatusLabel}
            </StatusTag>
            <button className="ss-button ss-button--ghost ss-button--sm" onClick={onClose}>
              {t.close}
            </button>
          </>
        }
      />
      <PanelBody>
        {isSuperAdmin ? <JudicialExport key={userId} userId={userId} /> : null}
        {feedback ? (
          <div className="adm-user-success" role="status">
            {feedback}
          </div>
        ) : null}
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        <Tabs
          aria-label={
            locale === 'tr'
              ? 'Kullanıcı yönetimi'
              : locale === 'de'
                ? 'Nutzerverwaltung'
                : 'User management'
          }
          onValueChange={(value) => {
            if (value === 'posts' && posts === null) void loadPosts();
          }}
          items={[
            { value: 'general', label: t.general, content: general },
            { value: 'message', label: t.message, content: message },
            { value: 'membership', label: t.membership, content: membership },
            { value: 'badges', label: t.badges, content: badgeContent },
            { value: 'sanctions', label: t.sanctions, content: sanctions },
            { value: 'posts', label: t.posts, content: postContent },
          ]}
        />
      </PanelBody>
      <ConfirmDialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmation(null);
        }}
        title={confirmationTitle}
        {...(confirmation?.type === 'remove-post' ? { description: t.confirmPost } : {})}
        reason={{
          label: t.reason,
          placeholder: t.reasonPlaceholder,
          required: confirmation?.type !== 'remove-badge',
        }}
        confirmLabel={t.confirm}
        cancelLabel={t.cancel}
        danger
        pending={busy || postsLoading}
        error={error}
        onConfirm={(reason) => {
          if (!confirmation || actionPending.current || postsPending.current) return;
          if (confirmation.type === 'ban')
            void run(
              () =>
                createSanction({
                  targetUserPublicId: userId,
                  sanctionType: banType,
                  restrictionScope: null,
                  reasonCode: 'other',
                  adminNote: reason ?? '',
                  ...(banType === 'suspension' && banExpiresAt
                    ? { expiresAt: new Date(banExpiresAt).toISOString() }
                    : {}),
                }),
              t.banDone,
            );
          if (confirmation.type === 'unban')
            void run(
              () => revokeSanction(confirmation.sanctionPublicId, reason ?? ''),
              t.unbanDone,
            );
          if (confirmation.type === 'revoke-premium')
            void run(() => revokeAdminUserPremium(userId, reason ?? ''), t.premiumRevoked);
          if (confirmation.type === 'remove-badge')
            void run(
              () => removeAdminUserBadge(userId, confirmation.badgePublicId),
              t.badgeRemoved,
            );
          if (confirmation.type === 'remove-post')
            void run(
              async () => {
                await removeAdminUserPost(userId, confirmation.postPublicId, reason ?? '');
                setPosts(
                  (current) =>
                    current?.map((post) =>
                      post.publicId === confirmation.postPublicId
                        ? {
                            ...post,
                            status: 'deleted',
                            deletedAt: new Date().toISOString(),
                            mediaThumbnailUrl: null,
                          }
                        : post,
                    ) ?? null,
                );
              },
              t.postDeleted,
              false,
            );
        }}
      >
        {confirmation?.type === 'ban' ? (
          <div className="adm-user-form">
            <label className="ss-label">
              {t.sanctionType}
              <select
                className="ss-control"
                value={banType}
                disabled={busy}
                onChange={(event) => setBanType(event.target.value as typeof banType)}
              >
                <option value="suspension">{t.suspension}</option>
                {/* Kalıcı kapatma arka uçta `SANCTION_REQUIRES_SUPER_ADMIN` ile
                    korunur; yetkisi olmayan yöneticiye seçenek sunulmaz. */}
                {isSuperAdmin ? <option value="permanent_closure">{t.permanent}</option> : null}
              </select>
            </label>
            {!isSuperAdmin ? <InlineAlert>{t.permanentSuperAdminOnly}</InlineAlert> : null}
            {banType === 'suspension' ? (
              <label className="ss-label">
                {t.expires}
                <input
                  className="ss-control"
                  type="datetime-local"
                  value={banExpiresAt}
                  disabled={busy}
                  onChange={(event) => setBanExpiresAt(event.target.value)}
                />
              </label>
            ) : null}
          </div>
        ) : null}
      </ConfirmDialog>
    </Panel>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="adm-user-info">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
