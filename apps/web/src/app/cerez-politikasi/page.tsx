import type { Metadata } from 'next';
import { BusinessDetails } from '../../features/legal/business-details';
import { LegalPage } from '../../features/legal/legal-page';

export const metadata: Metadata = {
  title: 'Çerez Politikası',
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
        SosyoSpark; güvenli oturum açma, hesap güvenliği, tema ve çerez onayı tercihini hatırlama
        gibi temel işlevler için çerezlerden ve tarayıcı depolamasından yararlanır. Bu teknolojiler
        platformun talep ettiğiniz şekilde çalışması için kullanılır.
      </p>
      <h2>Gerekli çerezler</h2>
      <p>
        Oturum ve güvenlik çerezleri kimliğinizi doğrulamak, yetkisiz istekleri önlemek ve
        hesabınızı korumak için gereklidir. Bunlar olmadan üyelik ve oturum özellikleri çalışmaz.
        Tema ve çerez onayı gibi tercihler cihazınızda saklanarak sonraki ziyaretinizde yeniden
        sorulması önlenir.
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
        kullanımında önemli bir değişiklik yapılırsa onay bildirimi yeniden gösterilir.
      </p>
      <BusinessDetails />
    </LegalPage>
  );
}
