"""Dar bootstrap PATH regresyonları; production komutları yalnız mock ile sınanır."""
import ast
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import bootstrap
import deploy
import detached
import migration


class ExecutablePathTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.root = Path(self.stack.enter_context(tempfile.TemporaryDirectory()))
        self.stack.enter_context(patch.dict(os.environ, bootstrap.ENV, clear=True))
        self.process = self.stack.enter_context(patch.object(
            deploy.subprocess, 'run', side_effect=self.child))

    def child(self, args, **kwargs):
        self.assertTrue(Path(args[0]).is_absolute(), args)
        if args[0] == '/usr/sbin/runuser':
            self.assertEqual(args[1:4], ['-u', 'sosyospark', '--'])
            self.assertTrue(Path(args[4]).is_absolute(), args)
        else:
            self.assertEqual(args[0], '/usr/bin/docker')
        return subprocess.CompletedProcess(args, 0, b'9.15.9\n')

    def prerequisites(self):
        self.stack.enter_context(patch.object(detached, 'BASE', self.root))
        for name in ('releases', 'backups', 'shared', '.local/share/pnpm/store'):
            (self.root / name).mkdir(parents=True)
        real_is_file = Path.is_file
        self.stack.enter_context(patch.object(Path, 'is_file', lambda p:
            True if str(p) in deploy.EXECUTABLES.values() else real_is_file(p)))
        return self.stack.enter_context(patch.object(detached.os, 'access', return_value=True))

    def test_bootstrap_path_and_expected_mapping(self):
        self.assertEqual(os.environ['PATH'], '/usr/local/bin:/usr/bin:/bin')
        self.assertEqual(deploy.EXECUTABLES, {
            'rsync': '/usr/bin/rsync', 'node': '/usr/local/bin/node',
            'pnpm': '/usr/local/bin/pnpm', 'systemd-run': '/usr/bin/systemd-run',
            'runuser': '/usr/sbin/runuser', 'docker': '/usr/bin/docker',
            'bash': '/usr/bin/bash',
        })

    def test_release_prerequisites_without_ambient_lookup(self):
        access = self.prerequisites()
        with patch.object(shutil, 'which', side_effect=AssertionError('PATH araması yasak')):
            detached.release_prerequisites()
        self.assertEqual(self.process.call_count, 4)
        self.assertEqual([c.args for c in access.call_args_list],
                         [(p, os.X_OK) for p in deploy.EXECUTABLES.values()])

    def test_missing_or_nonexecutable_canonical_runuser_fails_closed(self):
        access = self.prerequisites()
        for missing in (True, False):
            with self.subTest(missing=missing), patch.object(Path, 'is_file',
                    side_effect=lambda p: not (missing and str(p) == '/usr/sbin/runuser'),
                    autospec=True), patch.object(shutil, 'which', return_value='/ambient/runuser') as which:
                access.side_effect = lambda p, mode: str(p) != '/usr/sbin/runuser'
                with self.assertRaisesRegex(ValueError, 'Missing deployment executable'):
                    detached.release_prerequisites()
                which.assert_not_called()
                self.process.assert_not_called()

    def test_ambient_path_cannot_override_prerequisite_commands(self):
        self.prerequisites()
        with patch.dict(os.environ, {'PATH': '/untrusted/bin'}), \
                patch.object(shutil, 'which', side_effect=AssertionError('PATH araması yasak')):
            detached.release_prerequisites()
        self.assertEqual([c.args[0][0] for c in self.process.call_args_list],
                         ['/usr/sbin/runuser'] * 3 + ['/usr/bin/docker'])

    def test_forward_plan_uses_real_ledger_wrapper_under_sanitized_path(self):
        new, old = self.root / 'new', self.root / 'old'
        for app in (new, old):
            source = detached.APP / 'packages/database/drizzle'
            for path in source.rglob('*'):
                if path.is_file():
                    target = app / 'packages/database/drizzle' / path.relative_to(source)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(path.read_bytes())
        journal = old / 'packages/database/drizzle/meta/_journal.json'
        data = json.loads(journal.read_text())
        data['entries'] = data['entries'][:55]
        journal.write_text(json.dumps(data))
        rows = [{'id': i + 1, 'hash': digest, 'created_at': entry['when']}
                for i, (entry, digest) in enumerate(migration.chain(old))
                if digest not in migration.HISTORICAL_GAPS]

        def ledger_child(args, **kwargs):
            self.child(args, **kwargs)
            self.assertEqual(args[:5], ['/usr/sbin/runuser', '-u', 'sosyospark', '--', '/usr/bin/bash'])
            self.assertEqual(args[5], str(old / 'infrastructure/scripts/run-release-env.sh'))
            self.assertEqual(args[6], '/usr/local/bin/node')
            self.assertEqual(args[7], str(Path(migration.__file__).with_name('migration-ledger.mjs')))
            self.assertEqual(args[8], str(old))
            self.assertEqual(kwargs['cwd'], old)
            return subprocess.CompletedProcess(args, 0, json.dumps(rows).encode())

        self.process.side_effect = ledger_child
        with patch.object(shutil, 'which', side_effect=AssertionError('PATH araması yasak')):
            wanted, applied, pending = detached.migration_current(new, old, old)
        self.assertEqual(len(migration.chain(old)), 55)
        self.assertEqual(len(wanted), len(json.loads(
            (new / 'packages/database/drizzle/meta/_journal.json').read_text())['entries']))
        self.assertEqual(applied, rows)
        self.assertEqual([entry['tag'] for entry, _ in pending],
                         ['0056_social_passport', '0057_passport_anonymous_share',
                          '0058_reported_message_removal', '0059_reconcile_0058_collision'])
        self.process.assert_called_once()

    def test_database_wrapper_uses_absolute_privilege_and_shell_paths(self):
        deploy.db(self.root, 'db:status')
        args = self.process.call_args.args[0]
        self.assertEqual(args[:5], ['/usr/sbin/runuser', '-u', 'sosyospark', '--', '/usr/bin/bash'])
        self.assertEqual(args[6], '/usr/local/bin/pnpm')

    def test_production_modules_have_no_bare_runuser_commands_or_lookup(self):
        directory = Path(deploy.__file__).parent
        for path in sorted(directory.glob('*.py')):
            if path.name.startswith(('test_', 'golden_')):
                continue
            for node in ast.walk(ast.parse(path.read_text())):
                with self.subTest(path=path.name, line=getattr(node, 'lineno', 0)):
                    if isinstance(node, (ast.List, ast.Tuple)) and node.elts:
                        self.assertFalse(isinstance(node.elts[0], ast.Constant)
                                         and node.elts[0].value == 'runuser')
                    if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) \
                            and node.func.attr == 'which':
                        self.assertFalse(any(isinstance(arg, ast.Constant)
                                             and arg.value == 'runuser' for arg in node.args))


if __name__ == '__main__':
    unittest.main()