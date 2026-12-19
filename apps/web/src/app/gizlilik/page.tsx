import Link from 'next/link';
import type { Metadata } from 'next';
import { BusinessDetails, LegalDraftNotice } from '../../features/legal/business-details';
import { LegalPage } from '../../features/legal/legal-page';

export const metadata: Metadata = {
  title: 'Gizlilik',
  alternates: { canonical: '/gizlilik' },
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
        sorumlusunun kimlik ve iletişim bilgileri aşağıda yer alır.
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
          Finansal işlemler: satın alma tutarı, işlem referansı, ödeme durumu, Katılım Hakkı
          hareketleri ve gerekli faturalama bilgileri; ödemelerin doğrulanması, hizmet sunumu,
          muhasebe ve yasal yükümlülükler için kullanılır.
        </li>
      </ul>
      <h2>Canlı Harita ve isteğe bağlı paylaşım</h2>
      <p>
        Haritadaki mavi nokta cihazınızda gösterilir. Arkadaşlara yaklaşık konum paylaşımı ve
        işletme sayımı ayrı izinlere bağlıdır. Sayım için hassas konum sunucuya iletilir. Aynı
        işletmede en az 10 dakika kaldığınızda, tek kişi olsanız da tam sayıya dahil olursunuz.
        Adınız varsayılan olarak gizlidir.
      </p>
      <p>
        Adınızı ayrıca paylaşmayı seçerseniz işletmeyle aynı il ve ilçedeki üyeler, arkadaşınız
        olmasalar da adınızı ve bulunduğunuz işletmeyi görebilir. Gizledikleriniz ve engellenenler
        adınızı göremez. Ayrı izin verirseniz uygulama arka plandayken veya ekran kilitliyken de
        konum güncellenir. Ayarlardan Hayalet modunu açarak paylaşımı ve sayımı durdurabilirsiniz.
      </p>
      <p>
        Canlı eşleşmeler son ölçümden itibaren en geç 185 saniyede geçersiz olur. Geçmiş yoğunluk
        bilgisi kimlik içermeyen aralıklarla 28 gün saklanır.
      </p>
      <h2>Etkinliklerde GPS doğrulaması</h2>
      <p>
        Android uygulamasında etkinliğe özel onay verirseniz hassas konumunuz yaklaşık dakikada bir
        sunucuya iletilir. Arka planda veya ekran kilitliyken ölçüm için ayrıca seçim yaparsınız. Bu
        işlem Canlı Harita tercihlerinden bağımsızdır. Etkinlik sayfasından durdurabilirsiniz.
      </p>
      <p>
        Sunucu, konumunuzu etkinlik alanıyla karşılaştırır. Katılımcı koordinatları kaydedilmez ve
        düzenleyene gösterilmez. İlerlemeniz geçici olarak tutulur. Doğrulanmış katılımınız, zamanı
        ve yöntemi kaydedilir. Sahte konum bildirimi güvenlik olaylarına eklenir.
      </p>
      <h2>Güvenlik olayları</h2>
      <p>
        Şüpheli veya yoğun istekler ve giriş denemeleri için IP, tarayıcının bildirdiği ürün ve
        sürüm, yanıt durumu ve doğrulanmış oturum varsa hesap bilgileri kaydedilir. Ayrıntılı
        olaylar yalnızca süper yöneticilere açıktır ve 30 gün sonunda otomatik temizlenir. Yönetici
        işlem geçmişi ayrı tutulur.
      </p>
      <h2>Ödemeler ve üçüncü taraf sağlayıcılar</h2>
      <p>
        Web üzerinden Katılım Hakkı ve Premium satın alımlarında ödeme sağlayıcısı Shopier
        kullanılır. Kart bilgileri Shopier ödeme sayfasında girilir. Siparişi doğru hesaba bağlamak
        için SosyoSpark’ın verdiği tek kullanımlık kodu sipariş notuna ekleyin. Ödemeyi doğrulamak
        için Shopier siparişleri kontrol edilir. Sipariş numarası, ürün, tutar, işlem zamanı ve
        ödeme durumu kodla eşleştirilir. Sipariş notuna başka kişisel bilgi yazmayın. Mobil uygulama
        içindeki satın almalarda ilgili uygulama mağazasının ödeme koşulları geçerlidir.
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
      <h2>Hukuki sebepler, saklama ve güvenlik</h2>
      <p>
        Verilerin işlenmesinde amaçla sınırlılık, veri minimizasyonu ve yetkili erişim esastır.
        Saklama ve silme süreçleri, hizmetin gereksinimleri ile uygulanabilir yasal yükümlülükler
        birlikte değerlendirilerek belirlenmelidir. Hesap kullanımının sona ermesi, saklanması yasal
        olarak gerekli finansal veya güvenlik kayıtlarının derhal silineceği anlamına gelmez.
      </p>
      <h2>Hesap kapatma ve kişisel verilerin silinmesi</h2>
      <p>
        Hesabınıza giriş yaptıktan sonra ayarlardaki Hesabımı kapat seçeneğiyle başvuru
        yapabilirsiniz. <Link href="/hesap-silme">Hesap silme adımlarını inceleyin.</Link> Talebiniz
        alındığı tarihten itibaren en kısa sürede ve en geç 30 gün içinde sonuçlandırılır. Karar
        yazılı veya elektronik ortamda bildirilir. Ret halinde gerekçe açıklanır.
      </p>
      <p>
        Onay üzerine oturumlar sonlandırılır. İşlenmesi için hukuki sebep kalmayan veriler silinir,
        yok edilir veya anonim hale getirilir. Gerekli durumlarda verilerin aktarıldığı üçüncü
        kişilere bildirim yapılır ve işlemler takip edilir. Yasal yükümlülükler kapsamındaki
        kayıtlar gerekli süreyle, imha işlem kayıtları ise en az üç yıl saklanır.
      </p>
      <h2>Çocuk güvenliği</h2>
      <p>
        Yasaklanan davranışlar ve ihbar yolları için{' '}
        <Link href="/cocuk-guvenligi">SosyoSpark Çocuk Güvenliği Standartları</Link> sayfasını
        inceleyebilirsiniz.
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
    </LegalPage>
  );
}
