'use client';
import { DirectPurchaseForm } from '../finance/direct-purchases';
import { AdminAdPackages } from './admin-ad-packages';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { formatDate, formatMoney } from '../../components/format';
import {
  IconCheck,
  IconClose,
  IconMapPin,
  IconMegaphone,
  IconPlus,
  IconWallet,
} from '../../components/icons';
import { StatusBadge } from '../../components/status-badge';
import {
  DescriptionItem,
  DescriptionList,
  EmptyBlock,
  ForbiddenBlock,
  InlineAlert,
  Note,
  Panel,
  PanelBody,
  PanelHead,
  RowSkeleton,
  StatusTag,
} from '../../components/ui';
import { listDistricts, listProvinces } from '../auth/api';
import { fetchClientSession } from '../auth/client-session';
import { getMessages, type Locale } from '../locale';
import { usePanelLinks } from '../operator/operator-links';
import {
  approveAd,
  cancelAd,
  createAd,
  fetchAd,
  fetchAdPricing,
  fetchMyAds,
  fetchPendingAds,
  rejectAd,
  submitAd,
  uploadAdImage,
  removeAdImage,
} from './ads-api';

type Campaign = Awaited<ReturnType<typeof fetchMyAds>>[number];
type PricingRule = Awaited<ReturnType<typeof fetchAdPricing>>[number];
type Province = Awaited<ReturnType<typeof listProvinces>>['provinces'][number];
type District = Awaited<ReturnType<typeof listDistricts>>['districts'][number];

const copy = {
  tr: {
    title: 'Reklamlar',
    lead: 'İşletme reklamları feed içinde açıkça “Sponsorlu” olarak gösterilir.',
    create: 'Reklam oluştur',
    empty: 'Bu kuruluşun reklam kampanyası yok.',
    emptyPending: 'Onay bekleyen reklam yok.',
    campaign: 'Kampanya',
    titleLabel: 'Başlık',
    body: 'Kısa metin',
    banner: 'Banner Görseli',
    upload: 'Görsel Yükle',
    change: 'Değiştir',
    remove: 'Kaldır',
    bannerHint: 'JPEG, PNG veya WEBP. Görsel 16:9 olarak kırpılır ve WebP olarak saklanır.',
    drop: 'Görseli buraya bırak',
    cta: 'CTA',
    destination: 'Hedef',
    ctaFixed: 'Yayında “İncele” olarak işletme profiline gider.',
    targeting: 'Hedefleme',
    scope: 'Kapsam',
    province: 'İl',
    district: 'İlçe',
    pricing: 'Süre ve fiyat',
    days: 'gün',
    price: 'Fiyat',
    starts: 'Başlangıç',
    ends: 'Bitiş',
    submitReview: 'Onaya gönder',
    activate: 'iyzico ile satın al',
    cancel: 'Kampanyayı iptal et',
    approve: 'Onayla',
    reject: 'Reddet',
    rejectReason: 'Red gerekçesi',
    adminTitle: 'Reklam onayı',
    adminLead: 'Onaylanan kampanyalar ödeme sonrası yayına alınır.',
    status: 'Durum',
    save: 'Kampanyayı oluştur',
    walletNote:
      'Reklam doğrudan iyzico ile satın alınır. Satın alınan reklam iptal edilemez; para iadesi yoktur.',
    wallet: 'İşletme cüzdanı',
    sponsored: 'Sponsorlu',
    error: 'İşlem tamamlanamadı.',
    rejected: 'Red gerekçesi',
    preview: 'Önizleme',
  },
  en: {
    title: 'Ads',
    lead: 'Organization ads always appear clearly labelled as “Sponsored” in the feed.',
    create: 'Create ad',
    empty: 'This organization has no ad campaigns.',
    emptyPending: 'No ads waiting for approval.',
    campaign: 'Campaign',
    titleLabel: 'Title',
    body: 'Short text',
    banner: 'Banner image',
    upload: 'Upload image',
    change: 'Replace',
    remove: 'Remove',
    bannerHint: 'JPEG, PNG or WEBP. Cropped to 16:9 and stored as WebP.',
    drop: 'Drop an image here',
    cta: 'CTA',
    destination: 'Destination',
    ctaFixed: 'Live ads use “İncele” and open the business profile.',
    targeting: 'Targeting',
    scope: 'Scope',
    province: 'Province',
    district: 'District',
    pricing: 'Duration and price',
    days: 'days',
    price: 'Price',
    starts: 'Starts',
    ends: 'Ends',
    submitReview: 'Submit for review',
    activate: 'Pay with wallet and publish',
    cancel: 'Cancel campaign',
    approve: 'Approve',
    reject: 'Reject',
    rejectReason: 'Rejection reason',
    adminTitle: 'Ad approval',
    adminLead: 'Approved campaigns go live after payment.',
    status: 'Status',
    save: 'Create campaign',
    walletNote: 'Ads are purchased with iyzico. Purchased ads cannot be cancelled or refunded.',
    wallet: 'Organization wallet',
    sponsored: 'Sponsored',
    error: 'Action could not be completed.',
    rejected: 'Rejection reason',
    preview: 'Preview',
  },
  de: {
    title: 'Anzeigen',
    lead: 'Organisationsanzeigen werden im Feed klar als „Gesponsert“ gekennzeichnet.',
    create: 'Anzeige erstellen',
    empty: 'Diese Organisation hat keine Kampagnen.',
    emptyPending: 'Keine Anzeigen zur Freigabe.',
    campaign: 'Kampagne',
    titleLabel: 'Titel',
    body: 'Kurztext',
    banner: 'Bannerbild',
    upload: 'Bild hochladen',
    change: 'Ersetzen',
    remove: 'Entfernen',
    bannerHint: 'JPEG, PNG oder WEBP. Auf 16:9 zugeschnitten und als WebP gespeichert.',
    drop: 'Bild hierher ziehen',
    cta: 'CTA',
    destination: 'Ziel',
    ctaFixed: 'Live-Anzeigen nutzen „İncele“ und öffnen das Unternehmensprofil.',
    targeting: 'Targeting',
    scope: 'Umfang',
    province: 'Provinz',
    district: 'Bezirk',
    pricing: 'Dauer und Preis',
    days: 'Tage',
    price: 'Preis',
    starts: 'Beginn',
    ends: 'Ende',
    submitReview: 'Zur Freigabe senden',
    activate: 'Mit Wallet zahlen und veröffentlichen',
    cancel: 'Kampagne abbrechen',
    approve: 'Freigeben',
    reject: 'Ablehnen',
    rejectReason: 'Ablehnungsgrund',
    adminTitle: 'Anzeigenfreigabe',
    adminLead: 'Freigegebene Kampagnen starten nach Zahlung.',
    status: 'Status',
    save: 'Kampagne erstellen',
    walletNote:
      'Direkt mit iyzico bezahlen. Gekaufte Werbung kann nicht storniert oder erstattet werden.',
    wallet: 'Organisations-Wallet',
    sponsored: 'Gesponsert',
    error: 'Aktion konnte nicht abgeschlossen werden.',
    rejected: 'Ablehnungsgrund',
    preview: 'Vorschau',
  },
} as const;

type AdsCopy = (typeof copy)[Locale];

function AdPreview({ campaign, label }: { campaign: Campaign; label: string }) {
  return (
    <article className="ad-banner" aria-label={`${label}: ${campaign.title}`}>
      {campaign.imageUrl ? (
        <div className="ad-banner__media">
          <img
            src={campaign.imageUrl}
            srcSet={
              campaign.imageMobileUrl
                ? `${campaign.imageUrl} 640w, ${campaign.imageMobileUrl} 1080w`
                : undefined
            }
            sizes="(min-width: 61.25rem) 20rem, 100vw"
            alt=""
            width={640}
            height={360}
          />
          <span className="ad-banner__label">{label}</span>
        </div>
      ) : (
        <span className="ad-banner__label ad-banner__label--inline">{label}</span>
      )}
      <div className="ad-banner__body">
        <p className="ad-banner__title">{campaign.title}</p>
        <p className="ad-banner__org">{campaign.body}</p>
      </div>
    </article>
  );
}

const BANNER_ACCEPT = 'image/jpeg,image/png,image/webp';

function isBannerFile(file: File | null | undefined): file is File {
  if (!file || file.size === 0) return false;
  return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
}

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function BannerPicker({
  t,
  file,
  remoteUrl,
  onFile,
  onClear,
}: {
  t: AdsCopy;
  file: File | null;
  remoteUrl?: string | null;
  onFile: (file: File | null) => void;
  onClear?: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  const preview = file ? URL.createObjectURL(file) : (remoteUrl ?? null);
  useEffect(() => {
    if (!file || !preview) return undefined;
    return () => URL.revokeObjectURL(preview);
  }, [file, preview]);

  function pick(next: File | undefined) {
    if (!next) return;
    if (!isBannerFile(next)) return;
    onFile(next);
  }

  return (
    <div className="ad-banner-upload">
      <span className="ss-label">{t.banner}</span>
      <p className="ad-banner-upload__hint">{t.bannerHint}</p>
      <div
        className={`ad-banner-upload__drop${dragOver ? ' is-over' : ''}`}
        onDragOver={(event: DragEvent) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event: DragEvent) => {
          event.preventDefault();
          setDragOver(false);
          pick(event.dataTransfer.files[0]);
        }}
      >
        {preview ? (
          <div className="ad-banner-upload__preview">
            <img src={preview} alt="" />
          </div>
        ) : (
          <p className="ad-banner-upload__empty">{t.drop}</p>
        )}
        <div className="ss-btn-row">
          <label className="ss-button ss-button--secondary ss-button--sm">
            {preview ? t.change : t.upload}
            <input
              type="file"
              accept={BANNER_ACCEPT}
              hidden
              onChange={(event) => {
                pick(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
          </label>
          {preview && onClear ? (
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              onClick={() => onClear()}
            >
              {t.remove}
            </button>
          ) : preview && file ? (
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              onClick={() => onFile(null)}
            >
              {t.remove}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CampaignRow({
  campaign,
  locale,
  t,
  href,
}: {
  campaign: Campaign;
  locale: Locale;
  t: AdsCopy;
  href: string;
}) {
  const messages = getMessages(locale);
  return (
    <div className="ss-row">
      <div className="ss-row__main">
        <span className="ss-row__title">
          <Link href={href}>{campaign.title}</Link>
        </span>
        <span className="ss-row__meta" suppressHydrationWarning>
          {formatDate(campaign.startsAt, locale)} — {formatDate(campaign.endsAt, locale)} ·{' '}
          {campaign.targetScope === 'province' ? t.province : t.district}
        </span>
      </div>
      <div className="ss-row__aside">
        <span className="ss-money">{formatMoney(campaign.priceKurus, locale)}</span>
        <StatusBadge status={campaign.status} messages={messages} />
      </div>
    </div>
  );
}

export function AdsListPage({
  organizationProfilePublicId,
  locale = 'tr',
}: {
  organizationProfilePublicId: string;
  locale?: Locale;
}) {
  const t = copy[locale];
  const links = usePanelLinks(locale);
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);

  useEffect(() => {
    void fetchMyAds()
      .then((items) =>
        setCampaigns(
          items.filter((item) => item.organizationProfilePublicId === organizationProfilePublicId),
        ),
      )
      .catch(() => setCampaigns([]));
  }, [organizationProfilePublicId]);

  const createHref = links.adsCreate(organizationProfilePublicId);
  const showHeaderCta = campaigns !== null && campaigns.length > 0;

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.title}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
        {showHeaderCta ? (
          <div className="ss-head__actions">
            <Link className="ss-button ss-button--primary ss-button--sm" href={createHref}>
              <IconPlus size={16} />
              {t.create}
            </Link>
          </div>
        ) : null}
      </header>

      {campaigns === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : campaigns.length === 0 ? (
        <EmptyBlock
          icon={<IconMegaphone size={24} />}
          title={t.empty}
          description={t.lead}
          actions={
            <Link className="ss-button ss-button--primary ss-button--sm" href={createHref}>
              <IconPlus size={16} />
              {t.create}
            </Link>
          }
        />
      ) : (
        <Panel>
          <ul className="ss-rows">
            {campaigns.map((campaign) => (
              <li key={campaign.publicId}>
                <CampaignRow
                  campaign={campaign}
                  locale={locale}
                  t={t}
                  href={links.adDetail(organizationProfilePublicId, campaign.publicId)}
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Note icon={<IconWallet size={18} />}>{t.walletNote}</Note>
    </div>
  );
}

export function CreateAdPage({
  organizationProfilePublicId,
  locale = 'tr',
}: {
  organizationProfilePublicId: string;
  locale?: Locale;
}) {
  const t = copy[locale];
  const links = usePanelLinks(locale);
  const router = useRouter();
  const [pricing, setPricing] = useState<PricingRule[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [provinceId, setProvinceId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [rule, setRule] = useState<PricingRule | null>(null);
  const [targetScope, setTargetScope] = useState<'province' | 'district'>('district');
  const [banner, setBanner] = useState<File | null>(null);
  const [startsAt, setStartsAt] = useState(() =>
    toLocalInput(new Date(Date.now() + 60 * 60 * 1000)),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([fetchAdPricing(), listProvinces(), fetchClientSession()])
      .then(([rules, response, session]) => {
        setPricing(rules);
        setRule(rules[0] ?? null);
        setProvinces(response.provinces);
        const preferred =
          session.authenticated && session.user.location
            ? session.user.location.provinceId
            : response.provinces[0]?.id;
        setProvinceId(preferred ?? '');
        if (session.authenticated && session.user.location) {
          setDistrictId(session.user.location.districtId);
        }
      })
      .catch(() => setError(t.error));
  }, [t.error]);

  useEffect(() => {
    if (!provinceId) return;
    void listDistricts(provinceId)
      .then((response) => {
        setDistricts(response.districts);
        setDistrictId((current) =>
          response.districts.some((district) => district.id === current)
            ? current
            : (response.districts[0]?.id ?? ''),
        );
      })
      .catch(() => setDistricts([]));
  }, [provinceId]);

  const endsAt = rule
    ? new Date(new Date(startsAt).getTime() + rule.durationDays * 24 * 60 * 60 * 1000)
    : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !rule) return;
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      const campaign = await createAd({
        organizationProfilePublicId,
        title: String(form.get('title') ?? ''),
        body: String(form.get('body') ?? ''),
        pricingRulePublicId: rule.publicId,
        targetScope,
        provinceId,
        districtId: targetScope === 'district' ? districtId : null,
        startsAt: new Date(startsAt).toISOString(),
      });
      if (banner) await uploadAdImage(campaign.publicId, banner);
      router.push(links.adDetail(organizationProfilePublicId, campaign.publicId));
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={links.ads(organizationProfilePublicId)}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{t.create}</h1>
          <p className="ss-head__lead">{t.lead}</p>
        </div>
      </header>

      {error ? <InlineAlert>{error}</InlineAlert> : null}

      <Panel>
        <PanelBody>
          <form className="ss-form" onSubmit={(event) => void submit(event)}>
            <label className="ss-label">
              {t.titleLabel}
              <input name="title" required minLength={3} maxLength={120} suppressHydrationWarning />
            </label>
            <BannerPicker t={t} file={banner} onFile={setBanner} />
            <label className="ss-label">
              {t.body}
              <textarea
                name="body"
                rows={3}
                required
                minLength={3}
                maxLength={500}
                suppressHydrationWarning
              />
            </label>
            <div className="ss-form__grid">
              <label className="ss-label">
                {t.cta}
                <input value="İncele" readOnly />
              </label>
              <label className="ss-label">
                {t.destination}
                <input value={t.ctaFixed} readOnly />
              </label>
            </div>

            <fieldset className="ss-fieldset">
              <legend>{t.pricing}</legend>
              <label className="ss-label">
                Kapsam
                <select
                  value={targetScope}
                  onChange={(event) =>
                    setTargetScope(event.target.value as 'province' | 'district')
                  }
                >
                  <option value="province">İl</option>
                  <option value="district">İlçe</option>
                </select>
              </label>
              <div className="ss-radio-row">
                {pricing.map((item) => (
                  <label key={item.publicId} className="ss-radio">
                    <input
                      type="radio"
                      name="pricingRule"
                      checked={rule?.publicId === item.publicId}
                      suppressHydrationWarning
                      onChange={() => setRule(item)}
                    />
                    <span>
                      {item.publicId === 'weekly' ? '1 Haftalık' : '1 Aylık'} ·{' '}
                      {formatMoney(item.priceKurus, locale)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="ss-form__grid">
              <label className="ss-label">
                {t.province}
                <select
                  name="provinceId"
                  value={provinceId}
                  suppressHydrationWarning
                  onChange={(event) => setProvinceId(event.target.value)}
                >
                  {provinces.map((province) => (
                    <option key={province.id} value={province.id}>
                      {province.name}
                    </option>
                  ))}
                </select>
              </label>
              {targetScope === 'district' ? (
                <label className="ss-label">
                  {t.district}
                  <select
                    name="districtId"
                    required
                    value={districtId}
                    suppressHydrationWarning
                    onChange={(event) => setDistrictId(event.target.value)}
                  >
                    {districts.map((district) => (
                      <option key={district.id} value={district.id}>
                        {district.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="ss-label">
                {t.starts}
                <input
                  type="datetime-local"
                  value={startsAt}
                  required
                  suppressHydrationWarning
                  onChange={(event) => setStartsAt(event.target.value)}
                />
              </label>
              <label className="ss-label">
                {t.ends}
                <input
                  value={endsAt ? toLocalInput(endsAt) : ''}
                  readOnly
                  suppressHydrationWarning
                />
              </label>
            </div>

            <div className="ss-form__actions">
              <button type="submit" className="ss-button ss-button--primary" disabled={busy}>
                <IconMegaphone size={16} />
                {t.save}
              </button>
            </div>
          </form>
        </PanelBody>
      </Panel>

      <Note icon={<IconWallet size={18} />}>{t.walletNote}</Note>
    </div>
  );
}

export function AdDetailPage({
  publicId,
  locale = 'tr',
  organizationPublicId,
}: {
  publicId: string;
  locale?: Locale;
  organizationPublicId?: string;
}) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const links = usePanelLinks(locale);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setCampaign(await fetchAd(publicId));
    } catch {
      setMissing(true);
    }
  }, [publicId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <div className="ss-page">
        <EmptyBlock
          title={messages.shell.notFoundTitle}
          description={messages.shell.notFoundBody}
        />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="ss-page">
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      </div>
    );
  }

  const profileId = organizationPublicId ?? campaign.organizationProfilePublicId;
  const backHref = links.ads(profileId);
  const canEditBanner = ['draft', 'rejected', 'pending_approval', 'approved', 'scheduled'].includes(
    campaign.status,
  );

  return (
    <div className="ss-page">
      <header className="ss-head">
        <div className="ss-head__text">
          <Link className="ss-head__back" href={backHref}>
            {t.title}
          </Link>
          <h1 className="ss-head__title">{campaign.title}</h1>
        </div>
        <div className="ss-head__actions">
          <StatusBadge status={campaign.status} messages={messages} />
        </div>
      </header>

      {error ? <InlineAlert>{error}</InlineAlert> : null}
      {campaign.rejectionReason ? (
        <Note>
          {t.rejected}: {campaign.rejectionReason}
        </Note>
      ) : null}

      <div className="detail-layout detail-layout--split">
        <Panel>
          <PanelHead title={t.preview} />
          <PanelBody>
            <AdPreview campaign={campaign} label={t.sponsored} />
            {canEditBanner ? (
              <BannerPicker
                t={t}
                file={null}
                remoteUrl={campaign.imageUrl}
                onFile={(file) => {
                  if (!file) return;
                  void run(() => uploadAdImage(publicId, file));
                }}
                {...(campaign.imageUrl
                  ? { onClear: () => void run(() => removeAdImage(publicId)) }
                  : {})}
              />
            ) : null}
          </PanelBody>
        </Panel>

        <div className="ss-stack">
          <Panel>
            <PanelHead title={t.targeting} />
            <PanelBody>
              <DescriptionList>
                <DescriptionItem label={t.scope}>
                  <StatusTag plain>
                    <IconMapPin size={14} />
                    {campaign.targetScope === 'province' ? t.province : t.district}
                  </StatusTag>
                </DescriptionItem>
                <DescriptionItem label={t.starts}>
                  <span suppressHydrationWarning>{formatDate(campaign.startsAt, locale)}</span>
                </DescriptionItem>
                <DescriptionItem label={t.ends}>
                  <span suppressHydrationWarning>{formatDate(campaign.endsAt, locale)}</span>
                </DescriptionItem>
                <DescriptionItem label={t.price}>
                  <span className="ss-money">{formatMoney(campaign.priceKurus, locale)}</span>
                </DescriptionItem>
              </DescriptionList>
            </PanelBody>
          </Panel>

          <Panel padded>
            <div className="ss-btn-row">
              {campaign.status === 'draft' ? (
                <button
                  type="button"
                  className="ss-button ss-button--primary ss-button--sm"
                  disabled={busy}
                  onClick={() => void run(() => submitAd(publicId))}
                >
                  {t.submitReview}
                </button>
              ) : null}
              {campaign.status === 'approved' ? (
                <DirectPurchaseForm
                  product={{ purpose: 'ad_purchase', campaignPublicId: publicId }}
                />
              ) : null}
              {campaign.status === 'draft' ||
              campaign.status === 'pending_approval' ||
              campaign.status === 'approved' ? (
                <button
                  type="button"
                  className="ss-button ss-button--ghost ss-button--sm"
                  disabled={busy}
                  onClick={() => void run(() => cancelAd(publicId))}
                >
                  {t.cancel}
                </button>
              ) : null}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function AdminAdsPage({ locale = 'tr' }: { locale?: Locale }) {
  const t = copy[locale];
  const messages = getMessages(locale);
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setCampaigns(await fetchPendingAds());
    } catch {
      setCampaigns([]);
      setForbidden(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-page">
      <AdminAdPackages />
      <header className="ss-head">
        <div className="ss-head__text">
          <h1 className="ss-head__title">{t.adminTitle}</h1>
          <p className="ss-head__lead">{t.adminLead}</p>
        </div>
      </header>

      {forbidden ? (
        <ForbiddenBlock
          title={messages.shell.forbiddenTitle}
          description={messages.shell.forbiddenBody}
        />
      ) : campaigns === null ? (
        <Panel>
          <RowSkeleton count={3} />
        </Panel>
      ) : campaigns.length === 0 ? (
        <EmptyBlock icon={<IconMegaphone size={24} />} title={t.emptyPending} />
      ) : (
        <>
          <Panel>
            <PanelBody>
              <label className="ss-label">
                {t.rejectReason}
                <input
                  value={reason}
                  suppressHydrationWarning
                  onChange={(event) => setReason(event.target.value)}
                />
              </label>
            </PanelBody>
          </Panel>
          <div className="ss-cards">
            {campaigns.map((campaign) => (
              <Panel key={campaign.publicId}>
                <PanelBody>
                  <AdPreview campaign={campaign} label={t.sponsored} />
                  <DescriptionList>
                    <DescriptionItem label={t.scope}>
                      {campaign.targetScope === 'province' ? t.province : t.district}
                    </DescriptionItem>
                    <DescriptionItem label={t.price}>
                      <span className="ss-money">{formatMoney(campaign.priceKurus, locale)}</span>
                    </DescriptionItem>
                  </DescriptionList>
                  <div className="ss-btn-row">
                    <button
                      type="button"
                      className="ss-button ss-button--primary ss-button--sm"
                      disabled={busy}
                      onClick={() => void run(() => approveAd(campaign.publicId))}
                    >
                      <IconCheck size={16} />
                      {t.approve}
                    </button>
                    <button
                      type="button"
                      className="ss-button ss-button--ghost ss-button--sm"
                      disabled={busy || reason.trim().length === 0}
                      onClick={() => void run(() => rejectAd(campaign.publicId, reason.trim()))}
                    >
                      <IconClose size={16} />
                      {t.reject}
                    </button>
                  </div>
                </PanelBody>
              </Panel>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
