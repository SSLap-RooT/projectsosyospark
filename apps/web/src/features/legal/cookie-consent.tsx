'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dialog } from '@sosyospark/ui';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from '../locale';
import styles from './cookie-consent.module.css';

export const COOKIE_NOTICE_KEY = 'ss-cookie-notice-v2';
const PREFERENCES_EVENT = 'cookie-preferences-open';
const copy = {
  tr: {
    title: 'Çerezler ve gizliliğiniz',
    body: 'Oturumunuzu güvenle açmak ve seçtiğiniz tercihleri hatırlamak için çerezler ve tarayıcı depolaması kullanıyoruz. Harici analiz veya reklam takip çerezi kullanmıyoruz.',
    policy: 'Çerez Politikası',
    settings: 'Çerez tercihleri',
    understood: 'Anladım',
    essential: 'Oturum ve güvenlik',
    essentialBody:
      'Giriş ve hesap güvenliği için gereklidir. Bu panelden kapatılamaz; tarayıcınızdan engellenmesi bazı işlevleri durdurabilir.',
    preferences: 'Seçtiğiniz tercihler',
    preferencesBody:
      'Tema, dil ve bu bildirimin görülmesi gibi tercihler cihazınızda hatırlanır. Bu kayıtlar tarayıcı verileri temizlenerek kaldırılabilir.',
    optional: 'Harici analiz ve reklam takibi',
    optionalBody:
      'Kullanılmıyor. Etkinleştirilecek isteğe bağlı bir takip servisi bulunmadığından onay anahtarı gösterilmiyor.',
    done: 'Tamam',
    close: 'Kapat',
  },
  en: {
    title: 'Cookies and your privacy',
    body: 'We use cookies and browser storage for secure sign-in and to remember preferences you choose. We do not use external analytics or advertising-tracking cookies.',
    policy: 'Cookie policy',
    settings: 'Cookie preferences',
    understood: 'Understood',
    essential: 'Session and security',
    essentialBody:
      'Required for sign-in and account security. These cannot be disabled here; blocking them in your browser may prevent features from working.',
    preferences: 'Your chosen preferences',
    preferencesBody:
      'Your theme, language and this notice acknowledgement can be remembered on this device. Clear browser data to remove them.',
    optional: 'External analytics and advertising tracking',
    optionalBody:
      'Not in use. No consent switches are shown for tracking services that are not used.',
    done: 'Done',
    close: 'Close',
  },
  de: {
    title: 'Cookies und deine Privatsphäre',
    body: 'Wir verwenden Cookies und Browserspeicher für sichere Anmeldung und gewählte Einstellungen. Externe Analyse- oder Werbetracking-Cookies werden nicht verwendet.',
    policy: 'Cookie-Richtlinie',
    settings: 'Cookie-Einstellungen',
    understood: 'Verstanden',
    essential: 'Sitzung und Sicherheit',
    essentialBody:
      'Für Anmeldung und Kontosicherheit erforderlich. Hier nicht deaktivierbar; eine Sperre im Browser kann Funktionen verhindern.',
    preferences: 'Gewählte Einstellungen',
    preferencesBody:
      'Design, Sprache und die Kenntnisnahme dieses Hinweises können auf diesem Gerät gespeichert werden. Browserdaten lassen sich löschen.',
    optional: 'Externe Analyse und Werbetracking',
    optionalBody:
      'Nicht im Einsatz. Für nicht verwendete Trackingdienste werden keine Einwilligungsschalter angezeigt.',
    done: 'Fertig',
    close: 'Schließen',
  },
};

function hasAcknowledgedNotice(): boolean {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(COOKIE_NOTICE_KEY) ?? 'null');
    return Boolean(value && typeof value === 'object' && 'version' in value && value.version === 2);
  } catch {
    return false;
  }
}

function rememberNotice(): void {
  try {
    window.localStorage.setItem(
      COOKIE_NOTICE_KEY,
      JSON.stringify({ version: 2, acknowledgedAt: new Date().toISOString() }),
    );
  } catch {
    return;
  }
}

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const pathname = usePathname() ?? '/';
  const locale: Locale =
    pathname.startsWith('/en/') || pathname === '/en'
      ? 'en'
      : pathname.startsWith('/de/') || pathname === '/de'
        ? 'de'
        : 'tr';
  const text = copy[locale];

  useEffect(() => {
    setVisible(!hasAcknowledgedNotice());
    const open = () => {
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPreferencesOpen(true);
    };
    window.addEventListener(PREFERENCES_EVENT, open);
    return () => window.removeEventListener(PREFERENCES_EVENT, open);
  }, []);

  function acknowledge() {
    rememberNotice();
    setVisible(false);
    setPreferencesOpen(false);
  }
  return (
    <>
      {visible ? (
        <aside className={styles.banner} aria-label={text.title} aria-live="polite">
          <div>
            <strong>{text.title}</strong>
            <p>
              {text.body} <Link href="/cerez-politikasi">{text.policy}</Link>
            </p>
          </div>
          <div className={styles.actions}>
            <button
              type="button"
              className="ss-button ss-button--secondary"
              onClick={(event) => {
                opener.current = event.currentTarget;
                setPreferencesOpen(true);
              }}
            >
              {text.settings}
            </button>
            <button type="button" className="ss-button ss-button--primary" onClick={acknowledge}>
              {text.understood}
            </button>
          </div>
        </aside>
      ) : null}
      <Dialog
        open={preferencesOpen}
        onOpenChange={setPreferencesOpen}
        title={text.settings}
        description={text.body}
        closeLabel={text.close}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
        }}
      >
        <div className="ss-stack">
          <section>
            <h3>{text.essential}</h3>
            <p>{text.essentialBody}</p>
          </section>
          <section>
            <h3>{text.preferences}</h3>
            <p>{text.preferencesBody}</p>
          </section>
          <section>
            <h3>{text.optional}</h3>
            <p>{text.optionalBody}</p>
          </section>
          <Link href="/cerez-politikasi">{text.policy}</Link>
          <button type="button" className="ss-button ss-button--primary" onClick={acknowledge}>
            {text.done}
          </button>
        </div>
      </Dialog>
    </>
  );
}

export function CookiePreferencesButton({ locale = 'tr' }: { locale?: Locale }) {
  return (
    <button
      type="button"
      className={styles.footerButton}
      onClick={() => window.dispatchEvent(new Event(PREFERENCES_EVENT))}
    >
      {copy[locale].settings}
    </button>
  );
}
