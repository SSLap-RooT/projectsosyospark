# SosyoSpark — Business Panel State

**Belge:** `docs/BUSINESS_PANEL_STATE.md`  
**Dal:** `rescue/frontend-rebuild`  
**Durum:** USER REVIEW REQUIRED  
**Commit:** yok (istenmedi)

---

## Completed phases

- **PHASE 0** Audit (routes, auth, member-shell bounce, ID mix-up, gallery shadowing, profile lock)
- **PHASE A** Routes / navigation / operator shell / authorization
- **PHASE B** Profile + public profile integration
- **PHASE C** Business posts composer + list
- **PHASE D** Menu + facilities + gallery + announcements
- **PHASE E** Campaigns + code lookup/redeem + pause/archive
- **PHASE F** Advertisements (single CTA, panel create/detail routes)
- **PHASE G** Auctions / Tekliflerim (panel paths + `GET /auctions/my-bids` alias)
- **PHASE H** Wallet (org or profile publicId; ledger transactions list)
- **PHASE I** Responsive CSS (drawer `<960px`, menu cards, wrapping actions) — viewport screenshots not taken
- **PHASE J** Authenticated HTTP smoke on demo business + member forbidden check

---

## Canonical routes (TR)

| Section        | Path                                   |
| -------------- | -------------------------------------- |
| Genel bakış    | `/isletme-paneli`                      |
| Profil         | `/isletme-paneli/profil`               |
| Gönderiler     | `/isletme-paneli/gonderiler`           |
| Duyurular      | `/isletme-paneli/duyurular`            |
| Menü           | `/isletme-paneli/menu`                 |
| İmkanlar       | `/isletme-paneli/imkanlar`             |
| Galeri         | `/isletme-paneli/galeri`               |
| Kampanyalar    | `/isletme-paneli/kampanyalar`          |
| Kod doğrula    | `/isletme-paneli/kampanyalar/kod`      |
| Reklamlar      | `/isletme-paneli/reklamlar`            |
| Reklam oluştur | `/isletme-paneli/reklamlar/olustur`    |
| İhaleler       | `/isletme-paneli/ihaleler`             |
| Tekliflerim    | `/isletme-paneli/ihaleler/tekliflerim` |
| Cüzdan         | `/isletme-paneli/cuzdan`               |
| Personel       | `/isletme-paneli/personel`             |

Public profile: `/isletmeler/[slug]`  
Source of truth: `apps/web/src/features/operator/operator-routes.ts`  
Panel-aware links: `apps/web/src/features/operator/operator-links.tsx`

Unknown `/isletme-paneli/*` segments redirect to panel root (`parseOperatorRoute` → `null` → `redirect`).

---

## Modified / added files (this rebuild)

**New**

- `apps/web/src/features/operator/business-pages.tsx`
- `apps/web/src/features/operator/operator-links.tsx`
- `apps/web/src/features/operator/operator-routes.test.ts`
- `apps/web/src/features/shell/account-page-shell.tsx`
- `apps/api/src/organizations/business-profile.service.ts` (may pre-exist on branch)
- `docs/BUSINESS_PANEL_STATE.md`

**Heavily touched for this task**

- `apps/web/src/features/operator/operator-routes.ts`
- `operator-frame.tsx`, `operator-shell.tsx`, `operator-section.tsx`, `operator-home.tsx`
- `apps/web/src/design/operator.css`
- `apps/web/src/features/ads/ads-pages.tsx`
- `apps/web/src/features/campaigns/campaigns-pages.tsx`, `campaigns-api.ts`
- `apps/web/src/features/auctions/auctions-pages.tsx`
- `apps/web/src/features/finance/finance-pages.tsx`, `finance-api.ts`
- `apps/web/src/features/organizations/organizations-api.ts`, `organizations-pages.tsx`
- `apps/web/src/features/feed/post-composer.tsx`, `post-card.tsx`
- `apps/web/src/app/isletmeler/[slug]/page.tsx` (+ en/de org slug pages)
- `apps/api/src/organizations/organizations.controller.ts`, `organizations.service.ts`
- `apps/api/src/posts/posts.controller.ts`
- `apps/api/src/finance/finance.service.ts`
- `apps/api/src/campaigns/campaigns.service.ts`, `campaigns.controller.ts`
- `apps/api/src/auctions/auctions.controller.ts`, `auctions.service.ts`

Branch also contains unrelated uncommitted work (groups, stories, ads, migrations 0025–0027). Do not revert.

---

## Migrations

None in this business-panel pass. No DB reset. No rewritten applied migrations.

Existing business schema (menu, gallery, amenities, announcements, posts.organization_id) was reused.

---

## Endpoints (business-relevant)

| Method | Path                                                                         | Notes                                                          |
| ------ | ---------------------------------------------------------------------------- | -------------------------------------------------------------- |
| PATCH  | `/api/v1/organizations/:orgId/profiles/:profileId`                           | Active orgs may update public fields; province/district locked |
| POST   | `/api/v1/organizations/:orgId/posts`                                         | Owner/admin manager only                                       |
| POST   | `/api/v1/organizations/:orgId/posts/media`                                   | Business post media (not member `/posts/media`)                |
| DELETE | `/api/v1/organizations/:orgId/posts/:postId`                                 | Soft-delete, org-scoped                                        |
| GET    | `/api/v1/organizations/:slug/posts\|menu\|amenities\|gallery\|announcements` | Session, not member-only                                       |
| GET    | `/api/v1/organizations/:orgId/gallery/manage`                                | Declared before `:slug/gallery/:imagePublicId`                 |
| POST   | `/api/v1/campaigns/:id/pause\|resume\|archive`                               | Archive → `cancelled` (logical)                                |
| GET    | `/api/v1/campaigns/redeem/:code`                                             | Lookup, not redeem                                             |
| POST   | `/api/v1/campaigns/redeem`                                                   | Atomic `FOR UPDATE` redeem                                     |
| GET    | `/api/v1/organizations/:id/wallet`                                           | Org **or** profile publicId                                    |
| GET    | `/api/v1/organizations/:id/wallet/transactions`                              | Ledger                                                         |
| GET    | `/api/v1/auction-bids/mine`                                                  | Canonical my-bids                                              |
| GET    | `/api/v1/auctions/my-bids`                                                   | Alias added so `:publicId` no longer 500s on `my-bids`         |
| GET    | `/api/v1/posts/:id` and `.../media/:mediaId`                                 | Session (business can view); writes stay member-guarded        |

---

## Tests

- `apps/web/src/features/operator/operator-routes.test.ts` — passed
- `pnpm --filter @sosyospark/web typecheck` — passed
- Authenticated HTTP smoke (demo business Yeşilırmak Coffee, Amasya/Merkez):
  - All listed panel routes 200
  - Unknown segment 307 → `/isletme-paneli`
  - Public `/isletmeler/{slug}` 200
  - Profile PATCH persists
  - Post create appears on public posts then DELETE
  - Campaign pause then resume (left `active`)
  - Wallet by org id and profile id 200
  - Member `/isletme-paneli` → member home; manage/post 404 `ORGANIZATION_NOT_FOUND`
- Integration suite not re-run in full
- Visual breakpoints 390/430/768/1024/1440 not screenshot-verified

---

## Unresolved issues / limitations

1. **Menu item photo upload** — schema has `image_key`; no manager upload endpoint/UI.
2. **Menu order** — up/down buttons, not drag-and-drop.
3. **Staff vs owner/admin** — `canManageOrganization` is owner/admin only. Staff can redeem codes (`canRedeemCampaign`) but cannot create posts/menu/profile updates.
4. **Wallet** — staff/admin role split: wallet `requireOwnedProfile` is owner/admin. Demo wallet balance was 0; no spend rows to show.
5. **Ads** — create page loads; no demo ad in `ads/mine`. Approval lifecycle not clicked end-to-end (would create a real draft).
6. **Auctions** — eligible list empty in current demo; bid submit not live-tested. Competitor fields still hidden on business cards.
7. **Business PostCard** — `interactive={false}` (like/comment/bookmark stay member APIs).
8. **No separate short-bio vs about** — one `description` field (2000).
9. **No category field** on organization profile in current schema.
10. **Pre-existing API typecheck** — `apps/api/src/demo/demo-operator-seed.ts` (`put` not in demo HTTP union); unrelated.
11. **Original `pnpm dev` web child had died**; a `pnpm dev:web` process was started on `127.0.0.1:3000` for smoke.

---

## Exact next step

User visual review of `/isletme-paneli/**` on 390px and desktop.

If continuing in a new chat:

1. Do not commit unless asked.
2. Optional: menu item image upload (forward-only migration only if storage key flow is missing).
3. Optional: Playwright viewport screenshots for PHASE I.
4. Optional: create a draft ad and walk DRAFT → submit → (admin approve) without bypassing approval.
5. Optional: seed or open an auction and submit a bid, then confirm Tekliflerim.

---

## Demo

Use existing demo BUSINESS account (do not duplicate):

- Email constant: `DEMO_BUSINESS_EMAIL` in `apps/api/src/demo/demo-namespace.ts`
- Public slug (current seed): `yesilirmak-coffee-*`
- Display name: Yeşilırmak Coffee / Amasya Merkez

---

## Event Hosting — Step 7 management UI (2026-08-18)

### Final product rules

- `NO_VENUE`: venue is not required and `venue_name` remains empty.
- `DIRECT_VENUE`: the organizer enters the venue directly.
- `HOSTING_OFFERS`: approved eligible businesses submit free hosting offers; no platform fee or payment obligation exists. Group owner/admin may compare and select one offer.
- `SEALED_HOSTING_BID`: bids stay private from competitors. Only super admin may reveal/select after close; selection reason is required, the highest amount does not automatically win, and losing businesses do not pay.
- Participant thresholds produce a recommendation only. The organizer/admin retains all allowed hosting-mode choices; UI and backend do not automatically force a mode.

### Management UI

- Business panel: `Ev Sahipliği Fırsatları` / `Hosting opportunities` / `Gastgebermöglichkeiten`; event facts, eligibility, free offer form, sealed bid form and own-offer state.
- Group management → Events: free offer comparison and host selection. Paid sealed winner selection is not exposed.
- Admin → Event hosting: round, participants, eligibility, capacity, facilities, conflicts, benefit, financial amount, payment and official assignment state. Candidate order is not presented as a ranking.
- Event create/manage: all four hosting modes, non-forcing scale suggestion, round creation and opening.
- Member event detail continues to use the immutable official venue snapshot, participant benefit and assignment-bound check-in context.

### Read APIs added for the UI

| Method | Path                                                            | Scope                                                           |
| ------ | --------------------------------------------------------------- | --------------------------------------------------------------- |
| GET    | `/api/v1/event-hosting/opportunities?businessProfilePublicId=…` | Managed business; own offer/bid only                            |
| GET    | `/api/v1/event-hosting/managed-rounds?groupSlug=…`              | Group owner/admin                                               |
| GET    | `/api/v1/event-hosting/rounds/:id/manage`                       | Authorized group/admin manager; sealed privacy remains enforced |
| GET    | `/api/v1/admin/event-hosting/rounds`                            | Platform admin scoped list                                      |
| GET    | `/api/v1/admin/event-hosting/rounds/:id`                        | Admin comparison detail; sealed bids remain super-admin only    |

All authenticated hosting responses are `Cache-Control: no-store`. Business list contracts deliberately omit competitor count, amount and rank.

### Database / migrations

No migration was created or rewritten in Step 7. The existing forward-only event-hosting chain `0034`–`0044` is reused and is applied in the local database.

Legacy sealed bids created before Step 4 can lack participant-benefit and facility-commitment fields. Read models normalize their historical facility snapshot so management pages remain available, label missing legacy values explicitly, and keep those incomplete bids non-selectable. New submissions remain protected by request, service and database validation.

### Step 7 verification

- Contracts event-hosting unit: 8/8 passed.
- API hosting policy unit: 8/8 passed.
- API sealed-threshold integration: 1/1 passed.
- API free-offer lifecycle integration: 1/1 passed.
- Sealed paid-bid integration was not run because the PostgreSQL escalation request was cancelled; it must not be reported as passed.
- Contracts, database and web typechecks passed. API typecheck reaches one pre-existing unrelated `auctions.service.ts` unused-method error; no event-hosting type error remains.
- Targeted ESLint has no errors (one pre-existing unused disable warning in `group-manage-page.tsx`).
- Playwright browser QA passed for Business opportunities, Group hosting management and Admin hosting at 1440/768/390 in Light and Dark. The Business check also asserts a successful opportunities API response and no load-error state. Member official-venue rendering was skipped because the local seed has no event with an official-host assignment.
