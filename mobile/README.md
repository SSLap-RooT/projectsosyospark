# SosyoSpark native mobile development candidate

This is a React Native application using Expo's local native build tools. Main screens use native views; no WebView, Expo Push Service, EAS subscription or hosted build service is used. Android notification transport is direct FCM HTTP v1 from the existing API. iOS support is a later phase; APNs is not implemented here.

## Current state

The native login screen was visually accepted by the user and a debug build opened on the Android device. Native TypeScript and helper tests run in CI. Full feature parity, authenticated device flows, reliable FCM delivery and Play policy acceptance remain incomplete; see `release-readiness.json`. This is not a production-ready Play release.

For independent Windows source-to-AAB builds, use [RELEASE_WINDOWS.md](RELEASE_WINDOWS.md). Source packages are prepared from successful canonical-main CI. `Publish-Mobile.ps1` creates versioned, signed artifacts locally and never deploys the website. Production acceptance remains mandatory; an explicitly selected Candidate build is for testing only.

Native registration retains the existing server Turnstile verification. If it is enabled, only the challenge opens in the system authentication browser, via the additive `/api/v1/mobile/captcha` endpoint. Login, registration forms, discovery, feed and app navigation are native views. The challenge callback carries only a captcha token and a random state, never a login session. Configure the public website site key as `MOBILE_TURNSTILE_SITE_KEY` on the server; keep the existing secret verification in place. The application checks callback destination/state and the API checks hostname/action before registration.

Important remaining work includes full visual comparison and completion of the existing event/group creation and management, operator/business/institution panels, all showcase/finance/purchase/ticket/auction flows, full feed/social interaction parity, language parity, account deletion, and real-device push/session tests. The new mobile server module is an undeployed candidate. Native login against the current production release will remain unavailable until the server candidate passes its release process and the mobile API flag is enabled.

The mobile package has an independent pnpm workspace and lockfile. Installing it does not change the web workspace or its lockfile. It uses the same contracts as the API (`file:../packages/contracts`). The portable source package includes the compiled contracts needed by this dependency.

## Windows preparation

1. Extract the entire source archive, preserving sibling `mobile` and `packages` folders.
2. Install Node.js 22 LTS including Corepack. Use pnpm, not npm or yarn, for dependencies.
3. In PowerShell, enter `mobile`, review `scripts/Prepare-Windows.ps1`, then run it. If script execution is restricted, `Set-ExecutionPolicy -Scope Process RemoteSigned` affects only that PowerShell process.

```powershell
cd .\mobile
.\scripts\Prepare-Windows.ps1
```

This installs native dependencies, verifies Expo compatibility, runs the native TypeScript checker and unit tests. The native check is mandatory before an Android build. Save the output if it fails. Do not modify the website to resolve native package errors.

For Android builds install Android Studio, its Android SDK platform 37/build tools, platform tools and the JDK required by the generated Gradle project. Set `ANDROID_HOME` to the SDK folder shown by Android Studio and add the JDK bin directory to PATH. Keep at least 10 GiB free before provisioning; more is recommended for Gradle/NDK caches. No VDS build tools or production services need to be changed.

## Firebase

Create a Firebase project on Spark with billing disabled; Analytics is optional. Register the Android application as `com.sosyospark.app`. Download `google-services.json` into this `mobile` directory, or set `SOSYO_GOOGLE_SERVICES_FILE` to its absolute path. The file's package name must match the application ID. Do not put a service account's private key in this file, app, archive or chat.

The API uses a separate service-account file outside the repository/web root. Only the server service should read it. Example configuration names (not credentials):

```text
MOBILE_API_ENABLED=true
MOBILE_PUSH_ENABLED=true
FCM_PROJECT_ID=<your-project-id>
FCM_SERVICE_ACCOUNT_FILE=<absolute-private-server-path>
```

Both feature flags default to false. Apply the additive `0102_mobile_push` migration through the existing release process before enabling push. Do not run migrations automatically from the app build or restart production while preparing the mobile package. The server patch is an un-deployed candidate, not a live server change.

Before enabling either flag, run the standalone credential check on the VDS as the API's service user (Node.js 22 or later; no package installation needed):

```bash
sudo -u sosyospark node /opt/sosyospark/work/native-mobile-parity/mobile/scripts/check-fcm-server.mjs
```

The default credential path is `/opt/sosyospark/shared/secrets/sosyospark-fcm.json`; pass another absolute path as the first argument if needed. The check verifies file access, project identity, RSA signing, Google authentication and FCM authorization using `validate_only: true`. It prints a redacted JSON report, never delivers a notification, changes no production configuration and returns a nonzero exit status on failure. A successful check does not verify delivery to a device, notification permissions or the application lifecycle. See the [FCM REST validation flag](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages/send).

## Release signing and bundle generation

After the first Windows dependency/type check passes and `google-services.json` is present, run `scripts/Prepare-Android.ps1`. It validates the Firebase Android package and sender number, reruns typecheck/unit tests, then generates the local Android project with Expo. It checks the generated Firebase file, application ID, notification permission and upload-signing configuration. This step generates source only; it does not compile or publish an APK/AAB. Use Firebase project ID `sosyospark` for this user's supplied configuration. Server-side FCM authentication is a separate step.

Use `Publish-Mobile.ps1` for release planning, upload-key setup and builds. It preserves the user's upload key across source ZIP updates. The production target refuses incomplete feature/policy acceptance. The Candidate target remains explicitly marked as a test artifact. Both verify source identity, signing, bundletool manifest/configuration, native ELF and generated APK ZIP alignment. No Android release build was performed on the VDS.

The server push queue has retry/backoff, per-device deduplication and session checks. Notification payloads use generic text rather than private chat bodies. Message events enter the queue asynchronously; a process failure between the original message commit and enqueue can still lose a push. This limitation needs a transactional outbox before stronger delivery guarantees are claimed. Notification records are also polled so worker-created reminders and admin broadcasts can be delivered without changing the browser SSE contract.
