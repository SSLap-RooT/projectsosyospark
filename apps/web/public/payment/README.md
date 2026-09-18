# Ödeme logosu

Tek resmî logo `/opt/sosyospark/app/apps/web/public/iyzico-ile-ode.svg` dosyasıdır.
Visa, MasterCard ve iyzico markalarını birlikte içerir. Tarayıcı yolu
`/iyzico-ile-ode.svg` olur; bu dizinde ayrı marka dosyaları beklenmez.

`/opt/sosyospark/app/apps/web/src/features/payments/payment-branding.tsx` aynı logoyu
TR/EN/DE bakiye yükleme formunda ödeme sağlayıcısı/güvenlik açıklamasının hemen altında
ve ortak footer’ın ödeme alanında gösterir. Görsel, en-boy oranı korunarak dar ekranlara
uyum sağlar ve anlamlı alternatif metin taşır.

Görsel yüklenemezse kırık görsel yerine yalnız sağlayıcı bilgisi gösterilir; ayrı marka
yazıları, sahte logolar veya haricî görsel kaynakları kullanılmaz.
