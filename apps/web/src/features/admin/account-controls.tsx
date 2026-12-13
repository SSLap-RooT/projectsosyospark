'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  closureQueueSchema,
  closureDecisionSchema,
  type ClosureDecision,
  closureReasons,
  evidenceRequestSchema,
  preservationSchema,
  type ClosureQueue,
} from '@sosyospark/contracts';
import { Panel, PanelBody } from '../../components/ui';

async function request(path: string, body?: object) {
  const response = await fetch('/api/v1/admin/' + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    credentials: 'include',
    ...(body
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  if (!response.ok)
    throw new Error(
      response.status === 403
        ? 'Yetkini ve şifreni kontrol et.'
        : response.status === 409
          ? 'Kayıt değişti. Listeyi yenile.'
          : response.status === 400
            ? 'Bilgileri kontrol et. Çok fazla mesaj varsa tarih aralığını daralt.'
            : 'İşlem tamamlanamadı. Lütfen tekrar dene.',
    );
  return response;
}

export function ClosureQueuePanel({ onChanged }: { onChanged: () => void }) {
  const [rows, setRows] = useState<ClosureQueue['requests']>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setError('');
    try {
      setRows(closureQueueSchema.parse(await (await request('account-closures')).json()).requests);
    } catch {
      setError('Kapatma talepleri yüklenemedi.');
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 60000);
    return () => clearInterval(timer);
  }, [refresh]);
  async function decide(row: ClosureQueue['requests'][number], decision: ClosureDecision) {
    const message =
      decision.decision === 'approve'
        ? ' hesabı kapatılacak. Oturumlar kapanacak. Yasal saklama engeli yoksa silme işlemi hemen başlayacak ve geri alınamayacak. Onaylıyor musun?'
        : ' hesabının talebi reddedilecek. Onaylıyor musun?';
    if (!window.confirm('@' + row.username + message)) return;
    setBusy(true);
    try {
      await request('account-closures/' + row.id, decision);
      await refresh();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel>
      <PanelBody>
        <details>
          <summary style={{ cursor: 'pointer', paddingBlock: 12 }}>
            Hesap kapatma talepleri · {rows.filter((r) => r.status === 'pending').length} bekleyen
            {rows.some(
              (r) =>
                r.status === 'pending' && Date.parse(r.replyDueAt) <= Date.now() + 7 * 86400000,
            )
              ? ' · Acil başvuru var'
              : ''}
          </summary>
          <button
            className="ss-button ss-button--secondary"
            disabled={busy}
            onClick={() => void refresh()}
          >
            Yenile
          </button>
          {!rows.length && !error ? <p>Bekleyen talep yok.</p> : null}
          {rows.map((r) => (
            <section key={r.id} style={{ paddingBlock: 14 }}>
              <strong>@{r.username}</strong> · {new Date(r.requestedAt).toLocaleString('tr-TR')}
              <p>{r.reason ? closureReasons[r.reason] : '—'}</p>
              {r.status === 'pending' ? (
                <ClosureDecisionForm
                  due={r.replyDueAt}
                  busy={busy}
                  submit={(decision) => void decide(r, decision)}
                />
              ) : (
                <p>
                  Kapalı · Silme sırasına alındı{' '}
                  {r.eraseAt ? new Date(r.eraseAt).toLocaleString('tr-TR') : '—'}
                </p>
              )}
              {r.preservedUntil ? (
                <p>
                  Yasal saklama bitişi {new Date(r.preservedUntil).toLocaleString('tr-TR')}. Bu
                  tarihten önce silinmez.
                </p>
              ) : null}
            </section>
          ))}
        </details>
        {error ? <p role="alert">{error}</p> : null}
      </PanelBody>
    </Panel>
  );
}

function ClosureDecisionForm({
  due,
  busy,
  submit,
}: {
  due: string;
  busy: boolean;
  submit: (value: ClosureDecision) => void;
}) {
  const [reject, setReject] = useState(false),
    [invalid, setInvalid] = useState(false);
  const left = Date.parse(due) - Date.now();
  return (
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const result = closureDecisionSchema.safeParse({
          ...Object.fromEntries(new FormData(event.currentTarget)),
          decision: reject ? 'reject' : 'approve',
        });
        setInvalid(!result.success);
        if (result.success) submit(result.data);
      }}
    >
      <p>
        <strong>
          {left <= 0
            ? 'Yanıt süresi geçti. Hemen inceleyin.'
            : left <= 86400000
              ? 'Son 24 saat.'
              : left <= 7 * 86400000
                ? 'Son hafta.'
                : ''}
        </strong>{' '}
        Son yanıt tarihi {new Date(due).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })}{' '}
        (Türkiye)
      </p>
      <fieldset disabled={busy} style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <legend>Başvuruyu sonuçlandır</legend>
        <label className="ss-label">
          Karar
          <select
            className="ss-control"
            value={reject ? 'reject' : 'approve'}
            onChange={(e) => {
              setReject(e.target.value === 'reject');
              setInvalid(false);
            }}
          >
            <option value="approve">Hesabı kapat ve silmeyi başlat</option>
            <option value="reject">Gerekçeli ret</option>
          </select>
        </label>
        {reject ? (
          <label className="ss-label">
            Kullanıcıya bildirilen ret gerekçesi
            <textarea
              className="ss-control"
              name="rejectionReason"
              minLength={15}
              maxLength={800}
              required
            />
          </label>
        ) : (
          <label className="ss-label">
            Üçüncü kişilere bildirim ve takip kaydı
            <input
              className="ss-control"
              name="recipientReview"
              placeholder="Kayıt numarası veya aktarım yok"
              minLength={3}
              maxLength={100}
              required
            />
          </label>
        )}
        <p>
          Gerekçeli yanıtı yazılı veya elektronik olarak iletin. Yalnızca gönderim kaydının
          referansını girin. Bu form e-posta göndermez.
        </p>
        <label className="ss-label">
          Gönderilen yanıtın kayıt numarası
          <input
            className="ss-control"
            name="responseReference"
            required
            minLength={3}
            maxLength={100}
          />
        </label>
        {invalid ? <p role="alert">Gerekçe ve kayıt bilgilerini kontrol edin.</p> : null}
        <button className="ss-button ss-button--primary" type="submit">
          {reject ? 'Reddet' : 'Onayla ve hesabı kapat'}
        </button>
      </fieldset>
    </form>
  );
}

export function JudicialExport({ userId }: { userId: string }) {
  const [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [hold, setHold] = useState(false);
  async function perform(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    const pass = form.elements.namedItem('password') as HTMLInputElement;
    pass.value = '';
    const body = (hold ? preservationSchema : evidenceRequestSchema).safeParse(data);
    if (!body.success) {
      setNotice(
        'Dosya numarası, şifre ve tarihleri kontrol et. En fazla 366 günlük aralık seçebilirsin.',
      );
      return;
    }
    if (
      !window.confirm(
        hold
          ? 'Bu hesap için belirtilen tarihe kadar yasal saklama kararı uygulansın mı?'
          : 'Bu kullanıcıya ait seçili kişisel veriler indirilecek. İşlem kayda alınır. Devam edilsin mi?',
      )
    )
      return;
    setNotice('');
    setBusy(true);
    try {
      const result = await request(
        'users/' + userId + (hold ? '/preservation' : '/evidence'),
        body.data,
      );
      if (hold) {
        setNotice('Saklama kararı kaydedildi.');
        return;
      }
      const bytes = await result.arrayBuffer();
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
      if (hash !== result.headers.get('X-Content-SHA256'))
        throw new Error('Dosya bütünlüğü doğrulanamadı.');
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sosyospark-' + userId + '-' + data.from + '-' + data.through + '.json';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setNotice('İndirme başlatıldı. SHA-256 ' + hash);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details style={{ marginBlock: 16 }}>
      <summary style={{ cursor: 'pointer', paddingBlock: 12 }}>
        Adli kayıtlar ve kullanıcı bilgileri
      </summary>
      <p>
        Yalnız yetkili resmî talep kapsamında kullan. Dosya numarası ve erişimin kaydedilir.
        Verileri korumalı bir konumda sakla.
      </p>
      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          void perform(e.currentTarget);
        }}
      >
        <fieldset disabled={busy} style={{ display: 'grid', gap: 12, minWidth: 0 }}>
          <label className="ss-label">
            İşlem
            <select
              className="ss-control"
              value={hold ? 'preserve' : 'download'}
              onChange={(e) => {
                setHold(e.target.value === 'preserve');
                setNotice('');
              }}
            >
              <option value="download">Kayıt indir</option>
              <option value="preserve">Yasal saklama kararı ekle</option>
            </select>
          </label>
          <label className="ss-label">
            Resmî dosya numarası
            <input
              className="ss-control"
              name="caseNumber"
              required
              minLength={3}
              maxLength={100}
            />
          </label>
          {hold ? (
            <>
              <p>
                Bu işlem hesap genelinde silmeyi erteler. Yalnızca hesabın tamamını kapsayan bir
                hukuki zorunluluk varsa kullanın. Yanıt süresi değişmez. Karar sona erdiğinde
                onaylanmış hesap otomatik işlenir.
              </p>
              <label className="ss-label">
                Hukuki dayanak ve kapsam
                <textarea
                  name="legalBasis"
                  className="ss-control"
                  required
                  minLength={15}
                  maxLength={400}
                />
              </label>
              <label className="ss-label">
                Saklama bitişi
                <input className="ss-control" type="date" name="until" required />
              </label>
            </>
          ) : (
            <>
              <label className="ss-label">
                Kapsam
                <select className="ss-control" name="scope">
                  <option value="profile">Güncel hesap ve profil bilgileri</option>
                  <option value="messages">Mesajlar</option>
                  <option value="profile_and_messages">Hesap bilgileri ve mesajlar</option>
                </select>
              </label>
              <p>
                Mesajlar seçildiğinde tarih aralığındaki gelen ve giden özel mesajlar, vitrin
                konuşmaları ve kullanıcının gönderdiği grup mesajları dahil edilir. Tarihler Türkiye
                saatine göre ve iki gün de dahil. Profil güncel durumdur.
              </p>
              <label className="ss-label">
                Başlangıç
                <input className="ss-control" type="date" name="from" required />
              </label>
              <label className="ss-label">
                Bitiş
                <input className="ss-control" type="date" name="through" required />
              </label>
            </>
          )}
          <label className="ss-label">
            Yönetici şifren
            <input
              type="password"
              name="password"
              className="ss-control"
              required
              autoComplete="current-password"
              maxLength={256}
            />
          </label>
          <button type="submit" className="ss-button ss-button--primary">
            {hold ? 'Saklama kararını kaydet' : 'JSON dosyasını indir'}
          </button>
        </fieldset>
      </form>
      {notice ? (
        <p role="status" style={{ overflowWrap: 'anywhere' }}>
          {notice}
        </p>
      ) : null}
    </details>
  );
}
