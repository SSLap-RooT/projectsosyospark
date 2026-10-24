# Akışta aktif etkinlikler ve grup profil resimleri

## Davranış

- Akışın mevcut yaklaşan etkinlikler kartının hemen altında aktif etkinlikler kartı bulunur.
- Aktif etkinlik: yayınlanmış, başlamış ve henüz bitmemiş yerel etkinliktir. Planlı etkinlikler ve anlık buluşmalar dahildir.
- Kart en fazla beş etkinlik gösterir. Veri yoksa “Aktif etkinlik yok.” metni ve “Tümünü gör” bağlantısı görünür.
- “Tümünü gör”, `?timing=active` ile yalnız aktif etkinliklerin sayfalanabilen listesini açar. TR/EN/DE rotaları desteklenir.
- Yaklaşan etkinlikler kartı yalnız henüz başlamamış etkinlikleri gösterir. Genel etkinlik API sorgusunun varsayılan davranışı korunur.
- Etkinlik zaman filtresi pagination/limit öncesinde merkezi ViewerScope sorgusunda uygulanır. Başka il ve başka ilçe içerikleri görünmez; il kapsamlı içerikler kendi ilinde görünür.
- Hem standart hem kişiselleştirilmiş grup önerilerinde grup profil resmi gösterilir. Resmi olmayan gruplarda baş harfler kullanılır.
- Kişiselleştirilmiş önerilerde isteğe bağlı `avatarUrl`, mevcut yetki kontrollü grup avatarı endpoint'ini kullanır; storage key gönderilmez.
- Migration veya paket/lockfile değişikliği yoktur.

## Doğrulama ve kabul

- Kart sırası, beş kayıt sınırı, TR/EN/DE boş durum, yüklenme/hata durumu ve grup avatarları için web testleri eklendi.
- Aktif liste bağlantısı, cursor ile daha fazla yükleme ve authenticated/no-store API isteği test edildi.
- Etkinlik entegrasyonu aktif/yaklaşan ayrımı, anlık buluşma, cursor, bölgesel görünürlük ve gizli/bitmiş durumları kapsar.
- Öneri entegrasyonu avatar URL'sini ve storage key'in cevapta bulunmadığını doğrular.
- Gerçek bileşenler ve örnek API verileriyle 390×844 ve 1280×900 tarayıcı smoke testleri geçti; görseller ve boş durum kullanıcı tarafından onaylandı.
- Önizleme kanıtları kaynak repo dışında `/opt/sosyospark/work/feed-active-preview/` altında tutulur.

Deploy manuel operatör işlemidir. CI ve HOST readiness kanıtları deploy başarısı anlamına gelmez.
