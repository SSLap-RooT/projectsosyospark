# PERSONAL SHOWCASE STATE (Kişisel Vitrin)

## Status: IN PROGRESS

**Branch:** `rescue/frontend-rebuild`
**Current Phase:** Phase A — Database Migration & Schema

---

## Progress Overview

- [x] Discovery & System Audit
- [x] Implementation Plan Approval
- [x] Phase A: Database Migration (0031_personal_showcase.sql) & Drizzle Schema
- [x] Phase B: Contracts Package (Zod schemas & types)
- [ ] Phase C: Backend Module (NestJS Showcase Service, Controller, Policy)
- [ ] Phase D: Frontend Profile Vitrin Tab & Routing
- [ ] Phase E: Frontend Product Detail, Card, Form, Image Upload
- [ ] Phase F: Frontend Product Conversation UI
- [ ] Phase G: Premium Expiry Grace & Cleanup
- [ ] Phase H: Demo Data Seed & Clean
- [ ] Phase I: Moderation & Admin Actions
- [ ] Phase J: Localization (TR, EN, DE)
- [ ] Phase K: Responsive & Visual QA
- [ ] Phase L: Full Regression Verification

---

## Key Decisions & Constraints

1. **Non-Marketplace Social Profile Showcase:** No global cart, no global /pazar route, no global search catalog, no payment/shipping gateway integration.
2. **Account Restriction:** Only `MEMBER` accounts; `BUSINESS` and `INSTITUTION` are strictly forbidden.
3. **10-Item Cap:** Max 10 items in `ACTIVE` or `RESERVED` status per user, guarded with transactional advisory locks (`showcase-quota:{userId}`).
4. **Isolated Conversations:** Separate tables (`showcase_conversations`, `showcase_messages`) leaving the friend-only DM system completely untouched.
5. **Centralized Premium State:** `PremiumService.getShowcaseAccessState(userId)` is the single source of truth for active/grace/expired calculations.
6. **Grace Period (7 Days):** View-only grace; create/publish/edit/reserve forbidden, but sold/archive allowed.
7. **Prohibited Product Policy:** Centralized `ShowcaseContentPolicy` using normalized text matching; returns generic `SHOWCASE_PROHIBITED_CONTENT` publicly.
8. **Concurrency-Safe Images:** Max 5 images guarded via advisory lock `showcase-images:{itemId}`.
