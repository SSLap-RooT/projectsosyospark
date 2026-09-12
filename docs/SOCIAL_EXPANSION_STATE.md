# SosyoSpark — Social Expansion State

Handoff belgesi. Kısa tutulur.

## Durum

Phase A–E uygulandı. İlgili unit/integration testler geçti. Commit/push yok.

## Tamamlanan

### Phase A

- `/kayit` kompakt hesap kartları
- `UNDERAGE` ham kodu UI’da yok
- Keşfet `/kesfet` + ViewerScope
- Kaydedilenler unique/idempotent, gizlilik bypass yok

### Phase B

- Takvimim: yalnız `confirmed` / `checked_in`
- `event_reminder` 24s + 2s, dedupe_key
- Sosyal bağlam (gerçek sayılar)

### Phase C

- Rozetler: check-in / grup / arkadaşlık / kampanya, duplicate yok
- Kampanya Kodlarım
- İşletme/kurum duyuruları (post değil)

### Phase D

- Friend-only DM; işletme/kurum DM yok
- Canonical pair, unread, SSE `message.*`
- Unfriend/block sonrası composer kapalı
- Mesajlar: Özel / Gruplar / Sistem

### Phase E

- Grup `#genel` + extra kanallar (owner/admin)
- ACTIVE membership şart; çıkarılınca 403
- IRC layout (kanallar | timeline | üyeler)
- Moderator mesaj silme; block/mute izleyici bazlı gizler
- Realtime: mevcut SSE `channel: message`

## Ana alanlar

- `packages/database` 0016–0020
- `packages/contracts` discover, saved, calendar, badges, announcements, dm, group-chat
- `apps/api` discover, saved, calendar, badges, announcements, messaging, group-chat
- `apps/web` kayıt, keşfet, kaydedilenler, takvim, rozet, kodlarım, duyuru, DM, IRC chat

## Migration

- `0016` saved_items — uygulandı
- `0017` event_reminder — uygulandı
- `0018` badges + announcements — uygulandı
- `0019` dm_* + messaging restriction — uygulandı
- `0020` group_channels / messages / reads — uygulandı
- Eski migration dosyalarına dokunulmadı

## Kalan / bilinmeyen

- 1440x900 / 390x844 tarayıcı görsel kabul kullanıcıda
- Reminder realtime push yok (worker DB yazar)
- `pnpm --filter @sosyospark/web lint` önceden kırık: `@next/next/no-img-element` ads/campaigns
- Global search yok (kapsam dışı)
- DM/group chat attachment yok (bilinçli)

## Son test

- API typecheck + lint geçti
- Web typecheck geçti
- Web unit: routes, auth-errors, register-form (UNDERAGE) geçti
- Integration: phase D 1/1, phase E 1/1 geçti
