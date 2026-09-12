# Lean golden recovery — BitLocker offsite

**Bu bundle production secret içerir.
Şifrelenmemiş normal cloud/storage üzerinde saklamayın.**

GPG/public key gerekmez. Kaynak sunucuda root:root 0700 dizin, secret dosyaları
0600; aktarım SSH/SCP üzerinden doğrudan BitLocker korumalı Windows diske yapılır.
BitLocker kilidi açık bilgisayarda malware veya yetkili kullanıcı erişimine karşı
koruma sağlamaz. Recovery key'i diskten ayrı güvenli yerde tutun. Bu yedek kaynak
sunucuyla aynı diskteyken offsite değildir; sunucu hacklenirse checksum da
değiştirilebilir. SHA256SUMS hash'ini ayrıca güvenilir kayıtla saklayın.

## Kapsam

Gerçek source, lockfile, migration SQL/journal, PostgreSQL dump/globals,
310 MinIO object ve metadata, production env, host config ve sürüm/digest bilgisi
bulunur. Dependency/build/cache/.git/log/eski release yoktur. Snapshot'lar ortak
atomik zaman noktasına ait değildir. DB ve uploads eski doğrulanmış snapshot'tır;
sonraki production yazıları dahil değildir. MANIFEST tarihlerine bakın.

## Kontrol

Bundle'ı yeni Ubuntu hosta root-only taşıyın. Windows transferi POSIX modlarını
korumayabilir; yalnız restore edilen bundle yollarına manifestteki modları
uygulayın; geniş chmod/chown yapmayın. Bundle symlink içermez.

Bundle kökünde `./verify.sh`: SHA256SUMS, manifest, source/MinIO envanteri,
secrets/config, dump hash ve pg_restore --list kontrol edilir. Yerel pg_restore
yoksa zaten çalışan sosyospark-postgres container'ındaki binary salt okunur
listeleme için kullanılır; doğrulayıcı container başlatmaz veya image çekmez.

`./restore.sh --check` salt okunurdur; kaynak machine-id üzerinde HARD STOP
beklenir. Check sonucu internet, DNS veya gerçek restore tatbikatı değildir.

## Yeni host önkoşulları

- Dedicated fresh Ubuntu 22.04 host; mevcut application, container veya Docker
  volume varsa script durur. Var olan DB'yi temizlemez; yarım restore yeniden
  otomatik çalıştırılmaz. Operatör incelemesi ve başka temiz host gerekir.
- Root, Python 3.10+, PostgreSQL 16 pg_restore client,
  Docker/Compose, nginx, curl, bash, runuser, useradd/groupadd ve Certbot gerekir.
- Exact Node 22.23.2 ve pnpm 9.15.9 önceden güvenilir dağıtımdan kurulmalı;
  /usr/local/bin/node ve /usr/local/bin/pnpm kullanılmalıdır. Script otomatik
  OS/package kurulumu yapmaz. Sürümler MANIFEST/config/host ile karşılaştırılır.
- En az 10 GiB boş disk, 2816 MiB available memory; build için ek kapasite ayırın.
- İnternet: Node/pnpm dağıtımı, pnpm registry, Docker digest registry, ACME.
  Dependency cache taşınmadığından pnpm install --frozen-lockfile çevrimiçidir.
- DNS sosyospark.com/www için yeni hosta yönlenmeli. TLS private key yedekte yok.
  Önce yeni hostta Certbot/ACME ile sertifikaları issue edin; nginx SSL options ve
  dhparams dosyalarını Certbot kurulumu ile sağlayın. HTTP-01 için port 80 gerekir;
  DNS-01 kullanılırsa credential'ları ayrıca güvenli sağlayın. Restore check bu
  dosyalar eksikse durur; kaynak hostun TLS key'ini istemez.
- Firewall dışarıya yönetim IP'lerinden SSH 22, HTTP 80, HTTPS 443; DB/Redis/MinIO
  yalnız loopback. Recovery boyunca uygulama trafiği ve dış ödeme/mail yan etkileri
  ağ katmanında engellenmeli. Script firewall/DNS/provider ayarlarını değiştirmez.
- Redis boş kurulacak. Queue/retry geçmişi ve rate-limit sayaçları kaybolur.
  Worker auction state'i DB'den yeniden değerlendirir; kaçırılan reminders ve
  ödeme/auction state operatör mutabakatı gerekir. Worker başlamadan mutabakatı
  tamamlayın; script bu iş kuralını otomatik doğrulamaz.
- MinIO yeni private bucket ile kurulur; gözlenen policy/lifecycle/CORS/encryption
  yok, versioning kapalı ve notification boş. Tam ek IAM/server-config exportu
  yoktur; ek IAM gereksinimi varsa restore öncesi tamamlayın.

## Restore

`./restore.sh --restore` yalnız yukarıdaki önkoşullar karşılanan fresh hostta:
source → env/config → PostgreSQL bootstrap/globals/DB → tablo doğrulama → MinIO
bootstrap/uploads/hash → exact Node/pnpm → frozen install → build → current
hazırlama → systemd/nginx → API/Worker/Web health sırasını uygular. Kaynak
production'da çalıştırılmaz. Destructive DB overwrite, migration veya cleanup yok.

Globals için ayrı bootstrap rol kullanılır; restore edilen production role
parolasına dokunulmaz. Source + mevcut env birlikte korunur.
**Restore sırasında rastgele yeni FINANCE_ENCRYPTION_KEY oluşturma.** Mevcut
fallback compatibility korunur; anahtar dönüşümü ayrı kontrollü güvenlik işidir.

Host config dosyaları referans olarak korunur. Script yalnız app unit/drop-in ve
nginx site configini kurar; global nginx, timer/cron veya firewall'ı körlemesine
ezmez. config/host envanterini operatör değerlendirir. Yeni recovery Compose
digest pinlidir; içindeki credential dosyası 0600 tutulur.

## Zorunlu operatör kapanışı — otomatik COMPLETE değildir

Script local HTTPS health'i --resolve ile yeni hostta kontrol eder. Sonrasında:

1. Harici istemciden DNS/TLS/public health kontrol edin.
2. Gerçek kullanıcı login/session/logout ve admin authorization smoke yapın;
   credential'ları argv/loga koymayın. Normal kullanıcı admin erişimi reddedilmeli.
3. Finans/provider decrypt, ledger denge, migration journal ve kritik tablo row
   count'larını doğrulayın; MinIO media görüntüleme/yükleme kontrolü yapın.
4. Queue/auction/reminder mutabakatını ve mail/ödeme yan etki kontrolünü kaydedin.
5. TLS renewal timer, cron ve firewall incelemesini tamamlayın; sonra trafik açın.

Bu manuel kontroller yapılmadıkça restore drill PENDING, full DR INCOMPLETE.
Script altyapı restore sonunda bu sınırlamayı bildirir; login/admin PASS uydurmaz.
