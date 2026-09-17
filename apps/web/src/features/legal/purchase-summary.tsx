import { formatMoney } from '../../components/format';
import styles from './legal.module.css';

/** Presentation only, not an API contract or evidence of payment/contract acceptance. */
export interface PurchaseSummaryData {
  kind: 'wallet_topup' | 'digital_service';
  serviceName: string;
  amountKurus: string | null;
  servicePeriod?: string;
  taxInformation?: string;
  reference?: string;
  buyer?: {
    fullName?: string;
    email?: string;
    phone?: string;
    address?: string;
  };
}

function pending(value: string | undefined, description: string) {
  return value?.trim() || `TODO: ${description} checkout sırasında doğrulanarak doldurulacak.`;
}

export function PurchaseSummary({ purchase }: { purchase?: PurchaseSummaryData }) {
  const amount = purchase?.amountKurus;
  const validAmount = amount && /^\d+$/.test(amount) && BigInt(amount) > 0n;
  return (
    <div>
      <p className={styles.pending}>
        {purchase?.kind === 'wallet_topup'
          ? 'Bu işlem cüzdan bakiyesi yüklemesidir; tek başına bir dijital hizmet satın alımı değildir.'
          : 'Hizmet ve alıcıya özel alanlar işlem sırasında doldurulur; bu sayfa tek başına bir satın alma oluşturmaz.'}{' '}
        Önizleme, ödeme doğrulaması veya sözleşme kabul kaydı değildir.
      </p>
      <dl className={styles.fields}>
        <div>
          <dt>İşlem / hizmet</dt>
          <dd>{pending(purchase?.serviceName, 'Seçilen hizmet')}</dd>
        </div>
        <div>
          <dt>Toplam işlem tutarı (TRY)</dt>
          <dd>
            {validAmount
              ? formatMoney(amount)
              : 'TODO: Geçerli işlem tutarı checkout sırasında belirlenecek.'}
          </dd>
        </div>
        <div>
          <dt>Vergi / ek ücret bilgisi</dt>
          <dd>
            {pending(purchase?.taxInformation, 'İşleme uygulanabilir vergi ve ek ücret dökümü')}
          </dd>
        </div>
        <div>
          <dt>Hizmet süresi / kapsamı</dt>
          <dd>{pending(purchase?.servicePeriod, 'Seçilen hizmetin süresi ve kapsamı')}</dd>
        </div>
        <div>
          <dt>Alıcı adı soyadı</dt>
          <dd>{pending(purchase?.buyer?.fullName, 'Alıcının doğrulanmış adı soyadı')}</dd>
        </div>
        <div>
          <dt>Alıcı e-posta adresi</dt>
          <dd>{pending(purchase?.buyer?.email, 'Alıcının e-posta adresi')}</dd>
        </div>
        <div>
          <dt>Alıcı telefonu</dt>
          <dd>{pending(purchase?.buyer?.phone, 'Alıcının telefonu')}</dd>
        </div>
        <div>
          <dt>Fatura / kayıt adresi</dt>
          <dd>{pending(purchase?.buyer?.address, 'Alıcının fatura / kayıt adresi')}</dd>
        </div>
        <div>
          <dt>İşlem referansı</dt>
          <dd>{pending(purchase?.reference, 'Sunucuda oluşturulan işlem referansı')}</dd>
        </div>
      </dl>
    </div>
  );
}
