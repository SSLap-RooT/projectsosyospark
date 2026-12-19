# İlgi kataloğu geçişi — operatör prosedürü

Bu işlem migration veya deploy sırasında **otomatik çalışmaz**. Canlıda henüz uygulanmamıştır.
0078 yalnızca zorunlu ilgi alanı kolonunu ve otomatik üyelik tetikleyicilerini ekler.

## Kapsam

- Eski soru/cevaplar, cevap–ilgi eşlemeleri, puanlar, kategoriler, ilgi alanları,
  kullanıcı seçimleri ve eski öneri–ilgi bağlantıları temizlenir.
- İlgi alanına bağlı, etkinlik dışındaki gönderiler ve bunların etkinlik dışı
  yeniden paylaşımları platformun normal `deleted` durumuna alınır. Arşivde veya
  akışta gösterilmez. Veritabanındaki gönderi satırı ve medya nesnesi fiziksel
  silinmez; ödeme/öne çıkarma kanıtları ve geri dönüş imkânı korunur.
- Etkinlik gönderileri, kullanıcı hesapları, etkinlik katılımları ve finansal kayıtlar silinmez.
- Üyelerin onboarding tamamlanma bilgisi sıfırlanır. Yeni zorunlu alanlar yönetici
  tarafından işaretlenince mevcut/yeni tüm üyelere otomatik uygulanır.
- Bir defalık `interest.catalog.reset.v1` audit kaydı ikinci uygulamayı reddeder.

## Uygulamadan önce zorunlu kontroller

1. Önce bu dalın kodunu, 0078 migration'ını ve testlerini inceleyin. Bu belge deploy izni değildir.
2. Yazmaları bakım penceresinde durdurun; worker, API ve yönetici değişiklikleri
   ile çakışmadığından emin olun. Yeni kataloğu temizlikten **sonra** oluşturun.
3. Tam PostgreSQL yedeği alın ve SHA-256 değerini kaydedin. Medya nesnelerini koruyun.
4. Yedeği ayrı, boş bir veritabanına gerçekten geri yükleyip tablo/satır sayılarını
   ve uygulama okunabilirliğini doğrulayın. Sadece `pg_restore --list` yeterli değildir.
   Geri yükleme kontrolü operatör sorumluluğundadır; araç bunu kendi başına doğrulayamaz.
5. Bağlantı ve yedek bilgilerini güvenli ortam değişkenleri olarak sağlayın;
   parolaları komut satırına, rapora veya Git'e yazmayın. Araç `.env.local` yüklemez.

## Plan ve uygulama

Repo kökünden, açık hedef `INTEREST_RESET_DATABASE_URL` tanımlıyken:

```sh
pnpm --filter @sosyospark/api exec tsx src/survey/run-interest-reset.ts --plan
```

Bu salt-okunur adım sayıları ve `fingerprint` döndürür. Kapsamı inceleyip kaydedin.
Yazma için ayrıca aşağıdaki ortam değişkenlerinin tamamı gerekir:

- `INTEREST_RESET_WRITE=DELETE_OLD_INTEREST_CATALOG_AND_POSTS`
- `INTEREST_RESET_ACTOR_USER_ID`: mevcut Süper Admin'in dahili UUID değeri
- `INTEREST_RESET_EXPECTED_FINGERPRINT`: onaylanmış planın fingerprint değeri
- `INTEREST_RESET_BACKUP_FILE`: doğrulanmış tam yedek dosyasının yolu
- `INTEREST_RESET_BACKUP_SHA256`: dosyanın SHA-256 değeri
- `INTEREST_RESET_RESTORE_VERIFIED=YES`: gerçek geri yükleme testi tamamlandıktan sonra

```sh
pnpm --filter @sosyospark/api exec tsx src/survey/run-interest-reset.ts --apply
```

Araç yedek dosyasını okuyup checksum doğrular; kilit altında planı tekrar kontrol
eder. Değişen plan, eksik yedek, yetkisiz aktör, kilit çakışması veya önceki uygulama
durumunda işlem başarısız olur. Veritabanı değişiklikleri tek transaction içindedir.
Başarısızlığı geçmek için audit kaydını silmeyin veya migration reset çalıştırmayın.

## Son kontrol ve geri dönüş

Audit kaydını/sayıları kontrol edin. Yeni kategorileri ve alanları oluşturun,
zorunlu olanları işaretleyin. Yeni/mevcut üyede kategori adımları, tümünü geçme,
tüm kategorilerden toplu seçim, 12’den fazla alanı kaydetme ve zorunlu alanların kilitli kaldığını doğrulayın. Etkinlik gönderilerinin
korunduğunu ve eski ilgi gönderilerinin erişilemediğini kontrol edin.

Temizlik verileri yalnızca doğrulanmış yedekten geri getirilebilir. Tam geri
yükleme, yedek sonrası yazmaları etkileyebileceğinden ayrı operatör planı gerekir.
Silinmiş gönderilerin medya nesneleri bu işlemde kaldırılmaz.
