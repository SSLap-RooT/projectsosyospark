"""Isolated state-machine/race regressions. No live commands or database writes."""
import io
import itertools
from unittest.mock import Mock, patch
import unittest

import deploy
import detached
import smoke
from rollback_state import DeploymentState
import test_deploy


class StateTests(unittest.TestCase):
    def test_exact_allowlist_for_every_state(self):
        for cutover, complete, concurrent, reason in itertools.product(
                (False, True), (False, True), (False, True),
                (None, 'RELEASE_ACTIVATION_FAILURE', 'APPLICATION_REGRESSION', 'RuntimeError')):
            state = DeploymentState(cutover, complete, reason, concurrent)
            allowed = cutover and not concurrent and (
                (not complete and reason == 'RELEASE_ACTIVATION_FAILURE') or
                (complete and reason == 'APPLICATION_REGRESSION'))
            self.assertEqual(state.decision(), reason if allowed else None)

    def test_snapshot_each_dimension_aborts(self):
        for index in range(6):
            ops = detached.FirstProduction(detached.Events(io.StringIO()))
            ops.old_current = '/tmp/old'
            ops.runtime_releases = {name: ops.old_current for name in deploy.SERVICES}
            ops.deployment_snapshot = tuple(range(6))
            ops.deployment_state = DeploymentState()
            changed = list(range(6))
            changed[index] = 'changed'
            with patch.object(detached.snapshot, 'capture', return_value=tuple(changed)):
                with self.assertRaisesRegex(ValueError, 'HARD STOP'):
                    ops.assert_snapshot()
            self.assertTrue(ops.deployment_state.concurrent_change)

    def test_unchanged_snapshot(self):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        ops.old_current = '/tmp/old'
        ops.runtime_releases = {name: ops.old_current for name in deploy.SERVICES}
        ops.deployment_snapshot = ('same',)
        with patch.object(detached.snapshot, 'capture', return_value=('same',)):
            ops.assert_snapshot()


class WorkflowTests(test_deploy.DeployTests):
    def test_post_health_non_regression_never_rolls_back(self):
        for failure in [RuntimeError('harness'), OSError('log'),
                        smoke.SmokeFailure('CREDENTIAL_FAILURE'),
                        smoke.SmokeFailure('SMOKE_INFRASTRUCTURE')]:
            self.setUp()
            fake = self.fake()
            fake.admin_smoke = Mock(side_effect=failure)
            with self.assertRaises(type(failure)), patch.object(deploy, 'switch') as switch:
                deploy.workflow(fake, lambda: self.base / 'backup')
            switch.assert_not_called()
            self.assertEqual(fake.versions, {k: self.b for k in deploy.SERVICES})

    def test_snapshot_race_before_backup(self):
        fake = self.fake()
        fake.assert_snapshot = Mock(side_effect=ValueError('HARD STOP'))
        backup = Mock()
        with self.assertRaises(ValueError):
            deploy.workflow(fake, backup)
        backup.assert_not_called()
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_previous_remains_immutable_old_after_rollback(self):
        fake = self.fake('api')
        with self.assertRaises(RuntimeError):
            deploy.workflow(fake, lambda: self.base / 'backup')
        self.assertEqual((self.base / 'previous').resolve(), self.a)
        self.assertEqual(fake.versions, {k: self.a for k in deploy.SERVICES})
