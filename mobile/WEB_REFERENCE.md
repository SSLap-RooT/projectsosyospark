# Mobile web reference

The acceptance baseline is the existing published mobile website, not an independently designed app. The admin console stays on the web. All other user functions remain in scope; missing functions are not approved omissions.

Source reference: `/opt/sosyospark/current/apps/web/src` at the time of this port.

Copied assets and presentation sources:

- `public/sosyospark-logo.webp` -> `mobile/assets/sosyospark-logo.webp`
- `app/fonts/PlusJakartaSans-Variable.ttf` and its OFL licence -> `mobile/assets`
- `components/icons.tsx` -> the same path/rect/circle geometry in `mobile/src/icons.tsx`, using native SVG primitives
- `features/locale/messages.ts`, `features/auth/auth-discovery-copy.ts`, `phone-copy.ts` -> `mobile/src/web-copy.ts`
- `design/tokens.css`, `design/auth-entry.css`, `features/auth/auth-layout.tsx`, `account-type-selector.tsx`, and the member/operator forms -> native auth components
- `features/shell/mobile-bottom-nav.tsx` -> Ana Sayfa / Kesfet / Paylas / Etkinlikler / Profil order

No web files are changed by this port. The default theme follows the web's light default and supports the existing dark palette. The application does not load website pages in a WebView. External browser use is limited to the third-party captcha challenge and external destinations such as policy/source/map links.

On 2026-12-11 the user reported that the corrected native review build opens on the phone and explicitly accepted the login screen's appearance against the mobile website. This is user-reported visual acceptance for `/giris` alone; it does not verify authentication or any other screen.

Other source ports have no visual acceptance yet. Existing generic feed/detail/card screens still need comparison and completion against their web counterparts. A debug launch does not establish complete device, accessibility or release-build verification. A passing Node or API unit test does not prove this either.
