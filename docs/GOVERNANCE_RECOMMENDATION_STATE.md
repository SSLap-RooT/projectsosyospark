# SosyoSpark — Governance + Recommendation State

Handoff. Source-of-truth: governance, event discovery, admin, recommendation.
Commit/push yok. Branch: `rescue/frontend-rebuild`.

## PHASE 1 — Event Calendar + Detail + Participation

- STATUS: COMPLETED
- Migration: yok
- Ana dosyalar: `events-pages.tsx`, `event-policy.ts`, `GET /events/discover-calendar`
- Test: `event-policy.test.ts` (5), `events-calendar.integration.test.ts` (1) PASS

## PHASE 2 — Community representative applications + RBAC

- STATUS: COMPLETED
- Migration: `0021_community_governance`
- Roller: `group_representative`, `district_representative`, `province_representative` (platform admin değil)
- Üye UI: `/yonetici-basvurulari`
- Grup detay: Grup Sözcüleri
- Test: `governance.integration.test.ts` (1) PASS

## PHASE 3 — AdminShell + dashboard + application review

- STATUS: COMPLETED
- Session `platformRole`; finans nav yalnız `super_admin`
- Dashboard gerçek sayaçlar: işletme/kurum/yönetici başvurusu/kampanya/itiraz
- Admin review: `/yonetim/yonetici-basvurulari/{grup,il,ilce}`

## PHASE 4 — Survey backend + admin survey

- STATUS: COMPLETED
- Migration: `0022_interest_survey_recommendations`
- Tablolar: interest_categories, interests, survey_questions/options/weights, user_survey_answers, user_interest_scores, recommendation_feedback
- Admin list GET'leri `assertAdmin` ile korunur
- Admin UI: kategoriler, ilgi alanları, sorular, seçenekler, ağırlıklar
- Admin: `/yonetim/ilgi-alanlari`

## PHASE 5 — Member survey onboarding

- STATUS: COMPLETED
- Yeni MEMBER: `interest_survey_required=true` → `/onboarding/ilgi-alanlari` gate
- Mevcut MEMBER: required=false, banner prompt, lockout yok
- Business/institution ankete girmez

## PHASE 6 — Deterministic recommendation engine

- STATUS: COMPLETED
- Scoring: survey 0.35 + geography 0.20 + social 0.15 + freshness 0.10 + behavior 0.20
- ViewerScope hard filter, block exclusion, hide persistence
- Redis SoT değil
- Test: `scoring.test.ts` (8) PASS

## PHASE 7 — Recommendation UI

- STATUS: COMPLETED
- `/kesfet`, RightRail, `/etkinlikler` “Sana önerilen”
- “İlgilenmiyorum” server’da saklanır
- Ana feed kronolojik kalır
- Web/API typecheck PASS
- Survey integration: 4 PASS (answers, required, hide, admin 403/200)

## Bilinen issue

- Paid event yok (schema `events_free_only_chk`)
- Event cover image yok
- People recs coğrafi fallback; mutual-friend SQL sade
- Admin rozet / sistem mesajı ekranları placeholder
- Admin etkinlik menüsü şu an onay kuyruğu; tam etkinlik listesi yok
- Görsel browser smoke bu oturumda çalıştırılmadı (`pnpm dev` ayakta)

## Sonraki

Kullanıcı görsel/akış review.
