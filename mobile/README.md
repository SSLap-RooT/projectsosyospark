# SosyoSpark native mobile development candidate

This is a React Native application using Expo's local native build tools. Main screens use native views; no WebView, Expo Push Service, EAS subscription or hosted build service is used. Android notification transport is direct FCM HTTP v1 from the existing API. iOS support is a later phase; APNs is not implemented here.

## Current state

The native login screen was visually accepted by the user. Native source now includes the non-admin route/domain expansion documented in `parity-map.json`. Source coverage does not certify device or visual acceptance; `release-readiness.json` records the remaining checks.

A Play-installed test build exposed an Android Hermes crash in the first feed post because `Array.toSorted` was unavailable. Post media/full-screen rendering and message receipts now use copied-array sorting. Native typecheck also checks owned runtime sources for unsupported array calls; component regressions run with `toSorted` removed. A newly built Play test installation is required to accept this fix. **This is a client-only correction; testing the corrected AAB does not require a server deployment.**

For Windows builds use [RELEASE_WINDOWS.md](RELEASE_WINDOWS.md). `Publish-Mobile.ps1` creates versioned, signed artifacts locally and never deploys the website. Automated source packages use successful canonical-main CI. A clearly labelled diagnostic Candidate may identify an exact successful PR CI instead; its manifest records the actual source commit and evidence. Candidate builds are for internal testing. Production still requires device/visual, FCM, policy and signing acceptance.

Native registration retains the existing server Turnstile verification. Only the challenge opens in the system authentication browser through `/api/v1/mobile/captcha`; forms and app navigation remain native. Configure the public site key as `MOBILE_TURNSTILE_SITE_KEY` and retain server-side secret verification. Callback destination/state and API hostname/action checks remain enforced.

Google Play product/credential setup is documented in [GOOGLE_PLAY_SETUP_TR.md](GOOGLE_PLAY_SETUP_TR.md). Purchases remain opt-in and initially restricted to a test audience. Device appearance, real notification delivery, account deletion processing and Play Console acceptance remain review tasks. Server changes use the existing manual deployment process independently of client-only AAB updates.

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

Both feature flags default to false. Apply the additive `0102_mobile_push` migration through the existing release process before enabling push. Do not run migrations automatically from the app build or restart production while preparing the mobile package. The native build does not enable production feature flags; they are prepared separately for the operator’s manual server deployment.

Before enabling either flag, run the standalone credential check on the VDS as the API's service user (Node.js 22 or later; no package installation needed):

```bash
sudo -u sosyospark node /opt/sosyospark/work/native-mobile-parity/mobile/scripts/check-fcm-server.mjs
```

The default credential path is `/opt/sosyospark/shared/secrets/sosyospark-fcm.json`; pass another absolute path as the first argument if needed. The check verifies file access, project identity, RSA signing, Google authentication and FCM authorization using `validate_only: true`. It prints a redacted JSON report, never delivers a notification, changes no production configuration and returns a nonzero exit status on failure. A successful check does not verify delivery to a device, notification permissions or the application lifecycle. See the [FCM REST validation flag](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages/send).

## Release signing and bundle generation

After the first Windows dependency/type check passes and `google-services.json` is present, run `scripts/Prepare-Android.ps1`. It validates the Firebase Android package and sender number, reruns typecheck/unit tests, then generates the local Android project with Expo. It checks the generated Firebase file, application ID, notification permission and upload-signing configuration. This step generates source only; it does not compile or publish an APK/AAB. Use Firebase project ID `sosyospark` for this user's supplied configuration. Server-side FCM authentication is a separate step.

Use `Publish-Mobile.ps1` for release planning, upload-key setup and builds. It preserves the user's upload key across source ZIP updates. The production target refuses incomplete feature/policy acceptance. The Candidate target remains explicitly marked as a test artifact. Both verify source identity, signing, bundletool manifest/configuration, native ELF and generated APK ZIP alignment. No Android release build was performed on the VDS.

The server push queue has retry/backoff, per-device deduplication and session checks. Payloads use generic text instead of private chat bodies. Persisted unread-message and notification polling recovers enqueue gaps and covers worker reminders/admin broadcasts while retaining visibility, mute/block and active-session checks. Actual foreground/background/account-switch delivery must be tested on devices; network and OS behavior do not provide an absolute five-second guarantee.
