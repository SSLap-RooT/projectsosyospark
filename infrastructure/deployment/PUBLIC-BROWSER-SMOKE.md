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

The independent workspace controller was not overwritten. This change is in
`/opt/sosyospark/app`; it is not installed into the sealed active release.

## Targeted tests (no production access)

```sh
sudo bash /opt/sosyospark/app/infrastructure/deployment/test-isolated.sh
node --test /opt/sosyospark/app/apps/web/scripts/public-edge-smoke.test.mjs
```

The Python suite runs in disposable mount/network/PID namespaces without host
production paths or credentials. It includes the API/Web/worker readiness,
startup retry, browser protocol, final runtime identity and daily release tests.
The Node suite injects a fake browser and never launches authenticated smoke.
