# Yönetim paneli ve sunucu uyarıları

## Dağıtım öncesi

Sunucu tarafındaki e-posta doğrulaması süper yönetici, il ve ilçe yöneticisi için zorunludur. Üyelerin olağan giriş akışı değişmez. Doğrulama yalnızca oturum sahibinin daha önce doğrulanmış e-posta adresine gönderilir. Altı haneli kod beş dakika boyunca tek kullanımlıktır. Beş yanlış giriş kodu iptal eder. Yeni gönderimler arasında bir dakika beklenir. Bir hesap 15 dakikada en fazla 5 kod isteyebilir ve 15 doğrulama yapabilir. Onay sekiz saatle ve oturum süresiyle sınırlıdır. Oturum, rol veya e-posta değişirse yeniden doğrulama gerekir.

Her dağıtımdan kısa süre önce root SSH oturumunda `sosyospark-deploy-onay` çalıştırın. Onay kodunu yalnızca bu terminale girin. Yönetici tarayıcı oturumundan ayrı tutulan mevcut dağıtım kontrol oturumunun sahibi e-postaya erişebilmelidir. Komut yeni oturum oluşturmaz. E-postayla onaylanan bu oturum için 90 dakikalık süre tanır. Oturum süresi daha önce biterse olağan güvenli yenileme prosedürünü uygulayın. Otomatik dağıtım kontrollerinin yönetici listeleme sözleşmesi değişmez. Doğrulama geçmeden dağıtım başlatmayın.

## Ekran ve veri sınırları

Süper yönetici `/yonetim/audit` sayfasında uygulama güvenlik olaylarını, son bir saatteki uzak erişim ve site geneli sayaçlarını görür. İl ve ilçe yöneticileri kendi bölgelerinin denetim kayıtlarına erişebilir. En çok 2.000 uygulama güvenlik kaydının son yedi güne düşenleri gösterilir. Bu liste kısa süreli izlemedir. İstek adresi, kod, ham IP adresi, kullanıcı aracısı, oturum, girişte yazılan e-posta ve parola bu listeye kaydedilmez. Kaynak numaraları aynı ağdan gelen istekleri gruplar. Bot beyanları doğrulanmış kimlik değildir. Kötü niyetli trafik olarak kesin sınıflandırılmamalıdır. Bir istek hem Nginx hem API listesine girebilir.

## Sunucu bileşenleri

Bu dizin sunucuya özel yardımcıların kaynak kopyasıdır. Uygulamanın dağıtılmasıyla otomatik kurulmaz. Sunucuda yardımcılar root tarafından sahiplenilir. Bildirim adresi ve posta bilgileri yalnızca sunucuda tutulan `/etc/sosyospark-monitor/send.json` içinde yer alır. Dosya 0600 ve üst dizin 0700 olmalıdır. Alanlar `to`, `from` ve `key` olarak adlandırılır. Resend anahtarı döndüğünde izleyici ayarını da güncelleyin. Uygulama API'sine yalnızca kişisel veri içermeyen özet dosyasının okuma izni verilir. Sunucu taşımasında izleyiciyi ve dağıtım onayı aracını ayrıca kurun.

İzleyici iki dakikada bir çalışır. 9 GiB altında veya boş oranı %20 ve altındaysa disk uyarısı üretir. 8 GiB ve altı veya boş alanın %10 ve altı kritiktir. Sertifika için sınırlar 21 ve 7 gündür. Bir servis arızasının en az iki ardışık ölçümde devam etmesi gerekir. Günlük PostgreSQL görevi başarısızsa veya son geçerli dosya 27 saatten eskiyse bildirim oluşturur. Tam yedekleme sırasında sunucudaki veri kopyalama hataları ayrıca izlenir. Windows tarafında indirme, anahtar saklama veya şifreleme hatalarını sunucu göremez. Uyarı devam ederse altı saatte bir tekrarlanır. Kalıcı sorun düzeldiğinde bilgi iletisi gönderilir.

`systemctl list-timers sosyospark-monitor.timer` zamanlamayı gösterir. `python3 -IB /usr/local/lib/sosyospark/monitor.py check` yerel denetim yapar ve e-posta göndermez. Makinenin tümü, dış bağlantı veya posta sağlayıcısı kesildiğinde aynı makinedeki izleyici bildirim ulaştıramaz. Bunun için bağımsız bir dış izleme noktası gerekir.

## Depolama ve dışarıdan erişim denetimi

Süper yönetici ekranındaki disk değişimi, kullanılan alanı yaklaşık 24 saat önceki en yakın saatlik ölçümle karşılaştırır. İlk gün veri beklenir. Yerel izleyici en fazla 26 ölçüm saklar. Günlük arşiv yaşı, arşiv dizini kontrolünden sonra yayımlanan geçerli ad ve izinlerdeki son dosyanın zamanına dayanır. Yeni sunucu kurulumunda günlük yedekleyicinin yayımlamadan önce bu kontrolü yaptığını doğrulayın. Bu ölçüm geri yükleme tatbikatının ve şifreli bilgisayar yedeğinin durumunu göstermez.

İzleyicinin sunucudaki kopyası ayrıca güncellenir. Önce yeni uygulama sürümünü doğrulayın. Mevcut izleyicinin root erişimli yedeğini alın, yeni kaynağın denetimini `python3 -IB /opt/sosyospark/current/infrastructure/monitor/monitor.py check` ile çalıştırın. Test başarılıysa dosyayı `/usr/local/lib/sosyospark/monitor.py` konumuna root sahipliğinde atomik olarak kurun. Zamanlayıcının bir sonraki turundan sonra kontrol zamanını ve disk satırını doğrulayın. Hata olursa önceki dosyayı geri koyun.

Dış kontrolü ayrı bir ağda planlayın. Beş dakikada bir herkese açık ana sayfayı kimlik bilgisi göndermeden HTTPS ile okuyun. Sertifika, beklenen alan adı, başarı yanıtı ve marka metni denetlensin. İki ardışık hatada uygulama sunucusundan ve onun posta altyapısından bağımsız bir kanala uyarı, sonra tek bir düzelme bildirimi gönderin. Yalnızca zaman, süre ve sonuç saklayın. Devreye almadan önce test adresinde kesinti ve düzelme senaryosunu deneyin.
