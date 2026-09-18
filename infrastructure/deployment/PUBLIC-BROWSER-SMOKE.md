# Public browser smoke / Cloudflare 1010

## Diagnosis and scope

The preserved cutover evidence records Cloudflare HTTP 403, error 1010,
`browser_signature_banned`. Cloudflare documents this as rejection based on the
client browser signature, associated with Browser Integrity Check:
https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1010/

The previous urllib client did not use a browser network stack. Its 403 plus a
valid database credential was incorrectly sufficient to blame the application.
The specific account rule/fingerprint requires operator Security Events review;
it has not been proven from account logs. No WAF/BIC settings should be disabled.

## Independent checks

`/opt/sosyospark/app/infrastructure/deployment/smoke.py` now requires:

1. `local_check`: fixed loopback API port 4000, GET-only session and admin users
   contracts, existing DB credential diagnosis and repeated regression evidence.
   Events have a `local_smoke_` prefix.
2. `public_browser_check`: real Playwright Chromium, public HTTPS origin only,
   same-origin browser fetch (not Playwright APIRequestContext). Both authenticated
   contracts must pass. A public failure after local success stays infrastructure,
   with separate closed evidence for 1010, challenges and contract differences.
   It never supplies automatic rollback evidence or falls back to local success.
3. `browser_readiness_check`: before backup, build, migration or cutover, the
   `sosyospark-smoke` identity must be able to run the isolated harness, import
   Playwright, resolve an existing browser executable, and launch/close sandboxed
   Chromium. It performs no HTTP request and reads no credential.

The browser is ephemeral, sandboxed, and launched as `sosyospark-smoke` by the
root-owned `/opt/sosyospark-smoke-runner/run-public.py` wrapper. The wrapper reads
the private smoke input and sends the credential to its child via stdin; the
credential never enters controller/browser argv or environment. The release tree
is not traversed by the smoke identity and its permissions/group boundary stays intact;
cookies are Secure/HttpOnly. Only allowlisted GETs are allowed, redirects and
third-party requests are blocked, TLS validation is unchanged. No stealth,
custom User-Agent, clearance-cookie import, screenshots, HAR or trace recording.
This is a transport/contract smoke, not full UI or challenge-solving automation.
The existing account-creating auth smoke is intentionally not used.

## Runner prerequisites and acceptance boundary

The runner needs the existing locked Playwright dependency, its matching Chromium
installed for the unprivileged runner, OS browser dependencies and working Chromium
sandbox support. Root's browser cache is not a substitute. Missing prerequisites
fail closed as `browser_unavailable`; never add `--no-sandbox` to hide this.
Provision these on a dedicated test runner, not by modifying the active release.

The operator subsequently reported an authorized live browser PASS:
`classification=PASS, endpoint=admin_users, status=200, evidence=browser_contracts`.
This is an operator attestation, not a captured run by the reconciliation tool.
The evidence-only closeout preserves the blocked result and original FAIL audit
stream, checks unchanged runtime identities, and updates compensating records.
No repeat authenticated request, deployment, restart or security policy change
is needed. Authenticated GETs can update session timestamps.

The dedicated runner uses full Chromium (`channel: 'chromium'`) with the
root-owned matching browser at `/opt/sosyospark-smoke-runner/browsers` and a
private home. Future hosts must provision equivalent prerequisites separately;
CI only executes mocked regressions and does not contact production.

## Readiness false-negative: missing isolated entrypoint

The installed runner contains `run-public.py`, `public-edge-smoke.mjs`, its own
Playwright dependencies and matching browsers, but **no `browser-readiness.mjs`**.
The previous controller invoked that absent file; Node exited 1 with
`MODULE_NOT_FOUND` before importing Playwright. A generic exception handler then
replaced this with `browser_unavailable`. Its PATH, HOME, cwd and browser cache
already matched the working public wrapper; they were not the observed cause.
The old tests mocked successful subprocess output and checked repository source,
so they never exercised the missing file in the installed layout.

The controller now reads its reviewed `browser-readiness.mjs` and supplies it as
source on stdin to `/usr/local/bin/node --input-type=module -`. The child runs as
`sosyospark-smoke`, with cwd `/opt/sosyospark-smoke-runner`, a clean environment,
PATH `/usr/local/bin:/usr/bin:/bin`, LANG `C.UTF-8`, HOME at the runner's `home`,
and PLAYWRIGHT_BROWSERS_PATH at its `browsers`. ESM import resolution is relative
to that cwd, using the installed runner's Playwright, not release node_modules.
It uses the public runner's exact launch settings: `channel: 'chromium'`, headless,
sandbox enabled, 15-second launch timeout. No page/context, credentials or HTTP
are needed. No entrypoint installation, permission change or group change is
needed; the smoke identity never opens the controller/release source.

`readiness_reason` is a closed, logger-validated vocabulary: import, executable,
launch, launch timeout and close failures are distinct, as are source read,
process start, outer timeout and malformed report failures. Raw child output,
exception text and ambient environment are never logged. Success requires both
launch and close, the exact report schema and exit code 0.

The independent workspace controller was not overwritten. This change is in
`/opt/sosyospark/app`; it is not installed into the sealed active release.

## Targeted tests (no production access)

```sh
sudo bash /opt/sosyospark/app/infrastructure/deployment/test-isolated.sh --browser
node --test /opt/sosyospark/app/apps/web/scripts/public-edge-smoke.test.mjs /opt/sosyospark/app/infrastructure/deployment/browser-readiness.test.mjs
# Dedicated installed-runner test; no authenticated smoke or preflight command:
sudo unshare --net python3 -I -B /opt/sosyospark/app/infrastructure/deployment/test_browser_runner_runtime.py
```

The portable Python `--browser` subset runs browser protocol, readiness,
preflight and deployment-order tests in disposable mount/network/PID namespaces
without host production paths or credentials. Omitting the flag retains the
broader deployment suite. The Node tests execute the actual stdin probe against
a temporary runner-local Playwright double with no installed readiness file;
they require exact runtime assumptions, full Chromium selection and close.

The opt-in installed-runner test requires root, the existing isolated runner and
an empty network namespace (missing prerequisites FAIL, never skip). It compares
the actual wrapper command/cwd and installed JS launch settings to readiness,
executes the real probe from inaccessible `/root` with poisoned ambient
HOME/PATH/NODE_OPTIONS/NODE_PATH/browser cache, and verifies the launched process
uses the runner's Playwright-pinned Chromium executable. It reads only runner
source/package metadata, never invokes the credential-reading wrapper, creates
no page and cannot contact production. CI runs the portable tests only.
