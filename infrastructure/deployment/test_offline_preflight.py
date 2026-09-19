"""Offline preflight contracts only; mocked spawn is not host-readiness evidence."""
from contextlib import ExitStack
import os
from pathlib import Path
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import diagnostics
import host_preflight as host


class OfflinePreflightTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.base = Path(self.stack.enter_context(tempfile.TemporaryDirectory()))
        self.app = self.base / 'source'
        self.inputs = {
            'package.json': b'{"private":true}',
            'pnpm-lock.yaml': b'lockfileVersion: 9.0\n',
            'pnpm-workspace.yaml': b'packages: [apps/*, packages/*]\n',
            'apps/api/package.json': b'{"name":"@sosyospark/api"}',
            'packages/config/package.json': b'{"name":"@sosyospark/config"}',
            'infrastructure/deployment/offline-install.sh': b'exit 0\n',
        }
        excluded = {
            'apps/web/next.config.ts': b'const nextConfig: NextConfig = {\n};\n',
            '.env.local': b'fixture-only',
            '.pnpmfile.cjs': b'throw Error("must not run");',
            '.npmrc': b'fixture-only',
            'node_modules/fixture/index.js': b'throw Error("must not run");',
        }
        for name, data in {**self.inputs, **excluded}.items():
            path = self.app / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        for name in ('STORE', 'COREPACK'):
            path = self.base / name.lower()
            path.mkdir()
            self.stack.enter_context(patch.object(host, name, path))
        self.account = SimpleNamespace(pw_uid=998, pw_gid=998)
        self.stack.enter_context(patch.object(host.pwd, 'getpwnam', return_value=self.account))
        # The isolated runner has no CAP_CHOWN; inspect the requested ownership.
        self.chown = self.stack.enter_context(patch.object(host.os, 'chown'))
        real_temporary = tempfile.TemporaryDirectory
        self.workspaces = []

        def temporary(**kwargs):
            self.assertEqual(kwargs, dict(prefix='sosyospark-offline-', dir='/var/tmp'))
            result = real_temporary(prefix='offline-fixture-', dir=self.base)
            self.workspaces.append(Path(result.name))
            return result

        self.stack.enter_context(patch.object(host.tempfile, 'TemporaryDirectory', side_effect=temporary))

    def test_identity_is_dropped_before_bwrap_and_inputs_stay_private(self):
        def spawn(command, **kwargs):
            root = self.workspaces[-1]
            self.assertEqual(root.stat().st_mode & 0o777, 0o700)
            self.assertEqual(kwargs, dict(
                capture_output=True, timeout=240, user=998, group=998,
                extra_groups=[], cwd='/', umask=0o077, stdin=subprocess.DEVNULL,
                env={'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8'}))
            self.assertEqual(command[0], '/usr/bin/bwrap')
            self.assertIn('--unshare-all', command)
            self.assertIn('--clearenv', command)
            self.assertEqual(command[command.index('--uid') + 1], '998')
            self.assertEqual(command[command.index('--gid') + 1], '998')
            self.assertEqual(command[command.index('--cap-drop') + 1], 'ALL')
            writable = [command[i + 1:i + 3] for i, arg in enumerate(command) if arg == '--bind']
            self.assertEqual(writable, [[str(root), '/workspace']])
            readonly = [command[i + 1:i + 3] for i, arg in enumerate(command) if arg == '--ro-bind']
            self.assertIn([str(host.STORE), str(host.STORE)], readonly)
            self.assertIn([str(host.COREPACK), '/corepack'], readonly)
            self.assertEqual(command[-4:], ['--chdir', '/workspace', '/usr/bin/bash',
                                           'infrastructure/deployment/offline-install.sh'])
            copied = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob('*') if p.is_file()}
            self.assertEqual(copied, {**self.inputs, '.npmrc': host.NPMRC.encode()})
            self.assertEqual({c.args[0] for c in self.chown.call_args_list}, {root, *root.rglob('*')})
            self.assertTrue(all(c.args[1:] == (998, 998) for c in self.chown.call_args_list))
            return subprocess.CompletedProcess(command, 0, b'', b'')

        with patch.object(host.subprocess, 'run', side_effect=spawn) as run:
            host.offline_dependencies(self.app)
        run.assert_called_once()
        self.assertFalse(self.workspaces[-1].exists())
        self.assertEqual((self.app / '.npmrc').read_bytes(), b'fixture-only')

    def test_failure_and_timeout_clean_workspace_without_exposing_output(self):
        for result, reason, code in (
            (subprocess.CompletedProcess([], 17, b'private', b'EACCES private'), 'PERMISSION_DENIED', 17),
            (PermissionError('private'), 'PERMISSION_DENIED', 126),
            (subprocess.TimeoutExpired('private', 240), 'TIMEOUT', 124),
        ):
            with self.subTest(reason=reason, code=code):
                options = {'side_effect': result} if isinstance(result, Exception) else {'return_value': result}
                with patch.object(host.subprocess, 'run', **options) as run:
                    with self.assertRaises(diagnostics.Failure) as caught:
                        host.offline_dependencies(self.app)
                run.assert_called_once()
                self.assertEqual((caught.exception.reason_code, caught.exception.exit_code), (reason, code))
                self.assertNotIn('private', str(caught.exception))
                self.assertFalse(self.workspaces[-1].exists())

    def test_invalid_config_never_creates_workspace_or_spawns(self):
        (self.app / 'apps/web/next.config.ts').write_text('invalid')
        with patch.object(host.subprocess, 'run') as run:
            with self.assertRaisesRegex(diagnostics.Failure, 'CONFIG_PRECONDITION_FAILED'):
                host.offline_dependencies(self.app)
        run.assert_not_called()
        self.assertEqual(self.workspaces, [])