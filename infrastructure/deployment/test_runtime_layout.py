"""WEB_ONLY runtime regression: temporary releases and mocked services only."""
import copy
from contextlib import ExitStack
import io
import json
from unittest.mock import Mock, patch

import bootstrap
import change_detection
import deploy
import detached
import outcome
import snapshot
from test_release import ReleaseTests


class RuntimeLayoutTests(ReleaseTests):
    def manifest(self, web='a', api='a'):
        return {name: {'sha256': value * 64, 'mode': '100644'} for name, value in (
            ('apps/web/src/page.tsx', web), ('apps/api/src/main.ts', api))}

    def provenance(self, app, manifest, name='successful.json'):
        (app.parent / name).write_text(json.dumps({
            'release': str(app), 'source_manifest': manifest,
            'source_fingerprint': bootstrap.fingerprint(manifest)}))

    def observation(self, current, versions):
        return dict(current=str(current), stable_current=True, services={
            kind: dict(state='active', observation='OBSERVED', releases=[str(app)])
            for kind, app in versions.items()})

    def mixed(self):
        self.provenance(self.a, self.manifest())
        # Production incident: cutover succeeded but successful.json was never written.
        self.provenance(self.b, self.manifest(web='b'), 'cutover.json')
        return {'api': self.a, 'worker': self.a, 'web': self.b}

    def test_coherent_legacy_layout_does_not_require_source_provenance(self):
        versions = {kind: self.a for kind in deploy.SERVICES}
        with patch.object(outcome, 'observe', return_value=self.observation(self.a, versions)):
            self.assertEqual(snapshot.runtime_layout(self.base, self.a), versions)

    def test_mixed_layout_accepts_only_proven_web_delta(self):
        versions = self.mixed()
        with patch.object(outcome, 'observe', return_value=self.observation(self.b, versions)):
            self.assertEqual(snapshot.runtime_layout(self.base, self.b), versions)
            self.provenance(self.b, self.manifest(), 'cutover.json')
            self.assertEqual(snapshot.runtime_layout(self.base, self.b), versions)
            self.provenance(self.b, self.manifest(api='c'), 'cutover.json')
            with self.assertRaisesRegex(ValueError, 'non-web'):
                snapshot.runtime_layout(self.base, self.b)

    def test_missing_tampered_or_symlinked_provenance_blocks_mixed_layout(self):
        versions = self.mixed()
        proof = self.a.parent / 'successful.json'
        valid = proof.read_text()
        with patch.object(outcome, 'observe', return_value=self.observation(self.b, versions)):
            for mutation in ('missing', 'fingerprint', 'symlink', 'cutover_target'):
                with self.subTest(mutation=mutation):
                    proof.unlink(missing_ok=True)
                    if mutation == 'fingerprint':
                        data = json.loads(valid)
                        data['source_fingerprint'] = '0' * 64
                        proof.write_text(json.dumps(data))
                    elif mutation == 'symlink':
                        proof.symlink_to(self.b.parent / 'cutover.json')
                    elif mutation == 'cutover_target':
                        self.provenance(self.a, self.manifest(), 'cutover.json')
                        path = self.a.parent / 'cutover.json'
                        data = json.loads(path.read_text())
                        data['release'] = str(self.b)
                        path.write_text(json.dumps(data))
                    with self.assertRaises(ValueError):
                        snapshot.runtime_layout(self.base, self.b)
                    proof.unlink(missing_ok=True)
                    (self.a.parent / 'cutover.json').unlink(missing_ok=True)
                    proof.write_text(valid)

    def test_unhealthy_ambiguous_wrong_web_and_outside_runtime_rejected(self):
        versions = self.mixed()
        valid = self.observation(self.b, versions)
        cases = []
        for field, value in (('state', 'inactive'), ('observation', 'UNAVAILABLE'),
                             ('releases', []), ('releases', [str(self.a), str(self.b)]),
                             ('releases', ['/tmp/not-a-release/app'])):
            item = copy.deepcopy(valid)
            item['services']['api'][field] = value
            cases.append(item)
        for field, value in (('stable_current', False), ('current', str(self.a))):
            cases.append(dict(valid, **{field: value}))
        item = copy.deepcopy(valid)
        item['services']['web']['releases'] = [str(self.a)]
        cases.append(item)
        item = copy.deepcopy(valid)
        del item['services']['worker']
        cases.append(item)
        for observed in cases:
            with self.subTest(observed=observed), \
                    patch.object(outcome, 'observe', return_value=observed), \
                    self.assertRaises(ValueError):
                snapshot.runtime_layout(self.base, self.b)

    def test_mixed_layout_rejects_changed_retained_artifacts(self):
        versions = self.mixed()
        (self.a / 'apps/api/dist/main.js').write_text('tampered')
        with patch.object(outcome, 'observe', return_value=self.observation(self.b, versions)), \
                self.assertRaises(ValueError):
            snapshot.runtime_layout(self.base, self.b)

    def test_real_mixed_preflight_snapshot_and_activation(self):
        versions = self.mixed()
        (self.base / 'current').unlink()
        (self.base / 'current').symlink_to(self.b)
        (self.base / 'previous').symlink_to(self.a)
        (self.base / 'shared').mkdir()
        (self.base / 'shared/production.env').write_text('fixture')
        unit = self.base / 'unit.conf'
        unit.write_text('fixture')
        third = self.fixture('third')
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        ops.base = self.base
        samples = {kind: ('pid', 'restarts', 'invocation', kind) for kind in deploy.SERVICES}
        def show(args, **kwargs):
            if args[:2] != ['systemctl', 'show']:
                raise AssertionError('External command forbidden')
            kind = next(k for k, service in deploy.SERVICES.items() if service == args[2])
            return (f'WorkingDirectory={self.base}/current\nExecStart={self.base}/current/'
                    f'infrastructure/scripts/run-release-env.sh @sosyospark/{kind} start\n'
                    f'FragmentPath={unit}\nDropInPaths=\n')
        with ExitStack() as stack:
            for name in ('resource_gate', 'strict_health', 'validate_overrides',
                         'release_prerequisites', 'approval_check', 'migration_current',
                         'host_prerequisites'):
                stack.enter_context(patch.object(detached, name))
            stack.enter_context(patch.object(detached, 'BASE', self.base))
            stack.enter_context(patch.object(deploy, 'env_check'))
            stack.enter_context(patch.object(deploy.Production, 'public'))
            stack.enter_context(patch.object(detached, 'smoke_environment', return_value={}))
            stack.enter_context(patch.object(detached.smoke, 'production_check'))
            stack.enter_context(patch.object(detached.smoke, 'browser_readiness_check'))
            stack.enter_context(patch.object(detached, 'runtime_environment', return_value={'fixture': 'value'}))
            stack.enter_context(patch.object(detached, 'runtime_sample', side_effect=lambda k, p: samples[k]))
            stack.enter_context(patch.object(deploy, 'worker_sample', side_effect=lambda p: samples['worker']))
            stack.enter_context(patch.object(deploy, 'run', side_effect=show))
            stack.enter_context(patch.object(outcome, 'observe', return_value=self.observation(self.b, versions)))
            self.assertEqual(ops.immutable_preflight(), self.b)
            self.assertEqual(ops.runtime_releases, versions)
            ops.assert_snapshot()
            samples['api'] = ('changed',)
            with self.assertRaisesRegex(ValueError, 'CONCURRENT_STATE_CHANGE'):
                ops.assert_snapshot()
            samples['api'] = ('pid', 'restarts', 'invocation', 'api')
            seal = self.a.parent / 'validated.json'
            data = seal.read_bytes()
            seal.write_bytes(data + b' ')
            with self.assertRaisesRegex(ValueError, 'CONCURRENT_STATE_CHANGE'):
                ops.assert_snapshot()
            seal.write_bytes(data)
            # Re-capture after this synthetic seal restoration (inode metadata changed).
            ops.deployment_snapshot = snapshot.capture(self.base, self.b, versions)
            ops.activate(third, self.b)
            self.assertEqual((self.base / 'current').resolve(), third)

    def final_ops(self):
        versions = self.mixed()
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        ops.selected_services = ('web',)
        ops.runtime_releases = {kind: self.a for kind in deploy.SERVICES}
        ops.rollback_evidence = (self.a, None, None, {
            kind: ('pid', 'restarts', 'invocation', kind) for kind in deploy.SERVICES})
        return ops, versions

    def test_final_web_only_accepts_retained_backends_without_restarting(self):
        ops, versions = self.final_ops()
        with patch.object(outcome, 'observe', return_value=self.observation(self.b, versions)), \
                patch.object(detached, 'BASE', self.base), \
                patch.object(detached, 'strict_health') as health, \
                patch.object(detached, 'runtime_sample', return_value=ops.rollback_evidence[3]['api']), \
                patch.object(deploy, 'worker_sample', return_value=ops.rollback_evidence[3]['worker']), \
                patch.object(deploy, 'run', side_effect=AssertionError('External command forbidden')):
            ops.final_runtime(self.b)
        self.assertEqual({call.args for call in health.call_args_list},
                         {('api', self.a), ('worker', self.a)})
        self.assertIsNone(ops.outcome['failure_phase'])

    def test_final_retained_restart_same_release_or_missing_evidence_is_rejected(self):
        for reason in ('api_restart', 'worker_restart', 'missing_evidence', 'missing_layout'):
            ops, versions = self.final_ops()
            if reason == 'missing_evidence':
                del ops.rollback_evidence
            if reason == 'missing_layout':
                del ops.runtime_releases
            with self.subTest(reason=reason), \
                    patch.object(outcome, 'observe', return_value=self.observation(self.b, versions)), \
                    patch.object(detached, 'BASE', self.base), patch.object(detached, 'strict_health'), \
                    patch.object(detached, 'runtime_sample', return_value=(
                        ('changed',) if reason == 'api_restart' else ('pid', 'restarts', 'invocation', 'api'))), \
                    patch.object(deploy, 'worker_sample', return_value=(
                        ('changed',) if reason == 'worker_restart' else ('pid', 'restarts', 'invocation', 'worker'))), \
                    self.assertRaises(RuntimeError):
                ops.final_runtime(self.b)
            self.assertEqual(ops.outcome['failure_phase'], 'final_runtime')

    def test_final_detects_change_during_verification(self):
        ops, versions = self.final_ops()
        first = self.observation(self.b, versions)
        changed = copy.deepcopy(first)
        changed['services']['web']['state'] = 'failed'
        with patch.object(outcome, 'observe', side_effect=[first, changed]), \
                patch.object(detached, 'BASE', self.base), patch.object(detached, 'strict_health'), \
                patch.object(detached, 'runtime_sample', return_value=ops.rollback_evidence[3]['api']), \
                patch.object(deploy, 'worker_sample', return_value=ops.rollback_evidence[3]['worker']), \
                self.assertRaises(RuntimeError):
            ops.final_runtime(self.b)

    def test_final_full_policy_still_requires_all_services_on_new_release(self):
        for release_path in (change_detection.DB_CHANGE, change_detection.DEPENDENCY_CHANGE,
                             change_detection.INFRA_OR_CONTROL_PLANE,
                             change_detection.APPLICATION_CHANGE, change_detection.LEGACY_BASELINE):
            ops, versions = self.final_ops()
            ops.selected_services = change_detection.policy(release_path)['services']
            with self.subTest(release_path=release_path), \
                    patch.object(outcome, 'observe', return_value=self.observation(self.b, versions)), \
                    patch.object(detached, 'BASE', self.base), self.assertRaises(RuntimeError):
                ops.final_runtime(self.b)
            with patch.object(outcome, 'observe', return_value=self.observation(
                    self.b, {kind: self.b for kind in deploy.SERVICES})), \
                    patch.object(detached, 'BASE', self.base):
                ops.final_runtime(self.b)

    def test_two_successive_web_only_workflows_publish_success_without_backend_restart(self):
        versions = {kind: self.a for kind in deploy.SERVICES}
        self.provenance(self.a, self.manifest())
        third = self.fixture('third')
        for old, app, manifest in ((self.a, self.b, self.manifest(web='b')),
                                   (self.b, third, self.manifest(web='c'))):
            (app.parent / 'production-gate.json').unlink()
            ops = detached.FirstProduction(detached.Events(io.StringIO()))
            ops.base = self.base
            ops.change_detection_required = True
            samples = {kind: ('pid', 'restarts', 'invocation', kind) for kind in deploy.SERVICES}
            def preflight():
                ops.runtime_releases = snapshot.runtime_layout(self.base, old)
                ops.rollback_evidence = (old, None, None, samples)
                return old
            ops.preflight = preflight
            ops.prepare = Mock(return_value=app)
            ops.build = Mock()
            ops.migrate = Mock(side_effect=AssertionError('Migration forbidden'))
            ops.configure = Mock(side_effect=AssertionError('Configure forbidden'))
            ops.activate = lambda candidate, previous: deploy.switch(self.base, str(candidate), execute=True)
            restarted = []
            def restart(kind):
                restarted.append(kind)
                versions[kind] = app
            ops.restart = restart
            ops.public = Mock()
            ops.admin_smoke = Mock()
            backup = Mock(side_effect=AssertionError('Backup forbidden'))
            with patch.object(detached, 'BASE', self.base), \
                    patch.object(detached, 'release_manifest', manifest), \
                    patch.object(detached, 'release_source_fingerprint', bootstrap.fingerprint(manifest)), \
                    patch.object(outcome, 'observe', side_effect=lambda *_: self.observation(
                        (self.base / 'current').resolve(), versions)), \
                    patch.object(detached, 'strict_health'), \
                    patch.object(detached, 'runtime_sample', return_value=samples['api']), \
                    patch.object(deploy, 'worker_sample', return_value=samples['worker']), \
                    patch.object(deploy, 'run', side_effect=AssertionError('External command forbidden')):
                deploy.workflow(ops, backup)
            self.assertEqual(restarted, ['web'])
            self.assertEqual(versions, {'api': self.a, 'worker': self.a, 'web': app})
            self.assertTrue((app.parent / 'successful.json').exists())
            self.assertEqual(ops.outcome['release_path'], change_detection.WEB_ONLY)
            backup.assert_not_called()
            ops.migrate.assert_not_called()
            ops.configure.assert_not_called()
