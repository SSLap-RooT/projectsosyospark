import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../../features/legal/legal-page';

export const metadata: Metadata = {
  title: 'SosyoSpark hesap silme',
  alternates: { canonical: '/hesap-silme' },
  description:
    'SosyoSpark hesabınızın ve ilgili kişisel verilerinizin silinmesini uygulamayı yüklemeden talep edin.',
};

const subject = encodeURIComponent('SosyoSpark hesap silme talebi');
const body = encodeURIComponent(
  'SosyoSpark hesabımın ve hesabımla ilişkili kişisel verilerimin silinmesini istiyorum.',
);

export default function Page() {
  return (
    <LegalPage
      title="SosyoSpark hesap silme"
      lead="Hesabınızı ve ilgili verilerinizi sildirmek için aşağıdaki iki yöntemden birini kullanın."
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
      <h2>Giriş yapmadan e-posta ile başvurun</h2>
      <p>
        Uygulamayı yüklemeniz gerekmez. Hesabınıza kayıtlı e-posta adresinden{' '}
        <a href={`mailto:destek@sosyospark.com?subject=${subject}&body=${body}`}>
          destek@sosyospark.com
        </a>{' '}
        adresine “SosyoSpark hesap silme talebi” konulu bir e-posta gönderin. Hesabınızın ve ilgili
        kişisel verilerinizin silinmesini istediğinizi yazın.
      </p>
      <p>
        Kayıtlı adresinize erişemiyorsanız aynı destek adresinden yardım isteyin. Hesabın size ait
        olduğunu doğrulamak için ek bilgi isteyebiliriz. Şifrenizi veya doğrulama kodunuzu
        e-postayla paylaşmayın.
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
