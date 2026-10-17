"""Runtime generation regressions; temporary releases and mocked services only."""
import io
import json
import unittest
from unittest.mock import Mock, call, patch

import bootstrap
import change_detection
import deploy
import detached
import outcome
import snapshot
from test_deploy import DeployTests
from test_release import ReleaseTests, module


class RecoveryTests(unittest.TestCase):
    fixture = ReleaseTests.fixture

    def setUp(self):
        ReleaseTests.setUp(self)
        # a=current web, b=previous backend; neither service is touched by tests.
        (self.base / 'previous').symlink_to(self.b)
        (self.base / 'shared').mkdir()
        (self.base / 'shared/production.env').write_text('fixture')
        self.before = {'apps/web/src/page.tsx': {'sha256': 'a' * 64, 'mode': '100644'}}
        self.after = {'apps/web/src/page.tsx': {'sha256': 'b' * 64, 'mode': '100644'}}
        self.proof(self.a.parent / 'cutover.json', self.after, release=str(self.a))
        self.proof(self.b.parent / 'successful.json', self.before)
        self.origins = {'api': self.b, 'worker': self.b, 'web': self.a}

    def proof(self, path, manifest, **extra):
        path.write_text(json.dumps(dict(source_manifest=manifest,
            source_fingerprint=bootstrap.fingerprint(manifest), **extra)))

    def sample(self, kind, app):
        if app != self.origins[kind]:
            raise deploy.validation_error(ValueError('fixture mismatch'), 'release_identity_mismatch')
        return (kind, str(app), 123)

    def show(self, args, **kwargs):
        kind = next(k for k, service in deploy.SERVICES.items() if service == args[2])
        return (f'WorkingDirectory={self.base}/current\nExecStart={self.base}/current/'
                f'infrastructure/scripts/run-release-env.sh @sosyospark/{kind} start\n'
                'FragmentPath=\nDropInPaths=\n')

    def capture(self):
        with patch.object(deploy, 'run', side_effect=self.show), \
                patch.object(deploy, 'worker_sample', side_effect=lambda app: self.sample('worker', app)), \
                patch.object(detached, 'runtime_sample', side_effect=self.sample):
            return snapshot.capture(self.base, self.a)

    def test_proven_web_only_mixed_runtime_records_exact_origins(self):
        captured = self.capture()
        self.assertEqual(snapshot.runtime_targets(captured, self.a), self.origins)
        self.assertEqual(captured, self.capture())
        self.assertEqual((self.base / 'current').resolve(), self.a)
        self.assertEqual((self.base / 'previous').resolve(), self.b)
        self.assertFalse((self.a.parent / 'successful.json').exists())

    def test_uniform_runtime_needs_no_recovery_provenance(self):
        self.origins = {kind: self.a for kind in deploy.SERVICES}
        (self.a.parent / 'cutover.json').unlink()
        (self.b.parent / 'successful.json').unlink()
        with patch.object(snapshot, 'recovery_origin') as bridge:
            self.assertEqual(snapshot.runtime_targets(self.capture(), self.a), self.origins)
        bridge.assert_not_called()

    def test_missing_tampered_or_wrong_target_provenance_rejected(self):
        for case in ('missing_current', 'missing_previous', 'bad_fingerprint', 'wrong_target', 'symlink'):
            with self.subTest(case=case):
                self.setUp()
                path = self.a.parent / 'cutover.json'
                if case == 'missing_previous':
                    (self.b.parent / 'successful.json').unlink()
                elif case == 'bad_fingerprint':
                    data = json.loads(path.read_text())
                    data['source_fingerprint'] = '0' * 64
                    path.write_text(json.dumps(data))
                elif case == 'wrong_target':
                    self.proof(path, self.after, release=str(self.b))
                else:
                    path.unlink()
                    if case == 'symlink':
                        path.symlink_to(self.b.parent / 'successful.json')
                with self.assertRaises(ValueError):
                    self.capture()

    def test_non_web_source_delta_rejected(self):
        for source in ('apps/api/src/main.ts', 'packages/contracts/src/index.ts',
                       'packages/database/src/index.ts', 'pnpm-lock.yaml', 'unknown.file'):
            with self.subTest(source=source):
                after = dict(self.after, **{source: {'sha256': 'c' * 64, 'mode': '100644'}})
                self.proof(self.a.parent / 'cutover.json', after, release=str(self.a))
                with self.assertRaises(ValueError):
                    self.capture()

    def test_no_change_not_accepted_as_web_only_recovery(self):
        self.proof(self.a.parent / 'cutover.json', self.before, release=str(self.a))
        with self.assertRaises(ValueError):
            self.capture()

    def test_backend_artifacts_must_match_even_if_each_release_is_valid(self):
        for artifact in ('apps/api/dist/main.js', 'apps/worker/dist/main.js',
                         'packages/config/dist/index.js', 'packages/contracts/dist/index.js',
                         'packages/database/dist/index.js'):
            with self.subTest(artifact=artifact):
                self.setUp()
                path = self.b / artifact
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('different compiled backend')
                (self.b.parent / 'validated.json').write_text(json.dumps(module.validate(self.b, False)))
                with self.assertRaisesRegex(ValueError, 'backend artifacts differ'):
                    self.capture()

    def test_modified_previous_seal_or_files_rejected(self):
        (self.b / 'apps/api/dist/main.js').write_text('tampered')
        with self.assertRaises(ValueError):
            self.capture()

    def test_unknown_release_stale_web_and_same_previous_rejected(self):
        for case in ('foreign_backend', 'stale_web', 'same_previous'):
            with self.subTest(case=case):
                self.setUp()
                if case == 'foreign_backend':
                    self.origins['api'] = self.base / 'releases/unknown/app'
                elif case == 'stale_web':
                    self.origins['web'] = self.b
                else:
                    (self.base / 'previous').unlink()
                    (self.base / 'previous').symlink_to(self.a)
                with self.assertRaises(ValueError):
                    self.capture()

    def test_inactive_or_unclassified_service_failure_never_uses_bridge(self):
        for error in (RuntimeError('unavailable'), deploy.ActivationFailure('inactive')):
            with patch.object(detached, 'runtime_sample', side_effect=error), \
                    patch.object(snapshot, 'recovery_origin') as bridge, \
                    self.assertRaises(type(error)):
                snapshot.capture(self.base, self.a)
            bridge.assert_not_called()

    def test_recovery_provenance_changes_invalidate_snapshot(self):
        for path in (self.a.parent / 'cutover.json', self.b.parent / 'successful.json',
                     self.b.parent / 'validated.json'):
            before = self.capture()
            path.write_text(path.read_text() + ' ')
            self.assertNotEqual(self.capture(), before)

    def test_rollback_evidence_samples_verified_per_service_origin(self):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        ops.runtime_targets = snapshot.runtime_targets(self.capture(), self.a)
        with patch.object(deploy, 'worker_sample', side_effect=lambda app: self.sample('worker', app)), \
                patch.object(detached, 'runtime_sample', side_effect=self.sample), \
                patch.object(detached, 'runtime_environment', return_value={'fixture': 'only'}) as env:
            ops.capture_rollback_evidence(self.a)
        self.assertEqual(ops.rollback_evidence[0], self.a)
        self.assertEqual(ops.rollback_evidence[3],
                         {kind: self.sample(kind, app) for kind, app in self.origins.items()})
        env.assert_called_once_with(self.a, ops.rollback_evidence[3])

    def test_cutover_rechecks_proven_runtime_origins_and_snapshot(self):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        ops.old_current = self.a
        ops.runtime_targets = snapshot.runtime_targets(self.capture(), self.a)
        ops.rollback_evidence = (self.a, None, None,
                                {kind: self.sample(kind, app) for kind, app in self.origins.items()})
        with patch.object(detached, 'BASE', self.base), \
                patch.object(detached, 'validate_overrides'), \
                patch.object(deploy, 'env_check'), \
                patch.object(ops, 'rollback_validate') as rollback, \
                patch.object(ops, 'assert_snapshot') as unchanged, \
                patch.object(detached, 'strict_health') as health, \
                patch.object(deploy, 'worker_sample', side_effect=lambda app: self.sample('worker', app)), \
                patch.object(detached, 'runtime_sample', side_effect=self.sample), \
                patch.object(deploy, 'switch') as switch:
            ops.activate(self.b, self.a)
        rollback.assert_called_once_with(self.a)
        unchanged.assert_called_once_with()
        self.assertEqual(health.call_args_list,
                         [call(kind, self.origins[kind]) for kind in deploy.SERVICES])
        switch.assert_called_once_with(self.base, str(self.b), False, True)

    def test_changed_recovery_snapshot_stops_before_atomic_switch(self):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        ops.old_current = self.a
        ops.deployment_snapshot = self.capture()
        (self.b.parent / 'successful.json').write_text(
            (self.b.parent / 'successful.json').read_text() + ' ')
        with patch.object(detached, 'BASE', self.base), \
                patch.object(snapshot, 'capture', return_value=self.capture()), \
                patch.object(deploy, 'switch') as switch, \
                self.assertRaisesRegex(ValueError, 'CONCURRENT_STATE_CHANGE'):
            ops.assert_snapshot()
        switch.assert_not_called()


class WorkflowTests(DeployTests):
    def web_only(self, failure=None):
        fake = self.fake(failure)
        fake.change_detection_required = True
        fake.release_policy = lambda old: change_detection.policy(change_detection.WEB_ONLY)
        return fake

    def test_web_only_converges_all_services_before_final_runtime_success(self):
        fake = self.web_only()
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        def final_runtime(app):
            services = {kind: {'state': 'active', 'releases': [str(release)],
                              'observation': 'OBSERVED'} for kind, release in fake.versions.items()}
            with patch.object(outcome, 'observe', return_value={
                    'stable_current': True, 'current': str(app), 'services': services}):
                ops.final_runtime(app)
        fake.final_runtime = final_runtime
        backup = Mock(side_effect=AssertionError('WEB_ONLY must not back up database'))
        deploy.workflow(fake, backup)
        backup.assert_not_called()
        self.assertNotIn('migrate', fake.calls)
        self.assertNotIn('configure', fake.calls)
        self.assertEqual(fake.versions, {kind: self.b for kind in deploy.SERVICES})
        self.assertTrue((self.b.parent / 'successful.json').exists())

    def test_web_only_restart_failure_still_rolls_all_services_back(self):
        for failure in deploy.SERVICES:
            with self.subTest(failure=failure):
                self.setUp()
                fake = self.web_only(failure)
                with self.assertRaises(RuntimeError):
                    deploy.workflow(fake, Mock(side_effect=AssertionError('unexpected backup')))
                self.assertEqual((self.base / 'current').resolve(), self.a)
                self.assertEqual(fake.versions, {kind: self.a for kind in deploy.SERVICES})
                self.assertFalse((self.b.parent / 'successful.json').exists())

    def test_final_runtime_still_rejects_each_mixed_service(self):
        for stale in deploy.SERVICES:
            with self.subTest(stale=stale):
                ops = detached.FirstProduction(detached.Events(io.StringIO()))
                services = {kind: {'state': 'active', 'observation': 'OBSERVED',
                                  'releases': [str(self.a if kind == stale else self.b)]}
                            for kind in deploy.SERVICES}
                with patch.object(outcome, 'observe', return_value={
                        'stable_current': True, 'current': str(self.b), 'services': services}), \
                        self.assertRaises(RuntimeError):
                    ops.final_runtime(self.b)
