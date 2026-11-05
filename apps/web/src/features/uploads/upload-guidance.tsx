'use client';

import {
  BADGE_IMAGE_MAX_BYTES,
  BUSINESS_IMAGE_MAX_BYTES,
  CAMPAIGN_UPLOAD_MAX_BYTES,
  MENU_UPLOAD_MAX_BYTES,
  PROFILE_IMAGE_MAX_BYTES,
  uploadPolicyResponseSchema,
  type UploadPolicyResponse,
} from '@sosyospark/contracts';
import { useEffect, useState } from 'react';
import { IconInfo } from '../../components/icons';
import type { Locale } from '../locale';

export type UploadKind =
  | 'avatar'
  | 'cover'
  | 'event'
  | 'businessCover'
  | 'gallery'
  | 'menu'
  | 'badge'
  | 'campaign'
  | 'ad'
  | 'post'
  | 'story'
  | 'showcase'
  | 'document';

const serviceLimits: Partial<Record<UploadKind, number>> = {
  avatar: PROFILE_IMAGE_MAX_BYTES,
  cover: PROFILE_IMAGE_MAX_BYTES,
  event: PROFILE_IMAGE_MAX_BYTES,
  businessCover: BUSINESS_IMAGE_MAX_BYTES,
  gallery: BUSINESS_IMAGE_MAX_BYTES,
  menu: MENU_UPLOAD_MAX_BYTES,
  badge: BADGE_IMAGE_MAX_BYTES,
  campaign: CAMPAIGN_UPLOAD_MAX_BYTES,
};

let pendingPolicy: Promise<UploadPolicyResponse> | null = null;
let cachedPolicy: { value: UploadPolicyResponse; until: number } | null = null;

export async function getUploadPolicy(): Promise<UploadPolicyResponse> {
  if (cachedPolicy && cachedPolicy.until > Date.now()) return cachedPolicy.value;
  if (!pendingPolicy) {
    pendingPolicy = fetch('/api/v1/uploads/policy', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('UPLOAD_POLICY_UNAVAILABLE');
        const value = uploadPolicyResponseSchema.parse(await response.json());
        cachedPolicy = { value, until: Date.now() + 60_000 };
        return value;
      })
      .finally(() => {
        pendingPolicy = null;
      });
  }
  return pendingPolicy;
}

export function uploadByteLimit(kind: UploadKind, policy: UploadPolicyResponse): number {
  if (kind === 'document') return policy.documentMaxBytes;
  if (kind === 'story') return policy.videoMaxBytes;
  return Math.min(policy.imageMaxBytes, serviceLimits[kind] ?? policy.imageMaxBytes);
}

const copy = {
  tr: {
    formats:
      'JPEG, PNG, WebP veya HEIC. Hangi formatta olursa olsun görsel otomatik olarak küçültülür.',
    documents: 'PDF, JPEG veya PNG.',
    maximum: 'Dosya başına en fazla {size}.',
    loading: 'Dosya boyutu sınırı yükleniyor…',
    unavailable: 'Dosya boyutu sınırı alınamadı.',
    retry: 'Tekrar dene',
    trigger: 'Yükleme kurallarını gör',
    recommendation: 'Önerilen çözünürlük: {size} piksel.',
    crop: 'Görsel ekrana sığdırılırken kenarlardan kırpılabilir; önemli içerikleri ortada tutun.',
    circle: 'Profil görseli daire içinde gösterilir; yüzü veya logoyu ortalayın.',
    minimum: 'En az {size} piksel.',
    maxEdge: 'Her kenar en fazla {size} piksel.',
    pixels: 'En fazla {size} megapiksel.',
    resize: 'Oranı korunarak en fazla {size} piksele küçültülür ve WebP olarak kaydedilir.',
    ad: 'Merkezden kırpılarak masaüstünde 640 × 360, mobilde 1080 × 608 piksel olarak kaydedilir.',
    document: 'Belgenin tüm köşeleri ve yazıları okunur olmalıdır.',
    optimize: 'Yükleme sırasında otomatik olarak küçültülür ve sıkıştırılır.',
    videoFormats: 'MP4, MOV veya FLV.',
    videoOptimize: 'Yükleme sırasında otomatik olarak küçültülür ve sıkıştırılır.',
  },
  en: {
    formats: 'JPEG, PNG, WebP or HEIC. Images are downsized automatically whatever the format.',
    documents: 'PDF, JPEG or PNG.',
    maximum: 'Up to {size} per file.',
    loading: 'Loading the file size limit…',
    unavailable: 'The file size limit could not be loaded.',
    retry: 'Retry',
    trigger: 'View upload rules',
    recommendation: 'Recommended resolution: {size} pixels.',
    crop: 'Edges may be cropped to fit the display; keep important content in the center.',
    circle: 'Profile images appear in a circle; center the face or logo.',
    minimum: 'At least {size} pixels.',
    maxEdge: 'Each edge must be at most {size} pixels.',
    pixels: 'Up to {size} megapixels.',
    resize: 'Resized proportionally to fit within {size} pixels and saved as WebP.',
    ad: 'Cropped from the center and saved at 640 × 360 pixels for desktop and 1080 × 608 for mobile.',
    document: 'All document corners and text should be clearly readable.',
    optimize: 'Downsized and compressed automatically while uploading.',
    videoFormats: 'MP4, MOV or FLV.',
    videoOptimize: 'Downsized and compressed automatically while uploading.',
  },
  de: {
    formats:
      'JPEG, PNG, WebP oder HEIC. Bilder werden unabhängig vom Format automatisch verkleinert.',
    documents: 'PDF, JPEG oder PNG.',
    maximum: 'Höchstens {size} pro Datei.',
    loading: 'Dateigrößenlimit wird geladen…',
    unavailable: 'Das Dateigrößenlimit konnte nicht geladen werden.',
    retry: 'Erneut versuchen',
    trigger: 'Upload-Regeln anzeigen',
    recommendation: 'Empfohlene Auflösung: {size} Pixel.',
    crop: 'Die Ränder können für die Anzeige zugeschnitten werden; wichtige Inhalte mittig platzieren.',
    circle: 'Profilbilder werden kreisförmig angezeigt; Gesicht oder Logo mittig platzieren.',
    minimum: 'Mindestens {size} Pixel.',
    maxEdge: 'Jede Kante darf höchstens {size} Pixel lang sein.',
    pixels: 'Höchstens {size} Megapixel.',
    resize: 'Proportional auf höchstens {size} Pixel verkleinert und als WebP gespeichert.',
    ad: 'Mittig zugeschnitten und als 640 × 360 Pixel für Desktop sowie 1080 × 608 für Mobilgeräte gespeichert.',
    document: 'Alle Ecken und Texte des Dokuments müssen gut lesbar sein.',
    optimize: 'Beim Hochladen automatisch verkleinert und komprimiert.',
    videoFormats: 'MP4, MOV oder FLV.',
    videoOptimize: 'Beim Hochladen automatisch verkleinert und komprimiert.',
  },
} as const;

const recommendations: Partial<Record<UploadKind, string>> = {
  avatar: '1024 × 1024',
  cover: '1600 × 600',
  event: '1600 × 900',
  businessCover: '1600 × 600',
  gallery: '1200 × 900',
  menu: '960 × 960',
  badge: '512 × 512',
  campaign: '1600 × 960',
  ad: '1920 × 1080',
  post: '1200 × 900',
  story: '1080 × 1920',
  showcase: '1200 × 1200',
};

export function formatUploadSize(bytes: number, locale: Locale): string {
  const unit = bytes >= 1024 * 1024 ? 'MiB' : bytes >= 1024 ? 'KiB' : 'B';
  const divisor = unit === 'MiB' ? 1024 * 1024 : unit === 'KiB' ? 1024 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(bytes / divisor)} ${unit}`;
}

/**
 * Upload rules shown next to a picker. The byte limit comes from the API so the
 * number can never drift from what the server actually accepts.
 */
export function UploadGuidance(props: {
  kind: UploadKind;
  locale?: Locale;
  id?: string;
  mode?: 'static' | 'disclosure';
}) {
  return <LegacyUploadGuidance {...props} mode={props.mode ?? 'static'} />;
}

export function LegacyUploadGuidance({
  kind,
  locale = 'tr',
  id,
  mode = 'disclosure',
}: {
  kind: UploadKind;
  locale?: Locale;
  id?: string;
  mode?: 'static' | 'disclosure';
}) {
  const [policy, setPolicy] = useState<UploadPolicyResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    void getUploadPolicy()
      .then((value) => {
        if (active) setPolicy(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const t = copy[locale];
  const size = (text: string, value: string | number) => text.replace('{size}', String(value));
  const isVideoKind = kind === 'story';
  const details: string[] = [
    kind === 'document' ? t.documents : isVideoKind ? t.videoFormats : t.formats,
  ];
  if (policy)
    details.push(size(t.maximum, formatUploadSize(uploadByteLimit(kind, policy), locale)));
  else details.push(failed ? t.unavailable : t.loading);
  details.push(isVideoKind ? t.videoOptimize : t.optimize);
  const recommended = recommendations[kind];
  if (recommended) details.push(size(t.recommendation, recommended));
  if (kind === 'campaign' || kind === 'ad') {
    details.push(size(t.minimum, kind === 'campaign' ? '400 × 240' : '320 × 180'));
    details.push(size(t.maxEdge, kind === 'campaign' ? 7680 : 8192));
    details.push(size(t.pixels, 40));
  }
  if (kind === 'menu') details.push(size(t.pixels, 40));
  if (kind === 'menu' || kind === 'badge' || kind === 'campaign') {
    details.push(
      size(
        t.resize,
        kind === 'menu' ? '960 × 960' : kind === 'badge' ? '512 × 512' : '1920 × 1920',
      ),
    );
  }
  if (kind === 'avatar') details.push(t.circle);
  else if (kind === 'ad') details.push(t.ad);
  else if (kind === 'document') details.push(t.document);
  else if (kind !== 'badge') details.push(t.crop);
  const summary = details.join(' ');
  if (mode === 'static') {
    return (
      <span id={id} className="ss-label__hint" style={{ display: 'block', fontWeight: 400 }}>
        {summary}
        {failed ? (
          <button
            type="button"
            className="ss-button ss-button--ghost ss-button--sm"
            style={{ minHeight: 44 }}
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t.retry}
          </button>
        ) : null}
      </span>
    );
  }
  return (
    <span id={id} className="ss-upload-guidance">
      {/* Kapalıyken de özet erişilebilir açıklamada bulunur: aria-describedby
          boşa düşmemeli, ekran okuyucu dönüştürme bilgisini almalıdır. */}
      <span className="ss-sr-only">{summary}</span>
      <button
        type="button"
        className="ss-upload-guidance__trigger"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <IconInfo size={14} aria-hidden="true" />
        <span>{t.trigger}</span>
      </button>
      {open ? (
        <span className="ss-upload-guidance__body" role="note">
          {summary}
          {failed ? (
            <button
              type="button"
              className="ss-button ss-button--ghost ss-button--sm"
              style={{ minHeight: 44 }}
              onClick={() => setAttempt((value) => value + 1)}
            >
              {t.retry}
            </button>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
