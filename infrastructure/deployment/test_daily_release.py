"""Daily entry-point regressions; GitHub/systemd are fixtures, never production."""
import contextlib
import io
import json
from pathlib import Path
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