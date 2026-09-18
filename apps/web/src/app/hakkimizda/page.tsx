import type { Metadata } from 'next';
import { BusinessDetails } from '../../features/legal/business-details';
import { LegalPage } from '../../features/legal/legal-page';

export const metadata: Metadata = {
  title: 'Hakkımızda',
  description: 'SosyoSpark’ın amacı, yerel topluluk yaklaşımı ve dijital hizmet kapsamı.',
};

export default function Page() {
  return (
    <LegalPage title="Hakkımızda" lead="Yaşadığın yerle daha güçlü bağlar kurmak için SosyoSpark.">
      <h2>SosyoSpark nedir?</h2>
      <p>
        SosyoSpark, Türkiye odaklı, mobil öncelikli bir yerel sosyal platformdur. İnsanların
        yaşadıkları il ve ilçelerdeki toplulukları keşfetmelerini, sosyal içerikleri takip
        etmelerini ve ortak ilgi alanları etrafında bir araya gelmelerini amaçlar.
      </p>
      <h2>Amacımız</h2>
      <p>
        Dijital iletişimi yerel yaşama bağlamak; kullanıcılar, topluluklar, işletmeler ve kuruluşlar
        arasında anlamlı etkileşimleri desteklemek istiyoruz. Yerel keşif, arkadaşlık, grup ve
        etkinlik deneyimleri bu yaklaşımın temelini oluşturur.
      </p>
      <h2>Hizmet kapsamı</h2>
      <p>
        Platform; kullanıcı hesabı ve profil yönetimi, sosyal paylaşımlar, arkadaşlık ve mesajlaşma,
        gruplar, etkinlik keşfi ve katılımı, işletme ve kuruluş sayfaları gibi özellikler sunar.
        Erişim, hesap türü, konum, görünürlük tercihleri ve ilgili özelliğin kullanım koşullarına
        göre farklılık gösterebilir.
      </p>
      <p>
        Ücretli hizmetler arasında Premium üyelik, ücretli etkinlik katılımı ve işletmelere yönelik
        reklam olanakları bulunur. Sunulan seçenekler, fiyatlar ve kapsam ilgili hizmet ekranında
        gösterilir. Cüzdana bakiye yüklenmesi, bir hizmetin ayrıca satın alınmasından farklı bir
        işlemdir. Kart ödemeleri üçüncü taraf ödeme sağlayıcısının altyapısında yürütülür.
      </p>
      <h2>Güvenlik ve topluluk yaklaşımı</h2>
      <p>
        Hesap güvenliği, kişisel veri gizliliği ve coğrafi görünürlük kuralları ürünün temel
        parçalarıdır. Şikâyet, engelleme ve moderasyon araçları, kullanıcıların platformdaki
        etkileşimlerini yönetmelerine yardımcı olur.
      </p>
      <h2>İşletmeci ve iletişim bilgileri</h2>
      <p>
        SosyoSpark platformun marka adıdır. İşletmeci ve iletişim bilgileri aşağıda yer alır; henüz
        kesinleşmeyen alanlar TODO olarak belirtilmiştir. Marka adı bir şirket unvanı yerine
        kullanılmamıştır.
      </p>
      <BusinessDetails />
    </LegalPage>
  );
}
