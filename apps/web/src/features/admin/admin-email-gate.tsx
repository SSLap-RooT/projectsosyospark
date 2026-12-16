'use client';
import { AdminPageHeader } from './admin-page-header';
import { useCallback, useEffect, useState, type ReactNode, type FormEvent } from 'react';

const url = '/api/v1/auth/panel-verification';
export function AdminEmailGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'locked' | 'sent' | 'open' | 'failure'>('loading');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [code, setCode] = useState('');
  const refresh = useCallback(async () => {
    try {
      const res = await fetch(url, { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (data.verified === true) setState('open');
      else setState((old) => (old === 'sent' ? 'sent' : 'locked'));
    } catch {
      setState('failure');
    }
  }, []);
  useEffect(() => {
    void refresh();
    const lock = () => {
      setState('locked');
      setMessage('Doğrulama süreniz doldu. Yeni bir kod isteyin.');
    };
    window.addEventListener('admin-verification-required', lock);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 60000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('admin-verification-required', lock);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);
  useEffect(() => {
    if (remaining > 0) {
      const t = setTimeout(() => setRemaining((v) => v - 1), 1000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [remaining]);
  async function request(action: 'send' | 'confirm') {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(url + '/' + action, {
        credentials: 'include',
        cache: 'no-store',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'confirm' ? { code } : {}),
      });
      if (res.status === 429) {
        setRemaining(60);
        setMessage('Deneme sınırına ulaştınız. Lütfen birkaç dakika bekleyin.');
        return;
      }
      if (!res.ok) {
        setMessage(
          res.status === 401
            ? 'Oturum süreniz doldu. Yeniden giriş yapın.'
            : res.status === 429
              ? 'Çok fazla deneme yaptınız. Lütfen bekleyin.'
              : action === 'send'
                ? 'Kod gönderilemedi. Hesabınızın e-posta doğrulamasını kontrol edin ve yeniden deneyin.'
                : res.status >= 500
                  ? 'Doğrulama hizmetine ulaşılamıyor. Lütfen yeniden deneyin.'
                  : 'Kod yanlış veya süresi doldu. Son gelen kodu kontrol edin.',
        );
        return;
      }
      if (action === 'send') {
        setState('sent');
        setRemaining(60);
        setMessage('Kod, hesabınızın doğrulanmış e-posta adresine gönderildi.');
      } else await refresh();
    } catch {
      setMessage('Bağlantı kurulamadı. Lütfen tekrar deneyin.');
    } finally {
      setCode('');
      setBusy(false);
    }
  }
  if (state === 'open') return children;
  return (
    <main className="adm-verify">
      <AdminPageHeader locale="tr" title="Yönetici doğrulaması" />
      {state === 'loading' ? (
        <p role="status">Oturumunuz kontrol ediliyor…</p>
      ) : state === 'failure' ? (
        <>
          <p>Oturum kontrol edilemedi. Giriş yaptığınızdan emin olun.</p>
          <button className="ss-button" onClick={() => void refresh()}>
            Tekrar dene
          </button>
        </>
      ) : (
        <>
          <p>
            Yönetim paneline erişmek için hesabınıza bağlı e-posta adresine gelen altı haneli kodu
            girin. Kod beş dakika geçerlidir.
          </p>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!busy && code.length === 6) void request('confirm');
            }}
          >
            {state === 'sent' ? (
              <>
                <label htmlFor="panel-code">Doğrulama kodu</label>
                <input
                  id="panel-code"
                  className="ss-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  required
                />
                <button
                  type="submit"
                  className="ss-button ss-button--primary"
                  disabled={busy || code.length !== 6}
                >
                  Doğrula ve devam et
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="ss-button ss-button--ghost"
              disabled={busy || remaining > 0}
              onClick={() => void request('send')}
            >
              {remaining > 0
                ? 'Yeni kod için ' + remaining + ' saniye bekleyin'
                : state === 'sent'
                  ? 'Yeni kod gönder'
                  : 'E-posta ile kod gönder'}
            </button>
          </form>
          <p role="status">{message}</p>
        </>
      )}
      <a href="/">Ana sayfaya dön</a>
    </main>
  );
}
