#!/usr/bin/env python3
"""Injected fake operations: no external commands, production paths or services."""
import json
from pathlib import Path
import sys
import unittest
sys.dont_write_bytecode = True
from test_release import ReleaseTests, module
import deploy
import baseline
import bootstrap
import change_detection
from unittest.mock import patch


class DeployTests(ReleaseTests):
    def fake(self, failure=None, first=False):
        test = self
        (self.b.parent / 'production-gate.json').unlink()
        if first:
            (self.base / 'current').unlink()
            (self.a.parent / 'baseline.json').write_text('{"runtime_verified":true}')
        class Fake:
            base = test.base
            calls = []
            versions = {kind: test.a for kind in deploy.SERVICES}
            history = []
            def step(self, name):
                self.calls.append(name)
                if name == failure and self.calls.count(name) == 1:
                    raise (deploy.ActivationFailure if name in ('api', 'worker', 'web', 'public')
                           else RuntimeError)('simulated failure')
            def preflight(self):
                self.step('preflight')
                return test.a
            def prepare(self):
                self.step('prepare')
                return test.b
            def build(self, app): self.step('build')
            def migrate(self, app): self.step('migrate')
            def configure(self): self.step('configure')
            def activate(self, app, old):
                self.step('activate')
                if first: module.bootstrap(test.base, str(app), str(old), True)
                else: module.switch(test.base, str(app), execute=True)
            def restart(self, kind):
                self.versions[kind] = (self.base / 'current').resolve()
                self.history.append((kind, self.versions[kind]))
                self.step(kind)
            def public(self): self.step('public')
        return Fake()

    def test_execute_success_order(self):
        fake = self.fake()
        deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual(fake.calls, ['preflight', 'prepare', 'build', 'migrate', 'activate', 'configure', 'api', 'worker', 'web', 'public'])
        self.assertEqual(fake.versions, {kind: self.b for kind in deploy.SERVICES})
        self.assertTrue((self.b.parent / 'successful.json').exists())

    def test_classified_release_paths_run_only_required_steps(self):
        expected = {
            change_detection.WEB_ONLY:
                ['preflight', 'prepare', 'build', 'activate', 'api', 'worker', 'web', 'public'],
            change_detection.DB_CHANGE:
                ['preflight', 'backup', 'prepare', 'build', 'migrate', 'activate',
                 'api', 'worker', 'web', 'public'],
            change_detection.DEPENDENCY_CHANGE:
                ['preflight', 'prepare', 'build', 'activate', 'api', 'worker', 'web', 'public'],
            change_detection.INFRA_OR_CONTROL_PLANE:
                ['preflight', 'backup', 'prepare', 'build', 'migrate', 'activate',
                 'configure', 'api', 'worker', 'web', 'public'],
            change_detection.APPLICATION_CHANGE:
                ['preflight', 'backup', 'prepare', 'build', 'migrate', 'activate',
                 'configure', 'api', 'worker', 'web', 'public'],
            change_detection.LEGACY_BASELINE:
                ['preflight', 'backup', 'prepare', 'build', 'migrate', 'activate',
                 'configure', 'api', 'worker', 'web', 'public'],
        }
        for release_path, calls in expected.items():
            with self.subTest(release_path=release_path):
                self.setUp()
                fake = self.fake()
                fake.change_detection_required = True
                fake.release_policy = lambda _old, value=release_path: change_detection.policy(value)
                def backup():
                    fake.step('backup')
                    return Path('/tmp/fake.dump')
                deploy.workflow(fake, backup)
                self.assertEqual(fake.calls, calls)

    def test_legacy_transition_writes_provenance_and_next_release_is_not_legacy(self):
        fake = self.fake()
        manifest = {'apps/web/src/page.tsx': {
            'sha256': 'a' * 64, 'mode': '100644'}}
        fake.change_detection_required = True
        fake.outcome = {'release_path': change_detection.LEGACY_BASELINE}
        fake.release_manifest = manifest
        fake.source_fingerprint = bootstrap.fingerprint(manifest)
        fake.release_policy = lambda _old: change_detection.policy(change_detection.LEGACY_BASELINE)
        deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        proof = json.loads((self.b.parent / 'successful.json').read_text())
        self.assertEqual(proof['release_path'], change_detection.LEGACY_BASELINE)
        self.assertEqual(proof['source_manifest'], manifest)
        self.assertEqual(proof['source_fingerprint'], fake.source_fingerprint)
        candidate = dict(manifest, **{'apps/web/src/new.css': {
            'sha256': 'b' * 64, 'mode': '100644'}})
        self.assertEqual(change_detection.classify(proof['source_manifest'], candidate)[0],
                         change_detection.WEB_ONLY)

    def test_legacy_transition_failure_preserves_existing_recovery_semantics(self):
        fake = self.fake('worker')
        fake.change_detection_required = True
        fake.release_policy = lambda _old: change_detection.policy(change_detection.LEGACY_BASELINE)
        with self.assertRaises(RuntimeError):
            deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual((self.base / 'current').resolve(), self.a)
        self.assertEqual(fake.history, [('api', self.b), ('worker', self.b),
                                       ('api', self.a), ('worker', self.a), ('web', self.a)])
        self.assertFalse((self.b.parent / 'successful.json').exists())

    def test_cutover_evidence_records_the_source_that_reached_production(self):
        fake = self.fake()
        manifest = {'apps/web/src/page.tsx': {
            'sha256': 'a' * 64, 'mode': '100644'}}
        fake.outcome = {'release_path': change_detection.WEB_ONLY}
        fake.release_manifest = manifest
        fake.source_fingerprint = bootstrap.fingerprint(manifest)
        deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        evidence = json.loads((self.b.parent / 'cutover.json').read_text())
        self.assertEqual(evidence, {'release': str(self.b),
                                    'source_manifest': manifest,
                                    'source_fingerprint': fake.source_fingerprint})
        # A completed release still carries its separate, unchanged success proof.
        self.assertTrue((self.b.parent / 'successful.json').exists())

    def test_failed_release_keeps_cutover_evidence_without_a_success_proof(self):
        fake = self.fake('worker')
        manifest = {'apps/web/src/page.tsx': {
            'sha256': 'a' * 64, 'mode': '100644'}}
        fake.release_manifest = manifest
        fake.source_fingerprint = bootstrap.fingerprint(manifest)
        with self.assertRaises(RuntimeError):
            deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        evidence = json.loads((self.b.parent / 'cutover.json').read_text())
        self.assertEqual(evidence['release'], str(self.b))
        self.assertEqual(evidence['source_manifest'], manifest)
        self.assertEqual(evidence['source_fingerprint'], fake.source_fingerprint)
        # Recovery semantics unchanged: the failed release is not marked successful.
        self.assertFalse((self.b.parent / 'successful.json').exists())
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_pre_cutover_failure_and_manifestless_ops_write_no_cutover_evidence(self):
        for failure in ('build', 'migrate'):
            with self.subTest(failure=failure):
                self.setUp()
                fake = self.fake(failure)
                fake.release_manifest = {'apps/web/src/page.tsx': {
                    'sha256': 'a' * 64, 'mode': '100644'}}
                fake.source_fingerprint = bootstrap.fingerprint(fake.release_manifest)
                with self.assertRaises(RuntimeError):
                    deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
                self.assertFalse((self.b.parent / 'cutover.json').exists())
        self.setUp()
        fake = self.fake()
        deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertFalse((self.b.parent / 'cutover.json').exists())

    def test_classification_failure_precedes_backup_prepare_and_mutation(self):
        fake = self.fake()
        fake.change_detection_required = True
        fake.release_policy = lambda _old: (_ for _ in ()).throw(
            ValueError('CHANGE_CLASSIFICATION_UNKNOWN'))
        backup = unittest.mock.Mock()
        with self.assertRaisesRegex(ValueError, 'CHANGE_CLASSIFICATION_UNKNOWN'):
            deploy.workflow(fake, backup)
        backup.assert_not_called()
        self.assertEqual(fake.calls, ['preflight'])
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_no_change_returns_before_release_mutation(self):
        fake = self.fake()
        fake.change_detection_required = True
        fake.release_policy = lambda _old: change_detection.policy(change_detection.NO_CHANGE)
        backup = unittest.mock.Mock()
        result = deploy.workflow(fake, backup)
        backup.assert_not_called()
        self.assertEqual(result, self.a)
        self.assertEqual(fake.calls, ['preflight'])
        self.assertEqual((self.base / 'current').resolve(), self.a)
        self.assertFalse((self.b.parent / 'production-gate.json').exists())
        self.assertFalse((self.b.parent / 'successful.json').exists())

    def test_web_failure_rolls_back(self):
        fake = self.fake('web')
        with self.assertRaises(RuntimeError): deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual((self.base / 'current').resolve(), self.a)
        self.assertEqual(fake.calls.count('migrate'), 1)
        self.assertEqual(fake.calls[-5:], ['configure', 'api', 'worker', 'web', 'public'])

    def test_worker_failure_restores_all_components(self):
        for first in [False, True]:
            with self.subTest(bootstrap=first):
                if first:
                    self.setUp()
                fake = self.fake('worker', first=first)
                self.assertEqual(fake.versions, {kind: self.a for kind in deploy.SERVICES})
                with self.assertRaises(RuntimeError):
                    deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
                self.assertEqual(fake.history, [('api', self.b), ('worker', self.b),
                                              ('api', self.a), ('worker', self.a), ('web', self.a)])
                self.assertEqual(fake.versions, {kind: self.a for kind in deploy.SERVICES})
                self.assertFalse((self.b.parent / 'successful.json').exists())

    def test_failed_attempt_outcome_records_pre_and_post_cutover_state(self):
        pre = self.fake('build')
        pre.outcome = {'rollback': 'NOT_ATTEMPTED', 'cutover': False}
        with self.assertRaises(RuntimeError):
            deploy.workflow(pre, lambda: Path('/tmp/fake.dump'))
        self.assertEqual(pre.outcome, {
            'rollback': 'NOT_ATTEMPTED', 'recovery': 'NOT_REQUIRED', 'cutover': False})

        self.setUp()
        post = self.fake('worker')
        post.outcome = {'rollback': 'NOT_ATTEMPTED', 'cutover': False}
        with self.assertRaises(RuntimeError):
            deploy.workflow(post, lambda: Path('/tmp/fake.dump'))
        self.assertEqual(post.outcome, {
            'rollback': 'SUCCEEDED', 'recovery': 'ROLLED_BACK', 'cutover': True,
            'current_release': str(self.a)})
        self.assertFalse((self.b.parent / 'successful.json').exists())

    def test_rollback_attempts_remaining_components_after_api_failure(self):
        fake = self.fake('worker')
        restart = fake.restart
        def fail_old_api(kind):
            restart(kind)
            if kind == 'api' and (self.base / 'current').resolve() == self.a:
                raise RuntimeError('old API health failure')
        fake.restart = fail_old_api
        with self.assertRaisesRegex(RuntimeError, 'Rollback component'):
            deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual(fake.history[-3:], [('api', self.a), ('worker', self.a), ('web', self.a)])

    def test_build_failure_keeps_runtime(self):
        fake = self.fake('build')
        with self.assertRaises(RuntimeError): deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertNotIn('migrate', fake.calls)
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_migration_failure_does_not_switch(self):
        fake = self.fake('migrate')
        with self.assertRaises(RuntimeError): deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertNotIn('activate', fake.calls)
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_first_bootstrap_failure_has_baseline(self):
        fake = self.fake('api', first=True)
        with self.assertRaises(RuntimeError): deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual((self.base / 'current').resolve(), self.a)
        self.assertEqual((self.base / 'baseline').resolve(), self.a)

    def test_public_failure_rolls_back(self):
        fake = self.fake('public')
        with self.assertRaises(RuntimeError): deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_backup_failure_prevents_prepare(self):
        fake = self.fake()
        def failed_backup(): raise RuntimeError('backup failed')
        with self.assertRaises(RuntimeError): deploy.workflow(fake, failed_backup)
        self.assertEqual(fake.calls, ['preflight'])

    def test_resource_guard_retained(self):
        import resources
        self.assertEqual(resources.MIN_AVAILABLE_MIB, 2816)
        with patch.object(resources.Path, 'read_text', return_value='MemAvailable: 2097152 kB\n'):
            with self.assertRaises(RuntimeError): resources.check()

    def test_bootstrap_requires_approval(self):
        (self.base / 'current').unlink()
        (self.a.parent / 'baseline.json').write_text('{"runtime_verified":true}')
        (self.b.parent / 'production-gate.json').write_text('{}')
        with self.assertRaises(ValueError): module.bootstrap(self.base, str(self.b), str(self.a), True)
        self.assertFalse((self.base / 'current').exists())

    def test_corrupt_failed_release_does_not_block_rollback(self):
        module.switch(self.base, str(self.b), execute=True)
        (self.b / module.REQUIRED[0]).write_text('corrupt')
        module.switch(self.base, str(self.a), rollback=True, execute=True)
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_baseline_copies_old_artifacts_not_builds(self):
        (self.a / '.env.local').write_text('fake secret')
        source = self.a / 'apps/worker/src/main.ts'
        source.parent.mkdir()
        source.write_text('NEW SOURCE, NOT THE RUNNING ARTIFACT')
        dest = self.base / 'releases' / 'copy' / 'app'
        with patch.object(baseline.os, 'chown'):
            baseline.capture(self.a, dest)
        self.assertFalse((dest / '.env.local').exists())
        self.assertEqual((dest / module.REQUIRED[0]).read_bytes(), (self.a / module.REQUIRED[0]).read_bytes())
        self.assertEqual((dest / 'apps/worker/dist/main.js').read_text(), 'fixture')

    def test_missing_or_corrupt_worker_rejected(self):
        worker = self.b / 'apps/worker/dist/main.js'
        worker.write_text('corrupt')
        with self.assertRaises(ValueError): module.validate(self.b)
        worker.unlink()
        with self.assertRaises(ValueError): module.validate(self.b, False)


class WorkerHealthTests(unittest.TestCase):
    def setUp(self):
        self.now = 0
        clock = patch.object(deploy.time, 'monotonic', side_effect=lambda: self.now)
        sleep = patch.object(deploy.time, 'sleep', side_effect=self.advance)
        clock.start()
        sleep.start()
        self.addCleanup(clock.stop)
        self.addCleanup(sleep.stop)

    def advance(self, seconds):
        self.now += seconds

    def test_stable_worker_and_journal(self):
        sample = (10, '0', 'a' * 32, '12')
        with patch.object(deploy, 'worker_sample', return_value=sample), \
                patch.object(deploy, 'run', return_value='{"level":30,"msg":"worker_ready"}') as run:
            deploy.worker_health(Path('/tmp/fake-release'))
        self.assertIn('_SYSTEMD_INVOCATION_ID=' + 'a' * 32, run.call_args.args[0])

    def test_restart_and_missing_readiness_fail(self):
        sample = (10, '0', 'a' * 32, '12')
        with patch.object(deploy, 'worker_sample', side_effect=[sample, (11, '1', 'b' * 32, '13')]), \
                patch.object(deploy, 'run', return_value='{"level":30,"msg":"worker_ready"}'):
            with self.assertRaisesRegex(RuntimeError, 'restarted'):
                deploy.worker_health(Path('/tmp/fake-release'))
        for logs in ['', '{"level":50,"msg":"redis_error"}', 'Worker failed to start']:
            with patch.object(deploy, 'worker_sample', return_value=sample), \
                    patch.object(deploy, 'run', return_value=logs):
                with self.assertRaises(RuntimeError): deploy.worker_health(Path('/tmp/fake-release'))

    def test_startup_retries_bounded(self):
        with patch.object(deploy, 'worker_sample', side_effect=deploy.HealthPending('starting')) as sample:
            with self.assertRaises(RuntimeError): deploy.worker_health(Path('/tmp/fake-release'))
        self.assertEqual(sample.call_count, deploy.WORKER_STARTUP_TIMEOUT)
        self.assertEqual(self.now, deploy.WORKER_STARTUP_TIMEOUT)

    def test_worker_wrong_release_rejected(self):
        state = 'ActiveState=active\nSubState=running\nMainPID=10\nNRestarts=0\nInvocationID=' + 'a' * 32 + '\nControlGroup=/system.slice/sosyospark-worker.service'
        with patch.object(deploy, 'run', return_value=state), \
                patch.object(deploy.Path, 'read_text', return_value='10 12'), \
                patch.object(deploy.Path, 'read_bytes', return_value=b'node\0dist/main.js\0'), \
                patch.object(deploy.os, 'readlink', return_value='/usr/bin/node'), \
                patch.object(deploy.Path, 'resolve', side_effect=[Path('/tmp/old/apps/worker'), Path('/tmp/new')]):
            with self.assertRaisesRegex(RuntimeError, 'wrong release'):
                deploy.worker_sample(Path('/tmp/new'))


if __name__ == '__main__':
    unittest.main()
