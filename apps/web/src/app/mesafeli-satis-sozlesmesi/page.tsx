import type { Metadata } from 'next';
import { BusinessDetails, LegalDraftNotice } from '../../features/legal/business-details';
import {
  CancellationTerms,
  DigitalDeliveryTerms,
} from '../../features/legal/digital-service-terms';
import { LegalPage } from '../../features/legal/legal-page';
import { PurchaseSummary } from '../../features/legal/purchase-summary';
import styles from '../../features/legal/legal.module.css';

export const metadata: Metadata = {
  title: 'Mesafeli Satış Sözleşmesi',
  description:
    'SosyoSpark dijital hizmet satın alımlarına ilişkin mesafeli satış sözleşmesi taslağı.',
};

export default function Page() {
  return (
    <LegalPage
      title="Mesafeli Satış Sözleşmesi"
      lead="Dijital hizmetler için genel sözleşme taslağı."
    >
      <LegalDraftNotice />
      <h2>1. Taraflar</h2>
      <p>
        Satıcı/hizmet sağlayıcı bilgileri aşağıda, alıcı bilgileri ise ilgili satın alma işleminde
        belirtilir. Henüz kesinleşmeyen alanlar TODO olarak işaretlenmiştir. SosyoSpark marka adı,
        satıcının ticaret unvanı yerine geçmez.
      </p>
      <BusinessDetails />
      <h2>2. Konu ve işleme özel bilgiler</h2>
      <p>
        Bu taslak, SosyoSpark üzerinden seçilen dijital hizmetin elektronik ortamda satın alınması
        ve sunulmasına ilişkin esasları kapsar. Hizmetin adı, kapsamı, süresi, toplam bedeli,
        vergileri, varsa ek ücretleri ve alıcı bilgileri satın alma sırasında işleme özel olarak
        belirlenmelidir. Cüzdan yüklemesi, Premium üyelik veya etkinlik bileti satın alımıyla aynı
        işlem değildir.
      </p>
      <PurchaseSummary />
      <h2>3. Ödeme ve hizmetin sunulması</h2>
      <p>
        Satın alma bedeli ilgili işlem ekranında gösterilir. Platform içi bakiye kullanılan
        hizmetlerde tutar cüzdan üzerinden karşılanır; kartla bakiye yükleme üçüncü taraf ödeme
        sağlayıcısı iyzico üzerinden yürütülür. İşlem ve ödeme durumu platform kayıtlarından
        doğrulanır. Kullanıcı ödeme öncesinde sunulan hizmet bilgilerini ve işlem tutarını kontrol
        etmelidir.
      </p>
      <DigitalDeliveryTerms />
      <h2>4. İptal, cayma ve iade</h2>
      <CancellationTerms />
      <h2>5. Kişisel veriler ve güvenlik</h2>
      <p>
        Hesap, alıcı ve işlem bilgileri hizmetin sunulması, ödeme doğrulaması ve uygulanabilir yasal
        yükümlülükler kapsamında işlenir. Ayrıntılar Gizlilik sayfasında açıklanır. İşlem sırasında
        gerekli olmayan kart güvenlik kodu veya hesap parolası sözleşmeye eklenmemelidir.
      </p>
      <h2>6. Başvuru ve uyuşmazlıklar</h2>
      <p>
        Tüketicinin uygulanabilir mevzuat kapsamındaki başvuru ve uyuşmazlık çözüm hakları saklıdır.
        Bu taslak, yetkili tüketici hakem heyeti veya mahkemelere başvuru hakkını sınırlamaz ve
        doğrulanmamış bir yetkili yer ya da parasal sınır belirlemez.
      </p>
      <p className={styles.pending}>
        TODO: Başvuru usulü, uygulanabilir uyuşmazlık çözüm bilgileri, ön bilgilendirme, yürürlük
        tarihi, metin sürümü, işleme özel sözleşme nüshasının kullanıcıya sunulması ve onay kaydının
        sunucuda saklanması süreci hukuken ve teknik olarak tamamlanacak. Bu sayfanın görüntülenmesi
        veya ödeme düğmesine basılması tek başına bu taslağın onay kaydı değildir.
      </p>
    </LegalPage>
  );
}
