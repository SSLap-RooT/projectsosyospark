# Altı mobil düzeltme: Play dahili test

Bu değişiklikler yalnız native uygulamadadır. Web arayüzü ve sunucu API'si
değişmedi; sunucu deploy'u gerekmez. Grup değişikliği yalnız grubun iç sayfasını
kapsar; grupların liste ekranı değiştirilmedi.

Doğrulanmış kaynak paketinin tamamını `C:\ss-final` içine çıkarın. Kalıcı yükleme
anahtarınızı ve `%USERPROFILE%\.sosyospark` klasörünü silmeyin. PowerShell'de:

```powershell
& "C:\ss-final\mobile\Publish-Mobile.ps1" -Target Candidate
```

Oluşan AAB'yi Play Console → Test → Dahili test bölümüne yükleyin. Sürüm kodu son
yüklemeden büyük olmalı; araç önceki kodu sorar ve yenisini üretir. Telefonda Play
üzerinden güncelleyin; USB ve Metro gerekmez.

Telefonda açık ve koyu temada kontrol edin:

1. Nöbetçi eczanelerde alttaki kaynaklara giden düğmeler yoktur. Kaynak adı düz
   yazıdır; eczaneyi arama, harita ve yenileme işlevleri korunur.
2. Haber detayında kapak resmi üstte bir kez görünür. Ayrı ek fotoğraflar ve
   videolar korunur; aynı fotoğraf tekrarlanmaz.
3. Pasaport kapağı açılırken ve kapanırken döner. Kâğıt deseni sayfanın tamamında
   tekrar eder. Hızlı dokunuşlar sayfa atlatmaz. Telefonun hareket azaltma ayarı
   açıksa animasyon erişilebilirlik için anlıktır.
4. Android üç tuşlu gezinme ve hareketle gezinmede alt sekmeler ve sayfanın son
   içeriği sistem çubuğunun üstünde kalır. Klavye açılınca yazı alanı görünür;
   paylaşım, gönderi seçenekleri ve fotoğraf pencerelerinde de sistem boşluğu
   korunur. Yatay ekranı da kontrol edin.
5. Gönderinin üç noktası, kaydırılan kartın dışında görünür bir pencere açar.
   Başkasının gönderisinde şikâyet formu, silinebilen kendi gönderinizde silme
   onayı açılır. Vazgeçmek silmez; onaylamak mevcut API'yi çağırır.
6. Grubun iç sayfasında kapak, yuvarlak grup fotoğrafı, ad, bilgiler, durum,
   katıl/sohbet/yönet eylemleri ve altı çizgili sekmeler mobil web düzenindedir.
   Üye ve etkinlik satırları ilgili sayfalara gider. Sohbet `genel` kanalını açar.
   Paylaşım alanı metin/fotoğraf/video/emoji içerir ve grubun il/ilçe kapsamını
   kullanır. Grup gönderilerinde yeniden paylaşma yoktur. Üyelik, yasak ve grup
   durumu kısıtları korunur; yönetim ekranı mevcut işleyişini sürdürür.

CI ve bileşen kontrolleri fiziksel cihazdaki görsel kabulün yerine geçmez.
