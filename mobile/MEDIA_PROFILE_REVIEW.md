# Native media, profile and discovery repair

The reference is the existing mobile website, including `profile-view.tsx`,
`social-pages.tsx`, `profile-tabs.tsx`, `discover-page.tsx`, `discover-cards.tsx`,
and the final mobile overrides in `approved-theme.css`. Their hashes are recorded
in `parity-map.json`. No web, API, worker, database or production configuration
files are changed by this repair.

## Corrected behavior

- Native image/video requests previously bypassed the JSON client's explicit
  session cookie. The media controllers require that session. The new loader
  resolves relative URLs and includes the current session only on the configured
  HTTPS API origin. Public/static/external sources receive no session cookie.
- Protected responses are fetched without redirects or ambient cookies, checked
  for status, MIME type and size, then streamed into temporary private files.
  Native decoders receive local files instead of credentialed remote URLs.
  Requests abort and files are removed when their screen/account unmounts. Old
  process cache is cleared at the next session startup. Failed loads have a retry
  action. Selected local video previews retain their direct local source.
- Existing feed, stories, news, events, groups, businesses, campaigns, badges,
  settings, avatars and profile media use this loader. The website's default SVG
  event cover is supported without loading external SVG references.
- Profile has its cover, avatar, identity, membership date, badges, friend count,
  photo editing and horizontal icon tabs. Posts and friends support accumulating
  pagination. About, events, groups, archived stories, interests and public
  showcase load the same server resources as the website, with explicit loading,
  empty and retry states. Public showcase item details and seller conversations
  have native destinations. Server privacy and membership guards remain in force.
- Discovery has the website's category labels, section names, previews, view-all
  controls, person avatars, event covers, group avatars/covers, business logos/
  covers, campaign images and existing friend-request/join/detail actions.

## Distribution

This is a native client update. It does not require a web or API deployment.
After successful main CI, download the `sosyospark-mobile-windows` source artifact
from the Mobile source package workflow. Extract it over `C:\ss-review`, retaining
the existing `mobile\google-services.json` and the upload key under the Windows
user profile. Run:

```powershell
& "C:\ss-review\mobile\Publish-Mobile.ps1" -Target Candidate
```

Upload the newly produced candidate AAB to Google Play Internal testing. Use the
same package/signing key; accept a version code greater than the last uploaded
bundle. The receipt records the source commit and build checks.

## Required phone checks

Verify with a normal existing account: profile photo and cover, profile posts and
older pages, each profile tab, another user's privacy-restricted profile, each
discovery category, image/video posts, stories, image upload, logout/login with
a different account, and a failed/offline media request followed by retry. Compare
the actual native screens against the mobile website in light and dark themes.
These device checks and visual acceptance cannot be inferred from TypeScript/CI.

## Remaining application parity

`release-readiness.json` remains development status. This repair does not mark
all website routes as complete. Event/group creation and management, owner
showcase management, ticket/check-in, finance/purchases, auctions, organization
management, locale parity and other previously listed flows still need their
native implementations and acceptance. `parity-map.json` records partial and
unmapped routes. Production release remains blocked by the existing acceptance
and store-policy gates.
