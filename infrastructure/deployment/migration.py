"""Ordered, forward-only migration validation; no schema/ledger repair."""
import hashlib
import json
import re
from pathlib import Path

import deploy

HISTORICAL_GAPS = {
    '2a4d65ec9a168b644664a95d1b787f5968fe9b91d8b5df82ed6db805c3a13477',  # 0008
    '33f33b7d7fb41c5ca2198f3dbad99636c3a5afc845c4cbccc4073300773673b3',  # 0047
}

# 0058_dynamic_interest_mappings was applied with the same timestamp later
# reused by 0058_reported_message_removal. 0059 reconciles either schema state.
HISTORICAL_0058_HASH = 'c9385c8feb1b6b06429f4822666d1af97ed65df71389d5eac6d4526fe7aea416'
HISTORICAL_0058_TIMESTAMP = 1790240400000
HISTORICAL_ALIASES = {
    HISTORICAL_0058_HASH: HISTORICAL_0058_TIMESTAMP,
}

HISTORICAL_0058_TAG = '0058_dynamic_interest_mappings'
CURRENT_0058_TAG = '0058_reported_message_removal'


def old_current_entry_compatible(previous, wanted):
    if previous == wanted:
        return True
    previous_entry, previous_hash = previous
    wanted_entry, _ = wanted
    historical_timestamp = HISTORICAL_ALIASES.get(previous_hash)
    return (previous_entry['tag'] == HISTORICAL_0058_TAG and
            wanted_entry['tag'] == CURRENT_0058_TAG and
            historical_timestamp == previous_entry['when'] == wanted_entry['when'])


def chain(app):
    directory = app / 'packages/database/drizzle'
    journal = json.loads((directory / 'meta/_journal.json').read_text())
    if journal.get('dialect') != 'postgresql' or journal.get('version') != '7':
        raise ValueError('Unsupported migration journal')
    result, tags, hashes = [], set(), set()
    for index, entry in enumerate(journal['entries']):
        tag, stamp = entry['tag'], entry['when']
        if (type(entry['idx']) is not int or entry['idx'] != index or
                type(stamp) is not int or stamp <= 0 or
                not re.fullmatch(r'\d{4}_[a-zA-Z0-9_]+', tag) or tag in tags or
                (result and (stamp <= result[-1][0]['when'] or tag <= result[-1][0]['tag']))):
            raise ValueError('Migration journal reorder or invalid metadata')
        digest = hashlib.sha256((directory / (tag + '.sql')).read_bytes()).hexdigest()
        if digest in hashes:
            raise ValueError('Duplicate migration hash')
        tags.add(tag)
        hashes.add(digest)
        result.append((entry, digest))
    if not result:
        raise ValueError('Empty migration journal')
    return result


def ledger(runtime):
    # Runtime supplies installed DB/config dependencies, never the migration chain.
    text = deploy.run([deploy.EXECUTABLES['runuser'], '-u', 'sosyospark', '--', deploy.EXECUTABLES['bash'],
        str(runtime / 'infrastructure/scripts/run-release-env.sh'), '/usr/local/bin/node',
        str(Path(__file__).with_name('migration-ledger.mjs')), str(runtime)],
        cwd=runtime, timeout=30)
    rows = json.loads(text)
    if not isinstance(rows, list) or not rows:
        raise ValueError('Migration ledger unavailable or empty')
    seen_ids, seen_hashes = set(), set()
    for row in rows:
        if (not isinstance(row, dict) or set(row) != {'id', 'hash', 'created_at'} or
                type(row['id']) is not int or row['id'] <= 0 or row['id'] in seen_ids or
                not isinstance(row['hash'], str) or
                not re.fullmatch(r'[a-f0-9]{64}', row['hash']) or row['hash'] in seen_hashes or
                type(row['created_at']) is not int or row['created_at'] <= 0):
            raise ValueError('Invalid migration ledger')
        seen_ids.add(row['id'])
        seen_hashes.add(row['hash'])
    if any(a['created_at'] >= b['created_at'] for a, b in zip(rows, rows[1:])):
        raise ValueError('Migration ledger order mismatch')
    return rows


def plan(app, old, runtime):
    wanted, previous = chain(app), chain(old)
    # OLD_CURRENT is a compatibility/history anchor, not the expected DB tip.
    if (len(previous) > len(wanted) or
            any(not old_current_entry_compatible(old_entry, wanted[index])
                for index, old_entry in enumerate(previous))):
        raise ValueError('Existing migration history rewritten')
    rows = ledger(runtime)
    positions = {digest: i for i, (_, digest) in enumerate(wanted)}
    applied = []
    for row in rows:
        index = positions.get(row['hash'])
        if index is None and HISTORICAL_ALIASES.get(row['hash']) == row['created_at']:
            index = next(i for i, (entry, _) in enumerate(wanted)
                         if entry['when'] == row['created_at'])
        if index is None:
            raise ValueError('Unknown applied migration hash')
        if row['created_at'] != wanted[index][0]['when']:
            raise ValueError('Applied migration timestamp mismatch')
        applied.append(index)
    if applied != sorted(applied):
        raise ValueError('Applied migration history reordered')
    tip = applied[-1]
    present = set(applied)
    if any(i not in present and digest not in HISTORICAL_GAPS
           for i, (_, digest) in enumerate(wanted[:max(tip + 1, len(previous))])):
        raise ValueError('Unreviewed migration gap or incompatible OLD_CURRENT')
    pending = wanted[tip + 1:]
    if any(digest in HISTORICAL_GAPS for _, digest in pending):
        raise ValueError('Historical gaps must never be replayed')
    return wanted, rows, pending


def verify(app, old, before):
    wanted, rows, pending = before
    after_chain, after_rows, after_pending = plan(app, old, app)
    expected = [(row['hash'], row['created_at']) for row in rows]
    expected += [(digest, entry['when']) for entry, digest in pending]
    if (after_chain != wanted or after_pending or
            after_rows[:len(rows)] != rows or
            [(row['hash'], row['created_at']) for row in after_rows] != expected):
        raise ValueError('Post-migration verification mismatch')