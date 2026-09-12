"""Offline evidence, instrumentation, inventory and authorization regressions."""
import ast
import io
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

import deploy
import detached
import smoke
import snapshot
import test_deploy
from rollback_state import DeploymentState, authorize


class SmokeEvidenceTests(unittest.TestCase):
    def test_bounded_identical_failure_required(self):
        for statuses, expected in [([500, 200], 'SMOKE_INFRASTRUCTURE'),
                                   ([500, 502], 'SMOKE_INFRASTRUCTURE'),
                                   ([500, 500], 'APPLICATION_REGRESSION'),
                                   ([401, 401], 'APPLICATION_REGRESSION'),
                                   ([403, 403], 'APPLICATION_REGRESSION')]:
            responses = []
            for status in statuses:
                response = io.BytesIO(b'{"authenticated":true,"user":{"platformRole":"super_admin"}}')
                response.code = status
                responses.append(response)
            opener = Mock()
            opener.open.side_effect = responses
            with self.subTest(statuses=statuses), self.assertRaisesRegex(smoke.SmokeFailure, expected):
                smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock(), opener, lambda _: 'PASS')
            self.assertEqual(opener.open.call_count, 2)

    def test_unknown_and_invalid_preflight_no_http(self):
        for verdict in ('UNKNOWN', 'CREDENTIAL_FAILURE'):
            opener = Mock()
            with self.assertRaises(smoke.SmokeFailure):
                smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock(), opener, lambda _: verdict)
            opener.open.assert_not_called()

    def test_different_contract_failures_not_deterministic(self):
        responses = []
        for body in ({'authenticated': False}, {'authenticated': True, 'user': None}):
            response = io.BytesIO(json.dumps(body).encode())
            response.code = 200
            responses.append(response)
        opener = Mock()
        opener.open.side_effect = responses
        with self.assertRaisesRegex(smoke.SmokeFailure, 'SMOKE_INFRASTRUCTURE'):
            smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock(), opener, lambda _: 'PASS')

    def test_credential_expiry_on_retry_no_regression(self):
        response = io.BytesIO(b'{}')
        response.code = 500
        opener = Mock()
        opener.open.return_value = response
        verifier = Mock(side_effect=['PASS', 'CREDENTIAL_FAILURE'])
        with self.assertRaisesRegex(smoke.SmokeFailure, 'CREDENTIAL_FAILURE'):
            smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock(), opener, verifier)
        self.assertEqual(opener.open.call_count, 1)

    def test_log_failure_does_not_mask_original_validation(self):
        event = Mock(side_effect=[None, OSError('logging')])
        ops = detached.FirstProduction(event)
        with self.assertRaises(deploy.ActivationFailure):
            ops.phase('validation', Mock(side_effect=deploy.ActivationFailure('evidence')))

    def test_parser_or_command_failure_not_activation_evidence(self):
        for error in (RuntimeError('command'), ValueError('parser'), OSError('transport')):
            with patch.object(deploy, 'run', side_effect=error), self.assertRaises(type(error)) as caught:
                deploy.health('api')
            self.assertNotIsInstance(caught.exception, deploy.ActivationFailure)

    def test_telemetry_cannot_be_regression(self):
        response = io.BytesIO(b'{"authenticated":true,"user":{"platformRole":"super_admin"}}')
        response.code = 200
        opener = Mock()
        opener.open.return_value = response
        with self.assertRaises(OSError):
            smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock(side_effect=OSError()), opener, lambda _: 'PASS')

    def test_all_automatic_rollback_sites_authorized(self):
        found = 0
        for path in Path(__file__).parent.glob('*.py'):
            if path.name.startswith('test_'):
                continue
            tree = ast.parse(path.read_text())
            for node in ast.walk(tree):
                if isinstance(node, ast.Call) and any(k.arg == 'rollback' and
                        isinstance(k.value, ast.Constant) and k.value.value is True for k in node.keywords):
                    found += 1
                    self.assertEqual(path.name, 'deploy.py')
                    lines = path.read_text().splitlines()
                    self.assertEqual(lines[node.lineno - 2].strip(), 'authorize(state)')
        self.assertEqual(found, 1)
        for state in (DeploymentState(), DeploymentState(True, True, 'APPLICATION_REGRESSION', True)):
            with self.assertRaises(RuntimeError):
                authorize(state)


class BoundaryTests(test_deploy.DeployTests):
    def test_real_snapshot_identity_dimensions(self):
        (self.base / 'previous').symlink_to(self.a)
        (self.base / 'shared').mkdir()
        env = self.base / 'shared/production.env'
        env.write_text('fixture')
        unit = self.base / 'unit.conf'
        unit.write_text('fixture')
        def show(args, **kwargs):
            kind = next(k for k, service in deploy.SERVICES.items() if service == args[2])
            return (f'WorkingDirectory={self.base}/current\nExecStart={self.base}/current/'
                    f'infrastructure/scripts/run-release-env.sh @sosyospark/{kind} start\n'
                    f'FragmentPath={unit}\nDropInPaths=\n')
        with patch.object(deploy, 'run', side_effect=show), \
                patch.object(deploy, 'worker_sample', return_value=('worker',)) as worker, \
                patch.object(detached, 'runtime_sample', return_value=('runtime',)) as runtime:
            initial = snapshot.capture(self.base, self.a)
            self.assertEqual(snapshot.capture(self.base, self.a), initial)
            for path in (env, unit, self.a.parent / 'validated.json'):
                data = path.read_bytes()
                path.write_bytes(data + b' ')
                self.assertNotEqual(snapshot.capture(self.base, self.a), initial)
                path.write_bytes(data)
                initial = snapshot.capture(self.base, self.a)
            for sample in (worker, runtime):
                before = sample.return_value
                sample.return_value = ('changed',)
                self.assertNotEqual(snapshot.capture(self.base, self.a), initial)
                sample.return_value = before
            (self.base / 'previous').unlink()
            (self.base / 'previous').symlink_to(self.b)
            self.assertNotEqual(snapshot.capture(self.base, self.a), initial)
            (self.base / 'current').unlink()
            (self.base / 'current').symlink_to(self.b)
            with self.assertRaises(ValueError):
                snapshot.capture(self.base, self.a)

    def test_instrumentation_failure_after_cutover_no_rollback(self):
        for location in ('configure', 'restart', 'public'):
            self.setUp()
            fake = self.fake()
            setattr(fake, location, Mock(side_effect=OSError('telemetry')))
            with patch.object(deploy, 'switch') as switch, self.assertRaises(OSError):
                deploy.workflow(fake, lambda: self.base / 'backup')
            switch.assert_not_called()
            self.assertEqual((self.base / 'current').resolve(), self.b)

    def test_each_pre_cutover_boundary_stops(self):
        for boundary in range(1, 6):
            self.setUp()
            fake = self.fake()
            fake.assert_snapshot = Mock(side_effect=[None] * (boundary - 1) + [ValueError('CONCURRENT_STATE_CHANGE')])
            with patch.object(deploy, 'switch') as switch, self.assertRaises(ValueError):
                deploy.workflow(fake, lambda: self.base / 'backup')
            switch.assert_not_called()
            self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_inventory_add_remove_change_rejected(self):
        for change in ('add', 'remove', 'change'):
            self.setUp()
            p = self.a / 'apps/api/dist/main.js'
            if change == 'add':
                (self.a / 'new.js').write_text('added')
            elif change == 'remove':
                p.unlink()
            else:
                p.write_text('changed')
            with self.assertRaises(ValueError), patch.object(deploy, 'worker_sample') as sample:
                snapshot.capture(self.base, self.a)
            sample.assert_not_called()

    def test_rollback_candidate_invalid_no_pointer_or_restart(self):
        fake = self.fake('api')
        fake.rollback_validate = Mock(side_effect=ValueError('ROLLBACK_CANDIDATE_INVALID'))
        with patch.object(deploy, 'switch') as switch, self.assertRaises(ValueError):
            deploy.workflow(fake, lambda: self.base / 'backup')
        switch.assert_not_called()
        self.assertEqual(fake.history, [('api', self.b)])