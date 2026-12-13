import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '../../features/legal/legal-page';

export const metadata: Metadata = {
  title: 'Çocuk Güvenliği Standartları',
  alternates: { canonical: '/cocuk-guvenligi' },
  description:
    'SosyoSpark’ın çocukların cinsel istismarını ve sömürüsünü önlemeye yönelik kuralları, ihbar yolları ve ihlallere karşı aldığı önlemler.',
};

export default function Page() {
  return (
    <LegalPage
      title="SosyoSpark Çocuk Güvenliği Standartları"
      lead="SosyoSpark, çocukların cinsel istismarını ve sömürüsünü (CSAE) kesinlikle yasaklar. Bu kurallar 18 yaşından küçük herkesi korur. Web sitesinde ve mobil uygulamada, özel mesajlar ve grup sohbetleri dahil tüm alanlarda geçerlidir."
    >
      <h2>Çocuk güvenliğiyle ilgili bir endişeniz mi var?</h2>
      <p>
        <strong>Bir çocuk acil tehlikedeyse Türkiye’de 112’yi arayın.</strong> Başka bir
        ülkedeyseniz yerel acil yardım numarasını arayın. SosyoSpark’ın yanıtını beklemeyin.
      </p>
      <p>
        Şüpheli içeriği indirmeyin, kaydetmeyin, ekran görüntüsünü almayın veya başkasına iletmeyin.
        Bildirim için görüntü ya da video göndermeniz gerekmez.
      </p>
      <h2 id="bildirim">Nasıl bildirim yapabilirsiniz?</h2>
      <ul>
        <li>
          <strong>Android uygulamasında</strong> gönderinin üç nokta menüsünden “Şikâyet et”
          seçeneğini, gelen özel mesajda “Mesajı bildir” veya grup sohbetindeki mesajda “Bildir”
          düğmesini kullanın. Uygun gerekçeyi seçin, açıklamada çocuk güvenliği endişenizi kısaca
          belirtin ve “Şikâyeti gönder” düğmesine dokunun.
        </li>
        <li>
          <strong>Hesabınız olmasa da</strong> çocuk güvenliği bildirimleri ve soruları için{' '}
          <a href="mailto:contact@corelap.com">contact@corelap.com</a> adresine yazabilirsiniz.
          Biliyorsanız ilgili kullanıcı adını, paylaşım bağlantısını ve yaklaşık tarih ve saati
          belirtin. Çocuğun kimlik bilgilerini veya özel görüntülerini göndermeyin.
        </li>
      </ul>
      <h2 id="yasaklar">Hangi içerik ve davranışlar yasaktır?</h2>
      <ul>
        <li>
          Çocukların cinsel istismarını gösteren materyalleri (CSAM) üretmek, istemek, saklamak,
          yayımlamak, paylaşmak veya bunlara bağlantı vermek. Bu yasak, yapay zekâyla üretilen veya
          değiştirilen görüntüleri de kapsar.
        </li>
        <li>
          Cinsel amaçla bir çocuğun güvenini kazanmaya çalışmak, çocuğa cinsel içerikli mesajlar
          göndermek, çocuktan özel görüntüler istemek veya istismar amacıyla buluşma ayarlamak.
        </li>
        <li>
          Çocuğu özel görüntülerini yaymakla tehdit etmek, cinsel amaçla şantaj yapmak, çocukların
          cinsel sömürüsüne veya bu amaçla insan ticaretine aracılık etmek.
        </li>
        <li>Çocuk istismarını teşvik etmek, övmek veya kolaylaştırmak.</li>
      </ul>
      <h2>Bildirimden sonra ne olur?</h2>
      <p>
        Yetkili ekip bildirimleri inceler. Çocukların cinsel istismarını gösteren veya bu
        standartları ihlal eden içerikleri tespit ettiğimizde kaldırırız. İhlalin niteliğine göre
        ilgili hesabı kısıtlar, askıya alır veya kapatırız.
      </p>
      <p>
        Doğrulanmış çocuk cinsel istismarı materyallerini yürürlükteki mevzuata uygun olarak yetkili
        makamlara bildiririz. Yasal olarak saklanması gereken kayıtları korur ve bunlara erişimi
        yetkili kişilerle sınırlarız. Kişisel veriler hakkında bilgi için{' '}
        <Link href="/gizlilik">Gizlilik Politikası</Link> sayfasını inceleyebilirsiniz.
      </p>
    </LegalPage>
  );
}
