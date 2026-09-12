# SosyoSpark UI/UX Design System

**Source of truth** for visual language. New features follow this document.
Theme runtime (SocialV / Bootstrap / jQuery) is never copied.

Last updated: 2026-08-16

---

## Character

SosyoSpark is a modern, city-scoped community product.

It should feel: social, warm, trustworthy, content-first, mobile-app quality.
It must not feel: ERP, CRM, Bootstrap CRUD, generic admin template, unfinished MVP.

Primary identity is **blue**. Green is only for success / approved / positive states.

---

## Color

Tokens live in `@sosyospark/ui` (`packages/ui/src/styles/tokens.css`) and
product extras in `apps/web/src/design/tokens.css`.

| Role    | Light               | Dark                 |
| ------- | ------------------- | -------------------- |
| Canvas  | `#f3f5f8`           | `#121826` slate navy |
| Surface | `#ffffff`           | `#1b2434`            |
| Primary | `#1b5fad`           | `#4d8fe0`            |
| Text    | `#122033`           | `#e8eef6`            |
| Success | green semantic only | green semantic only  |

Rules:

- No linear / radial / conic gradients.
- No glassmorphism (`backdrop-filter` blur).
- No neon, no oversized shadows.
- Light mode: clean and soft, not a gray dashboard.
- Dark mode: slate / navy, not pure black. Surfaces, inputs, and nav must separate without drawing a border on every box.

---

## Typography

Font: Plus Jakarta Sans.

| Role                                | Size         | Weight  |
| ----------------------------------- | ------------ | ------- |
| Page title (`.ss-head__title`)      | 1.375–1.5rem | 700     |
| Section title (`.ss-section-title`) | `lg`         | 600     |
| Card / content title                | `lg`         | 600     |
| Body                                | 0.9375rem    | 400     |
| Secondary / lead                    | `sm`         | 400     |
| Metadata                            | `sm`         | 400–500 |
| Caption / eyebrow                   | `2xs`–`xs`   | 600     |

Not everything is bold. Long names wrap; they never overflow the layout.

---

## Spacing

Scale: **4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48** (`--ss-space-*`).

Do not invent page-level values such as 13px, 27px, 37px.

Touch target: `--ss-touch-min` (44px).

---

## Layout

| Page type               | Composition                                                              |
| ----------------------- | ------------------------------------------------------------------------ |
| Social (home, discover) | Left nav + main + right rail. Document scroll. Rail moves with the page. |
| Detail                  | Readable column (`--ss-measure-page` / campaign-detail 42rem).           |
| Listing / marketplace   | Full working area, not squeezed to a 500px column.                       |
| Management              | Operator nav + working area. Forms use `--ss-measure-form` (36rem).      |
| Admin                   | Denser workspace, same tokens.                                           |

Breakpoints to QA: 390×844, 430×932, 768×1024, 1024×768, 1440×900.

Desktop social shell uses **document scroll**. Nested scroll traps are forbidden except:

- sticky topbar
- sticky side nav overflow for long menus
- chat / IRC room (intentional locked pane)

---

## Buttons

Component: `@sosyospark/ui` `Button` / `LinkButton` / `IconButton`.

| Variant     | Use                                                    |
| ----------- | ------------------------------------------------------ |
| `primary`   | One main action per view                               |
| `secondary` | Alternative action                                     |
| `ghost`     | Low emphasis                                           |
| `danger`    | Destructive                                            |
| `link`      | Text-style action                                      |
| icon        | `ss-button--icon` / `IconButton` — always `aria-label` |

Sizes: `sm` / `md` / `lg`. Consistent height, padding, radius, loading, disabled, focus.

Actions never cluster as `[Edit][Delete][Ban][Role]`. Overflow into `ActionMenu`.

---

## Cards

Cards are a last resort.

- Not every field, feature, or section is a card.
- No card-in-card-in-card.
- Content determines height. No huge empty cards.
- Shared listing card: `.ec` (entity). Discovery card: `.campaign-card`. Post: `.post`.

---

## Forms

- Label, helper, input, error, success, focus are required.
- Filled controls (`--ss-color-control-bg`), not raw gray rectangles.
- Desktop forms: `--ss-measure-form` (36rem). Never a 1000px-wide single field.
- Sections over one giant panel.
- Native controls inside `.ss-form` inherit the system.

---

## Tabs

Use `.ss-tabnav` / `TabNav` / `TabStrip`. Horizontal scroll on mobile. Do not fake tabs with chips on profile-like pages.

---

## Empty / loading / error

- Empty: icon + title + short explanation + optional action. Not a huge bordered “İçerik yok”.
- Loading: skeleton matching content shape. Not a full-screen spinner.
- Error: human language. Never `500`, `UNDERAGE`, `INTERNAL_ERROR`, `undefined`, `[object Object]`. Retry when useful.

---

## Mobile

First-class, not a leftover desktop layout.

- Topbar + full-width content + bottom nav
- Drawers / sheets for secondary chrome
- Dialogs become bottom sheets under 768px
- Safe-area, 44px targets, no horizontal overflow
- Keyboard-safe inputs

A screen that works on desktop but fails on 390px is **not done**.

---

## Images

| Surface   | Treatment                                                          |
| --------- | ------------------------------------------------------------------ |
| Avatar    | Circle, token sizes `--ss-avatar-*`                                |
| Cover     | 16:6–16:9, `object-fit: cover`, solid brand fallback (no gradient) |
| Post      | Natural height, cover crop                                         |
| Campaign  | 16:10 card / 16:9 detail                                           |
| Gallery   | Square grid                                                        |
| Ad banner | Slot preview with labeled sizes                                    |

---

## Motion

Subtle hover / press / focus / drawer / tab only.
`prefers-reduced-motion` zeroes durations.
Animation never hides a weak layout.

---

## Accessibility

Keyboard, visible focus, labelled controls, dialog focus trap, Escape to close,
icon-button names, tab semantics, contrast, 44px targets.

---

## Account shells

| Account                           | Shell                                                                   |
| --------------------------------- | ----------------------------------------------------------------------- |
| MEMBER                            | `AppShell` / `ShellFrame`                                               |
| BUSINESS / INSTITUTION management | `OperatorShell` / `OperatorFrame`                                       |
| ADMIN                             | `AdminShell`                                                            |
| PUBLIC org profile                | Member shell for members; operator frame when the viewer is an operator |

Institution accounts never use the member social shell for management.
Admin is a management workspace, not a copy of the member UI.
