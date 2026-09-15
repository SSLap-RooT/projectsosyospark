# FIFO integration connection reset

## Root cause

Main CI run `35022691076` (commit `129e647c30bbbf8db1b89ff4140459277bbc986a`)
failed in the FIFO acceptance test with Supertest 7.2.2 reporting
`ECONNRESET` from `Test.assert`. This is a test-server ownership race, not a
FIFO cancellation failure.

The events suite called `app.init()`, which initializes Nest without binding
the HTTP listener. Supertest's `serverAddress()` calls `listen(0)` for an
unbound server and records that server on the first request. When that request
finishes, `Test.end()` closes the listener. Other agents share the same server
but do not own its lifetime.

The FIFO test prepares three members with `Promise.all`. Each fixture performs
register, a database verification update, login, then location selection.
One chain can construct/connect its next request while another chain's
Supertest-owned request closes the shared listener. Requests to the closing
port can reset even though the Nest application itself has not shut down.

## Evidence and alternatives checked

- The unchanged FIFO test reproduced the same reset on the second isolated
  repeat, with no other integration files running. The reset occurred during
  member preparation, before this event's join/cancel requests.
- Temporary `http.Server.listen/close` tracing attributed intermediate listener
  teardown to Supertest `lib/test.js:143`, not Nest shutdown. These diagnostics
  are not part of the application or committed test configuration.
- CI uses `fileParallelism: false`; this test is not `it.concurrent`. Thus
  another suite is not necessary to reproduce the failure. A rejected
  `Promise.all` can leave sibling fixture requests finishing after the test
  fails, explaining later request-log interleaving.
- Application and database cleanup run in `afterAll`, in that order. Redis
  quits via `RateLimitService.onModuleDestroy`; there is no mid-test DB/Redis
  cleanup in this suite. Disposable PostgreSQL/Redis had zero restarts and no
  OOM kill during reproduction.
- The cancellation transaction and its row locks were inspected. They are not
  reached by the failing fixture setup and are unchanged by this fix.
- The social integration suite already uses suite-owned listening for the same
  multi-request fixture pattern.

## Fix and regression coverage

Bind the events suite once with `await app.listen(0, '127.0.0.1')`. The OS selects
a free loopback port, Nest initializes as part of listening, and the existing
`afterAll` owns shutdown. No application code, retry, timeout, dependency or
test-parallelism change is needed. Concurrent registration and cancellation
remain concurrent.

The FIFO test checks that the listener is already bound and that no request
closes it. The bound-listener assertion was run against the old setup and
failed deterministically before fixtures started. A small HTTP-only regression
also exercises overlapping Supertest agents and a follow-up request on a
suite-owned listener.

Local reproduction uses a disposable PostgreSQL/Redis network namespace with
no external route, no published ports, no production credentials and no
production database access. Targeted repetitions run in separate Vitest
processes against those disposable services; the complete events suite and
normal GitHub CI provide broader validation.
