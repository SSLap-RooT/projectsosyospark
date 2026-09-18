"""Readiness subprocess/protocol regressions; no host credentials, HTTP or DB."""
import io
import json
import signal
import subprocess
import unittest
from unittest.mock import MagicMock, Mock, patch

import detached
import smoke


class BrowserReadinessTests(unittest.TestCase):
    def child(self, code=0, output=None):
        child = MagicMock(returncode=code, pid=12345)
        child.__enter__.return_value = child
        child.communicate.return_value = (output if output is not None else
            b'{"readiness":"PASS","reason":"browser_ready"}', b'private diagnostic')
        return child

    def test_stdin_source_and_isolated_runtime_not_installed_entrypoint(self):
        child = self.child()
        poisoned = {'HOME': '/root', 'PATH': '/missing', 'NODE_PATH': '/release/node_modules',
                    'NODE_OPTIONS': '--require=/private', 'PLAYWRIGHT_BROWSERS_PATH': '/root/cache',
                    'ADMIN_SMOKE_SESSION_TOKEN': 'fixture-private'}
        with patch.dict(smoke.os.environ, poisoned), \
                patch.object(smoke.Path, 'resolve', side_effect=AssertionError('release traversal')), \
                patch.object(smoke.os, 'chmod') as chmod, patch.object(smoke.os, 'chown') as chown, \
                patch.object(smoke, 'credential_verdict') as credential, \
                patch.object(smoke, 'public_browser_check') as public, \
                patch.object(smoke.urllib.request, 'build_opener') as http, \
                patch.object(smoke.subprocess, 'Popen', return_value=child) as launch:
            smoke.browser_readiness_check(Mock())
        self.assertEqual(launch.call_args.args[0], [
            '/usr/sbin/runuser', '-u', 'sosyospark-smoke', '--', '/usr/bin/env', '-i',
            'PATH=/usr/local/bin:/usr/bin:/bin', 'LANG=C.UTF-8',
            'HOME=/opt/sosyospark-smoke-runner/home',
            'PLAYWRIGHT_BROWSERS_PATH=/opt/sosyospark-smoke-runner/browsers',
            '/usr/local/bin/node', '--input-type=module', '-'])
        self.assertEqual(launch.call_args.kwargs, dict(
            cwd=smoke.SMOKE_RUNNER, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.PIPE, start_new_session=True,
            env={'PATH': '/usr/local/bin:/usr/bin:/bin', 'LANG': 'C.UTF-8'}))
        source = smoke.Path(__file__).with_name('browser-readiness.mjs').read_bytes()
        child.communicate.assert_called_once_with(source, timeout=30)
        self.assertNotIn(b'ADMIN_SMOKE_SESSION_TOKEN', source)
        self.assertNotIn(b'sosyospark.com', source)
        self.assertNotIn('/opt/sosyospark/releases', str(launch.call_args))
        for mock in (chmod, chown, credential, public, http):
            mock.assert_not_called()

    def test_closed_reports_and_reasons_are_secret_safe(self):
        good = {'readiness': 'PASS', 'reason': 'browser_ready'}
        cases = [(0, good, 'browser_ready')]
        cases += [(1, {'readiness': 'FAIL', 'reason': reason}, reason)
                  for reason in sorted(smoke.BROWSER_READINESS_CHILD_REASONS)]
        cases += [(code, report, 'readiness_invalid_report') for code, report in (
            (1, good), (0, {'readiness': 'PASS'}), (0, dict(good, token='fixture-private')),
            (0, []), (0, None), (1, {'readiness': 'FAIL', 'reason': 'fixture-private'}),
            (1, {'readiness': 'FAIL', 'reason': []}),
            (0, {'readiness': 'FAIL', 'reason': 'browser_launch_failed'}),
            (-9, good), (1, {'readiness': 'FAIL', 'reason': 'browser_ready'}))]
        for code, report, reason in cases:
            with self.subTest(code=code, report=report):
                self.check_result(self.child(code, json.dumps(report).encode()), reason)
        for output in (b'fixture-private', b'\xff', b'', b'{}\n{}'):
            self.check_result(self.child(1, output), 'readiness_invalid_report')

    def check_result(self, child, reason):
        stream = io.StringIO()
        with patch.object(smoke.subprocess, 'Popen', return_value=child):
            if reason == 'browser_ready':
                smoke.browser_readiness_check(detached.Events(stream))
            else:
                with self.assertRaises(smoke.SmokeFailure) as caught:
                    smoke.browser_readiness_check(detached.Events(stream))
                self.assertEqual(caught.exception.readiness_reason, reason)
                self.assertEqual(str(caught.exception), 'SMOKE_INFRASTRUCTURE')
        record = json.loads(stream.getvalue())
        self.assertEqual(record['readiness_reason'], reason)
        self.assertEqual(record['status'], 'PASS' if reason == 'browser_ready' else 'FAIL')
        self.assertNotIn('private', stream.getvalue())

    def test_source_and_spawn_errors_have_distinct_safe_reasons(self):
        with patch.object(smoke.Path, 'read_bytes', side_effect=FileNotFoundError('private')), \
                patch.object(smoke.subprocess, 'Popen') as launch:
            self.assertEqual(smoke._browser_readiness_reason(), 'readiness_source_unavailable')
            launch.assert_not_called()
        for error, reason in ((FileNotFoundError, 'runner_path_missing'),
                              (PermissionError, 'runner_permission_denied'),
                              (OSError, 'runner_start_failed')):
            with self.subTest(error=error), patch.object(smoke.subprocess, 'Popen',
                                                        side_effect=error('private')):
                self.assertEqual(smoke._browser_readiness_reason(), reason)

    def test_timeout_kills_process_group_and_drains_without_logging(self):
        for gone in (False, True):
            child = self.child()
            child.communicate.side_effect = [subprocess.TimeoutExpired('private', 30), (b'', b'')]
            with self.subTest(gone=gone), patch.object(smoke.os, 'killpg',
                    side_effect=ProcessLookupError if gone else None) as kill:
                self.check_result(child, 'readiness_timeout')
                kill.assert_called_once_with(child.pid, signal.SIGKILL)
                self.assertEqual(child.communicate.call_count, 2)

    def test_logger_rejects_arbitrary_readiness_reason(self):
        with self.assertRaisesRegex(ValueError, 'Unsafe'):
            detached.Events(io.StringIO())('browser_harness_readiness', 'FAIL',
                                          readiness_reason='fixture-private')