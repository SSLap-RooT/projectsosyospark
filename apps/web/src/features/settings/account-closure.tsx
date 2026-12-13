'use client';
import { useState, useEffect } from 'react';
import { closureReasons, closureResponseSchema, type ClosureStatus } from '@sosyospark/contracts';
import { Panel, PanelBody } from '../../components/ui';
const base = '/api/v1/account/closure';
export function AccountClosure() {
  const [open, setOpen] = useState(false),
    [request, setRequest] = useState<ClosureStatus | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    void fetch(base, { credentials: 'include', cache: 'no-store', signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const result = closureResponseSchema.parse(await r.json());
        if (!abort.signal.aborted) {
          setRequest(result.request);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setError('Hesap talebi kontrol edilemedi. Sayfayı yenileyebilirsin.');
      });
    return () => abort.abort();
  }, []);
  async function submit(path: string, body: object) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setError(
          response.status === 403
            ? 'Şifreni kontrol et.'
            : response.status === 409
              ? 'Talebin durumu değişti. Sayfayı yenile.'
              : 'İşlem tamamlanamadı. Biraz sonra tekrar dene.',
        );
        return;
      }
      setRequest(closureResponseSchema.parse(await response.json()).request);
      setOpen(false);
    } catch {
      setError('İşlem tamamlanamadı. Bağlantını kontrol et.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel>
      <PanelBody>
        <h2 id="hesap-kapatma" style={{ scrollMarginTop: '6rem' }}>
          Hesabımı kapat
        </h2>
        {error ? <p role="alert">{error}</p> : null}
        {request?.status === 'pending' ? (
          <>
            <p role="status">
              Talebin yönetici onayı bekliyor. Son yanıt tarihi{' '}
              {new Date(request.replyDueAt).toLocaleDateString('tr-TR')}. Onaylanana kadar hesabını
              kullanabilir veya talebi geri çekebilirsin.
            </p>
            <button
              type="button"
              className="ss-button ss-button--secondary"
              disabled={busy}
              onClick={() => void submit(base + '/' + request.id + '/cancel', {})}
            >
              Talebimi geri çek
            </button>
          </>
        ) : (
          <>
            {request?.status === 'cancelled' ? <p role="status">Talebin geri çekildi.</p> : null}
            {request?.status === 'rejected' ? (
              <p role="status">
                Önceki talebin onaylanmadı. Hesabın açık. {request.rejectionReason}
              </p>
            ) : null}
            {!open ? (
              <button
                className="ss-button ss-button--secondary"
                type="button"
                disabled={!loaded}
                onClick={() => setOpen(true)}
              >
                Hesabımı kapat
              </button>
            ) : (
              <form
                method="post"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  e.currentTarget.reset();
                  void submit(base, {
                    reason: data.get('reason'),
                    password: data.get('password'),
                    confirmed: data.get('confirm') === 'on',
                  });
                }}
              >
                <p>
                  Talebin başvuru tarihinden itibaren en kısa sürede ve en geç 30 gün içinde
                  sonuçlandırılır. Yönetici onayladığında tüm oturumların kapanır ve silme işlemi
                  başlar. Hesap bilgilerin, gönderdiğin mesajlar ve paylaşımların silinir veya
                  kimliğinden ayrılır. Saklanması zorunlu kayıtlar yasal dayanakları sürdüğü ölçüde
                  korunur. Karar sana yazılı veya elektronik olarak bildirilir.
                </p>
                <fieldset disabled={busy}>
                  <legend>Hesabını neden kapatmak istiyorsun?</legend>
                  {Object.entries(closureReasons).map(([value, title]) => (
                    <label
                      key={value}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44 }}
                    >
                      <input type="radio" name="reason" value={value} required />
                      {title}
                    </label>
                  ))}
                </fieldset>
                <label className="ss-label">
                  Mevcut şifren
                  <input
                    name="password"
                    className="ss-control"
                    type="password"
                    autoComplete="current-password"
                    maxLength={256}
                    required
                  />
                </label>
                <label style={{ display: 'flex', gap: 10, paddingBlock: 16 }}>
                  <input type="checkbox" name="confirm" required />
                  Hesabımın kapatılmasını ve kişisel verilerimin silinmesini istiyorum.
                </label>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button type="submit" disabled={busy} className="ss-button ss-button--primary">
                    Talebi gönder
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="ss-button ss-button--secondary"
                    onClick={() => {
                      setError('');
                      setOpen(false);
                    }}
                  >
                    Vazgeç
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </PanelBody>
    </Panel>
  );
}
