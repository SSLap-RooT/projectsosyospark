# Portable release contract v1

## Boundaries

- `pnpm check`: developer format/lint/type/unit/build checks, not release authorization.
- `pnpm release:ready`: canonical **full-release** portable contract on Linux with
  Node 22, pnpm 9.15.9, Docker, bubblewrap, util-linux and noninteractive namespace
  privilege. First install with `pnpm install --frozen-lockfile`. Test network and
  writable filesystem are isolated; databases are disposable, never production.
- `HOST_READY`, `DEPLOY_SUCCESS`, `DR_COMPLETE`: always `NOT_EVALUATED` here.
  Browser launch, installed control-plane, production store/resources, real restore
  and successful release marker require separate, later operator-authorized work.

## Authorization ABI

The single-file launcher source `infrastructure/deployment/bootstrap.py` owns
`CI_CONTRACT` (`portable-release-v1`). It must not import candidate code to decide
authorization. The job ID `quality` and check name `Quality gates` are stable ABI;
workflow and step display names may change. `test_ci_contract.py` fails on ABI
drift, a replaced portable command, conditional/optional gate or lost event.
No branch protection or token scope change is needed. Feature/PR validation
cannot authorize production. Only the latest completed successful canonical
repository **push/main ci.yml run for the pinned exact commit**, with exactly one
completed successful required job for that same SHA, qualifies.

Changing this ABI requires a versioned, explicitly reviewed control-plane update;
never accept arbitrary aliases or successful PR checks. The repository launcher
and installed `/usr/local/sbin/sosyospark-deploy` remain separate artifacts.
The existing byte-equality host preflight fails before backup/build on mismatch.
This stage does not install the launcher or create/renew an approval.

## Identity types

| Identity                     | Meaning                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| `repository_head_commit_sha` | Existing HEAD commit, not necessarily candidate contents                                      |
| `source_commit_sha`          | HEAD only when its Git tree exactly equals the validated index; otherwise null                |
| `candidate_tree_oid`         | Git SHA-1 tree of the exact index blobs and executable modes                                  |
| `manifest_sha256`            | SHA-256 of the canonical sorted file/hash/mode map                                            |
| canonical main SHA           | Freshly resolved GitHub main commit; portable validation does not resolve/authorize it        |
| approved source SHA          | Approval v1 `commit`, exact canonical authorized commit; portable value null                  |
| stage                        | Root-owned immutable staged path, approved manifest and commit-object/tree equality           |
| release directory            | Existing release ID/path, not a Git SHA; runtime seal validates its artifacts                 |
| runtime                      | Existing service invocation/PID/start/cgroup and release seal identity, not merely source SHA |
| deployment attempt           | Existing detached attempt/log identity, can fail without a successful release                 |
| successful release           | Only the existing success marker after all required gates; never inferred from CI             |

Approval schema v1, scope/expiry, fingerprints, immutable staging, stage/approval
equality, locks, seals and successful-marker semantics remain unchanged. Existing
production metadata/directories are not rewritten.

## Candidate completeness and clean proof without a commit

The validator requires index membership and byte/mode equality, refuses untracked
source, symlinks and unsafe paths, and checks `required-source.json`. Every
non-document infrastructure/workflow file must be inventoried; Python stdlib/local
import closure is regression-tested. Shell/JS helpers and manifests are explicit
inventory members. Removing an ignored but locally present required helper from
the index fails too. New tooling requires an inventory update in the same candidate.

For uncommitted work, create a disposable local clone with no checkout and its own
index; read HEAD into that index, add reviewed working-tree changes and explicitly
listed new files, then materialize with `git checkout-index`. No commit is created,
and the operator's real index is untouched. A clean **candidate** means zero
untracked files and zero worktree-vs-index differences; it may have staged changes
relative to HEAD. Report both HEAD and tree OID, never invent a candidate commit SHA.
Install frozen dependencies there, then run the exact `pnpm release:ready` command.
After eventual commit/merge, rerun on the actual canonical main SHA in CI.

## Executed coverage and evidence

Format, lint, typecheck and full staged-config production build run in the copy.
Turbo `^build` is retained for dependency correctness: lint/typecheck need shared
package dist/types. The new copy starts without Turbo caches; later dependency
build hits are local to the same run and shown in the log. Integration is already
`cache: false` in Turbo and portable unit/integration scripts run directly without
Turbo, so tests cannot be satisfied by cached success.

All eight packages with unit scripts are considered. Worker and test-utils have
no unit files and are explicitly `not_applicable` only while that remains true;
their integrations remain mandatory. API, database, test-utils and worker
integrations run serially after fresh migrations, exact ledger hash/timestamp
validation, repeat-migrate no-op and private bucket setup. Passport opt-in is set
only within the disposable namespace. Database constraint tests currently consume
API-created fixtures, so this full contract preserves that ordering.

Vitest JSON reports must match the complete source test-file inventory, contain
positive executed counts, and no skip/todo/pending/failure. Deployment discovery
removes imported class duplicates, retains explicitly inherited fixtures, reports
per-module counts and IDs, and rejects empty/skipped/expected-failure results.
Only the two installed-host runtime modules are explicitly not applicable.
Portable browser/mock Node tests reject skips/todo/zero tests too.

The private `REPORT_DIR` contains `result.json`, source manifest, bundled font/license hashes,
per-suite results and logs. Only `PORTABLE_READY` may become PASS, after all gates
and owned-resource cleanup. Reports are local evidence, not production approval;
raw logs must not be published as secret-safe artifacts.

## Setup diagnostics

`diagnostics.jsonl` persists phase transitions, command start/completion, exit code,
elapsed time, timeout and redacted stdout/stderr. Preflight failures are included.
Before removing owned containers, the runner checks their ownership label and
captures state (including health, exit code and OOM status) and bounded Docker logs.
It never records container `Config.Env`, host environment or traceback locals.
Docker's bounded local log driver retains startup evidence until this snapshot;
`none` must not be used because it destroys that evidence. A stopped PostgreSQL
container is reported separately from a running database that is not ready.
TCP readiness cannot be satisfied by the socket-only initialization server.

Diagnostic write errors do not prevent cleanup and cannot produce a successful
gate. SIGINT/SIGTERM enter the same exception/cleanup path; SIGKILL or host failure
cannot guarantee in-process cleanup. Reports and candidate trees remain private
local evidence, not deployment authorization. A successful later setup does not
establish why an earlier container stopped.

Font inputs are bundled in `apps/web/src/app/fonts` with their SIL license. The
validator checks pinned SHA-256 hashes and rejects Google font imports before
isolation. Production and CI use `next/font/local` with these identical bytes; no
font transport hook or external font request is needed.

The shared staged Next config enables `webpackMemoryOptimizations` alongside the
existing single-worker settings. This reduces compiler memory retention; CPU,
MemoryMax, swap and runtime limits remain unchanged. The build-only Node heap
is 1024 MiB and MemoryHigh is 1792 MiB, leaving room for native buffers and parent
processes before reclaim throttling inside the unchanged 2048 MiB hard cap. The
preflight and CI build use this same heap limit.
