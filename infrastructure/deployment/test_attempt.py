"""Targeted disposable orchestration and atomic outcome tests; no production IO."""
import json
import os
from pathlib import Path
import signal
import tempfile
import unittest
from unittest.mock import patch

import attempt
import deploy
from test_deploy import DeployTests


class AttemptTests(DeployTests):
    def result(self):
        files = list((self.base / 'deploy-attempts').glob('*/final-result.json'))
        self.assertEqual(len(files), 1)
        return json.loads(files[0].read_text())

    def failed(self, fake, status, backup=None):
        with self.assertRaises(BaseException):
            deploy.workflow(fake, backup or (lambda: self.base / 'backup.dump'))
        result = self.result()
        self.assertEqual(result['status'], status)
        self.assertFalse((self.b.parent / 'successful.json').exists())
        self.assertIsNotNone(result['completed_at'])
        return result

    def test_preflight_result(self):
        result = self.failed(self.fake('preflight'), 'PREFLIGHT_FAILED')
        self.assertFalse(result['migration_started'])
        self.assertFalse(result['cutover_started'])

    def test_backup_result(self):
        def fail(): raise RuntimeError('password=SECRET postgres://user:SECRET@host')
        result = self.failed(self.fake(), 'BACKUP_FAILED', fail)
        self.assertEqual(result['last_completed_phase'], 'preflight')
        self.assertNotIn('SECRET', json.dumps(result))
        self.assertNotIn('postgres:', json.dumps(result))

    def test_migration_partial_apply_observed_after_failure(self):
        fake = self.fake('migrate')
        def observed(app): fake.migration_applied = 'YES'
        fake.observe_migration = observed
        result = self.failed(fake, 'MIGRATION_FAILED')
        self.assertEqual(result['migration_applied'], 'YES')
        self.assertFalse(result['migration_verified'])

    def test_build_result(self):
        self.failed(self.fake('build'), 'BUILD_FAILED')

    def test_migration_result(self):
        result = self.failed(self.fake('migrate'), 'MIGRATION_FAILED')
        self.assertEqual(result['migration_applied'], 'UNKNOWN')
        self.assertFalse(result['cutover_started'])

    def test_migrated_cutover_failure(self):
        result = self.failed(self.fake('activate'), 'CUTOVER_FAILED')
        self.assertEqual(result['migration_applied'], 'YES')
        self.assertTrue(result['cutover_started'])
        self.assertEqual(result['runtime']['current']['release_id'], 'old')

    def test_smoke_result(self):
        fake = self.fake()
        def fail(): raise RuntimeError('secret')
        fake.admin_smoke = fail
        result = self.failed(fake, 'SMOKE_FAILED')
        self.assertFalse(result['rollback_attempted'])

    def test_partial_web_and_late_ready_never_promote(self):
        fake = self.fake()
        restart = fake.restart
        def fail(kind):
            if kind == 'web':
                raise RuntimeError('validation failed before Web cutover')
            restart(kind)
        fake.restart = fail
        result = self.failed(fake, 'VALIDATION_FAILED')
        self.assertEqual({k: v['releases'][0]['release_id'] for k, v in result['runtime']['services'].items()},
                         {'api': 'new', 'worker': 'new', 'web': 'old'})

    def test_late_readiness_still_failure(self):
        fake = self.fake()
        restart = fake.restart
        def fail(kind):
            restart(kind)
            if kind == 'web': raise RuntimeError('readiness deadline')
        fake.restart = fail
        result = self.failed(fake, 'VALIDATION_FAILED')
        self.assertTrue(all(v['releases'][0]['release_id'] == 'new'
                            for v in result['runtime']['services'].values()))

    def test_partial_worker_restart(self):
        fake = self.fake()
        restart = fake.restart
        def fail(kind):
            if kind == 'worker': raise RuntimeError('restart failed')
            restart(kind)
        fake.restart = fail
        result = self.failed(fake, 'VALIDATION_FAILED')
        self.assertEqual({k: v['releases'][0]['release_id'] for k, v in result['runtime']['services'].items()},
                         {'api': 'new', 'worker': 'old', 'web': 'old'})

    def test_disposable_failure_rollback(self):
        result = self.failed(self.fake('web'), 'ROLLBACK_SUCCEEDED')
        self.assertTrue(result['rollback_attempted'])
        self.assertEqual(result['rollback_result'], 'SUCCEEDED')
        self.assertEqual(result['rollback_target']['release_id'], 'old')
        self.assertEqual(result['failure_phase'], 'validate_web')
        self.assertEqual(result['runtime']['current']['release_id'], 'old')
        self.assertTrue(all(v['releases'][0]['release_id'] == 'old'
                            for v in result['runtime']['services'].values()))

    def test_rollback_failure_result(self):
        fake = self.fake('web')
        configure = fake.configure
        def fail():
            if fake.calls.count('configure'): raise RuntimeError('rollback failed')
            configure()
        fake.configure = fail
        result = self.failed(fake, 'ROLLBACK_FAILED')
        self.assertEqual(result['rollback_result'], 'FAILED')
        self.assertEqual(result['runtime']['current']['release_id'], 'old')
        self.assertEqual(result['runtime']['services']['api']['releases'][0]['release_id'], 'new')

    def test_interruption_signals_and_lock_cleanup(self):
        fake = self.fake()
        def stop(app):
            os.kill(os.getpid(), signal.SIGTERM)
        fake.migrate = stop
        with deploy.deployment_lock(self.base):
            result = self.failed(fake, 'INTERRUPTED')
        with deploy.deployment_lock(self.base):
            pass
        self.assertTrue(result['migration_started'])
        self.assertEqual(result['migration_applied'], 'UNKNOWN')
        with attempt.interrupts(), self.assertRaises(InterruptedError):
            os.kill(os.getpid(), signal.SIGINT)

    def test_disposable_success(self):
        fake = self.fake()
        deploy.workflow(fake, lambda: self.base / 'backup.dump')
        result = self.result()
        self.assertEqual(result['status'], 'SUCCESS')
        self.assertEqual(result['last_completed_phase'], 'final_runtime_verification')
        self.assertTrue(result['migration_verified'])
        marker = json.loads((self.b.parent / 'successful.json').read_text())
        self.assertEqual(marker['attempt_id'], result['attempt_id'])

    def test_final_runtime_guard(self):
        fake = self.fake()
        public = fake.public
        def drift():
            public()
            fake.versions['worker'] = self.a
        fake.public = drift
        self.failed(fake, 'VALIDATION_FAILED')

    def test_repeated_preflight_unique_deterministic(self):
        fake = self.fake()
        def fail(): raise ValueError('preflight')
        fake.preflight = fail
        for _ in range(2):
            with self.assertRaises(ValueError):
                deploy.workflow(fake)
        results = [json.loads(p.read_text()) for p in (self.base / 'deploy-attempts').glob('*/final-result.json')]
        self.assertEqual(len(results), 2)
        self.assertEqual({r['status'] for r in results}, {'PREFLIGHT_FAILED'})
        self.assertEqual(len({r['attempt_id'] for r in results}), 2)

    def test_existing_marker_not_repaired_or_overwritten(self):
        fake = self.fake()
        marker = self.b.parent / 'successful.json'
        marker.write_text('{"historical":true}')
        with self.assertRaises(ValueError): deploy.workflow(fake, lambda: self.base / 'backup')
        self.assertEqual(marker.read_text(), '{"historical":true}')
        self.assertEqual(self.result()['status'], 'BUILD_FAILED')
        self.assertNotIn('migrate', fake.calls)

    def test_cutover_switch_then_exception(self):
        fake = self.fake()
        activate = fake.activate
        def fail(app, old):
            activate(app, old)
            raise RuntimeError('switch completed but command failed')
        fake.activate = fail
        result = self.failed(fake, 'CUTOVER_FAILED')
        self.assertEqual(result['runtime']['current']['release_id'], 'new')
        self.assertTrue(all(v['releases'][0]['release_id'] == 'old'
                            for v in result['runtime']['services'].values()))

    def test_sigint_after_partial_mutation(self):
        fake = self.fake()
        restart = fake.restart
        def stop(kind):
            restart(kind)
            if kind == 'api': os.kill(os.getpid(), signal.SIGINT)
        fake.restart = stop
        result = self.failed(fake, 'INTERRUPTED')
        self.assertTrue(result['cutover_started'])
        self.assertEqual(result['migration_applied'], 'YES')
        self.assertEqual(result['runtime']['services']['api']['releases'][0]['release_id'], 'new')
        self.assertFalse(result['rollback_attempted'])

    def test_observer_reads_actual_process_cwd_not_current(self):
        fake = self.fake()
        original_text, original_bytes, original_resolve = Path.read_text, Path.read_bytes, Path.resolve
        def read_text(path, *args, **kwargs):
            if str(path).startswith('/sys/fs/cgroup/'):
                return '123'
            if str(path) == '/proc/123/stat':
                return '123 (node) ' + ' '.join(['0'] * 19 + ['42'])
            return original_text(path, *args, **kwargs)
        def read_bytes(path):
            if str(path) == '/proc/123/cmdline': return b'node\0dist/main.js\0next-server\0'
            return original_bytes(path)
        original_readlink = os.readlink
        def readlink(path, *args, **kwargs):
            if str(path) == '/proc/123/exe': return '/usr/bin/node'
            return original_readlink(path, *args, **kwargs)
        active = {'kind': 'api'}
        def run(args, **kwargs):
            kind = next(k for k, v in deploy.SERVICES.items() if v == args[2])
            active['kind'] = kind
            if '--value' in args: return 'a' * 32
            return ('ActiveState=failed\nSubState=failed\nMainPID=123\nInvocationID=' + 'a' * 32 +
                    '\nControlGroup=/system.slice/' + deploy.SERVICES[kind])
        def resolve(path, *args, **kwargs):
            if str(path) == '/proc/123/cwd':
                app = self.a if active['kind'] == 'web' else self.b
                return app / 'apps' / active['kind']
            return original_resolve(path, *args, **kwargs)
        with patch.object(deploy, 'run', side_effect=run), patch.object(Path, 'read_text', read_text), \
                patch.object(Path, 'read_bytes', read_bytes), patch.object(Path, 'resolve', resolve), \
                patch.object(attempt.os, 'readlink', side_effect=readlink):
            result = attempt.observe(fake)
        self.assertEqual(result['current']['release_id'], 'old')
        self.assertEqual({k: v['releases'][0]['release_id'] for k, v in result['services'].items()},
                         {'api': 'new', 'worker': 'new', 'web': 'old'})
        self.assertEqual(result['services']['web']['state'], 'failed')

    def test_unknown_runtime_is_explicit_not_success(self):
        fake = self.fake()
        with patch.object(deploy, 'run', side_effect=RuntimeError('credential=SECRET')):
            result = attempt.observe(fake)
        self.assertTrue(all(v['observation'] == 'UNAVAILABLE' for v in result['services'].values()))
        self.assertNotIn('SECRET', json.dumps(result))



class AtomicTests(unittest.TestCase):
    def test_atomic_replace_fsync_order_and_cleanup(self):
        with tempfile.TemporaryDirectory(prefix='sosyospark-final-') as tmp:
            path = Path(tmp)
            with attempt.directory(path) as fd:
                attempt.atomic_json(fd, 'final-result.json', {'status': 'old'})
                events = []
                replace = os.replace
                fsync = os.fsync
                def replacing(*args, **kwargs):
                    self.assertEqual(json.loads((path / 'final-result.json').read_text()), {'status': 'old'})
                    events.append('replace')
                    return replace(*args, **kwargs)
                def syncing(child):
                    events.append('directory' if child == fd else 'file')
                    return fsync(child)
                with patch.object(attempt.os, 'replace', side_effect=replacing), patch.object(attempt.os, 'fsync', side_effect=syncing):
                    attempt.atomic_json(fd, 'final-result.json', {'status': 'new'})
                self.assertEqual(events, ['file', 'replace', 'directory'])
                self.assertEqual(json.loads((path / 'final-result.json').read_text()), {'status': 'new'})
                with patch.object(attempt.os, 'replace', side_effect=OSError('disk')):
                    with self.assertRaises(OSError): attempt.atomic_json(fd, 'final-result.json', {'status': 'bad'})
                self.assertEqual(len(list(path.iterdir())), 1)
                self.assertEqual(json.loads((path / 'final-result.json').read_text()), {'status': 'new'})
        self.assertFalse(path.exists())

    def test_symlink_hardlink_and_directory_substitution(self):
        with tempfile.TemporaryDirectory(prefix='sosyospark-final-') as tmp:
            root = Path(tmp)
            secret = root / 'secret'
            secret.write_text('private')
            with attempt.directory(root) as fd:
                target = root / 'final-result.json'
                target.symlink_to(secret)
                with self.assertRaises(ValueError): attempt.atomic_json(fd, target.name, {})
                target.unlink()
                os.link(secret, target)
                with self.assertRaises(ValueError): attempt.atomic_json(fd, target.name, {})
                self.assertEqual(secret.read_text(), 'private')
            link = root / 'link'
            link.symlink_to(root, target_is_directory=True)
            with self.assertRaises(OSError), attempt.directory(link): pass


if __name__ == '__main__':
    unittest.main()
