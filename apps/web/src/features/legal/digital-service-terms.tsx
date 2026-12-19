import styles from './legal.module.css';

/** Shared wording for delivery/refund information and the distance-sales draft. */
export function DigitalDeliveryTerms() {
  return (
    <>
      <p>
        SosyoSpark üzerindeki Katılım Hakkı, reklam ve dijital üyelik işlemleri için fiziksel ürün,
        kargo veya posta teslimatı yapılmaz. Dijital hizmetlere ilgili kullanıcı hesabı üzerinden
        erişilir. Bir etkinliğe katılım hakkı, etkinliğin kendi açıklaması ve katılım koşullarıyla
        birlikte değerlendirilir; dijital bilet fiziksel ürün sevkiyatı değildir.
      </p>
      <p>
        Web üzerinden Katılım Hakkı ve Premium alışverişi Shopier ödeme sayfasında tamamlanır. Tek
        kullanımlık kod sipariş notuna eklenmelidir. Kod bir saat geçerlidir. Sepette yalnızca
        seçilen paketten bir adet olmalıdır. Mobil uygulamadaki mağaza satın alımlarında bu kod
        kullanılmaz. Ödeme doğrulandığında hizmet etkinleşir. Ödeme sonrasında hizmet
        etkinleşmediyse yeniden ödeme yapmadan sipariş numaranızla desteğe başvurun. Katılım Hakları
        yalnız işletme profiline aittir. Normal kullanıcının etkinlik katılımı Katılım Hakkı
        gerektirmez.
      </p>
      <p>
        Katılım Haklarının son kullanma tarihi yoktur; hak transferi ve otomatik paket iadesi
        sunulmaz. Premium ve reklam doğrudan ödenir; Katılım Hakkı harcanmaz. Hizmetin kapsamı ve
        kullanım koşulları işlem öncesinde ilgili hizmet ekranında incelenmelidir.
      </p>
      <p className={styles.pending}>
        Satın alınan reklam iptal edilemez; reklam için para iadesi sunulmaz.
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
        Katılım Hakkı satın alımı, üyelik iptali ve etkinlik iptali farklı süreçlerdir;
        birbirlerinin yerine geçmez.
      </p>
    </>
  );
}
