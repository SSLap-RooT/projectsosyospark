import type { PaymentReview, PaymentResults } from '@sosyospark/contracts';
import { formatDateTime, formatMoney } from '../../components/format';
import { InlineAlert } from '../../components/ui';
import styles from './payments.module.css';

type Summary = PaymentResults['items'][number];
const providerNames: Record<string, string> = {
  shopier: 'Shopier',
  google_play: 'Google Play',
  iyzico: 'iyzico',
  paytr: 'PayTR',
};
export function providerName(provider: string) {
  return providerNames[provider] ?? provider;
}
export function title(p: Summary) {
  switch (p.purpose) {
    case 'test':
      return '1 TL test ürünü';
    case 'participation_purchase':
      return (p.quantity ? p.quantity + ' ' : '') + 'Katılım hakkı';
    case 'premium_purchase':
      return p.durationDays ? 'Premium · ' + p.durationDays + ' gün' : 'Premium';
    case 'wallet_topup':
      return 'Bakiye yükleme';
    case 'ad_purchase':
      return 'Reklam';
    case 'auction_obligation':
      return 'İhale ödemesi';
    default:
      return 'Ödeme';
  }
}
export function account(p: Summary) {
  return (
    p.organization ||
    (p.username
      ? '@' + p.username
      : p.purpose === 'test'
        ? 'Hesaba bağlı değil'
        : 'Hesap bilgisi yok')
  );
}
export function total(p: Summary) {
  return p.currency === 'TRY'
    ? formatMoney(p.amountKurus)
    : formatMoney(p.amountKurus).replace('₺', p.currency);
}
function Fields({ items }: { items: [string, string | null | undefined][] }) {
  return (
    <dl className={styles.fields}>
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>
            <bdi>{value || '—'}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
type Order = NonNullable<PaymentReview['order']>;
function Contact({ contact, label }: { contact: Order['shippingInfo']; label: string }) {
  if (!contact) return null;
  return (
    <section>
      <h3>{label}</h3>
      <Fields
        items={[
          ['Ad soyad', [contact.firstName, contact.lastName].filter(Boolean).join(' ')],
          ['E-posta', contact.email],
          ['Telefon', contact.phone],
        ]}
      />
    </section>
  );
}
const outcomes = {
  verified: 'Sipariş doğrulandı. Bu ödeme için hak yalnızca bir kez tanımlanır.',
  test: '1 TL test ödemesi doğrulandı. Hesaba hak verilmedi.',
  unmatched:
    'Ödeme bir kayıtla eşleşmedi. Kod, ürün, tutar ve kodun süresini karşılaştırın. Bu kontrol hak vermedi.',
  invalid:
    'Sipariş doğrulanamadı. Ödeme durumunu, notu, ürün adedini ve iadeleri kontrol edin. Bu kontrol hak vermedi.',
  unavailable: 'Shopier ayrıntılarına şu anda ulaşılamıyor. Kayıtlı hesap bilgileri aşağıda.',
  record: '',
};
export function PaymentDetails({ review }: { review: PaymentReview }) {
  const { record: p, order: o, outcome } = review;
  const money = (value: string | null | undefined) =>
    value ? value.replace('.', ',') + ' ' + o?.currency : '—';
  return (
    <div className={styles.details}>
      {outcomes[outcome] ? (
        <InlineAlert tone={outcome === 'verified' || outcome === 'test' ? 'success' : 'warning'}>
          {outcomes[outcome]}
        </InlineAlert>
      ) : null}
      <div className={styles.hero}>
        <span>
          {p ? providerName(p.provider) : 'Shopier'} · {p ? title(p) : 'Sipariş'}
        </span>
        <strong>{p ? total(p) : money(o?.totals.total)}</strong>
        <span>
          {p?.refundedAt
            ? 'İade edildi'
            : p?.test
              ? 'Test ödemesi'
              : p
                ? 'Hesaba işlendi'
                : 'Hesaba işlenmedi'}
        </span>
      </div>
      {p && p.purpose !== 'test' ? (
        <section>
          <h3>SosyoSpark hesabı</h3>
          <Fields
            items={[
              ['Hedef hesap', account(p)],
              ...(p.organizationId
                ? [['İşletme numarası', p.organizationId] as [string, string]]
                : []),
              ['İşlemi başlatan', p.name],
              ['Kullanıcı adı', p.username ? '@' + p.username : null],
              ['Hesap e-postası', p.email],
            ]}
          />
        </section>
      ) : null}
      {o ? (
        <>
          <section>
            <h3>Sipariş notu</h3>
            <blockquote dir="auto">{o.note || 'Sipariş notu girilmemiş.'}</blockquote>
          </section>
          <Contact label="Shopier · Alıcı" contact={o.shippingInfo} />
          <Contact label="Shopier · Fatura iletişimi" contact={o.billingInfo} />
          {!o.shippingInfo && !o.billingInfo ? <p>Shopier alıcı bilgisi iletmedi.</p> : null}
          <section>
            <h3>Shopier siparişi</h3>
            <Fields
              items={[
                ['Sipariş numarası', o.id],
                ['Sipariş tarihi', formatDateTime(o.dateCreated)],
                [
                  'Ödeme',
                  o.paymentStatus === 'paid'
                    ? 'Ödendi'
                    : o.paymentStatus === 'unpaid'
                      ? 'Ödenmedi'
                      : 'Bilinmiyor',
                ],
                [
                  'Mağaza teslimatı',
                  o.status === 'fulfilled'
                    ? 'Tamamlandı'
                    : o.status === 'unfulfilled'
                      ? 'Bekliyor'
                      : null,
                ],
                ['Taksit', o.installments == null ? null : o.installments ? 'Evet' : 'Hayır'],
                ['Ara toplam', money(o.totals.subtotal)],
                ['İndirim', money(o.totals.discount)],
                ['Kargo', money(o.totals.shipping)],
                ['Genel toplam', money(o.totals.total)],
              ]}
            />
            {o.refundPendingOrPaid || o.hasReturns ? (
              <InlineAlert tone="warning">
                Shopier’de iade işlemi var. Güncel durumunu mağazadan kontrol edin.
              </InlineAlert>
            ) : null}
          </section>
          <section>
            <h3>Ürünler</h3>
            {o.lineItems.map((item, index) => (
              <div className={styles.line} key={item.productId + '-' + index}>
                <strong>
                  {item.title || 'Ürün'} · #{item.productId}
                </strong>
                <span>
                  {item.quantity} adet × {money(item.price)}
                </span>
              </div>
            ))}
          </section>
        </>
      ) : null}
      {p ? (
        <section>
          <h3>İşlem kaydı</h3>
          <Fields
            items={[
              ['Kayıt numarası', p.ref],
              ['Sipariş numarası', p.orderId],
              ['Ürün numarası', p.productId],
              ...(p.purpose !== 'test'
                ? [['İşlem başlangıcı', formatDateTime(p.createdAt)] as [string, string]]
                : []),
              [
                p.purpose === 'test' ? 'Test doğrulaması' : 'Hesaba işlenme',
                formatDateTime(p.recordedAt),
              ],
              ...(p.refundedAt
                ? [['İade tarihi', formatDateTime(p.refundedAt)] as [string, string]]
                : []),
            ]}
          />
          {p.provider === 'shopier' && !p.test ? (
            <>
              <h3>Sözleşme onayları</h3>
              {p.acceptedAt ? (
                <Fields
                  items={[
                    ['Mesafeli satış', formatDateTime(p.acceptedAt)],
                    ['Teslimat ve iade', formatDateTime(p.acceptedAt)],
                    ['Metin sürümü', p.version],
                  ]}
                />
              ) : (
                <p>Bu işlem için onay kaydı bulunmuyor.</p>
              )}
            </>
          ) : null}
        </section>
      ) : null}
      <small>Görüntüleme · {formatDateTime(review.checkedAt)} · Türkiye saati</small>
    </div>
  );
}
