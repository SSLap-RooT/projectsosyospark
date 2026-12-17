"""Portable host-gate logic tests, NOT evidence that an installed host is ready."""
from contextlib import ExitStack
import io
from pathlib import Path
import subprocess
import unittest
from unittest.mock import Mock, patch

import deploy
import detached
import diagnostics
import host_preflight as host


class HostPreflightTests(unittest.TestCase):
    def test_sandbox_has_no_host_network_credentials_or_writable_store(self):
        args = host.sandbox_command(Path('/fixture'), 998, 998)
        self.assertIn('--unshare-all', args)
        self.assertIn('--clearenv', args)
        self.assertIn('--cap-drop', args)
        writable = [args[i + 1:i + 3] for i, value in enumerate(args) if value == '--bind']
        self.assertEqual(writable, [['/fixture', '/workspace']])
        readonly = [args[i + 1:i + 3] for i, value in enumerate(args) if value == '--ro-bind']
        self.assertIn([str(host.STORE), str(host.STORE)], readonly)
        self.assertFalse(any(value in args for value in ('/run', '/root', '/home', '/opt/sosyospark/current')))
        self.assertEqual(args[-2:], ['/usr/bin/bash', 'infrastructure/deployment/offline-install.sh'])

    def test_each_host_failure_aborts_before_backup_or_prepare(self):
        gates = ['resources_and_build_lock', 'launcher_compatible', 'runner_compatible', 'offline_dependencies']
        for failed in gates:
            with self.subTest(failed=failed), ExitStack() as stack:
                calls = []
                for name in gates:
                    def gate(*args, name=name):
                        calls.append(name)
                        if name == failed:
                            raise diagnostics.Failure('CONFIG_PRECONDITION_FAILED')
                    stack.enter_context(patch.object(host, name, side_effect=gate))
                ops = Mock()
                ops.preflight.side_effect = lambda: host.check(Path('/fixture'), detached.Events(io.StringIO()))
                backup = Mock()
                with self.assertRaises(diagnostics.Failure):
                    deploy.workflow(ops, backup)
                backup.assert_not_called()
                ops.prepare.assert_not_called()
                self.assertEqual(calls, gates[:gates.index(failed) + 1])

    def test_immutable_preflight_invokes_host_gate_before_return(self):
        import ast
        tree = ast.parse(Path(detached.__file__).read_text())
        method = next(n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == 'immutable_preflight')
        calls = [n for n in ast.walk(method) if isinstance(n, ast.Call)]
        self.assertTrue(any(any(isinstance(a, ast.Name) and a.id == 'host_prerequisites' for a in n.args)
                            for n in calls))
        adapter = Path(host.__file__).with_name('controlled.py').read_text()
        self.assertIn('detached.host_prerequisites = lambda event: host_preflight.check(APP, event)', adapter)

    def test_launcher_mismatch_is_fail_closed(self):
        with patch.object(host.bootstrap, 'protected'), patch.object(Path, 'read_bytes', side_effect=[b'old', b'new']):
            with self.assertRaisesRegex(diagnostics.Failure, 'CONTROL_PLANE_INCOMPATIBLE'):
                host.launcher_compatible(Path('/fixture'))

    def test_second_gate_waits_for_temporary_load_only(self):
        log = io.StringIO()
        with patch.object(host.resources, 'check', side_effect=[host.resources.LoadBusy(), 4096]) as check, \
                patch.object(host.resources.time, 'sleep') as sleep, \
                patch.object(host.shutil, 'disk_usage', return_value=Mock(free=16 * 1024**3)), \
                patch.object(host, 'launcher_compatible'), patch.object(host, 'runner_compatible'), \
                patch.object(host, 'offline_dependencies'):
            host.check(Path('/fixture'), detached.Events(log))
        self.assertEqual(check.call_count, 2)
        sleep.assert_called_once_with(15)
        self.assertIn('"status": "RUNNING"', log.getvalue())

    def test_exhausted_load_budget_blocks_before_offline_install(self):
        with patch.object(host.resources, 'check', side_effect=host.resources.LoadBusy()), \
                patch.object(host.resources.time, 'monotonic', side_effect=[0, 181]), \
                patch.object(host, 'offline_dependencies') as install, \
                self.assertRaisesRegex(diagnostics.Failure, 'RESOURCE_NOT_READY'):
            host.check(Path('/fixture'), Mock())
        install.assert_not_called()

    def test_insufficient_memory_never_waits(self):
        with patch.object(host.resources, 'check', side_effect=RuntimeError('memory')), \
                patch.object(host.resources.time, 'sleep') as sleep, \
                self.assertRaisesRegex(diagnostics.Failure, 'RESOURCE_NOT_READY'):
            host.check(Path('/fixture'), Mock())
        sleep.assert_not_called()
