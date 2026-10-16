'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from './cookie-consent.module.css';

const CONSENT_KEY = 'ss-cookie-consent-v1';

function hasAcceptedConsent(): boolean {
  try {
    return window.localStorage.getItem(CONSENT_KEY) === 'accepted';
  } catch {
    return false;
  }
}

function rememberConsent(): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, 'accepted');
  } catch {
    // The banner can still be dismissed for the current page when storage is unavailable.
  }
}

export function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (hasAcceptedConsent()) return;
    const controller = new AbortController();
    void fetch('/api/v1/auth/session', {
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return false;
        const value: unknown = await response.json();
        return Boolean(
          value && typeof value === 'object' && 'authenticated' in value && value.authenticated,
        );
      })
      .then((authenticated) => {
        if (!authenticated) setVisible(true);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setVisible(true);
      });
    return () => controller.abort();
  }, []);

  if (!visible) return null;

  return (
    <aside className={styles.banner} aria-label="Çerez bildirimi" role="dialog" aria-live="polite">
      <p>
        Oturum, güvenlik ve tercihlerinizi hatırlamak için gerekli çerezleri kullanıyoruz.
        Ayrıntılar için <Link href="/cerez-politikasi">Çerez Politikası</Link> sayfasını
        inceleyebilirsiniz.
      </p>
      <button
        type="button"
        onClick={() => {
          rememberConsent();
          setVisible(false);
        }}
      >
        Kabul et
      </button>
    </aside>
  );
}
