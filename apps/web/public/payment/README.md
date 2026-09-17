# Ödeme marka assetleri

Gerçek logo dosyaları bu görevde oluşturulmadı veya indirilmedi. Kullanım hakkı olan resmî
assetler işletmeci tarafından şu tam yollara eklenecek:

- `/opt/sosyospark/app/apps/web/public/payment/visa.svg`
- `/opt/sosyospark/app/apps/web/public/payment/mastercard.svg`
- `/opt/sosyospark/app/apps/web/public/payment/iyzico-ile-ode.svg`

Tarayıcı yolları sırasıyla `/payment/visa.svg`, `/payment/mastercard.svg` ve
`/payment/iyzico-ile-ode.svg` olur. Haricî bir görsel kaynağı kullanılmaz.

`/opt/sosyospark/app/apps/web/src/features/payments/payment-branding.tsx` yükleme tamamlanana
kadar düz metin fallback gösterir; eksik/hatalı dosyada görseli kaldırır. Dosyaları aynı
yollara eklemek yeterlidir; marka çizimi, sahte rozet veya kırık görsel gösterilmez.

Visa/MasterCard alanı cüzdan yüklemede kartla ödeme açıklamasının altında ve ortak footer’ın
kompakt ödeme bölümündedir. iyzico alanı aynı ödeme formunda CTA ve sağlayıcı açıklamasının
hemen altındadır. Bileşenler mevcut TR/EN/DE cüzdan yükleme ekranlarında ortaktır.
