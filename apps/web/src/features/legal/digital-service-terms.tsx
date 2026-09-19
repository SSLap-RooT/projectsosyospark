import styles from './legal.module.css';

/** Shared wording for delivery/refund information and the distance-sales draft. */
export function DigitalDeliveryTerms() {
  return (
    <>
      <p>
        SosyoSpark üzerindeki bakiye yükleme ve dijital üyelik işlemleri için fiziksel ürün, kargo
        veya posta teslimatı yapılmaz. Dijital hizmetlere ilgili kullanıcı hesabı üzerinden
        erişilir. Bir etkinliğe katılım hakkı, etkinliğin kendi açıklaması ve katılım koşullarıyla
        birlikte değerlendirilir; dijital bilet fiziksel ürün sevkiyatı değildir.
      </p>
      <p>
        Kartla bakiye yükleme iyzico ödeme sayfasında tamamlanır. Bakiyenin hesaba yansıması, ödeme
        sonucunun platform tarafından doğrulanmasına bağlıdır; yalnızca ödeme sayfasından geri
        dönülmesi işlemin başarılı olduğunu göstermez. Bakiye yüklemek tek başına Premium üyelik
        veya etkinlik bileti satın almak değildir. Bu hizmetler ayrıca seçilir ve ilgili işlem
        ekranındaki koşullara göre edinilir.
      </p>
      <p>
        Cüzdan platform içi ödemeler içindir; kullanıcılar arası bakiye transferi ve normal bakiye
        çekme işlevi bulunmaz. Bu teknik sınırlar, mevzuattan doğabilecek iade haklarını ortadan
        kaldırmaz. Hizmetin kapsamı, varsa süresi ve kullanım koşulları işlem öncesinde ilgili
        hizmet ekranında incelenmelidir.
      </p>
      <p className={styles.pending}>
        Bakiye ve Premium Üyelik satın alımlarının iptali, cayma ve iadesi mümkün değildir.
      </p>
    </>
  );
}

export function CancellationTerms() {
  return (
    <>
      <p>
        İptal, cayma ve iade talepleri; işlemin türü, hizmetin ifa durumu, satın alma sırasında
        sunulan koşullar ve uygulanabilir tüketici mevzuatı dikkate alınarak değerlendirilmelidir.
        Dijital hizmet olması tek başına tüm iade veya cayma haklarının kaldırıldığı anlamına
        gelmez. Kanuni hakları sınırlayan genel bir “iade yoktur” kuralı uygulanamaz.
      </p>
      <p>
        Başvuru için işlem referansı, işlem tarihi, tutar ve talebin konusu kullanılmalıdır. Tam
        kart numarası, kart güvenlik kodu veya hesap parolası gönderilmemelidir. Ödeme itirazı,
        kullanılmamış bakiye talebi, üyelik iptali ve etkinlik iptali farklı süreçlerdir;
        birbirlerinin yerine geçmez.
      </p>
    </>
  );
}
