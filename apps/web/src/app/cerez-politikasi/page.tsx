import type { Metadata } from 'next';
import { BusinessDetails } from '../../features/legal/business-details';
import { LegalPage } from '../../features/legal/legal-page';
import { CookiePreferencesButton } from '../../features/legal/cookie-consent';

export const metadata: Metadata = {
  title: 'Çerez Politikası',
  alternates: { canonical: '/cerez-politikasi' },
  description: 'SosyoSpark çerezleri ve tarayıcı depolaması hakkında bilgilendirme.',
};

export default function Page() {
  return (
    <LegalPage
      title="Çerez Politikası"
      lead="Platformun çalışması için kullanılan çerezler ve tarayıcı depolaması hakkında bilgi."
    >
      <h2>Kullandığımız teknolojiler</h2>
      <p>
        SosyoSpark; güvenli oturum açma, hesap güvenliği, seçtiğiniz tema ve bu bildirimi
        gördüğünüzü hatırlama gibi temel işlevler için çerezlerden ve tarayıcı depolamasından
        yararlanır. Bu teknolojiler platformun talep ettiğiniz şekilde çalışması için kullanılır.
      </p>
      <h2>Gerekli çerezler</h2>
      <p>
        Oturum ve güvenlik çerezleri kimliğinizi doğrulamak, yetkisiz istekleri önlemek ve
        hesabınızı korumak için gereklidir. Bunlar olmadan üyelik ve oturum özellikleri çalışmaz.
      </p>
      <h2>Seçtiğiniz tercihler ve bildirim kaydı</h2>
      <p>
        Tema ve dil tercihleri ile bu bildirimin görülmesi tarayıcı depolamasında tutulabilir.
        Bildirim kaydı bir takip izni değildir; cihazınızda siz temizleyene veya bildirim sürümü
        değişene kadar hatırlanır.
      </p>
      <h2>Harici takip araçları</h2>
      <p>
        Şu anda harici analiz veya reklam takip çerezi kullanılmamaktadır. Kullanılmayan takip
        hizmetleri için sahte kabul/ret anahtarları sunulmaz. Böyle bir hizmet ileride eklenirse
        gerekli tercih mekanizması etkinleşmeden başlatılmamalıdır.
      </p>
      <h2>Önbellek</h2>
      <p>
        Uygulama kabuğu ve herkese açık statik dosyalar daha hızlı açılış için cihazınızda geçici
        olarak saklanabilir. Özel hesap verileri ve ödeme yanıtları çevrimdışı önbelleğe alınmaz.
      </p>
      <h2>Tercihinizi yönetme</h2>
      <p>
        Tarayıcı ayarlarından çerezleri ve site verilerini silebilirsiniz. Bu işlem oturumunuzu
        kapatabilir ve daha önce kaydettiğiniz tercihlerin tekrar sorulmasına neden olabilir. Çerez
        kullanımında önemli bir değişiklik yapılırsa bilgilendirme yeniden gösterilir.
      </p>
      <CookiePreferencesButton />
      <BusinessDetails />
    </LegalPage>
  );
}
