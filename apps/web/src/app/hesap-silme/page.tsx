import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../../features/legal/legal-page';

export const metadata: Metadata = {
  title: 'SosyoSpark hesap silme',
  alternates: { canonical: '/hesap-silme' },
  description:
    'SosyoSpark hesabınızın ve ilgili kişisel verilerinizin silinmesini uygulamayı yüklemeden talep edin.',
};

export default function Page() {
  return (
    <LegalPage
      title="SosyoSpark hesap silme"
      lead="Silme talebi göndermek için SosyoSpark hesabınıza giriş yapmanız gerekir. İşlemi uygulamayı yüklemeden bu sitede tamamlayabilirsiniz."
    >
      <h2>Web üzerinden talep gönderin</h2>
      <ol>
        <li>
          <Link href="/profil/duzenle#hesap-kapatma">Hesap ayarlarını açın</Link> ve gerekiyorsa
          giriş yapın.
        </li>
        <li>
          <strong>Hesabımı kapat</strong> seçeneğine basın. Bir neden seçin veya “Belirtmek
          istemiyorum” seçeneğini işaretleyin.
        </li>
        <li>
          Mevcut şifrenizi forma girin, silme talebinizi onaylayın ve <strong>Talebi gönder</strong>{' '}
          düğmesine basın.
        </li>
      </ol>
      <p>
        Şifrenizi unuttuysanız <Link href="/sifremi-unuttum">şifrenizi sıfırlayın</Link> ve ardından
        hesabınıza giriş yapın.
      </p>
      <h2>Talebinizden sonra ne olur?</h2>
      <p>
        Talebinizi bize ulaştığı tarihten itibaren en geç 30 gün içinde sonuçlandırır ve kararı size
        bildiririz. Ret durumunda gerekçeyi açıklarız. Yönetici onayladığında tüm oturumlarınız
        kapanır ve geri alınamayan silme işlemi başlar.
      </p>
      <ul>
        <li>
          Hesap ve profil bilgilerinizi siler veya anonim hale getiririz. Gönderdiğiniz mesajları,
          paylaşımları ve bunlara eklediğiniz dosyaları sileriz.
        </li>
        <li>
          Yasal olarak zorunlu mali kayıtları ilgili saklama süresi boyunca, hukuki koruma altındaki
          kayıtları ise bu zorunluluk sürdüğü sürece saklarız.
        </li>
        <li>
          Silme, yok etme ve anonimleştirme işlemlerine ilişkin kayıtları en az üç yıl saklarız.
        </li>
      </ul>
      <p>
        Ayrıntılar için <Link href="/gizlilik">Gizlilik Politikası</Link> sayfasına bakabilirsiniz.
      </p>
    </LegalPage>
  );
}
