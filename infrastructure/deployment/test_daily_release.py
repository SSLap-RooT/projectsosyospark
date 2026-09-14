"""Daily entry-point regressions; GitHub/systemd are fixtures, never production."""
import contextlib
import io
import json
import os
from pathlib import Path
import shlex
import subprocess
import tempfile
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
                {'jobs': [{'name': 'Quality gates', 'conclusion': 'success'}]}]):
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
            self.assertEqual(json.loads(output.getvalue())['result']['status'], 'UNKNOWN')
            self.assertEqual(json.loads(result.read_text())['status'], 'RUNNING')

    def test_status_rejects_path_traversal(self):
        with patch.object(b, 'protected'):
            with self.assertRaises(b.ReleaseBlocked):
                b.status_command('../../secret')


if __name__ == '__main__':
    unittest.main()