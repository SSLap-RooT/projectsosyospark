"""Daily entry-point regressions; GitHub/systemd are fixtures, never production."""
import contextlib
import io
import json
import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch

import bootstrap as b


class DailyReleaseTests(unittest.TestCase):
    sha = 'a' * 40

    def run_data(self, **changes):
        data = dict(id=12, head_sha=self.sha, head_branch='main', event='push',
            path='.github/workflows/ci.yml', repository={'full_name': b.REPOSITORY},
            status='completed', conclusion='success')
        return dict(data, **changes)

    def test_exact_target(self):
        with patch.object(b, 'github', return_value={'object': {'sha': self.sha}}):
            self.assertEqual(b.resolve_target('secret'), self.sha)
        with patch.object(b, 'github', return_value={'object': {'sha': 'main'}}):
            with self.assertRaises(b.ReleaseBlocked):
                b.resolve_target('secret')

    def test_ci_exact_pass(self):
        with patch.object(b, 'github', side_effect=[{'workflow_runs': [self.run_data()]},
                {'jobs': [{'name': 'Quality gates', 'conclusion': 'success',
                           'status': 'completed', 'head_sha': self.sha}]}]):
            self.assertEqual(b.verify_ci(self.sha, 'secret')['head_sha'], self.sha)

    def test_canonical_repository_and_old_repository_rejected(self):
        self.assertEqual(b.REPOSITORY, 'SSLap-RooT/projectsosyospark')
        with patch.object(b, 'github', return_value={'workflow_runs': [
                self.run_data(repository={'full_name': 'SSLap-RooT/sosyospark'})]}):
            with self.assertRaises(b.ReleaseBlocked):
                b.verify_ci(self.sha, 'secret')

    def test_source_environment_ignores_ambient_credentials_and_config(self):
        hostile = {'SSH_AUTH_SOCK': '/fixture/agent', 'GIT_SSH_COMMAND': 'unsafe',
            'GIT_CONFIG_COUNT': '1', 'GIT_CONFIG_KEY_0': 'url.bad.insteadOf',
            'GITHUB_TOKEN': 'fixture-secret', 'GIT_DIR': '/fixture/dirty',
            'GIT_CONFIG_GLOBAL': '/fixture/config', 'GIT_TEMPLATE_DIR': '/fixture/hooks'}
        with patch.dict(os.environ, hostile):
            env = b.source_git_environment()
        for name in hostile:
            if name not in ('GIT_SSH_COMMAND', 'GIT_CONFIG_GLOBAL'):
                self.assertNotIn(name, env)
        self.assertEqual(env['GIT_CONFIG_GLOBAL'], '/dev/null')
        self.assertEqual(env['GIT_CONFIG_SYSTEM'], '/dev/null')
        self.assertEqual(env['GIT_ALLOW_PROTOCOL'], 'ssh')
        ssh = shlex.split(env['GIT_SSH_COMMAND'])
        self.assertEqual(ssh[:3], ['/usr/bin/ssh', '-F', '/dev/null'])
        self.assertEqual(ssh[ssh.index('-i') + 1],
            '/opt/sosyospark/.ssh/sosyospark-projectsosyospark-github')
        for option in ('IdentitiesOnly=yes', 'IdentityAgent=none', 'BatchMode=yes',
                'StrictHostKeyChecking=yes', 'UpdateHostKeys=no',
                'GlobalKnownHostsFile=/dev/null',
                'UserKnownHostsFile=/opt/sosyospark/.ssh/known_hosts'):
            self.assertIn(option, ssh)

    def test_fetch_canonical_pinned_source_without_push_or_checkout(self):
        content = b'fixture source\n'
        name = 'infrastructure/deployment/fixture.py'
        oid = b.git_object('blob', content)
        tree = b.tree_identity({name: ('100644', oid)})
        commit = ('tree ' + tree + '\nauthor Fixture <fixture@example.invalid> 1 +0000\n'
            'committer Fixture <fixture@example.invalid> 1 +0000\n\nfixture\n').encode()
        sha = b.git_object('commit', commit)
        replies = [sha.encode() + b'\n',
            ('100644 blob ' + oid + '\t' + name + '\0').encode(), content, commit]
        with tempfile.TemporaryDirectory() as directory, patch.object(b.os, 'chown'), \
                patch('pwd.getpwnam', return_value=type('User', (), {'pw_uid': 0, 'pw_gid': 0})()), \
                patch.object(b.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0)) as run, \
                patch.object(b.subprocess, 'check_output', side_effect=replies) as read:
            candidate, data = b.fetch_candidate(sha, Path(directory))
            self.assertEqual((candidate / name).read_bytes(), content)
            self.assertEqual(data['commit'], sha)
            b.verify_copy(candidate, data)
            self.assertEqual(run.call_count, 2)
            for call in run.call_args_list:
                argv = call.args[0]
                self.assertEqual(argv[:6], ['/usr/sbin/runuser', '-u', 'sosyospark',
                    '--', '/usr/bin/env', '-i'])
                self.assertIn('core.hooksPath=/dev/null', argv)
                self.assertIn('credential.helper=', argv)
                self.assertNotIn('push', argv)
                self.assertNotIn('checkout', argv)
                self.assertNotIn('fixture-secret', str(call))
            self.assertEqual(run.call_args_list[0].args[0][-3:], ['init', '--bare', '--template='])
            self.assertEqual(run.call_args.args[0][-5:], ['fetch', '--no-tags', '--depth=1',
                'git@github.com:SSLap-RooT/projectsosyospark.git', sha])
            for call in read.call_args_list:
                self.assertEqual(call.kwargs['env']['GIT_CONFIG_GLOBAL'], '/dev/null')

    def test_fetch_failure_and_timeout_are_closed_and_secret_safe(self):
        for failure in (subprocess.CompletedProcess([], 128, b'', b'fixture-secret'),
                subprocess.TimeoutExpired('fixture-secret', 180), OSError('fixture-secret')):
            with self.subTest(failure=type(failure).__name__), tempfile.TemporaryDirectory() as directory, \
                    patch.object(b.os, 'chown'), \
                    patch('pwd.getpwnam', return_value=type('User', (), {'pw_uid': 0, 'pw_gid': 0})()), \
                    patch.object(b.subprocess, 'run', side_effect=[subprocess.CompletedProcess([], 0), failure]), \
                    patch.object(b.subprocess, 'check_output') as read:
                with self.assertRaises(b.ReleaseBlocked) as error:
                    b.fetch_candidate(self.sha, Path(directory))
                self.assertNotIn('fixture-secret', str(error.exception))
                read.assert_not_called()
                self.assertFalse((Path(directory) / 'candidate').exists())

    def test_fetch_rejects_unpinned_target_and_fetched_identity_mismatch(self):
        with patch.object(b.subprocess, 'run') as run:
            with self.assertRaisesRegex(b.ReleaseBlocked, 'SOURCE_TARGET_INVALID'):
                b.fetch_candidate('main', Path('/unused'))
            run.assert_not_called()
        with tempfile.TemporaryDirectory() as directory, patch.object(b.os, 'chown'), \
                patch('pwd.getpwnam', return_value=type('User', (), {'pw_uid': 0, 'pw_gid': 0})()), \
                patch.object(b.subprocess, 'run', return_value=subprocess.CompletedProcess([], 0)), \
                patch.object(b.subprocess, 'check_output', return_value=b'b' * 40 + b'\n'):
            with self.assertRaisesRegex(b.ReleaseBlocked, 'SOURCE_IDENTITY_MISMATCH'):
                b.fetch_candidate(self.sha, Path(directory))
            self.assertFalse((Path(directory) / 'candidate').exists())

    def test_ci_wrong_sha_failed_pending_and_newer_failed(self):
        for runs in ([self.run_data(head_sha='b' * 40)],
                     [self.run_data(conclusion='failure')],
                     [self.run_data(status='in_progress')],
                     [self.run_data(), self.run_data(id=13, conclusion='failure')]):
            with self.subTest(runs=runs), patch.object(b, 'github', return_value={'workflow_runs': runs}):
                with self.assertRaises(b.ReleaseBlocked):
                    b.verify_ci(self.sha, 'secret')

    def test_decline_does_not_fetch_or_start(self):
        with patch.object(b, 'protected'), patch.object(b, 'private_bytes', return_value=(b'secret', None)), \
                patch.object(b, 'resolve_target', return_value=self.sha) as resolve, \
                patch.object(b, 'verify_ci'), patch.object(b.sys.stdin, 'isatty', return_value=True), \
                patch('builtins.input', return_value='NO'), patch.object(b, 'fetch_candidate') as fetch, \
                patch.object(b, 'launch') as launch, contextlib.redirect_stdout(io.StringIO()):
            b.release_command()
        resolve.assert_called_once()
        fetch.assert_not_called()
        launch.assert_not_called()

    def test_resource_block_has_actionable_safe_output(self):
        with patch.object(Path, 'read_text', return_value='MemAvailable: 1024 kB\n'):
            with self.assertRaisesRegex(b.ReleaseBlocked, '2816 MiB'):
                b.release_resources()

    def test_preparation_stages_verified_source_and_preserves_uncertain_launch(self):
        for failure in (None, 'stale_policy', 'launch_timeout', 'busy', 'pending'):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as directory:
                state = Path(directory)
                (state / 'staging').mkdir()
                pending = state / 'launch-pending.json'
                if failure == 'pending':
                    pending.write_text('{}')
                fetched = []

                def fetch(sha, root):
                    fetched.append(sha)
                    candidate = root / 'candidate'
                    contents = {
                        'infrastructure/deployment/controlled.py': (
                            '# ' + (b.AUTHORIZATION_POLICY if failure != 'stale_policy' else 'old')
                            + '\nraise RuntimeError("candidate must never execute")\n').encode(),
                        'infrastructure/deployment/auth-runtime-review.json': b'{}\n',
                    }
                    files, blobs = {}, {}
                    for name, content in contents.items():
                        path = candidate / name
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_bytes(content)
                        files[name] = {'mode': '100644', 'sha256': b.digest(content)}
                        blobs[name] = ('100644', b.git_object('blob', content))
                    raw = 'tree ' + b.tree_identity(blobs) + '\n\nfixture\n'
                    commit = b.git_object('commit', raw.encode())
                    # Fixture resolver and fetched commit must agree, as in live Git.
                    if sha is not None:
                        self.assertEqual(sha, commit)
                    return candidate, dict(schema_version=1, scope='immutable-forward-deploy',
                        actions=['--start', '--preflight-only'], candidate=str(candidate),
                        candidate_root=str(root), commit=commit, commit_object=raw, files=files,
                        source_fingerprint=b.fingerprint(files), tooling_fingerprint=b.fingerprint(files),
                        expires_unix=int(time.time()) + 3600, authorization_policy=b.AUTHORIZATION_POLICY,
                        smoke_policy='read-only-required-designated-message-optional')

                # Derive the exact fixture commit without weakening validation/staging.
                fixture_root = state / 'fixture'
                fixture_root.mkdir()
                _, fixture = fetch(None, fixture_root)
                fetched.clear()
                sha = fixture['commit']
                ci = {'run_id': 12, 'head_sha': sha, 'conclusion': 'success'}

                def launch(app, data, action):
                    self.assertEqual(action, '--start')
                    self.assertEqual(data['ci'], ci)
                    self.assertTrue(data['operator_confirmed'])
                    self.assertEqual(json.loads(pending.read_text())['commit'], sha)
                    self.assertEqual(json.loads((state / 'approval.json').read_text()), data)
                    self.assertEqual(json.loads((app.parent / 'approval.json').read_text()), data)
                    self.assertEqual((state / 'approval.json').stat().st_mode & 0o777, 0o600)
                    b.validate_approval(json.dumps(data), Path(data['candidate']), sha, action)
                    b.verify_copy(app, data)
                    if failure == 'launch_timeout':
                        raise subprocess.TimeoutExpired('fixture-launch', 30)

                response = subprocess.CompletedProcess([], 0,
                    stdout=b'fixture.service' if failure == 'busy' else b'')
                with patch.object(b, 'STATE', state), patch.object(b, 'protected'), \
                        patch.object(b, 'private_bytes', return_value=(b'fixture-secret', None)), \
                        patch.object(b, 'resolve_target', return_value=sha) as resolve, \
                        patch.object(b, 'verify_ci', return_value=ci) as verify, \
                        patch.object(b.sys.stdin, 'isatty', return_value=True), \
                        patch('builtins.input', return_value='DEPLOY'), \
                        patch.object(b, 'release_resources'), \
                        patch.object(b, 'approval_lock', side_effect=contextlib.nullcontext), \
                        patch.object(b.subprocess, 'run', return_value=response) as run, \
                        patch.object(b, 'fetch_candidate', side_effect=fetch), \
                        patch.object(b, 'launch', side_effect=launch) as start, \
                        contextlib.redirect_stdout(io.StringIO()):
                    if failure:
                        expected = subprocess.TimeoutExpired if failure == 'launch_timeout' else b.ReleaseBlocked
                        with self.assertRaises(expected):
                            b.release_command()
                    else:
                        b.release_command()
                resolve.assert_called_once_with('fixture-secret')
                verify.assert_called_once_with(sha, 'fixture-secret')
                self.assertEqual(run.call_count, 1)
                self.assertEqual(run.call_args.args[0][:2], ['/usr/bin/systemctl', 'list-units'])
                self.assertEqual(fetched, [] if failure in ('busy', 'pending') else [sha])
                self.assertEqual(start.call_count, int(failure in (None, 'launch_timeout')))
                self.assertEqual(pending.exists(), failure in ('pending', 'launch_timeout'))
                self.assertEqual((state / 'approval.json').exists(), failure in (None, 'launch_timeout'))

    def test_api_error_does_not_disclose_token(self):
        with patch.object(b.urllib.request, 'urlopen', side_effect=RuntimeError('fixture-secret')):
            with self.assertRaises(b.ReleaseBlocked) as error:
                b.github('/actions/runs', 'fixture-secret')
        self.assertNotIn('fixture-secret', str(error.exception))

    def test_status_dead_controller_never_claims_success(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory)
            logs = state / 'logs'
            logs.mkdir(mode=0o700)
            log = logs / 'sosyospark-deploy-fixture.jsonl'
            log.write_text('{"phase":"build","status":"RUNNING","elapsed_seconds":15}\n')
            log.chmod(0o600)
            result = log.with_suffix('.result.json')
            result.write_text(json.dumps({'status': 'RUNNING', 'migration_applied': 'UNKNOWN'}))
            result.chmod(0o600)
            output = io.StringIO()
            response = type('Response', (), {'returncode': 0, 'stdout': b'inactive\n'})()
            with patch.object(b, 'STATE', state), patch.object(b, 'protected'), \
                    patch.object(b.subprocess, 'run', return_value=response), contextlib.redirect_stdout(output):
                b.status_command()
            self.assertEqual(json.loads(output.getvalue())['state'], 'UNKNOWN')
            self.assertEqual(json.loads(result.read_text())['status'], 'RUNNING')

    def test_status_latest_and_exact_attempt_operator_summary(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory)
            logs = state / 'logs'
            logs.mkdir(mode=0o700)
            attempts = {
                'sosyospark-deploy-20260920T100000Z-old': {
                    'status': 'SUCCESS', 'release_path': 'NO_CHANGE',
                    'failure_phase': None, 'failure_reason': None, 'cutover': False,
                    'rollback': 'NOT_ATTEMPTED', 'recovery': 'NOT_REQUIRED',
                    'current_release': '/opt/sosyospark/releases/old/app'},
                'sosyospark-deploy-20260920T110000Z-new': {
                    'status': 'FAIL', 'classification': 'WORKER_ONLY',
                    'failure_phase': 'worker_readiness', 'failure_reason': 'worker_failed',
                    'cutover': True, 'rollback': 'FAILED_OR_REJECTED',
                    'recovery': 'OPERATOR_REQUIRED',
                    'current_release': '/opt/sosyospark/releases/new/app'},
            }
            for attempt, data in attempts.items():
                log = logs / (attempt + '.jsonl')
                log.write_text(json.dumps({'phase': 'deployment', 'status': data['status']}) + '\n')
                log.chmod(0o600)
                result = log.with_suffix('.result.json')
                result.write_text(json.dumps(data))
                result.chmod(0o600)
            response = type('Response', (), {'returncode': 0, 'stdout': b'inactive\n'})()
            with patch.object(b, 'STATE', state), patch.object(b, 'protected'), \
                    patch.object(b.subprocess, 'run', return_value=response):
                latest = io.StringIO()
                with contextlib.redirect_stdout(latest):
                    b.status_command()
                historical = io.StringIO()
                with contextlib.redirect_stdout(historical):
                    b.status_command('sosyospark-deploy-20260920T100000Z-old')
            latest = json.loads(latest.getvalue())
            historical = json.loads(historical.getvalue())
            self.assertEqual(latest['attempt'], 'sosyospark-deploy-20260920T110000Z-new')
            self.assertEqual(latest['state'], 'FAIL')
            self.assertEqual(latest['classification'], 'WORKER_ONLY')
            self.assertEqual(latest['failure_phase'], 'worker_readiness')
            self.assertEqual(latest['failure_reason'], 'worker_failed')
            self.assertTrue(latest['cutover'])
            self.assertEqual(latest['rollback'], 'FAILED_OR_REJECTED')
            self.assertEqual(latest['recovery'], 'OPERATOR_REQUIRED')
            self.assertEqual(latest['current_release'], '/opt/sosyospark/releases/new/app')
            self.assertEqual(historical['attempt'], 'sosyospark-deploy-20260920T100000Z-old')
            self.assertEqual(historical['state'], 'SUCCESS')
            self.assertEqual(historical['classification'], 'NO_CHANGE')
            self.assertFalse(historical['cutover'])
            self.assertEqual(historical['recovery'], 'NOT_REQUIRED')

    def test_status_uses_event_classification_and_rejects_missing_attempt(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory)
            logs = state / 'logs'
            logs.mkdir(mode=0o700)
            attempt = 'sosyospark-deploy-fixture'
            log = logs / (attempt + '.jsonl')
            log.write_text('{"phase":"change_detection","status":"PASS","classification":"WEB_ONLY"}\n')
            log.chmod(0o600)
            result = log.with_suffix('.result.json')
            result.write_text(json.dumps({'status': 'RUNNING', 'cutover': False,
                'rollback': 'NOT_ATTEMPTED', 'recovery': 'NOT_REQUIRED'}))
            result.chmod(0o600)
            response = type('Response', (), {'returncode': 0, 'stdout': b'active\n'})()
            output = io.StringIO()
            with patch.object(b, 'STATE', state), patch.object(b, 'protected'), \
                    patch.object(b.subprocess, 'run', return_value=response), \
                    contextlib.redirect_stdout(output):
                b.status_command(attempt)
                with self.assertRaisesRegex(b.ReleaseBlocked, 'ATTEMPT_NOT_FOUND'):
                    b.status_command('sosyospark-deploy-missing')
            self.assertEqual(json.loads(output.getvalue())['classification'], 'WEB_ONLY')

    def test_status_rejects_path_traversal(self):
        with patch.object(b, 'protected'):
            with self.assertRaises(b.ReleaseBlocked):
                b.status_command('../../secret')


if __name__ == '__main__':
    unittest.main()