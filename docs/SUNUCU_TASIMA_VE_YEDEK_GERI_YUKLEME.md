# SosyoSpark Yeni Sunucuya Taşıma ve Tam Yedek Geri Yükleme Kılavuzu

Bu belge, `sosyospark-full-20260908-141526Z` yedeğini kullanarak SosyoSpark'ı
boş bir Linux sunucuya kurma ve tüm verileri geri yükleme adımlarını açıklar.

> **Kritik veri uyarısı:** Bu paket 8 Eylül 2026 14:15:26 UTC anının
> görüntüsüdür. Eski sunucuda bu tarihten sonra oluşan kullanıcı, ödeme,
> mesaj, medya veya diğer kayıtlar pakette yoktur. Canlı sistem taşınıyorsa
> yazma trafiğini durdurup son bir güncel yedek alınmadan DNS'i yeni sunucuya
> çevirmeyin. Aynı anda iki yazılabilir sunucu çalıştırmayın.

## 1. Yedek dosyaları

Taşıma için aşağıdaki üç dosya gerekir:

```text
sosyospark-full-20260908-141526Z.tar.zst.enc
sosyospark-full-20260908-141526Z.key
sosyospark-full-20260908-141526Z.tar.zst.enc.sha256
```

Paket şunları içerir:

- Proje kaynakları, `.git` geçmişi ve commitlenmemiş/yeni dosyalar
- `.env.local`
- PostgreSQL custom-format dump ve PostgreSQL global nesneleri
- Redis RDB anlık görüntüsü
- MinIO'daki 2.042 dosyanın taşınabilir kopyası
- MinIO named volume ham kurtarma kopyası
- Dosya bazlı SHA-256 listesi ve doğrulama raporu

`node_modules`, `.next` ve diğer yeniden üretilebilir önbellekler pakette yoktur.
Bağımlılıklar hedef sunucuda `pnpm` ile yeniden kurulacaktır.

Yedek `.env.local`, veritabanı ve kullanıcı dosyaları içerdiği için hassastır.
`.enc` ve `.key` dosyasını mümkünse ayrı konumlarda saklayın; sohbet, e-posta
veya herkese açık dosya paylaşımı üzerinden göndermeyin.

## 2. Hedef sunucu gereksinimleri

Önerilen temel sistem Ubuntu 24.04 veya daha yeni bir Linux dağıtımıdır.
Sunucuda şunlar bulunmalıdır:

- En az 2 CPU, 4 GB RAM ve 20 GB boş disk alanı
- Docker Engine ve Docker Compose v2 eklentisi
- Node.js 22
- Corepack ve `pnpm 9.15.9`
- Git, OpenSSL, GNU tar ve Zstandard (`zstd`)
- Production için Nginx veya eşdeğer reverse proxy
- TLS sertifikası ve uygulama alan adına erişim

Ubuntu temel araçları:

```bash
sudo apt update
sudo apt install -y ca-certificates curl git openssl zstd nginx
```

Docker'ı [resmî Ubuntu kurulum belgesine](https://docs.docker.com/engine/install/ubuntu/),
Node.js 22'yi [resmî Node.js indirme sayfasına](https://nodejs.org/en/download)
göre kurun. Ardından sürümleri doğrulayın:

```bash
docker --version
docker compose version
node --version
corepack --version
```

`node --version` çıktısı `v22` ile başlamalıdır. Sonra pnpm'i sabitleyin:

```bash
sudo corepack enable
sudo corepack prepare pnpm@9.15.9 --activate
pnpm --version
```

Docker komutları için ya `sudo docker ...` kullanın ya da kurumunuzun güvenli
Docker yetkilendirme yöntemini uygulayın. `docker` grubunun root eşdeğeri yetki
verdiğini unutmayın.

## 3. Dosyaları bilgisayardan hedef sunucuya gönderme

Önce bilgisayarınızda üç dosyanın aynı dizinde olduğundan emin olun ve şifreli
paketi doğrulayın:

```bash
cd /yedeklerin/bulundugu/dizin
sha256sum --check sosyospark-full-20260908-141526Z.tar.zst.enc.sha256
```

Beklenen sonuç:

```text
sosyospark-full-20260908-141526Z.tar.zst.enc: OK
```

Hedef bağlantı bilgilerini kendi değerlerinizle değiştirin:

```bash
TARGET_USER=deploy
TARGET_HOST=203.0.113.10

ssh "${TARGET_USER}@${TARGET_HOST}" \
  "sudo install -d -m 700 -o '${TARGET_USER}' /opt/sosyospark-transfer"

scp sosyospark-full-20260908-141526Z.tar.zst.enc \
  sosyospark-full-20260908-141526Z.key \
  sosyospark-full-20260908-141526Z.tar.zst.enc.sha256 \
  "${TARGET_USER}@${TARGET_HOST}:/opt/sosyospark-transfer/"
```

SSH kullanılamıyorsa aynı üç dosyayı SFTP veya sunucu sağlayıcısının güvenli
dosya aktarım aracıyla `/opt/sosyospark-transfer` dizinine yükleyin.

## 4. Şifreli paketi hedefte doğrulama ve açma

Hedef sunucuya bağlanın:

```bash
ssh deploy@203.0.113.10
cd /opt/sosyospark-transfer
chmod 600 sosyospark-full-20260908-141526Z.key \
  sosyospark-full-20260908-141526Z.tar.zst.enc \
  sosyospark-full-20260908-141526Z.tar.zst.enc.sha256
sha256sum --check sosyospark-full-20260908-141526Z.tar.zst.enc.sha256
```

Hash doğrulaması `OK` vermeden devam etmeyin. Paketin şifresini açın:

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 300000 \
  -in sosyospark-full-20260908-141526Z.tar.zst.enc \
  -out sosyospark-full-20260908-141526Z.tar.zst \
  -pass file:sosyospark-full-20260908-141526Z.key

mkdir -p /opt/sosyospark-transfer/extracted
tar --zstd -xf sosyospark-full-20260908-141526Z.tar.zst \
  -C /opt/sosyospark-transfer/extracted
cd /opt/sosyospark-transfer/extracted
sha256sum --check manifest/data.sha256
```

Tüm satırlar `OK` olmalıdır. Hata varsa geri yüklemeye başlamayın; dosyaları
yeniden aktarın ve hash kontrolünü tekrarlayın.

## 5. Servis kullanıcısı ve proje dizini

Uygulamaları ayrı bir sistem kullanıcısıyla çalıştırın:

```bash
sudo groupadd --system sosyospark 2>/dev/null || true
sudo useradd --system --home-dir /opt/sosyospark \
  --gid sosyospark --shell /usr/sbin/nologin sosyospark 2>/dev/null || true
sudo install -d -m 750 -o sosyospark -g sosyospark /opt/sosyospark/app
```

Projeyi açın ve izinleri düzenleyin:

```bash
sudo tar --zstd -xf /opt/sosyospark-transfer/extracted/data/project.tar.zst \
  -C /opt/sosyospark/app
sudo chown -R sosyospark:sosyospark /opt/sosyospark/app
sudo chmod 600 /opt/sosyospark/app/.env.local
```

Kritik dosyaları kontrol edin:

```bash
sudo test -f /opt/sosyospark/app/package.json
sudo test -f /opt/sosyospark/app/pnpm-lock.yaml
sudo test -f /opt/sosyospark/app/.env.local
sudo test -d /opt/sosyospark/app/.git
```

## 6. Hedef sunucu ortam ayarları

Yedekte eski sunucunun `.env.local` dosyası vardır. Dosyayı ekrana basmayın;
yetkili bir editörle açıp hedef sunucuya göre düzenleyin:

```bash
sudoedit /opt/sosyospark/app/.env.local
```

En az şu alanları kontrol edin:

| Alan                    | Production beklentisi                       |
| ----------------------- | ------------------------------------------- |
| `NODE_ENV`              | `production`                                |
| `NEXT_PUBLIC_APP_ENV`   | `production`                                |
| `APP_ORIGIN`            | `https://alan-adiniz.example`               |
| `CORS_ORIGIN`           | `https://alan-adiniz.example`               |
| `SESSION_COOKIE_SECURE` | TLS etkinse `true`                          |
| `WEB_HOST`, `WEB_PORT`  | Genellikle `127.0.0.1`, `3000`              |
| `API_HOST`, `API_PORT`  | Genellikle `127.0.0.1`, `4000`              |
| `POSTGRES_*`            | Hedef Docker PostgreSQL değerleri           |
| `REDIS_*`               | Hedef Docker Redis değerleri                |
| `MINIO_*`               | Hedef Docker MinIO değerleri                |
| `MAIL_*`                | Gerçek SMTP sağlayıcısı veya geçici Mailpit |

Şunlara dikkat edin:

- `SESSION_SECRET` en az 32 karakterlik güçlü bir sır olmalıdır. Bunu değiştirmek
  mevcut oturumları geçersiz kılar; taşıma sırasında bu çoğu zaman kabul edilir.
- PostgreSQL/Redis/MinIO parolalarını değiştirirseniz Docker volume'ları ilk kez
  oluşturulmadan önce dosyayı son hâline getirin.
- Ödeme sağlayıcısı, SMTP, DNS ve TLS bilgileri backup dışında yönetilen haricî
  servislerdeyse hedef sunucuda ayrıca tanımlanmalıdır.
- Production'da veritabanı, Redis ve MinIO portlarını internete açmayın.

İzinleri tekrar sabitleyin:

```bash
sudo chown sosyospark:sosyospark /opt/sosyospark/app/.env.local
sudo chmod 600 /opt/sosyospark/app/.env.local
```

## 7. Bağımlılıkları kurma ve projeyi derleme

```bash
cd /opt/sosyospark/app
sudo -u sosyospark bash infrastructure/scripts/run-with-env.sh \
  pnpm install --frozen-lockfile
sudo -u sosyospark bash infrastructure/scripts/run-with-env.sh pnpm build
```

Build tamamlanmadan uygulama servislerini başlatmayın. Paket sürümlerini veya
`pnpm-lock.yaml` dosyasını taşıma sırasında güncellemeyin.

## 8. Redis yedeğini hazırlama

Redis bu mimaride session için authoritative kaynak değildir; authoritative
kaynak PostgreSQL'dir. Redis yedeği tamlık amacıyla dahil edilmiştir. Önbellek
ve eski oturum durumunu taşımak istemiyorsanız bu adımı atlayabilirsiniz.

Redis RDB'yi taşımak istiyorsanız bunu dependency servislerini ilk kez
başlatmadan önce yapın:

```bash
cd /opt/sosyospark/app
sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  run --rm --no-deps --user 0:0 \
  -v /opt/sosyospark-transfer/extracted/data:/restore:ro \
  --entrypoint /bin/sh redis -c \
  'cp /restore/redis.rdb /data/dump.rdb && chown redis:redis /data/dump.rdb'
```

## 9. PostgreSQL, Redis, MinIO ve Mailpit'i başlatma

```bash
cd /opt/sosyospark/app
sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  up -d

sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  ps
```

`postgres`, `redis`, `minio` ve `mailpit` servisleri `healthy` olmalıdır.
`minio-init` görevini tamamlayıp çıkabilir; bu normaldir.

## 10. PostgreSQL'i geri yükleme

Dump'ı PostgreSQL konteynerine kopyalayın:

```bash
sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  cp /opt/sosyospark-transfer/extracted/data/postgres.dump \
  postgres:/tmp/postgres.dump
```

Hedef veritabanını dump ile geri yükleyin:

```bash
sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  exec -T postgres sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-acl --exit-on-error /tmp/postgres.dump'
```

Bu komut hedef veritabanındaki aynı adlı nesneleri dump içeriğiyle değiştirir.
Yeni/boş hedef sunucuda çalıştırılmalıdır; başka bir mevcut veritabanına karşı
çalıştırmayın.

`postgres-globals.sql`, ek PostgreSQL rolleri veya global nesneleri gerektiğinde
inceleme sonrasında kullanılabilecek kurtarma dosyasıdır. Standart SosyoSpark
kurulumunda compose zaten uygulama rolünü oluşturduğu için uygulanması gerekmez.

Geçici dump'ı kaldırın:

```bash
sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  exec -T postgres rm -f /tmp/postgres.dump
```

## 11. MinIO nesnelerini geri yükleme

Normal sunucu taşımasında `minio-objects` taşınabilir kopyasını kullanın:

```bash
sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  run --rm --no-deps --user 0:0 \
  -v /opt/sosyospark-transfer/extracted/data/minio-objects:/restore:ro \
  --entrypoint /bin/sh minio-init -c \
  'set -eu; mc alias set local http://minio:9000 "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY" >/dev/null; mc mirror --overwrite --remove --preserve /restore local/"$MINIO_BUCKET"; mc diff /restore local/"$MINIO_BUCKET"'
```

Son `mc diff` çıktı vermemelidir. Çıktı verirse kaynak ve hedef arasında fark
vardır; uygulamaları başlatmadan önce sorunu çözün.

`minio-volume.tar` yalnızca aynı MinIO sürümüyle düşük seviyeli felaket kurtarma
içindir. Çalışan veya veri içeren bir volume üzerine açmayın. Standart taşımada
bu dosyaya ihtiyaç yoktur.

## 12. Veritabanı ve dependency doğrulaması

```bash
cd /opt/sosyospark/app
sudo -u sosyospark bash infrastructure/scripts/run-with-env.sh \
  pnpm --filter @sosyospark/database db:status

sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  exec -T postgres sh -c \
  'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atqc "select count(*) from pg_catalog.pg_tables where schemaname='\''public'\'';"'
```

Yedeğin doğrulanan public tablo sayısı `122`'dir. Kod ile dump arasında bilerek
eklenmiş daha yeni bir migration yoksa hedefte de aynı sayı beklenir.

Önce restore yapın, ardından `db:status` sonucunu inceleyin. Yalnız gerçekten
pending ve bu kod sürümüne ait forward-only migration varsa şu komutu çalıştırın:

```bash
sudo -u sosyospark bash infrastructure/scripts/run-with-env.sh \
  pnpm --filter @sosyospark/database db:migrate
```

Migration reset veya volume silme yapmayın.

## 13. Uygulamaları systemd ile çalıştırma

Repo dependency servisleri için Compose içerir; web, API ve worker için hazır
production systemd unit dosyası içermez. Aşağıdaki üç unit'i oluşturun.

### API: `/etc/systemd/system/sosyospark-api.service`

```ini
[Unit]
Description=SosyoSpark API
Wants=network-online.target docker.service
After=network-online.target docker.service

[Service]
Type=simple
User=sosyospark
Group=sosyospark
WorkingDirectory=/opt/sosyospark/app
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/bash /opt/sosyospark/app/infrastructure/scripts/run-with-env.sh /usr/local/bin/pnpm --filter @sosyospark/api start
Restart=on-failure
RestartSec=5s
TimeoutStopSec=30s
KillSignal=SIGTERM
UMask=0027
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=full
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

### Worker: `/etc/systemd/system/sosyospark-worker.service`

```ini
[Unit]
Description=SosyoSpark Background Worker
Wants=network-online.target docker.service
After=network-online.target docker.service sosyospark-api.service

[Service]
Type=simple
User=sosyospark
Group=sosyospark
WorkingDirectory=/opt/sosyospark/app
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/bash /opt/sosyospark/app/infrastructure/scripts/run-with-env.sh /usr/local/bin/pnpm --filter @sosyospark/worker start
Restart=on-failure
RestartSec=5s
TimeoutStopSec=30s
KillSignal=SIGTERM
UMask=0027
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=full
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

### Web: `/etc/systemd/system/sosyospark-web.service`

```ini
[Unit]
Description=SosyoSpark Web
Wants=network-online.target
After=network-online.target sosyospark-api.service

[Service]
Type=simple
User=sosyospark
Group=sosyospark
WorkingDirectory=/opt/sosyospark/app
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/usr/bin/bash /opt/sosyospark/app/infrastructure/scripts/run-with-env.sh /usr/local/bin/pnpm --filter @sosyospark/web start
Restart=on-failure
RestartSec=5s
TimeoutStopSec=30s
KillSignal=SIGTERM
UMask=0027
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=full
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

Dosyaları `sudoedit` ile oluşturduktan sonra:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now sosyospark-api sosyospark-worker sosyospark-web
sudo systemctl status --no-pager sosyospark-api sosyospark-worker sosyospark-web
```

Bir servis başlamazsa sırları ekrana basmadan logları inceleyin:

```bash
sudo journalctl -u sosyospark-api -n 100 --no-pager
sudo journalctl -u sosyospark-worker -n 100 --no-pager
sudo journalctl -u sosyospark-web -n 100 --no-pager
```

## 14. Nginx reverse proxy

`alan-adiniz.example` değerini gerçek alan adınızla değiştirin. Aşağıdaki
yapılandırmayı `/etc/nginx/sites-available/sosyospark` olarak oluşturun:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name alan-adiniz.example;

    client_max_body_size 12m;

    location /api/v1/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 300s;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Siteyi etkinleştirin:

```bash
sudo ln -s /etc/nginx/sites-available/sosyospark \
  /etc/nginx/sites-enabled/sosyospark
sudo nginx -t
sudo systemctl reload nginx
```

Production oturum çerezi için HTTPS zorunludur. DNS A/AAAA kaydını hedef
sunucuya yöneltin ve TLS sertifikasını kurumunuzun yöntemiyle veya
[Certbot'un resmî Nginx talimatlarıyla](https://certbot.eff.org/instructions)
kurun. TLS hazır olmadan `SESSION_COOKIE_SECURE=true` ile kullanıcı girişini
test etmeye çalışmayın.

Firewall'da yalnız gereken dış portları açın:

- SSH: `22/tcp` veya kullandığınız özel port
- HTTP: `80/tcp`
- HTTPS: `443/tcp`

PostgreSQL `5432`, Redis `6379`, MinIO `9000/9001`, API `4000` ve web `3000`
portları dış internete açılmamalıdır.

## 15. Resend ile yalnız gönderim yapan adres

Resend'de posta kutusu oluşturulmaz. Doğrulanmış bir domain altında herhangi
bir gönderen adresi doğrudan kullanılabilir; bu adres gelen e-posta almaz.
`mail.sosyospark.com` doğrulandıysa kullanılabilecek adres örneği:

```text
SosyoSpark Destek <destek@mail.sosyospark.com>
```

Tam olarak `destek@sosyospark.com` kullanmak için `sosyospark.com` kök domaini
de Resend'de ayrıca doğrulanmalıdır. Bir alt domainin doğrulanması kök domaini
otomatik doğrulamaz.

API anahtarı için güvenli sıra:

1. Sohbet, ticket veya loga yazılmış eski anahtarı Resend panelinden iptal edin.
2. `Sending access` yetkili ve yalnız `mail.sosyospark.com` domainine kısıtlı
   yeni bir anahtar üretin.
3. Anahtarı sohbetten göndermeyin. Hedef sunucuya doğrudan SSH ile bağlanın.
4. Bu taşıma için kurulan root-only aracı çalıştırın:

```bash
sudo /root/configure-sosyospark-resend.sh
```

Araç anahtarı terminalde göstermeden ister, Resend'in güvenli test alıcısına
bir gönderim yapar ve yalnız başarılı olursa `RESEND_API_KEY` ile `MAIL_FROM`
değerlerini izinleri `600` olan `.env.local` dosyasına kaydeder. Test sonucu
Resend panelindeki Emails ekranından da doğrulanmalıdır.

Bu repo sürümünde henüz uygulama olaylarına bağlı bir transactional e-posta
servisi bulunmuyorsa bu adım yalnız gönderen kimliğini ve erişimi doğrular.
Kayıt doğrulama, parola sıfırlama veya bildirim e-postaları ayrıca uygulama
akışlarına bağlanmalıdır.

## 16. Son kontroller

Sunucu içinden:

```bash
curl -fsS http://127.0.0.1:4000/api/v1/health/live
curl -fsS http://127.0.0.1:4000/api/v1/health/ready
curl -fsSI http://127.0.0.1:3000/

sudo systemctl is-active sosyospark-api sosyospark-worker sosyospark-web nginx
sudo docker compose \
  --env-file /opt/sosyospark/app/.env.local \
  -f /opt/sosyospark/app/infrastructure/docker/docker-compose.yml \
  ps
```

Dışarıdan HTTPS üzerinden en az şunları doğrulayın:

1. Ana sayfa açılıyor.
2. Kullanıcı girişi ve session cookie çalışıyor.
3. Gönderiler, mesajlar ve bildirimler görünüyor.
4. MinIO medyaları yükleniyor.
5. Yeni bir test medya yüklemesi yapılabiliyor.
6. Worker işleri işleniyor.
7. Yönetim ve finans verileri beklenen sayılarla görünüyor.
8. Mobil görünüm ve PWA statik dosyaları açılıyor.

## 17. DNS geçişi ve veri kaybını önleme

Canlı geçiş için güvenli sıra:

1. DNS TTL'ini önceden düşürün.
2. Eski sunucuda yeni yazmaları durdurun veya bakım moduna alın.
3. Eski sunucudan son güncel PostgreSQL ve MinIO yedeğini alın.
4. Bu belgedeki restore ve doğrulama adımlarını son yedekle tekrarlayın.
5. Yeni sunucudaki API, worker, web, TLS ve veriyi doğrulayın.
6. DNS'i yeni sunucuya çevirin.
7. Eski sunucuyu bir süre salt-okunur/kapalı bekletin; iki tarafa yazmayın.
8. Kritik kullanıcı akışları doğrulandıktan sonra eski sunucuyu hizmetten çıkarın.

Bu yedek oluşturulduktan sonra eski sunucuda yeni veri üretilmediyse 3. adımda
yeniden yedek almak gerekmez.

## 18. Güvenli temizlik

Başarılı restore ve kullanıcı kabulünden sonra hedefteki açık arşiv ve anahtar
kopyasını kaldırın. Şifreli yedeğin güvenli bir offline kopyasını saklayın.

Silmeden önce doğru hedef sunucuda ve doğru dizinde olduğunuzu iki kez kontrol
edin. Saklama politikanıza göre temizlenecek hassas dosyalar:

```text
/opt/sosyospark-transfer/sosyospark-full-20260908-141526Z.key
/opt/sosyospark-transfer/sosyospark-full-20260908-141526Z.tar.zst
/opt/sosyospark-transfer/extracted/
```

Kaynak sunucudaki yedeği ancak bilgisayarınızdaki ve hedef sunucudaki kopyaları
hash ile doğruladıktan ve geri yüklemeyi başarıyla tamamladıktan sonra silin.

## 19. Geri dönüş planı

Yeni sunucuda kritik hata görülürse:

1. DNS'i hemen eski sunucuya çevirmeden önce yeni sunucuda oluşan yazmaları
   durdurun.
2. Hangi sunucunun authoritative veri kaynağı olduğuna karar verin.
3. İki veritabanını bağımsız biçimde yazılabilir bırakmayın.
4. Yeni sunucuda kullanıcı verisi oluştuysa bunu kaybetmeden birleştirme planı
   hazırlayın; eski dump'ı körlemesine tekrar yüklemeyin.
5. Sorun giderildikten sonra tek authoritative sunucu üzerinden hizmet verin.

## Hızlı kontrol listesi

- [ ] Üç yedek dosyası hedefe aktarıldı.
- [ ] Dış SHA-256 kontrolü geçti.
- [ ] Paket açıldı ve `manifest/data.sha256` tamamen geçti.
- [ ] `.env.local` hedef alan adı ve production ayarlarıyla güncellendi.
- [ ] `pnpm install --frozen-lockfile` ve `pnpm build` geçti.
- [ ] Dependency container'ları healthy.
- [ ] PostgreSQL restore hatasız tamamlandı ve tablo sayısı doğrulandı.
- [ ] MinIO restore tamamlandı ve `mc diff` boş çıktı.
- [ ] API, worker ve web systemd servisleri active.
- [ ] Nginx ve HTTPS çalışıyor.
- [ ] Login, medya, mesaj, worker ve kritik finans ekranları test edildi.
- [ ] DNS yalnız doğrulamalardan sonra değiştirildi.
- [ ] Açık arşiv ve hedefteki key kopyası güvenli biçimde temizlendi.
