"""Forward migration fixtures only. No production DB, build or activation."""
from contextlib import ExitStack
import ast
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import Mock, patch

import deploy
import detached
import migration


class MigrationFixtures:
    historical = True

    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix='sosyospark-migration-test-')
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.new, self.old = self.base / 'new/app', self.base / 'old/app'
        for app in (self.new, self.old):
            shutil.copytree(detached.APP / 'packages/database/drizzle',
                            app / 'packages/database/drizzle')
        # Fixed historical fixture: future suffixes are not part of this contract.
        # Pin both journal metadata and every SQL hash, not just the terminal tag.
        fixed = migration.chain(self.new)[:59]
        identity = hashlib.sha256(json.dumps(fixed, sort_keys=True,
                                            separators=(',', ':')).encode()).hexdigest()
        self.assertEqual(identity, '960487f08a581feeb387544188a0f52f29b20d2e0c5a21fdad27c20faa244489',
                         'Historical 0059 fixture changed; history must not be rewritten')
        if self.historical:
            self.truncate(self.new, 59)
        self.truncate(self.old, 55)
        self.rows = [{'id': i + 1, 'hash': digest, 'created_at': entry['when']}
                     for i, (entry, digest) in enumerate(migration.chain(self.old))
                     if digest not in migration.HISTORICAL_GAPS]
        (self.base / 'current').symlink_to(self.old)
        (self.base / 'previous').symlink_to(self.old)
        self.external = patch.object(deploy, 'run', side_effect=AssertionError('External effects forbidden'))
        self.external.start()
        self.addCleanup(self.external.stop)

    def journal(self, app):
        return json.loads((app / 'packages/database/drizzle/meta/_journal.json').read_text())

    def truncate(self, app, count):
        data = self.journal(app)
        for entry in data['entries'][count:]:
            (app / f"packages/database/drizzle/{entry['tag']}.sql").unlink()
        data['entries'] = data['entries'][:count]
        self.write_journal(app, data)

    def write_journal(self, app, data):
        (app / 'packages/database/drizzle/meta/_journal.json').write_text(json.dumps(data))

    def plan(self, rows=None):
        with patch.object(migration, 'ledger', return_value=self.rows if rows is None else rows):
            return detached.migration_current(self.new, self.old, self.new)

    def historical_old_current(self, timestamp=migration.HISTORICAL_0058_TIMESTAMP):
        data = self.journal(self.old)
        current = self.journal(self.new)
        data['entries'] = current['entries'][:58]
        data['entries'][-1]['tag'] = '0058_dynamic_interest_mappings'
        data['entries'][-1]['when'] = timestamp
        self.write_journal(self.old, data)
        for entry in current['entries'][55:58]:
            source = self.new / f"packages/database/drizzle/{entry['tag']}.sql"
            target = self.old / f"packages/database/drizzle/{entry['tag']}.sql"
            if entry['idx'] < 57:
                shutil.copyfile(source, target)
        historical = self.old / 'packages/database/drizzle/0058_dynamic_interest_mappings.sql'
        historical.write_bytes(b'historical 0058 fixture')
        return migration.chain(self.old)

    def after(self):
        return self.rows + [{'id': 100 + i, 'hash': digest, 'created_at': entry['when']}
                            for i, (entry, digest) in enumerate(self.plan()[2])]


class MigrationTests(MigrationFixtures, unittest.TestCase):
    def test_fixed_0055_to_0059_old_current_does_not_know_new_migrations(self):
        self.assertEqual([entry['tag'] for entry, _ in self.plan()[2]],
                         ['0056_social_passport', '0057_passport_anonymous_share',
                          '0058_reported_message_removal', '0059_reconcile_0058_collision'])
        self.assertEqual(len(migration.chain(self.old)), 55)

    def test_already_applied(self):
        self.assertEqual(self.plan(self.after())[2], [])

    def test_applied_sql_changed(self):
        sql = self.new / 'packages/database/drizzle/0054_welcome_system_notifications.sql'
        sql.write_bytes(sql.read_bytes() + b'\n')
        with self.assertRaises(ValueError):
            self.plan()

    def test_unknown_hash(self):
        with self.assertRaisesRegex(ValueError, 'Unknown'):
            self.plan(self.rows + [{'id': 100, 'hash': 'f' * 64, 'created_at': 9999999999999}])

    def test_historical_0058_collision_only_schedules_reconciliation(self):
        current = migration.chain(self.new)
        rows = self.rows + [
            {'id': 98 + i, 'hash': current[i][1], 'created_at': current[i][0]['when']}
            for i in (55, 56)
        ] + [{
            'id': 100,
            'hash': 'c9385c8feb1b6b06429f4822666d1af97ed65df71389d5eac6d4526fe7aea416',
            'created_at': 1790240400000,
        }]
        self.assertEqual([entry['tag'] for entry, _ in self.plan(rows)[2]],
                         ['0059_reconcile_0058_collision'])

    def test_historical_0058_alias_requires_exact_timestamp(self):
        current = migration.chain(self.new)
        rows = self.rows + [
            {'id': 98 + i, 'hash': current[i][1], 'created_at': current[i][0]['when']}
            for i in (55, 56)
        ] + [{
            'id': 100,
            'hash': 'c9385c8feb1b6b06429f4822666d1af97ed65df71389d5eac6d4526fe7aea416',
            'created_at': 1790240400001,
        }]
        with self.assertRaisesRegex(ValueError, 'Unknown'):
            self.plan(rows)

    def test_historical_old_current_with_reconciliation_applied_has_no_pending(self):
        old_chain = self.historical_old_current()
        historical = old_chain[-1]
        current = migration.chain(self.new)
        rows = self.rows + [
            {'id': 98 + i, 'hash': current[i][1], 'created_at': current[i][0]['when']}
            for i in (55, 56)
        ] + [
            {'id': 100, 'hash': migration.HISTORICAL_0058_HASH,
             'created_at': migration.HISTORICAL_0058_TIMESTAMP},
            {'id': 101, 'hash': current[58][1], 'created_at': current[58][0]['when']},
        ]
        with patch.object(migration, 'chain', side_effect=[current,
                                                           old_chain[:-1] + [(historical[0], migration.HISTORICAL_0058_HASH)]]), \
                patch.object(migration, 'ledger', return_value=rows):
            self.assertEqual(migration.plan(self.new, self.old, self.new)[2], [])

    def test_historical_old_current_without_reconciliation_only_has_0059_pending(self):
        old_chain = self.historical_old_current()
        current = migration.chain(self.new)
        rows = self.rows + [
            {'id': 98 + i, 'hash': current[i][1], 'created_at': current[i][0]['when']}
            for i in (55, 56)
        ] + [{'id': 100, 'hash': migration.HISTORICAL_0058_HASH,
              'created_at': migration.HISTORICAL_0058_TIMESTAMP}]
        old_chain[-1] = (old_chain[-1][0], migration.HISTORICAL_0058_HASH)
        with patch.object(migration, 'chain', side_effect=[current, old_chain]), \
                patch.object(migration, 'ledger', return_value=rows):
            pending = migration.plan(self.new, self.old, self.new)[2]
        self.assertEqual([entry['tag'] for entry, _ in pending],
                         ['0059_reconcile_0058_collision'])

    def test_historical_old_current_rejects_unknown_hash_and_timestamp(self):
        current = migration.chain(self.new)
        for digest, timestamp in (('f' * 64, migration.HISTORICAL_0058_TIMESTAMP),
                                  (migration.HISTORICAL_0058_HASH,
                                   migration.HISTORICAL_0058_TIMESTAMP + 1)):
            old_chain = self.historical_old_current(timestamp=timestamp)
            old_chain[-1] = (old_chain[-1][0], digest)
            with self.subTest(digest=digest, timestamp=timestamp), \
                    patch.object(migration, 'chain', side_effect=[current, old_chain]), \
                    self.assertRaisesRegex(ValueError, 'Existing migration history rewritten'):
                migration.plan(self.new, self.old, self.new)

    def test_other_old_current_history_rewrite_still_fails(self):
        current = migration.chain(self.new)
        old_chain = list(current[:-1])
        old_chain[56] = (old_chain[56][0], 'f' * 64)
        with patch.object(migration, 'chain', side_effect=[current, old_chain]), \
                self.assertRaisesRegex(ValueError, 'Existing migration history rewritten'):
            migration.plan(self.new, self.old, self.new)

    def test_reorder_rewrite_and_timestamp(self):
        original = self.journal(self.new)
        for field in ('order', 'when', 'tag', 'idx'):
            data = json.loads(json.dumps(original))
            if field == 'order':
                data['entries'][52:54] = reversed(data['entries'][52:54])
            elif field == 'tag':
                data['entries'][53]['tag'] = '../escape'
            else:
                data['entries'][53][field] += 1
            self.write_journal(self.new, data)
            with self.subTest(field=field), self.assertRaises(ValueError):
                self.plan()

    def test_known_gaps_only(self):
        self.assertEqual(len(self.rows), 53)
        self.assertEqual(len(self.plan()[2]), 4)
        for i in range(len(self.rows)):
            with self.subTest(missing=i), self.assertRaises(ValueError):
                self.plan(self.rows[:i] + self.rows[i + 1:])

    def test_multiple_future_suffix(self):
        data = self.journal(self.new)
        previous = data['entries'][-1]
        index = previous['idx'] + 1
        tag = f'{index + 1:04d}_future'
        entry = dict(previous, idx=index, tag=tag, when=previous['when'] + 1000)
        data['entries'].append(entry)
        self.write_journal(self.new, data)
        (self.new / f'packages/database/drizzle/{tag}.sql').write_text(f'select {index + 1};')
        self.assertEqual([e['tag'] for e, _ in self.plan()[2]],
                         ['0056_social_passport', '0057_passport_anonymous_share',
                          '0058_reported_message_removal', '0059_reconcile_0058_collision', tag])
        with patch.object(migration, 'ledger', return_value=self.after()):
            before = (migration.chain(self.new), self.rows, migration.chain(self.new)[55:])
            migration.verify(self.new, self.old, before)

    def test_db_order_timestamp_and_interior_gap(self):
        for rows in (list(reversed(self.rows)),
                     [dict(self.rows[0], created_at=1)] + self.rows[1:],
                     self.after()[:3] + self.after()[4:]):
            with self.subTest(rows=len(rows)), self.assertRaises(ValueError):
                self.plan(rows)

    def run_migrate(self, after, failure=None, workflow=False):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        ops.old_current, ops.base = self.old, self.base
        with ExitStack() as stack:
            stack.enter_context(patch.object(detached, 'APP', self.new))
            stack.enter_context(patch.object(detached, 'approval_check'))
            stack.enter_context(patch.object(detached, 'validate'))
            reader = stack.enter_context(patch.object(migration, 'ledger', side_effect=[self.rows, after]))
            apply = stack.enter_context(patch.object(deploy, 'db', side_effect=failure))
            if workflow:
                for name, result in [('preflight', self.old), ('prepare', self.new), ('build', None),
                                     ('activate', None), ('configure', None), ('restart', None), ('public', None)]:
                    stack.enter_context(patch.object(ops, name, return_value=result))
                with self.assertRaises((RuntimeError, ValueError)):
                    deploy.workflow(ops, lambda: self.base / 'fake.dump')
                ops.activate.assert_not_called()
                ops.configure.assert_not_called()
                ops.restart.assert_not_called()
                self.assertFalse((self.new.parent / 'production-gate.json').exists())
                self.assertFalse(ops.deployment_state.cutover)
                for pointer in ('current', 'previous'):
                    self.assertEqual((self.base / pointer).resolve(), self.old)
            else:
                ops.migrate(self.new)
            return apply, reader

    def test_apply_and_verify_use_new_release(self):
        apply, reader = self.run_migrate(self.after())
        apply.assert_called_once_with(self.new, 'db:migrate')
        self.assertEqual([c.args for c in reader.call_args_list], [(self.new,), (self.new,)])

    def test_no_pending_does_not_apply(self):
        self.rows = self.after()
        apply, _ = self.run_migrate(self.rows)
        apply.assert_not_called()

    def test_apply_failure_stops_before_activation(self):
        self.run_migrate(self.rows, RuntimeError('simulated apply failure'), workflow=True)

    def test_verify_failure_stops_before_activation(self):
        for rows in (self.rows, self.after() + [{'id': 200, 'hash': 'f' * 64, 'created_at': 9999999999999}],
                     [dict(self.rows[0], id=999)] + self.after()[1:]):
            with self.subTest(rows=len(rows)):
                self.run_migrate(rows, workflow=True)

    def test_changed_stage_rejected_before_apply(self):
        with patch.object(detached, 'APP', self.old), patch.object(detached, 'approval_check'), \
                patch.object(detached, 'validate'), patch.object(migration, 'ledger', return_value=self.rows), \
                patch.object(deploy, 'db') as apply:
            ops = detached.FirstProduction(Mock())
            ops.old_current = self.old
            with self.assertRaisesRegex(ValueError, 'approved source'):
                ops.migrate(self.new)
            apply.assert_not_called()

    def test_ledger_parser_fail_closed(self):
        for rows in ([], {}, self.rows + [self.rows[0]],
                     [dict(self.rows[0], hash='bad')],
                     [dict(self.rows[0], created_at='123')], list(reversed(self.rows))):
            with self.subTest(rows=str(rows)[:30]), patch.object(deploy, 'run', return_value=json.dumps(rows)), \
                    self.assertRaises(ValueError):
                migration.ledger(self.old)
        with patch.object(deploy, 'run', return_value=json.dumps(self.rows)) as run:
            self.assertEqual(migration.ledger(self.old), self.rows)
        self.assertEqual(run.call_args.kwargs['cwd'], self.old)
        self.assertNotIn('db:migrate', run.call_args.args[0])

    def test_preflight_new_source_and_read_only_reader_contract(self):
        tree = ast.parse(Path(detached.__file__).read_text())
        method = next(n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)
                      and n.name == 'immutable_preflight')
        call = next(n for n in ast.walk(method) if isinstance(n, ast.Call)
                    and any(isinstance(a, ast.Name) and a.id == 'migration_current' for a in n.args))
        self.assertEqual([a.id for a in call.args[2:]], ['APP', 'old', 'old'])
        reader = Path(migration.__file__).with_name('migration-ledger.mjs').read_text()
        for token in ("default_transaction_read_only: 'on'", "begin('read only'",
                      'show transaction_read_only', 'order by created_at, id', 'process.exitCode = 1'):
            self.assertIn(token, reader)

    def test_ledger_reader_with_disposable_fake_dependencies(self):
        # Execute the actual JS reader, but postgres/config exist only as /tmp stubs.
        root = self.base / 'reader'
        package = root / 'packages/database/node_modules/postgres'
        package.mkdir(parents=True)
        (root / 'packages/database/package.json').write_text('{}')
        (package / 'package.json').write_text('{"main":"index.js"}')
        config = root / 'packages/config/dist'
        config.mkdir(parents=True)
        (config.parent / 'package.json').write_text('{"type":"module"}')
        (config / 'index.js').write_text(
            'export const loadDatabaseEnv = () => ({});\n'
            'export const buildDatabaseUrl = () => "fixture-only";\n')
        script = Path(migration.__file__).with_name('migration-ledger.mjs')
        for mode in ('valid', 'writable', 'query_error', 'unsafe_integer'):
            rows = self.rows if mode != 'unsafe_integer' else [dict(self.rows[0], created_at='9007199254740993')]
            source = '''module.exports = (url, options) => {
              if (url !== 'fixture-only' || options.connection.default_transaction_read_only !== 'on')
                throw Error('Invalid connection contract');
              return {begin: async (mode, fn) => {
                if (mode !== 'read only') throw Error('Invalid transaction');
                return fn(async strings => {
                  const query = strings.join('');
                  if (query === 'show transaction_read_only') return [{transaction_read_only: MODE}];
                  if (!query.includes('select id, hash, created_at') || !query.includes('order by created_at, id'))
                    throw Error('Unexpected query');
                  FAILURE
                  return ROWS;
                });
              }, end: async () => {}};
            };'''
            source = source.replace('MODE', json.dumps('off' if mode == 'writable' else 'on'))
            source = source.replace('FAILURE', "throw Error('fixture secret');" if mode == 'query_error' else '')
            (package / 'index.js').write_text(source.replace('ROWS', json.dumps(rows)))
            result = subprocess.run(['node', str(script), str(root)], capture_output=True, timeout=10,
                                    env={'PATH': '/usr/local/bin:/usr/bin:/bin'})
            with self.subTest(mode=mode):
                if mode == 'valid':
                    self.assertEqual(result.returncode, 0)
                    self.assertEqual(json.loads(result.stdout), rows)
                else:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(result.stdout, b'')
                    self.assertEqual(result.stderr, b'')