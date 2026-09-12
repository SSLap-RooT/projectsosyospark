# SosyoSpark UI/UX Transformation State

Living handoff. A new chat should read this file + `AGENTS.md` + `git status` / `git diff`.

**Branch:** `rescue/frontend-rebuild`
**Date:** 2026-08-16
**Commit policy:** do not commit or push unless the user asks.

---

## Design decisions

- Blue brand. Green is success-only.
- No gradients, no glassmorphism, no neon, no giant shadows.
- Document scroll for social desktop (main + rail together). Sidebar may be sticky.
- Cards last. Hierarchy / type / spacing first.
- Shared primitives first; page patches second.
- Institution management is a shorter operator nav, not a business-panel clone.
- Fake users/posts/stats are forbidden. Demo seed is allowed.

See `docs/UI_UX_DESIGN_SYSTEM.md`.

---

## Completed in this pass (Phase 0 foundation + high-impact surfaces)

### Shared system

- `Button` gained `link` variant.
- Dialog: header class, mobile bottom-sheet layout under 768px.
- Removed `backdrop-filter` glass from topbar, tabbar, sticky CTA.
- Page width: listing/marketplace pages use the full working area; readable pages stay measured.
- Form max-width already `--ss-measure-form`; listing exception added.
- `--ss-z-popover` alias so search panel stacking is defined.

### Member

- Campaign listing: discovery grid, org identity, benefit, expiry, joined state, primary CTA.
- Campaign detail: hero/cover composition, not a stacked admin panel.
- Campaign filters: one toolbar (chips + category select) instead of two chip rows.
- Profile cover height increased; existing cover/avatar/tabs composition kept.

### Community

- Calendar: desktop pills already present; mobile grid days now show a count badge plus existing strip + agenda.

### Business public

- Profile facts compacted (no labelled mini-cards).
- Tabs use `TabStrip` (real tab nav), not chips.
- Facilities public grid: 2× / 4× compact tiles, not bordered list cards.

### Business management

- Removed duplicate “business tools” card grid from profile (nav already has those destinations).
- Posts: social composer + overflow menu for delete (no glued [Kaldır] under the card).
- Menu CSS: category / product hierarchy, add-category as a compact row.

### Institution

- Operator home no longer fetches or displays business campaign/ad/wallet/auction stats.
- Module label: “Kurum araçları”. Shorter nav already in `operatorNav('institution')`.

### Navigation

- Register terms/privacy `href="#"` replaced with non-link emphasis (no fake legal URLs).

---

## Route inventory (canonical TR; EN/DE mirror)

Counted unique user-facing surfaces (not locale duplicates).

### PUBLIC / AUTH (9)

`/` `/giris` `/kayit` `/kayit/uye` `/kayit/isletme` `/kayit/kurum` `/onboarding/konum` `/offline` `/not-found-locale`

### MEMBER (~70)

District home `/[province]/[district]`, `/kesfet`, `/kaydedilenler`, `/arkadaslar`, `/arkadaslik-istekleri`, `/kullanici/[username]`, `/profil`, `/profil/duzenle`, `/gonderi/[publicId]`, `/hikayeler/[publicId]`, `/bildirimler`, messages (`/mesajlar`, `/gruplar`, `/sistem`, `[publicId]`, `/sohbet/[publicId]`), groups (`/gruplar`, `/olustur`, `/gruplarim`, `[slug]`, `/yonet`, `/sohbet`, `/sohbet/[channel]`), events (`/etkinlikler`, `/olustur`, `/etkinliklerim`, `[slug]`, `/yonet`, `/check-in`), `/biletlerim`, `/biletler/[publicId]`, `/takvimim`, campaigns (`/kampanyalar`, `/kodlarim`, `[publicId]`), auctions (`/ihaleler`, `[publicId]`, `/tekliflerim`), wallet (`/cuzdan`, `/islemler`, `/bakiye-yukle`, `/banka-transferi`), `/premium`, `/premium/gecmis`, settings (`/guvenlik`, `/konum`, `/bildirimler`, `/dil`, `/gorunum`), `/hesap/sikayetlerim`, `/hesap/itirazlar`, `/onboarding/ilgi-alanlari`, `/yonetici-basvurulari`, `/kurulus-basvurusu`, `/takip-ettiklerim`, `/kuruluslarim` + nested manage/staff/branches/docs/wallet/auctions/campaigns/ads.

### BUSINESS PUBLIC (2 + redirects)

`/isletmeler` `/isletmeler/[slug]` (`/kuruluslar` redirects here)

### BUSINESS MANAGEMENT (`/isletme-paneli/**`)

home, profil, gonderiler, duyurular, menu, imkanlar, galeri, kampanyalar (+ kod), reklamlar (+ olustur + [uuid]), ihaleler (+ tekliflerim + [uuid]), cuzdan, personel, mesajlar (+ [uuid]), bildirimler, ayarlar/{genel,hesap,bildirimler,guvenlik,dil}

### INSTITUTION MANAGEMENT (`/kurum-paneli/**`)

home, profil, etkinlikler, mesajlar (+ [uuid]), bildirimler, ayarlar/{…}

### ADMIN (`/yonetim/**`, ~28)

dashboard, users, businesses, institutions, orphan `/yonetim/kuruluslar`, governance apps (group/il/ilce), groups, group categories, events, campaigns, ads, auctions (+ create + [id]), premium, finance (+ eft + providers), badges, interests, system messages, reports, sanctions, appeals, chat rules, audit

**Approximate unique TR routes: ~150** (member + public + operator extras + admin). Locale triples (`en/`, `de/`) are mirrors, not extra product surfaces.

---

## Audited this pass (code + CSS; browser still required)

- Design tokens, Button, Card, Input, Dialog, Empty/Error, Tabs, Shell, Operator, Admin chrome
- `/kampanyalar`, campaign detail composition
- `/isletmeler/[slug]` hero/tabs/facilities
- `/isletme-paneli` home/profile/posts/menu/facilities
- `/kurum-paneli` home
- Calendar `/takvimim` / events calendar
- Register consent labels

---

## Changed shared components / CSS

- `packages/ui/src/components/Button.tsx` (`link` variant)
- `packages/ui/src/components/Dialog.tsx`
- `packages/ui/src/styles/tokens.css`
- `packages/ui/src/styles/components.css`
- `apps/web/src/design/tokens.css`
- `apps/web/src/design/layout.css`
- `apps/web/src/design/components.css`
- `apps/web/src/design/community.css`
- `apps/web/src/design/social.css`
- `apps/web/src/design/operator.css`

---

## Remaining routes / known issues

- Full browser QA at 390 / 768 / 1440, light + dark, all account types — **not finished**.
- Group detail / group chat / event detail / messages / admin tables: existing system applied, not visually re-shot this pass.
- `/yonetim/kuruluslar` is an orphan admin page (not in side nav).
- Settings side-nav still lands on `/ayarlar/guvenlik` (no settings hub).
- Legal terms/privacy pages do not exist; consent copy is no longer a dead `#` link.
- Institution public profile still shares `/isletmeler/[slug]` (product routing), with facilities tab hidden for non-business.
- Business campaign create form is still a long management form (functional; visual polish remaining).
- Ads create/preview and auction bid action: structure exists (`auction-doc`); needs live visual review.
- Admin mobile stacked tables exist (`.ss-table--stack`) but not all admin lists may use it.

---

## Next exact phase

1. Browser-render member core (home, feed, campaigns, profile, discover) at 1440 / 768 / 390 light+dark.
2. Group detail, group management, group chat, event detail, messages.
3. Business ads/auctions/wallet visual pass.
4. Admin tables + filters + action menus on real data.
5. Accessibility sweep (focus, dialogs, icon labels).

---

## Test status

Ran this pass:

- `pnpm --filter @sosyospark/ui test:unit` — 4 passed
- `pnpm --filter @sosyospark/ui typecheck` — passed
- `pnpm --filter @sosyospark/web typecheck` — passed
- `pnpm --filter @sosyospark/web test:unit` — 24 files / 72 tests passed

Browser: Playwright screenshots of member routes at 1440 / 768 / 390, light + dark (home, campaigns, profile, groups, events, calendar, businesses, discover, messages, friends). No horizontal overflow on those captures.

Not run: `pnpm format:check`, `pnpm lint`, `pnpm build`, integration tests.

Do not treat this as full product completion. Remaining phases still need visual passes.
