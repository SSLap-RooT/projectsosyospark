"""Completion sözleşmesi; yalnız disposable dosyalar ve mevcut workflow fixture'ı."""
import json
import unittest
from unittest.mock import Mock, patch

import deploy
import resources
from test_deploy import DeployTests


class CompletionSemanticsTests(unittest.TestCase):
    def setUp(self):
        self.fixture = DeployTests()
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        self.base = self.fixture.base
        self.old = self.fixture.a
        self.new = self.fixture.b

    def test_missing_historical_success_does_not_block_next_deploy(self):
        ops = self.fixture.fake()
        self.assertFalse((self.old.parent / 'successful.json').exists())
        deploy.workflow(ops, lambda: self.base / 'backup')
        marker = json.loads((self.new.parent / 'successful.json').read_text())
        self.assertEqual(marker['previous'], str(self.old))
        self.assertEqual((self.base / 'current').resolve(), self.new)
        self.assertEqual((self.base / 'previous').resolve(), self.old)
        self.assertEqual(ops.versions, {kind: self.new for kind in deploy.SERVICES})

    def test_pre_switch_failure_never_creates_success(self):
        ops = self.fixture.fake('migrate')
        with self.assertRaises(RuntimeError):
            deploy.workflow(ops, lambda: self.base / 'backup')
        self.assertFalse((self.new.parent / 'successful.json').exists())
        self.assertEqual((self.base / 'current').resolve(), self.old)
        self.assertFalse((self.base / 'previous').exists())
        self.assertEqual(ops.versions, {kind: self.old for kind in deploy.SERVICES})

    def test_rollback_success_is_deployment_failure(self):
        ops = self.fixture.fake('web')
        ops.event = Mock()
        with self.assertRaises(deploy.ActivationFailure):
            deploy.workflow(ops, lambda: self.base / 'backup')
        self.assertFalse((self.new.parent / 'successful.json').exists())
        self.assertEqual((self.base / 'current').resolve(), self.old)
        self.assertEqual((self.base / 'previous').resolve(), self.old)
        self.assertEqual(ops.versions, {kind: self.old for kind in deploy.SERVICES})
        ops.event.assert_any_call('deployment', 'FAIL')
        ops.event.assert_any_call('rollback', 'PASS')
        self.assertEqual(ops.calls.count('migrate'), 1)

    def test_rollback_failure_never_creates_success(self):
        ops = self.fixture.fake('web')
        ops.event = Mock()
        restart = ops.restart

        def fail_old_api(kind):
            restart(kind)
            if kind == 'api' and (self.base / 'current').resolve() == self.old:
                raise deploy.ActivationFailure('Eski API gerçekten başarısız')

        ops.restart = fail_old_api
        with self.assertRaisesRegex(RuntimeError, 'Rollback component'):
            deploy.workflow(ops, lambda: self.base / 'backup')
        self.assertFalse((self.new.parent / 'successful.json').exists())
        self.assertEqual((self.base / 'current').resolve(), self.old)
        self.assertEqual((self.base / 'previous').resolve(), self.old)
        ops.event.assert_any_call('rollback', 'CRITICAL')

    def test_interrupted_build_preserves_runtime_and_database(self):
        ops = self.fixture.fake()
        ops.build = Mock(side_effect=InterruptedError('Kesilmiş build'))
        with self.assertRaises(InterruptedError):
            deploy.workflow(ops, lambda: self.base / 'backup')
        self.assertNotIn('migrate', ops.calls)
        self.assertEqual((self.base / 'current').resolve(), self.old)
        self.assertFalse((self.base / 'previous').exists())
        self.assertFalse((self.new.parent / 'successful.json').exists())
        self.assertEqual(ops.history, [])

    def test_resource_boundary_and_no_mutation(self):
        for available in (2815, 2816, 4096):
            with self.subTest(available=available):
                def read(path):
                    return (f'MemAvailable: {available * 1024} kB\n'
                            if str(path) == '/proc/meminfo' else 'cpu memory io')

                with patch.object(resources.Path, 'read_text', read), \
                        patch.object(resources.os, 'getloadavg', return_value=(0, 0, 0)), \
                        patch.object(resources.os, 'cpu_count', return_value=1):
                    if available >= 2816:
                        self.assertEqual(resources.check(), available)
                    else:
                        ops = self.fixture.fake()
                        ops.preflight = resources.check
                        backup = Mock()
                        with self.assertRaises(RuntimeError):
                            deploy.workflow(ops, backup)
                        backup.assert_not_called()
                        self.assertEqual(ops.calls, [])
                        self.assertEqual(ops.history, [])
                        self.assertEqual((self.base / 'current').resolve(), self.old)