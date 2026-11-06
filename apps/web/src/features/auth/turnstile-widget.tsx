'use client';

import { useEffect, useRef } from 'react';

/** Sunucunun beklediği Turnstile eylem adı (`auth.service.ts` ile aynı). */
const TURNSTILE_ACTION = 'register';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SCRIPT_ID = 'cf-turnstile-script';

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action?: string;
      theme?: 'light' | 'dark' | 'auto';
      language?: string;
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Cloudflare Turnstile — görünmez/etkileşimsiz doğrulama.
 *
 * Site anahtarı tanımlı değilse hiçbir şey basılmaz ve form captcha jetonu
 * göndermez; sunucu da anahtar yoksa doğrulamayı atlar. Yani anahtar yokken
 * akış bozulmaz, anahtar varken hem istemci hem sunucu tarafı zorunlu olur.
 * `resetSignal` her değiştiğinde jeton geçersizleştiği için widget sıfırlanır
 * (Turnstile jetonları tek kullanımlıktır).
 */
export function TurnstileWidget({
  siteKey,
  locale,
  resetSignal,
  onToken,
  onExpire,
}: {
  siteKey: string;
  locale: string;
  resetSignal: number;
  onToken: (token: string) => void;
  onExpire: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const callbacksRef = useRef({ onToken, onExpire });
  callbacksRef.current = { onToken, onExpire };

  useEffect(() => {
    let cancelled = false;

    function render() {
      const api = window.turnstile;
      const container = containerRef.current;
      if (cancelled || !api || !container || widgetIdRef.current) return;
      widgetIdRef.current = api.render(container, {
        sitekey: siteKey,
        theme: 'auto',
        language: locale,
        // Sunucu token'ı hem alan adına hem de bu eyleme bağlar; eşleşmezse
        // doğrulama reddedilir (denetim BULGU-03).
        action: TURNSTILE_ACTION,
        callback: (token) => callbacksRef.current.onToken(token),
        'expired-callback': () => callbacksRef.current.onExpire(),
        'error-callback': () => callbacksRef.current.onExpire(),
      });
    }

    if (window.turnstile) {
      render();
    } else if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.addEventListener('load', render);
      document.head.appendChild(script);
    } else {
      const script = document.getElementById(SCRIPT_ID);
      script?.addEventListener('load', render);
    }

    return () => {
      cancelled = true;
      const id = widgetIdRef.current;
      if (id && window.turnstile) {
        window.turnstile.remove(id);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, locale]);

  useEffect(() => {
    const id = widgetIdRef.current;
    if (id && window.turnstile) {
      window.turnstile.reset(id);
    }
  }, [resetSignal]);

  return <div className="auth-turnstile" ref={containerRef} />;
}
