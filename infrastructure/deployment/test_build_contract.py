"""Portable config/diagnostic regressions; no host store, DB or browser claims."""
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import build_config
import deploy
import detached
import diagnostics


class BuildContractTests(unittest.TestCase):
    def test_atomic_transform_and_no_partial_write_on_invalid_config(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'next.config.ts'
            original = 'const nextConfig: NextConfig = {\n};\n'
            path.write_text(original)
            path.chmod(0o640)
            build_config.apply(path)
            self.assertEqual(path.read_text(), build_config.transformed(original))
            self.assertIn('webpackMemoryOptimizations: true', path.read_text())
            self.assertEqual(path.stat().st_mode & 0o777, 0o640)
            for source in ('invalid', original * 2, path.read_text()):
                path.write_text(source)
                with self.assertRaises(diagnostics.Failure):
                    build_config.apply(path)
                self.assertEqual(path.read_text(), source)
                self.assertEqual(list(Path(directory).iterdir()), [path])
            path.write_text(original)
            with patch.object(build_config.os, 'replace', side_effect=OSError('private')):
                with self.assertRaises(OSError):
                    build_config.apply(path)
            self.assertEqual(path.read_text(), original)
            self.assertEqual(list(Path(directory).iterdir()), [path])

    def test_child_failures_preserve_only_closed_reason_and_exit_code(self):
        for token, reason in (
            (b'CONFIG_PRECONDITION_FAILED', 'CONFIG_PRECONDITION_FAILED'),
            (b'ERR_PNPM_NO_OFFLINE_TARBALL', 'OFFLINE_DEPENDENCY_MISSING'),
            (b'ERR_PNPM_OUTDATED_LOCKFILE', 'CONFIG_PRECONDITION_FAILED'),
            (b'ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND'),
            (b'EACCES', 'PERMISSION_DENIED'),
            (b'unknown', 'COMMAND_FAILED'),
        ):
            stream = io.StringIO()
            result = subprocess.CompletedProcess([], 17, b'private-token', token + b' private-password')
            with self.subTest(reason=reason), patch.object(deploy.subprocess, 'run', return_value=result):
                ops = detached.FirstProduction(detached.Events(stream))
                with self.assertRaises(diagnostics.Failure) as caught:
                    ops.phase('offline_dependencies', deploy.run, ['/private/command', 'private-secret'])
            self.assertEqual(caught.exception.reason_code, reason)
            self.assertEqual(ops.outcome['failure_reason'], reason)
            self.assertEqual(ops.outcome['exit_code'], 17)
            event = json.loads(stream.getvalue().splitlines()[-1])
            self.assertEqual((event['reason_code'], event['exit_code']), (reason, 17))
            self.assertNotIn('private', stream.getvalue() + str(caught.exception))

    def test_spawn_timeout_and_permissions(self):
        for error, reason, code in (
            (subprocess.TimeoutExpired('private', 10), 'TIMEOUT', 124),
            (PermissionError('private'), 'PERMISSION_DENIED', 126),
            (FileNotFoundError('private'), 'DEPENDENCY_MISSING', 127),
        ):
            with self.subTest(reason=reason), patch.object(deploy.subprocess, 'run', side_effect=error):
                with self.assertRaises(diagnostics.Failure) as caught:
                    deploy.run(['private'])
            self.assertEqual((caught.exception.reason_code, caught.exception.exit_code), (reason, code))
            self.assertNotIn('private', str(caught.exception))

    def test_logger_rejects_unknown_reason_and_exit_code(self):
        for metadata in ({'reason_code': 'private-secret'}, {'exit_code': 'private'}, {'exit_code': 999}):
            with self.assertRaises(ValueError):
                detached.Events(io.StringIO())('build', 'FAIL', **metadata)
