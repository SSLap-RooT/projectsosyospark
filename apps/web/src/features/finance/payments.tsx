'use client';

import { useEffect, useState } from 'react';
import {
  paymentResults,
  paymentReview,
  type PaymentSearch,
  type PaymentRequest,
  type PaymentResults,
  type PaymentReview,
} from '@sosyospark/contracts';
import { DetailDrawer } from '../../components/detail-drawer';
import { IconCard, IconSearch, IconCheckCircle, IconChevronRight } from '../../components/icons';
import { InlineAlert } from '../../components/ui';
import { formatDateTime } from '../../components/format';
import type { Locale } from '../locale';
import { PaymentDetails, title, account, providerName, total } from './payment-details';
import { errors } from './shopier-errors';
import s from './payments.module.css';

async function post(path: string, body: PaymentRequest | PaymentSearch, signal?: AbortSignal) {
  const response = await fetch('/api/v1/admin/finance/shopier/' + path, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw new PaymentError(
      errors[data?.code] ??
        (response.status === 403
          ? 'Bu işlem için yönetici yetkinizi kontrol edin.'
          : 'İşlem tamamlanamadı. Bilgileri kontrol edip tekrar deneyin.'),
    );
  return data;
}
class PaymentError extends Error {}
const initial: PaymentSearch = { provider: 'all', search: '', page: 1 };
const headings = { tr: 'Yapılan Ödemeler', en: 'Payments', de: 'Zahlungen' };
export function AdminPaymentsPage({ locale = 'tr' }: { locale?: Locale }) {
  const [filter, setFilter] = useState(initial);
  const [list, setList] = useState<PaymentResults | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState<PaymentReview | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setList(null);
    setFailed(false);
    void post('payments', filter, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setList(paymentResults.parse(data));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [filter]);
  async function inspect(input: PaymentRequest) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const detail = paymentReview.parse(await post('review', input));
      setReview(detail);
      if (detail.outcome === 'verified' || detail.outcome === 'test')
        setFilter((f) => ({ ...f, page: 1 }));
    } catch (e) {
      setError(
        e instanceof PaymentError
          ? e.message
          : 'Ödeme ayrıntıları alınamadı. Lütfen tekrar deneyin.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.page}>
      <header>
        <h1>{headings[locale]}</h1>
        <p>Ödeme kayıtlarını inceleyin ve geciken Shopier siparişlerini kontrol edin.</p>
      </header>
      <section className={s.verify}>
        <div className={s.heading}>
          <IconCheckCircle size={22} />
          <h2>Sipariş doğrulama</h2>
        </div>
        <div className={s.switcher}>
          {['Gerçek sipariş', '1 TL test siparişi'].map((label, i) => (
            <button
              type="button"
              key={label}
              disabled={busy}
              aria-pressed={test === (i === 1)}
              onClick={() => {
                setTest(i === 1);
                setError('');
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p>
          {test
            ? 'Tek bir dijital ürün içeren, sipariş notu SS-TEST olan 1,00 TL tutarındaki ödemeyi kontrol eder. Hesaba hak vermez.'
            : 'Siparişler otomatik kontrol edilir. Buradan yeniden doğruladığınızda kod, ürün, adet, tutar ve süre eşleşirse hak hesaba bir kez eklenir.'}
        </p>
        <form
          key={String(test)}
          className={s.form}
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const orderId = String(data.get('order'));
            void inspect(
              test
                ? { action: 'checkTestOrder', orderId, productId: String(data.get('product')) }
                : { action: 'verify', orderId },
            );
          }}
        >
          <label>
            Shopier sipariş numarası
            <input
              name="order"
              required
              inputMode="numeric"
              maxLength={40}
              pattern="[1-9][0-9]{0,39}"
              placeholder="Sipariş numarasını girin"
            />
          </label>
          {test ? (
            <label>
              Test ürün numarası
              <input
                name="product"
                required
                inputMode="numeric"
                maxLength={40}
                pattern="[1-9][0-9]{0,39}"
              />
            </label>
          ) : null}
          <button disabled={busy} className="ss-button ss-button--primary">
            {test ? 'Test siparişini kontrol et' : 'Siparişi doğrula'}
          </button>
        </form>
      </section>
      {busy ? <p role="status">Ödeme bilgileri kontrol ediliyor…</p> : null}
      {error ? <InlineAlert>{error}</InlineAlert> : null}
      <section className={s.panel}>
        <div className={s.heading}>
          <IconCard size={23} />
          <h2>Ödeme geçmişi</h2>
        </div>
        <form
          className={s.form}
          role="search"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setFilter({
              provider: data.get('provider') as PaymentSearch['provider'],
              search: String(data.get('search')).trim(),
              page: 1,
            });
          }}
        >
          <label>
            Ödeme ara
            <input
              type="search"
              name="search"
              maxLength={120}
              placeholder="Sipariş, hesap, e-posta, işletme"
            />
          </label>
          <label>
            Ödeme kanalı
            <select name="provider">
              <option value="all">Tüm kanallar</option>
              {['shopier', 'google_play', 'iyzico', 'paytr'].map((p) => (
                <option key={p} value={p}>
                  {providerName(p)}
                </option>
              ))}
            </select>
          </label>
          <button className="ss-button ss-button--secondary">
            <IconSearch size={16} /> Ara
          </button>
        </form>
        {failed ? (
          <InlineAlert>Kayıtlar yüklenemedi. Tekrar aramayı deneyin.</InlineAlert>
        ) : !list ? (
          <p role="status">Ödemeler yükleniyor…</p>
        ) : !list.items.length ? (
          <p role="status">Bu ölçütlere uygun ödeme bulunamadı.</p>
        ) : (
          <>
            <div className={s.rows}>
              {list.items.map((p) => (
                <button
                  key={p.ref}
                  disabled={busy}
                  aria-haspopup="dialog"
                  type="button"
                  className={s.row}
                  onClick={() => void inspect({ action: 'view', ref: p.ref })}
                >
                  <span>
                    <strong>{title(p)}</strong>
                    <small>{account(p)}</small>
                  </span>
                  <span>
                    <strong>{providerName(p.provider)}</strong>
                    <small>{p.orderId ? '#' + p.orderId : '—'}</small>
                  </span>
                  <span>
                    <span className={p.test || p.refundedAt ? s.neutral : s.paid}>
                      {p.refundedAt ? 'İade edildi' : p.test ? 'Test' : 'Tamamlandı'}
                    </span>
                    <small>{formatDateTime(p.recordedAt)}</small>
                  </span>
                  <strong className={s.amount}>{total(p)}</strong>
                  <IconChevronRight size={18} />
                </button>
              ))}
            </div>
          </>
        )}
        {list && (filter.page > 1 || list.more) ? (
          <div className={s.pagination}>
            <button
              className="ss-button ss-button--secondary"
              disabled={filter.page === 1}
              onClick={() => setFilter({ ...filter, page: filter.page - 1 })}
            >
              Önceki
            </button>
            <span>Sayfa {filter.page}</span>
            <button
              className="ss-button ss-button--secondary"
              disabled={!list.more}
              onClick={() => setFilter({ ...filter, page: filter.page + 1 })}
            >
              Sonraki
            </button>
          </div>
        ) : null}
      </section>
      <DetailDrawer
        open={!!review}
        onOpenChange={(open) => {
          if (!open) setReview(null);
        }}
        title="Ödeme ayrıntıları"
        description="Sipariş ve hesap bilgileri"
        closeLabel="Kapat"
        wide
      >
        {review ? <PaymentDetails review={review} /> : null}
      </DetailDrawer>
    </div>
  );
}
