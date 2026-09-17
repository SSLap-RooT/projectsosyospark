import type { Metadata } from 'next';
import { BusinessDetails, LegalDraftNotice } from '../../features/legal/business-details';
import { LegalPage } from '../../features/legal/legal-page';
import styles from '../../features/legal/legal.module.css';

export const metadata: Metadata = {
  title: 'Gizlilik',
  description:
    'SosyoSpark hesabı, profil, güvenlik ve ödeme süreçlerinde kişisel veriler hakkında bilgi.',
};

export default function Page() {
  return (
    <LegalPage
      title="Gizlilik"
      lead="Kişisel veriler, platform kullanımı ve güvenlik hakkında bilgilendirme."
    >
      <LegalDraftNotice />
      <h2>Kapsam ve veri sorumlusu</h2>
      <p>
        Bu metin, SosyoSpark hesabı oluşturulması ve platform hizmetlerinin kullanılması sırasında
        işlenen kişisel verilere ilişkin genel çerçeveyi açıklar. SosyoSpark marka adıdır; veri
        sorumlusunun kimlik ve iletişim bilgileri aşağıda yer alır. Henüz kesinleşmeyen alanlar TODO
        olarak belirtilmiştir.
      </p>
      <BusinessDetails />
      <h2>İşlenen veri kategorileri ve kullanım amaçları</h2>
      <ul>
        <li>
          Hesap ve profil: ad, kullanıcı adı, e-posta, kimlik doğrulama bilgileri, profil görseli ve
          kullanıcının eklediği profil alanları; hesap oluşturma, oturum açma ve profil
          hizmetlerinin sunulması için kullanılır.
        </li>
        <li>
          Konum ve görünürlük: seçilen il/ilçe ve görünürlük tercihleri, yerel içerik ve erişim
          kurallarının uygulanmasında kullanılır. Profil görünürlüğü ve içerik erişimi ilgili
          ayarlara ve platform kurallarına bağlıdır.
        </li>
        <li>
          Platform etkileşimleri: paylaşımlar, yorumlar, mesajlaşma, arkadaşlık, grup ve etkinlik
          katılımı, bildirim tercihleri ve şikâyetler; ilgili özelliğin çalışması, iletişim ve
          moderasyon süreçlerinde işlenir.
        </li>
        <li>
          Güvenlik ve teknik kayıtlar: oturum, IP adresi, cihaz/tarayıcı bilgileri ve işlem
          kayıtları; yetkilendirme, kötüye kullanımın önlenmesi, hata inceleme ve hesap güvenliği
          amaçlarıyla işlenebilir.
        </li>
        <li>
          Finansal işlemler: yükleme veya satın alma tutarı, işlem referansı, ödeme durumu, cüzdan
          hareketleri ve gerekli faturalama bilgileri; ödemelerin doğrulanması, hizmet sunumu,
          muhasebe ve yasal yükümlülükler için kullanılır.
        </li>
      </ul>
      <h2>Ödemeler ve üçüncü taraf sağlayıcılar</h2>
      <p>
        Mevcut kartla bakiye yükleme akışında üçüncü taraf ödeme sağlayıcısı iyzico kullanılır. Kart
        bilgileri sağlayıcının ödeme sayfasında girilir. SosyoSpark ödeme formu, bu işlem için
        kimlik numarası, cep telefonu ve fatura/kayıt adresi ister; gerekli alıcı ve işlem bilgileri
        ödeme başlatılırken sağlayıcıya iletilir. Sağlayıcı kendi hizmetleri kapsamında kişisel veri
        işleyebilir; ödeme ekranında sunduğu bilgilendirmeler ayrıca incelenmelidir.
      </p>
      <p>
        Hizmetin yürütülmesi için barındırma, depolama ve e-posta gibi teknik hizmet sağlayıcıları
        ile gerekli veriler paylaşılabilir. Yetkili kurumlara yapılan aktarımlar yasal yükümlülükler
        kapsamında değerlendirilir. Tam kart numarası, kart güvenlik kodu veya parola destek
        taleplerine eklenmemelidir.
      </p>
      <h2>Çerezler ve tarayıcı depolaması</h2>
      <p>
        Oturumun sürdürülmesi için oturum çerezi, görünüm tercihi gibi işlevler için tarayıcı
        depolaması kullanılır. PWA altyapısı güvenli statik kaynaklar için önbellek kullanır;
        authenticated API yanıtları, finansal işlemler ve özel ödeme verileri bu önbelleğin
        kapsamına alınmaz. Tarayıcıdan çerezlerin kaldırılması oturumu veya tercihleri
        etkileyebilir.
      </p>
      <p className={styles.pending}>
        TODO: Çerez/depolama envanteri; adları, amaçları, sağlayıcıları ve saklama süreleriyle
        doğrulanarak tamamlanacak. Analitik veya reklam amaçlı zorunlu olmayan çerezler kullanılırsa
        uygulanabilir onay ve tercih yönetimi ayrıca sağlanacak.
      </p>
      <h2>Hukuki sebepler, saklama ve güvenlik</h2>
      <p>
        Verilerin işlenmesinde amaçla sınırlılık, veri minimizasyonu ve yetkili erişim esastır.
        Saklama ve silme süreçleri, hizmetin gereksinimleri ile uygulanabilir yasal yükümlülükler
        birlikte değerlendirilerek belirlenmelidir. Hesap kullanımının sona ermesi, saklanması yasal
        olarak gerekli finansal veya güvenlik kayıtlarının derhal silineceği anlamına gelmez.
      </p>
      <p className={styles.pending}>
        TODO: Veri kategorisi bazında toplama yöntemi ve KVKK kapsamındaki hukuki sebepler,
        saklama/imha süreleri, alıcı grupları, hizmet sağlayıcıları, varsa yurt dışı aktarım
        mekanizmaları ve teknik/idari tedbirler hukuk danışmanı ile doğrulanacak.
      </p>
      <h2>Haklarınız ve başvuru</h2>
      <p>
        KVKK kapsamında kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi
        isteme, işleme amacını ve amaca uygun kullanımı öğrenme, aktarılan üçüncü kişileri bilme,
        eksik veya yanlış verilerin düzeltilmesini isteme, kanuni şartlar oluştuğunda silme veya yok
        etme ve bu işlemlerin verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme haklarınız
        bulunur. Münhasıran otomatik sistemlerle analiz sonucu aleyhinize çıkan sonuca itiraz
        edebilir ve kanuna aykırı işleme nedeniyle zararın giderilmesini talep edebilirsiniz.
      </p>
      <p className={styles.pending}>
        TODO: Veri sorumlusuna başvuru kanalı, kimlik doğrulama yöntemi ve uygulanabilir yanıt
        prosedürü doldurulacak. Metnin yürürlük tarihi ve sürümü nihai hukuki incelemeden sonra
        belirlenecek. Bu taslak hakların kullanılmasına ilişkin ek bir sınırlama getirmez.
      </p>
    </LegalPage>
  );
}
