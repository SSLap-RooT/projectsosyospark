'use client';
import { useState } from 'react';
import { Button, Dialog } from '@sosyospark/ui';
import type { Locale } from '../locale';
const copy = {
  tr: {
    title: 'Gönderiyi paylaş',
    close: 'Kapat',
    copy: 'Bağlantıyı kopyala',
    copied: 'Bağlantı kopyalandı.',
    instagram: 'Instagram / diğer uygulamalar',
    hint: 'Instagram’da paylaşmak için cihazının paylaş menüsünü kullan veya bağlantıyı kopyalayıp Instagram’a yapıştır.',
    error: 'Bağlantı kopyalanamadı. Aşağıdaki bağlantıyı seçip kopyalayabilirsin.',
    url: 'Gönderi bağlantısı',
  },
  en: {
    title: 'Share post',
    close: 'Close',
    copy: 'Copy link',
    copied: 'Link copied.',
    instagram: 'Instagram / other apps',
    hint: 'Use your device share menu or copy the link and paste it into Instagram.',
    error: 'Copy failed. Select and copy the link below.',
    url: 'Post link',
  },
  de: {
    title: 'Beitrag teilen',
    close: 'Schließen',
    copy: 'Link kopieren',
    copied: 'Link kopiert.',
    instagram: 'Instagram / andere Apps',
    hint: 'Nutze das Teilen-Menü deines Geräts oder kopiere den Link für Instagram.',
    error: 'Kopieren fehlgeschlagen. Kopiere den Link unten.',
    url: 'Beitragslink',
  },
} as const;
export function ExternalShareDialog({
  open,
  onOpenChange,
  locale,
  path,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: Locale;
  path: string;
}) {
  const t = copy[locale];
  const [notice, setNotice] = useState('');
  const url = typeof window === 'undefined' ? '' : new URL(path, window.location.origin).toString();
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice(t.copied);
    } catch {
      setNotice(t.error);
    }
  }
  async function nativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({ url });
      } catch (error) {
        if (!(error instanceof Error && error.name === 'AbortError')) await copyLink();
      }
    } else await copyLink();
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.title} closeLabel={t.close}>
      <div className="ss-stack">
        <div className="ss-btn-row">
          <a
            className="ss-button ss-button--secondary"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
          >
            Facebook
          </a>
          <a
            className="ss-button ss-button--secondary"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}`}
          >
            X
          </a>
          <Button variant="secondary" onClick={() => void nativeShare()}>
            {t.instagram}
          </Button>
          <Button onClick={() => void copyLink()}>{t.copy}</Button>
        </div>
        <p className="ss-muted-text">{t.hint}</p>
        <input
          className="ss-input"
          value={url}
          readOnly
          aria-label={t.url}
          onFocus={(event) => event.target.select()}
        />
        {notice ? <p role="status">{notice}</p> : null}
      </div>
    </Dialog>
  );
}
