"""Offline provenance/authorization separation; no live GitHub or production."""
from contextlib import ExitStack, redirect_stdout
import copy
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import unittest
from unittest.mock import patch

import bootstrap as b
import controlled
import test_bootstrap


class PreflightProvenanceTests(unittest.TestCase):
    def setUp(self):
        fixture = test_bootstrap.BootstrapTests()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        self.root, self.state, self.candidate = fixture.root, fixture.state, fixture.candidate
        self.contents = dict(fixture.contents)
        self.contents['infrastructure/deployment/bootstrap.py'] = Path(b.__file__).read_bytes()
        for name, content in self.contents.items():
            (self.candidate / name).write_bytes(content)
            (self.candidate / name).chmod(0o644)
        files = {name: dict(mode='100644', sha256=b.digest(content))
                 for name, content in self.contents.items()}
        blobs = {name: ('100644', b.git_object('blob', content))
                 for name, content in self.contents.items()}
        raw = 'tree ' + b.tree_identity(blobs) + '\n\nfixture\n'
        self.sha = b.git_object('commit', raw.encode())
        self.source = dict(commit=self.sha, commit_object=raw, files=files,
                           source_fingerprint=b.fingerprint(files), tooling_fingerprint=b.fingerprint(files))
        self.ci = dict(run_id=12, head_sha=self.sha, conclusion='success',
                       contract_version=b.CI_CONTRACT['version'], required_check=b.CI_CONTRACT['required_check'])
        self.data = dict(self.source, schema_version=1, scope=b.PREFLIGHT_SCOPE,
                         actions=['--preflight-only'], candidate=str(self.candidate),
                         candidate_root=str(self.root), repository=b.REPOSITORY,
                         main_commit=self.sha, ci=self.ci, expires_unix=int(time.time()) + 3600)
        self.old_approval = (self.state / 'approval.json').read_bytes()
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        old_umask = os.umask(0o022)
        self.addCleanup(os.umask, old_umask)
        # As in BootstrapTests: only root ownership/trusted ancestors are adapted
        # for ordinary-user CI. Real paths, modes, links, bytes and trees execute.
        self.stack.enter_context(patch.object(b, 'protected'))
        self.stack.enter_context(patch.object(b, 'STATE', self.state))
        self.stack.enter_context(patch.object(b, 'INSTALLED', Path(b.__file__).absolute()))
        self.private_reads = []

        def private(path):
            self.assertTrue(path.is_relative_to(self.root))
            self.private_reads.append(path)
            if path == self.state / 'github-token':
                return b'fixture-token', None
            return b.read_at(path.parent, path.name), None

        self.stack.enter_context(patch.object(b, 'private_bytes', side_effect=private))
        self.github = self.stack.enter_context(patch.object(b, 'github', side_effect=self.api))
        self.fetch = self.stack.enter_context(patch.object(b, 'fetch_candidate', side_effect=self.fetch_source))
        self.run = self.stack.enter_context(patch.object(b.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0)))

    def api(self, path, token):
        self.assertEqual(token, 'fixture-token')
        if path == '/git/ref/heads/main':
            return {'object': {'sha': self.sha}}
        if path.startswith('/actions/workflows/'):
            return {'workflow_runs': [dict(id=12, head_sha=self.sha, head_branch='main', event='push',
                    path=b.CI_CONTRACT['workflow'], repository={'full_name': b.REPOSITORY},
                    status='completed', conclusion='success')]}
        self.assertEqual(path, '/actions/runs/12/jobs?per_page=100')
        return {'jobs': [dict(name=b.CI_CONTRACT['required_check'], head_sha=self.sha,
                             status='completed', conclusion='success')]}

    def fetch_source(self, sha, directory):
        self.assertEqual(sha, self.sha)
        candidate = directory / 'candidate'
        for name, content in self.contents.items():
            target = candidate / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
            target.chmod(0o644)
        return candidate, copy.deepcopy(self.source)

    def invoke(self, sha=None):
        b.preflight_command(self.candidate, sha or self.sha)

    def proof_stage(self):
        directory = self.state / 'staging' / 'host-fixture'
        directory.mkdir()
        return b.stage(self.state, self.candidate, self.data,
                       directory=directory, proof_name='provenance.json')

    def test_no_or_unrelated_or_expired_approval_needed_and_no_approval_written(self):
        target = self.state / 'approval.json'
        for value in (None, self.old_approval, b'{"expires_unix":0}', b'malformed'):
            with self.subTest(value=value):
                if value is None:
                    target.unlink(missing_ok=True)
                else:
                    target.write_bytes(value)
                self.invoke()
                self.assertEqual(target.read_bytes() if target.exists() else None, value)
                self.assertEqual(list((self.state / 'staging').iterdir()), [])
        self.assertNotIn(target, self.private_reads)
        self.assertEqual(self.run.call_count, 4)
        for call in self.run.call_args_list:
            self.assertEqual(call.args[0][-1], '--preflight-only')
            self.assertIn('host-verified-', str(call.args[0]))
            self.assertEqual(call.kwargs['cwd'], '/')

    def test_wrong_commit_and_non_main_never_fetch_or_launch(self):
        for sha in ('main', 'b' * 40):
            with self.subTest(sha=sha), self.assertRaises(b.ReleaseBlocked):
                self.invoke(sha)
        self.fetch.assert_not_called()
        self.run.assert_not_called()

    def test_ci_failed_missing_untrusted_and_malformed_never_launch(self):
        bad_runs = [[], None, ['malformed']]
        valid = self.api('/actions/workflows/ci.yml/runs', 'fixture-token')['workflow_runs'][0]
        for changes in ({'conclusion': 'failure'}, {'status': 'in_progress'}, {'head_branch': 'feature'},
                        {'head_sha': 'b' * 40}, {'event': 'pull_request'}, {'repository': {'full_name': 'fork/repo'}},
                        {'path': 'other.yml'}):
            bad_runs.append([dict(valid, **changes)])
        for runs in bad_runs:
            def api(path, token):
                return {'workflow_runs': runs} if path.startswith('/actions/workflows/') else self.api(path, token)
            with self.subTest(runs=runs), patch.object(b, 'github', side_effect=api):
                with self.assertRaises((ValueError, TypeError, AttributeError)):
                    self.invoke()
        self.fetch.assert_not_called()
        self.run.assert_not_called()

    def test_main_or_ci_drift_during_preparation_fails_and_cleans(self):
        for change in ('main', 'ci'):
            counts = {}
            def api(path, token):
                counts[path] = counts.get(path, 0) + 1
                result = self.api(path, token)
                if counts[path] > 1:
                    if change == 'main' and path == '/git/ref/heads/main':
                        result['object']['sha'] = 'b' * 40
                    if change == 'ci' and path.startswith('/actions/workflows/'):
                        result['workflow_runs'][0]['conclusion'] = 'failure'
                return result
            with self.subTest(change=change), patch.object(b, 'github', side_effect=api):
                with self.assertRaises(b.ReleaseBlocked):
                    self.invoke()
            self.assertEqual(list((self.state / 'staging').iterdir()), [])
        self.run.assert_not_called()

    def test_tampered_mutable_mode_extra_link_and_special_candidate_fail(self):
        path = self.candidate / 'infrastructure/deployment/controlled.py'
        for kind in ('bytes', 'writable', 'executable', 'extra', 'symlink', 'hardlink', 'fifo'):
            with self.subTest(kind=kind):
                extra = self.candidate / 'extra.py'
                if kind == 'bytes':
                    path.write_bytes(b'tampered')
                elif kind in ('writable', 'executable'):
                    path.chmod(0o666 if kind == 'writable' else 0o755)
                elif kind == 'extra':
                    extra.touch()
                elif kind == 'hardlink':
                    os.link(path, self.root / 'hardlink')
                else:
                    path.unlink()
                    path.symlink_to('/dev/null') if kind == 'symlink' else os.mkfifo(path)
                with self.assertRaises((ValueError, OSError)):
                    self.invoke()
                path.unlink()
                path.write_bytes(self.contents['infrastructure/deployment/controlled.py'])
                path.chmod(0o644)
                extra.unlink(missing_ok=True)
                (self.root / 'hardlink').unlink(missing_ok=True)
                self.assertEqual(list((self.state / 'staging').iterdir()), [])
        self.run.assert_not_called()

    def test_manifest_fingerprint_tree_commit_and_malformed_evidence_fail(self):
        cases = [('source_fingerprint', '0' * 64), ('tooling_fingerprint', '0' * 64),
                 ('commit_object', 'malformed'), ('files', {}), ('files', {'../escape': {}}),
                 ('commit', 'b' * 40)]
        for key, value in cases:
            def fetch(sha, directory):
                path, source = self.fetch_source(sha, directory)
                source[key] = value
                return path, source
            with self.subTest(key=key), patch.object(b, 'fetch_candidate', side_effect=fetch):
                with self.assertRaises((ValueError, KeyError)):
                    self.invoke()
        # Internally consistent SHA256 manifest but a different Git tree fails too.
        data = copy.deepcopy(self.data)
        data['files']['infrastructure/deployment/controlled.py']['mode'] = '100755'
        data['source_fingerprint'] = data['tooling_fingerprint'] = b.fingerprint(data['files'])
        b.validate_preflight(json.dumps(data), self.candidate, self.sha)
        with self.assertRaisesRegex(ValueError, 'tree identity'):
            b.verify_copy(self.candidate, data)
        self.run.assert_not_called()

    def test_preflight_evidence_scope_expiry_ci_and_authority_rejected(self):
        for key, value in [('scope', 'immutable-forward-deploy'), ('actions', ['--preflight-only', '--start']),
                           ('candidate_root', '/elsewhere'), ('main_commit', 'b' * 40), ('repository', 'fork/repo'),
                           ('expires_unix', 0), ('expires_unix', time.time() + 7200), ('ci', {}),
                           ('authorization_policy', b.AUTHORIZATION_POLICY), ('operator_confirmed', True)]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                b.validate_preflight(json.dumps(dict(self.data, **{key: value})), self.candidate, self.sha)
        for content in ('malformed', 'null', '[]', '{}'):
            with self.subTest(content=content), self.assertRaises((ValueError, TypeError, KeyError)):
                b.validate_preflight(content, self.candidate, self.sha)

    def test_launcher_mismatch_and_fetch_failure_never_launch(self):
        installed = self.root / 'installed'
        installed.write_bytes(b'old launcher')
        with patch.object(b, 'INSTALLED', installed), self.assertRaisesRegex(b.ReleaseBlocked, 'CONTROL_PLANE_UPDATE_REQUIRED'):
            self.invoke()
        with patch.object(b, 'fetch_candidate', side_effect=b.ReleaseBlocked('SOURCE_FETCH_FAILED')):
            with self.assertRaises(b.ReleaseBlocked):
                self.invoke()
        self.assertEqual(list((self.state / 'staging').iterdir()), [])
        self.run.assert_not_called()

    def test_candidate_or_stage_race_and_child_failure_fail_closed_cleanup(self):
        original = b.stage
        path = self.candidate / 'infrastructure/deployment/controlled.py'
        for target in ('candidate', 'stage', 'child'):
            def stage(*args, **kwargs):
                app = original(*args, **kwargs)
                if target != 'child':
                    changed = path if target == 'candidate' else app / 'infrastructure/deployment/controlled.py'
                    changed.write_bytes(b'tampered')
                return app
            self.run.reset_mock()
            self.run.side_effect = subprocess.CalledProcessError(1, 'fixture') if target == 'child' else None
            with self.subTest(target=target), patch.object(b, 'stage', side_effect=stage):
                with self.assertRaises((ValueError, subprocess.CalledProcessError)):
                    self.invoke()
            self.assertEqual(self.run.call_count, int(target == 'child'))
            self.assertEqual(list((self.state / 'staging').iterdir()), [])
            path.write_bytes(self.contents['infrastructure/deployment/controlled.py'])

    def test_provenance_cannot_authorize_start_service_or_approval_install(self):
        app = self.proof_stage()
        for action in ('--start', '--service'):
            with self.subTest(action=action), self.assertRaises(ValueError):
                b.launch(app, self.data, action)
            with self.assertRaises(ValueError):
                b.validate_approval(json.dumps(self.data), self.candidate, self.sha, action)
        # Even renaming the proof cannot promote it to release authority.
        shutil.copyfile(app.parent / 'provenance.json', app.parent / 'approval.json')
        with patch.object(controlled, 'APP', app), self.assertRaises(ValueError):
            controlled.check()
        self.run.assert_not_called()

    def test_staged_proof_mismatch_and_expiry_rechecked_before_launch(self):
        app = self.proof_stage()
        proof = app.parent / 'provenance.json'
        proof.write_text('{}')
        with self.assertRaisesRegex(ValueError, 'evidence mismatch'):
            b.launch(app, self.data, '--preflight-only')
        proof.write_text(json.dumps(self.data))
        with patch.object(b.time, 'time', return_value=self.data['expires_unix'] + 1):
            with self.assertRaises(ValueError):
                b.launch(app, self.data, '--preflight-only')
        self.run.assert_not_called()

    def test_cli_preflight_routes_without_approval_and_start_still_requires_it(self):
        args = ['bootstrap', '--candidate', str(self.candidate), '--commit', self.sha]
        with patch.object(b.os, 'geteuid', return_value=0), patch.object(b, 'preflight_command') as preflight:
            with patch.object(b.sys, 'argv', args + ['--preflight-only']):
                b.main()
            preflight.assert_called_once_with(self.candidate, self.sha)
            for value in (None, self.old_approval, json.dumps(self.data).encode()):
                target = self.state / 'approval.json'
                target.unlink(missing_ok=True)
                if value is not None:
                    target.write_bytes(value)
                with patch.object(b.sys, 'argv', args + ['--start']):
                    with self.assertRaises((ValueError, FileNotFoundError)):
                        b.main()
        self.run.assert_not_called()

    def test_adapter_only_enters_non_mutating_body_under_read_only_lock(self):
        app = self.proof_stage()
        base = self.root / 'production-fixture'
        base.mkdir()
        (base / 'current').symlink_to(self.candidate)
        lock = base / '.release-switch.lock'
        lock.write_bytes(b'keep')
        before = b.file_identity(lock.stat())
        with ExitStack() as stack:
            for obj, name, value in ((controlled, 'APP', app), (controlled, 'STATE', self.state),
                                     (controlled.deploy, 'BASE', base), (controlled.detached, 'APP', app),
                                     (controlled.detached, 'SMOKE_INPUT', self.state / 'input'),
                                     (controlled.detached, 'approval_check', None),
                                     (controlled.detached, 'host_prerequisites', None),
                                     (controlled.detached, 'release_manifest', None),
                                     (controlled.detached, 'release_source_fingerprint', None)):
                stack.enter_context(patch.object(obj, name, value))
            stack.enter_context(patch.object(controlled.os, 'geteuid', return_value=0))
            dispatcher = stack.enter_context(patch.object(controlled.detached, 'main'))
            auth = stack.enter_context(patch.object(controlled, 'check', side_effect=ValueError('release authority required')))
            body = stack.enter_context(patch.object(controlled.detached.FirstProduction, 'preflight'))
            classify = stack.enter_context(patch.object(controlled.detached.FirstProduction, 'release_policy'))
            stack.enter_context(redirect_stdout(io.StringIO()))
            with patch.object(controlled.sys, 'argv', ['controlled', '--preflight-only']):
                controlled.main()
            body.assert_called_once_with(preflight_only=True)
            classify.assert_called_once_with(body.return_value)
            self.assertEqual(controlled.detached.release_manifest, self.data['files'])
            self.assertEqual(controlled.detached.release_source_fingerprint, self.data['source_fingerprint'])
            classify.side_effect = controlled.change_detection.ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN')
            with patch.object(controlled.sys, 'argv', ['controlled', '--preflight-only']), \
                    self.assertRaisesRegex(ValueError, 'CHANGE_CLASSIFICATION_UNKNOWN'):
                controlled.main()
            auth.assert_not_called()
            dispatcher.assert_not_called()
            self.assertEqual(b.file_identity(lock.stat()), before)
            for args in (['--start'], ['--service', 'fixture'], ['--preflight-only', '--start']):
                with patch.object(controlled.sys, 'argv', ['controlled', *args]), self.assertRaises(ValueError):
                    controlled.main()
            dispatcher.assert_not_called()
            body.reset_mock()
            lock.unlink()
            with patch.object(controlled.sys, 'argv', ['controlled', '--preflight-only']), self.assertRaises(FileNotFoundError):
                controlled.main()
            body.assert_not_called()

    def test_canonical_release_still_requires_exact_ci_and_interactive_deploy(self):
        with redirect_stdout(io.StringIO()), patch.object(b.sys.stdin, 'isatty', return_value=False):
            with self.assertRaisesRegex(b.ReleaseBlocked, 'CONFIRMATION_REQUIRED'):
                b.release_command()
        with redirect_stdout(io.StringIO()), patch.object(b.sys.stdin, 'isatty', return_value=True), \
                patch('builtins.input', return_value='NO'):
            b.release_command()
        with patch.object(b, 'verify_ci', side_effect=b.ReleaseBlocked('CI_NOT_GREEN')), \
                patch('builtins.input') as confirm:
            with self.assertRaises(b.ReleaseBlocked):
                b.release_command()
            confirm.assert_not_called()
        self.fetch.assert_not_called()
        self.run.assert_not_called()
        self.assertEqual((self.state / 'approval.json').read_bytes(), self.old_approval)


if __name__ == '__main__':
    unittest.main()
