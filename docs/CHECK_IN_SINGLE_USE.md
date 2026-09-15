# Personal ticket replay and parallel check-in

## Contract and database invariants

Personal QR tickets are single-use: after a successful scan the token is spent
and subsequent scans return `409 EVENT_TICKET_USED`, including requests that
overlap the first transaction. This is distinct from idempotent shared-code or
self-present attendance. See domain security section 2.18 and phase 10 handoff.

The existing PostgreSQL indexes enforce:

- one active participation per event/user;
- one active unused, unrevoked ticket per participation and unique token hashes;
- one attendance row per participation and one row per non-null ticket ID.

`checkIn` locks the ticket and participation with `FOR UPDATE OF et, ep`, checks
validity, consumes the ticket, updates participation, and upserts attendance in
one transaction. The attendance upsert preserves verified state and original
verification timestamps. These constraints prevent duplicate attendance but do
not, by themselves, enforce the API's single-success response contract.

## Root cause and reproduction

On commit `988595d`, push CI run `35026020907` returned two `201` responses in
events Test 09, while PR run `35026024872` passed. Neither result was a FIFO
connection reset. The repository explicitly returned success when both
`ticket.used_at` and the joined attendance level `verified` were present. This
also re-entered passport synchronization and badge evaluation in the service.

The attendance outer join was not locked. With PostgreSQL READ COMMITTED, a
second statement starting before the winner commits can wait for the ticket
lock, see its updated `used_at`, yet retain the old attendance snapshot (`null`).
That path returned `409`. Starting after commit saw `verified` and returned
`201`. A disposable PostgreSQL experiment observed the actual lock wait via
`pg_blocking_pids`, then committed the winner: the two schedules produced
exactly those different joined values without sleeps or HTTP fixtures.

The strengthened HTTP regression failed against the old repository with seven
successes out of eight concurrent scans. Its fixtures use fresh UUID-scoped
users/events and the suite-owned listener from the FIFO fix. This is an
application replay-contract bug, not duplicate fixture data or a transport race.

## Minimal fix and regression

Remove the used-and-verified success shortcut and its unnecessary attendance
join. Replay decisions now depend on the locked ticket's `used_at`, regardless
of attendance visibility. Keep transaction boundaries, locking, upsert, unique
indexes, authorization, and shared-code/self-present behavior unchanged. No
migration or new lock/retry mechanism is needed.

Test 09 sends eight concurrent scans and requires exactly one `201` and seven
`409 EVENT_TICKET_USED` responses. It then sends eight more scans after commit,
requires all to be rejected, and verifies that the stored ticket consumption,
participation timestamps, and entire attendance row are unchanged. Existing
invalid-ticket and authority coverage remains in place. Validation uses only
disposable local services and normal push/PR CI, never production services.
