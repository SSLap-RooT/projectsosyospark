"""No production operations: fake systemd, resource gates, /tmp rollback fixtures."""
import io
import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
import detached
import deploy
import resources
from test_deploy import DeployTests


class DetachedTests(unittest.TestCase):
    def test_detached_mechanism(self):
        cmd = detached.service_command('sosyospark-deploy-test', Path('/tmp/test.jsonl'))
        with patch.object(detached.subprocess, 'run') as run:
            detached.subprocess.run(cmd, check=True)
        self.assertEqual(run.call_args.args[0][0], '/usr/bin/systemd-run')
        for forbidden in ('--scope', '--user', '--pipe', '--wait', 'nohup'):
            self.assertNotIn(forbidden, cmd)
        self.assertIn('--property=StandardInput=null', cmd)
        self.assertIn('--property=Restart=no', cmd)

    def test_resource_pass_fail_and_no_mutation(self):
        for available in (1694, 2816, 4000):
            with self.subTest(available=available):
                def read(path):
                    return (f'MemAvailable: {available * 1024} kB\n' if str(path) == '/proc/meminfo'
                            else 'cpu memory io')
                log = io.StringIO()
                with patch.object(Path, 'read_text', read), patch.object(resources.os, 'getloadavg', return_value=(0, 0, 0)), \
                        patch.object(detached.baseline, 'main') as capture, patch.object(detached.deploy, 'run') as run:
                    if available < 2816:
                        with patch.object(detached.snapshot, 'capture'), self.assertRaises(RuntimeError):
                            detached.FirstProduction(detached.Events(log)).preflight()
                        capture.assert_not_called()
                        run.assert_not_called()
                    else:
                        detached.resource_gate(detached.Events(log))
                self.assertIn('"available_mib": ' + str(available), log.getvalue())

    def test_load_failure(self):
        with patch.object(resources.Path, 'read_text', return_value='MemAvailable: 4194304 kB\n'), \
                patch.object(resources.os, 'getloadavg', return_value=(100, 0, 0)):
            with self.assertRaises(RuntimeError):
                resources.check()

    def test_secret_output_suppression(self):
        secret = 'PASSWORD=fixture-secret API_KEY=fixture-key postgres://fixture:secret@host'
        log = io.StringIO()
        ops = detached.FirstProduction(detached.Events(log))
        def fail():
            raise RuntimeError(secret)
        with self.assertRaises(RuntimeError):
            ops.phase('build', fail)
        self.assertNotIn('fixture', log.getvalue())
        with self.assertRaises(ValueError):
            ops.event('build', 'FAIL', password=secret)
        result = type('Result', (), {'returncode': 1, 'stdout': secret.encode()})()
        with patch.object(deploy.subprocess, 'run', return_value=result):
            with self.assertRaises(RuntimeError) as error:
                deploy.run(['fake'])
        self.assertNotIn('fixture', str(error.exception))

    def test_exact_migration_runner(self):
        with patch.object(deploy, 'run', return_value='') as run:
            detached.legacy_db('db:migrate')
        self.assertEqual(run.call_args.args[0], ['./infrastructure/scripts/run-with-env.sh',
                         'pnpm', '--dir', 'packages/database', 'db:migrate'])
        self.assertEqual(run.call_args.kwargs['cwd'], Path('/opt/sosyospark/app'))

    def test_migration_failure_is_critical(self):
        log = io.StringIO()
        ops = detached.FirstProduction(detached.Events(log))
        with patch.object(detached, 'approval_check'), patch.object(detached, 'migration_before', return_value={'a'}), \
                patch.object(detached, 'legacy_db', side_effect=RuntimeError('secret')):
            with self.assertRaises(RuntimeError):
                ops.migrate(Path('/tmp/fake'))
        self.assertIn('CRITICAL', log.getvalue())
        self.assertNotIn('secret', log.getvalue())

    def test_missing_approval_blocks(self):
        with patch.object(detached, 'APPROVAL', Path('/tmp/nonexistent-sosyospark-approval')):
            with self.assertRaises(FileNotFoundError):
                detached.approval_check()

    def test_runtime_wrong_port_owner(self):
        state = ('MainPID=10\nNRestarts=0\nInvocationID=' + 'a' * 32 +
                 '\nControlGroup=/system.slice/sosyospark-api.service\nActiveState=active\nSubState=running')
        with patch.object(deploy, 'run', side_effect=[state, 'LISTEN users:(("node",pid=99,fd=1))']), \
                patch.object(Path, 'read_text', return_value='10 12'), \
                patch.object(Path, 'read_bytes', return_value=b'node\0dist/main.js\0'), \
                patch.object(detached.os, 'readlink', return_value='/usr/bin/node'), \
                patch.object(Path, 'resolve', side_effect=[Path('/tmp/app/apps/api'), Path('/tmp/app'),
                                                           Path('/tmp/app/apps/api'), Path('/tmp/app')]):
            with self.assertRaises(ValueError):
                detached.runtime_sample('api', Path('/tmp/app'))


class MigrationHistoryTests(unittest.TestCase):
    def setUp(self):
        # The bootstrap policy is intentionally frozen at 0055, not today's tip.
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = Path(tmp.name)
        directory = self.app / 'packages/database/drizzle'
        shutil.copytree(detached.APP / 'packages/database/drizzle', directory)
        journal = directory / 'meta/_journal.json'
        data = json.loads(journal.read_text())
        data['entries'] = [entry for entry in data['entries'] if entry['idx'] <= 54]
        journal.write_text(json.dumps(data, indent=2) + '\n')
        source = patch.object(detached, 'APP', self.app)
        source.start()
        self.addCleanup(source.stop)
        self.wanted = deploy.journal_hashes(self.app)
        self.gaps = {
            '2a4d65ec9a168b644664a95d1b787f5968fe9b91d8b5df82ed6db805c3a13477',
            '33f33b7d7fb41c5ca2198f3dbad99636c3a5afc845c4cbccc4073300773673b3',
        }
        self.before = self.wanted - self.gaps - {detached.SQL_0055_SHA256}
        self.previous = 'e34aa022fa06461d3b2c201d73d7c36f511e1f3e3784b4752864442513f58330'

    def check(self, hashes, app=None):
        status = '\n'.join(f'- {i} {value}' for i, value in enumerate(sorted(hashes), 1))
        with patch.object(detached, 'legacy_db', return_value=status) as db:
            result = detached.migration_before(app or self.app)
        db.assert_called_once_with('db:status')
        return result

    def test_reviewed_production_history(self):
        self.assertEqual(len(self.wanted), 55)
        self.assertEqual(len(self.before), 52)
        for tag in ('0008_phase_12_auctions', '0047_email_verification_password_change_codes'):
            sql = self.app / 'packages/database/drizzle' / (tag + '.sql')
            self.assertIn(hashlib.sha256(sql.read_bytes()).hexdigest(), self.gaps)
        self.assertEqual(self.check(self.before), self.before | {detached.SQL_0055_SHA256})

    def test_0055_already_applied(self):
        with self.assertRaises(ValueError):
            self.check(self.before | {detached.SQL_0055_SHA256})

    def test_0054_missing(self):
        with self.assertRaises(ValueError):
            self.check(self.before - {self.previous})

    def test_every_other_missing_migration(self):
        for missing in self.before - {self.previous}:
            with self.subTest(missing=missing), self.assertRaises(ValueError):
                self.check(self.before - {missing})

    def test_unknown_hash(self):
        with self.assertRaises(ValueError):
            self.check(self.before | {'f' * 64})

    def test_changed_journal_or_sql(self):
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp)
            directory = app / 'packages/database/drizzle'
            shutil.copytree(self.app / 'packages/database/drizzle', directory)
            journal = directory / 'meta/_journal.json'
            original = journal.read_bytes()
            journal.write_bytes(original + b'\n')
            with self.assertRaises(ValueError):
                self.check(self.before, app)
            entries = json.loads(original)
            entries['entries'][-1]['tag'] = 'unexpected'
            journal.write_text(json.dumps(entries))
            with self.assertRaises(ValueError):
                self.check(self.before, app)
            journal.write_bytes(original)
            sql = directory / '0008_phase_12_auctions.sql'
            sql.write_bytes(sql.read_bytes() + b'\n')
            # Even matching source/release changes cannot bypass reviewed hashes.
            with patch.object(detached, 'APP', app), self.assertRaises(ValueError):
                self.check(self.before, app)

    def test_post_apply_preserves_legacy_gaps(self):
        status = lambda hashes: '\n'.join(f'- {i} {h}' for i, h in enumerate(sorted(hashes), 1))
        for after, accepted in [(self.before | {detached.SQL_0055_SHA256}, True),
                                (self.before, False),
                                (self.before | {detached.SQL_0055_SHA256, 'f' * 64}, False)]:
            log = io.StringIO()
            with self.subTest(accepted=accepted), patch.object(detached, 'approval_check'), \
                    patch.object(detached, 'legacy_db', side_effect=[status(self.before), '', status(after)]):
                ops = detached.FirstProduction(detached.Events(log))
                if accepted:
                    ops.migrate(self.app)
                    self.assertIn('migration_0055_verified', log.getvalue())
                else:
                    with self.assertRaises(ValueError):
                        ops.migrate(self.app)


class SmokeRollbackTests(DeployTests):
    def test_arbitrary_admin_failure_retains_healthy_release_without_success(self):
        fake = self.fake()
        def smoke():
            raise RuntimeError('fake smoke failure')
        fake.admin_smoke = smoke
        with self.assertRaises(RuntimeError):
            deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual(fake.versions, {kind: self.b for kind in deploy.SERVICES})
        self.assertFalse((self.b.parent / 'successful.json').exists())


if __name__ == '__main__':
    unittest.main()