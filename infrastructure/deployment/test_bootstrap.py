"""Offline trust-boundary fixtures; no production writes or deployment calls."""
import ast
import copy
import json
import os
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch

import bootstrap as b


class BootstrapTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.candidate = self.root / 'candidate'
        self.candidate.mkdir()
        self.state = self.root / 'state'
        self.state.mkdir(mode=0o711)
        self.state.chmod(0o711)
        (self.state / 'staging').mkdir()
        self.contents = {
            'infrastructure/deployment/controlled.py': b'raise RuntimeError("never import candidate")\n',
            'infrastructure/deployment/auth-runtime-review.json': b'{}\n',
            'infrastructure/scripts/test.sh': b'exit 99\n',
            'infrastructure/deployment/test.mjs': b'throw Error("never execute")\n',
        }
        files, blobs = {}, {}
        for name, content in self.contents.items():
            p = self.candidate / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(content)
            files[name] = {'mode': '100644', 'sha256': b.digest(content)}
            blobs[name] = ('100644', b.git_object('blob', content))
        raw = 'tree ' + b.tree_identity(blobs) + '\nauthor Fixture <fixture@example.invalid> 1 +0000\ncommitter Fixture <fixture@example.invalid> 1 +0000\n\nfixture\n'
        self.data = dict(schema_version=1, scope='immutable-forward-deploy',
            actions=['--start', '--preflight-only'], candidate=str(self.candidate),
            candidate_root=str(self.root), commit=b.git_object('commit', raw.encode()),
            commit_object=raw, files=files, source_fingerprint=b.fingerprint(files),
            tooling_fingerprint=b.fingerprint(files), expires_unix=time.time() + 3600,
            compatibility={'old_api': True, 'new_api': True, 'worker': True, 'drain_required': False},
            smoke_policy='read-only-required-designated-message-optional')
        self.save()

    def save(self):
        p = self.state / 'approval.json'
        p.write_text(json.dumps(self.data))
        p.chmod(0o600)

    def approved(self):
        # Only trusted-path ownership is mocked: ordinary-user CI has no root
        # fixture tree. Real ownership/mode rejection is tested separately.
        with patch.object(b, 'protected'):
            return b.approval(self.state, self.candidate, self.data['commit'], '--start')

    def stage(self):
        with patch.object(b, 'protected'):
            return b.stage(self.state, self.candidate, self.approved())

    def test_no_candidate_execution_before_verification(self):
        with patch.object(b.subprocess, 'run') as run:
            app = self.stage()
        run.assert_not_called()
        self.assertEqual((app / 'infrastructure/deployment/controlled.py').read_bytes(),
                         self.contents['infrastructure/deployment/controlled.py'])

    def test_bootstrap_imports_only_standard_library(self):
        tree = ast.parse(Path(b.__file__).read_text())
        allowed = {'argparse', 'hashlib', 'json', 'os', 'pathlib', 're', 'stat',
                   'subprocess', 'sys', 'tempfile', 'time', 'contextlib', 'fcntl',
                   'urllib.request', 'pwd', 'shutil', 'base64'}
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                self.assertTrue({n.name for n in node.names} <= allowed)
            if isinstance(node, ast.ImportFrom):
                self.assertIn(node.module, allowed)

    def test_mutable_bootstrap_rejected(self):
        with patch.object(b.os, 'geteuid', return_value=0), patch.object(b.sys, 'argv',
                ['bootstrap', '--candidate', str(self.candidate), '--commit', self.data['commit'], '--start']):
            with self.assertRaisesRegex(ValueError, 'installed'):
                b.main()

    def test_writable_bootstrap_and_state_parent_rejected(self):
        for name in ('bootstrap', 'state'):
            with self.subTest(name=name):
                path = self.root / name
                with self.assertRaises(ValueError):
                    b.protected(path)

    def test_owner_and_mode_checks(self):
        secure = os.stat_result((0o40755, 1, 1, 1, 0, 0, 0, 0, 0, 0))
        for uid, mode in [(998, 0o40755), (0, 0o40777), (0, 0o40775)]:
            unsafe = os.stat_result((mode, 1, 1, 1, uid, 0, 0, 0, 0, 0))
            with patch.object(b, 'canonical'), patch.object(Path, 'lstat', side_effect=[secure, unsafe]):
                with self.assertRaises(ValueError):
                    b.protected(Path('/trusted/file'))

    def test_approval_symlink(self):
        p = self.state / 'approval.json'
        p.unlink()
        p.symlink_to(self.candidate / 'infrastructure/deployment/auth-runtime-review.json')
        with self.assertRaises(OSError):
            self.approved()

    def test_candidate_symlink_escape(self):
        link = self.root / 'link'
        link.symlink_to(self.candidate, target_is_directory=True)
        self.candidate = link
        self.data['candidate'] = str(link)
        self.save()
        with self.assertRaises(ValueError):
            self.approved()

    def test_traversal(self):
        for name in ('../escape', '/absolute', 'a/../b', 'a//b', './a', 'a\\b'):
            with self.subTest(name=name), self.assertRaises(ValueError):
                b.relative(name)

    def test_source_symlink_fifo_directory_rejected(self):
        name = 'infrastructure/deployment/controlled.py'
        p = self.candidate / name
        for kind in ('link', 'fifo', 'directory'):
            p.unlink()
            if kind == 'link':
                p.symlink_to('/dev/null')
            elif kind == 'fifo':
                os.mkfifo(p)
            else:
                p.mkdir()
            with self.subTest(kind=kind), self.assertRaises((OSError, ValueError)):
                self.stage()
            if kind == 'directory':
                p.rmdir()
                p.touch()

    def test_hash_mismatch(self):
        (self.candidate / 'infrastructure/deployment/controlled.py').write_text('changed')
        with self.assertRaisesRegex(ValueError, 'hash'):
            self.stage()

    def test_fingerprints_identity_expiry_scope(self):
        original = copy.deepcopy(self.data)
        for key, value in [('source_fingerprint', '0' * 64), ('tooling_fingerprint', '0' * 64),
                           ('commit', '0' * 40), ('expires_unix', time.time() - 1),
                           ('scope', 'unsafe'), ('candidate_root', str(self.root / 'elsewhere')),
                           ('actions', []), ('compatibility', {})]:
            self.data = copy.deepcopy(original)
            self.data[key] = value
            self.save()
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.approved()

    def test_staging_copy_hash_mismatch(self):
        original = b.read_at
        def corrupt(root, name):
            content = original(root, name)
            return content + b'corrupt' if root != self.candidate else content
        with patch.object(b, 'read_at', side_effect=corrupt):
            with self.assertRaises(ValueError):
                self.stage()

    def test_unverified_stage_never_executed(self):
        app = self.stage()
        (app / 'infrastructure/deployment/controlled.py').write_text('tampered')
        with patch.object(b, 'protected'), patch.object(b.subprocess, 'run') as run:
            with self.assertRaises(ValueError):
                b.launch(app, self.data, '--start')
        run.assert_not_called()

    def test_expiry_rechecked_before_execution(self):
        app = self.stage()
        self.data['expires_unix'] = time.time() - 1
        with patch.object(b.subprocess, 'run') as run:
            with self.assertRaisesRegex(ValueError, 'expired'):
                b.launch(app, self.data, '--start')
        run.assert_not_called()

    def test_candidate_change_after_staging_does_not_change_execution(self):
        app = self.stage()
        (self.candidate / 'infrastructure/deployment/controlled.py').write_text('tampered')
        with patch.object(b, 'protected'), patch.object(b.subprocess, 'run') as run:
            b.launch(app, self.data, '--start')
        args = run.call_args.args[0]
        self.assertIn(str(app / 'infrastructure/deployment/controlled.py'), args)
        self.assertNotIn(str(self.candidate), str(args))
        self.assertIn('-I', args)
        self.assertEqual(run.call_args.kwargs['cwd'], '/')

    def test_commit_tree_binding(self):
        self.data['files']['infrastructure/deployment/controlled.py']['mode'] = '100755'
        self.data['source_fingerprint'] = b.fingerprint(self.data['files'])
        self.data['tooling_fingerprint'] = self.data['source_fingerprint']
        self.save()
        with self.assertRaisesRegex(ValueError, 'tree identity'):
            self.stage()

    def test_missing_approval(self):
        (self.state / 'approval.json').unlink()
        with self.assertRaises(FileNotFoundError):
            self.approved()

    def test_candidate_ancestor_symlink_rejected_during_read(self):
        alias = self.root / 'alias'
        alias.symlink_to(self.candidate, target_is_directory=True)
        with self.assertRaises(OSError):
            b.read_at(alias / 'infrastructure', 'deployment/controlled.py')

    def test_source_hardlink_rejected(self):
        name = 'infrastructure/deployment/controlled.py'
        os.link(self.candidate / name, self.root / 'hardlink')
        with self.assertRaises(ValueError):
            self.stage()

    def test_device_rejected_without_reading(self):
        with self.assertRaises(ValueError):
            b.read_at(Path('/dev'), 'null')

    def test_approval_private_mode(self):
        info = os.stat_result((0o100644, 1, 1, 1, 0, 0, 0, 0, 0, 0))
        with patch.object(b, 'canonical'), patch.object(Path, 'lstat', return_value=info):
            with self.assertRaisesRegex(ValueError, 'Private'):
                b.protected(Path('/approval.json'), private=True)

    def test_staging_helpers_can_traverse_under_private_umask(self):
        old = os.umask(0o077)
        try:
            app = self.stage()
        finally:
            os.umask(old)
        for path in [app, *app.rglob('*')]:
            if path.is_dir():
                self.assertEqual(path.stat().st_mode & 0o777, 0o755)

    def test_real_staged_python_execution_not_candidate(self):
        # Entire process is unprivileged, and only temp fixture bytes execute.
        app = self.stage()
        script = app / 'infrastructure/deployment/controlled.py'
        script.write_text('print("VERIFIED_STAGE_FIXTURE")\n')
        result = subprocess.run(b.command(app, '--preflight-only'), cwd='/',
                                env=b.ENV, capture_output=True, check=True)
        self.assertEqual(result.stdout, b'VERIFIED_STAGE_FIXTURE\n')

    def test_legacy_launcher_fails_closed(self):
        script = Path(__file__).parents[1] / 'scripts/run-production-deploy.sh'
        result = subprocess.run(['/usr/bin/bash', str(script), '--start'], capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b'/usr/local/sbin/sosyospark-deploy', result.stderr)
        self.assertNotIn('exec ', script.read_text())

    def test_runtime_shell_and_node_drop_privilege(self):
        import candidate
        import smoke
        with patch.object(candidate.os, 'geteuid', return_value=0), patch.object(candidate.subprocess, 'run',
                return_value=subprocess.CompletedProcess([], 0, b'{"SESSION_SECRET":"fixture"}')) as run:
            candidate.runtime_environment(Path('/fixture'), {})
            self.assertEqual(run.call_args.args[0][:4], ['/usr/sbin/runuser', '-u', 'sosyospark', '--'])
        with patch.object(smoke.subprocess, 'run', return_value=
                subprocess.CompletedProcess([], 0, b'{"classification":"PASS"}')) as run:
            smoke.credential_verdict({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'})
            self.assertEqual(run.call_args.args[0][:4], ['/usr/sbin/runuser', '-u', 'sosyospark', '--'])

    def test_adapter_prepare_uses_verified_source_and_readable_boundary(self):
        import controlled
        app = self.stage()
        base = self.root / 'production-fixture'
        (base / 'releases').mkdir(parents=True)
        with patch.object(controlled, 'APP', app), patch.object(controlled, 'check', return_value=self.data), \
                patch.object(controlled.deploy, 'BASE', base), patch.object(controlled.os, 'chown'):
            old = os.umask(0o077)
            try:
                release = controlled.prepare(None)
            finally:
                os.umask(old)
        b.verify_copy(release, self.data)
        self.assertEqual(release.parent.stat().st_mode & 0o777, 0o755)

    def test_adapter_service_uses_only_stage_and_private_root_state(self):
        import controlled
        app = self.stage()
        with patch.object(controlled, 'APP', app), patch.object(controlled, 'check'):
            args = controlled.service_command('fixture', self.state / 'logs/run.jsonl')
        self.assertIn(str(app / 'infrastructure/deployment/controlled.py'), args)
        self.assertNotIn(str(self.candidate), str(args))
        self.assertIn('--property=User=root', args)
        self.assertIn('--property=UMask=0077', args)


if __name__ == '__main__':
    unittest.main()