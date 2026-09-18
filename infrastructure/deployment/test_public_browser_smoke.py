"""Isolated smoke orchestration/protocol tests; no production HTTP or DB."""
import io
import json
import subprocess
import unittest
from unittest.mock import Mock, patch

import smoke
import detached


class BrowserSmokeTests(unittest.TestCase):
    def test_real_event_logger_accepts_closed_browser_evidence(self):
        stream = io.StringIO()
        event = detached.Events(stream)
        event('public_browser_smoke', 'FAIL', endpoint='edge', http_status=403,
              classification='SMOKE_INFRASTRUCTURE', evidence='browser_signature_banned')
        self.assertEqual(json.loads(stream.getvalue())['evidence'], 'browser_signature_banned')
        event('validate_web', 'FAIL', evidence='browser_unavailable',
              validation_reason='readiness_timeout', last_validation_reason='listener_not_ready')
        row = json.loads(stream.getvalue().splitlines()[-1])
        self.assertEqual(row['validation_reason'], 'readiness_timeout')
        self.assertEqual(row['last_validation_reason'], 'listener_not_ready')
        with self.assertRaisesRegex(ValueError, 'Unsafe'):
            event('public_browser_smoke', 'FAIL', evidence='private response text')
        with self.assertRaisesRegex(ValueError, 'Unsafe'):
            event('validate_web', 'FAIL', validation_reason='private response text')

    def test_local_uses_loopback_and_no_redirects(self):
        opener = Mock()
        responses = []
        for body in ({'authenticated': True, 'user': {'platformRole': 'super_admin'}},
                     {'users': [], 'nextCursor': None}):
            response = io.BytesIO(json.dumps(body).encode())
            response.code = 200
            responses.append(response)
        opener.open.side_effect = responses
        smoke.local_check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock(), opener, lambda _: 'PASS')
        for call in opener.open.call_args_list:
            self.assertTrue(call.args[0].full_url.startswith('http://127.0.0.1:4000/api/v1/'))
        self.assertIsNone(smoke.NoRedirect().redirect_request())

    def test_separate_lanes_and_no_public_fallback(self):
        event = Mock()
        with patch.object(smoke, 'local_check') as local, patch.object(smoke, 'public_browser_check') as public:
            public.side_effect = smoke.SmokeFailure('SMOKE_INFRASTRUCTURE')
            with self.assertRaises(smoke.SmokeFailure):
                smoke.check({}, event)
            local.assert_called_once()
            public.assert_called_once()
            local.call_args.args[1]('smoke_session', 'PASS', classification='PASS')
            self.assertEqual(event.call_args.args[0], 'local_smoke_session')

    def test_local_failure_never_calls_browser(self):
        with patch.object(smoke, 'local_check', side_effect=smoke.SmokeFailure('CREDENTIAL_FAILURE')), \
                patch.object(smoke, 'public_browser_check') as public:
            with self.assertRaises(smoke.SmokeFailure):
                smoke.check({}, Mock())
            public.assert_not_called()

    def test_browser_protocol_and_secret_redaction(self):
        good = dict(classification='PASS', endpoint='admin_users', status=200, evidence='browser_contracts')
        blocked = dict(classification='SMOKE_INFRASTRUCTURE', endpoint='session', status=403,
                       evidence='browser_signature_banned')
        for code, report, passes in [(0, good, True), (1, blocked, False),
                (1, good, False), (0, dict(good, token='secret'), False),
                (0, dict(good, endpoint='session'), False), (0, [], False)]:
            event = Mock()
            with self.subTest(report=report), patch.object(smoke.subprocess, 'run', return_value=
                    subprocess.CompletedProcess([], code, json.dumps(report).encode(), b'private-token')) as child:
                if passes:
                    smoke.public_browser_check({'ADMIN_SMOKE_SESSION_TOKEN': 'private-token'}, event)
                else:
                    with self.assertRaisesRegex(smoke.SmokeFailure, 'SMOKE_INFRASTRUCTURE'):
                        smoke.public_browser_check({'ADMIN_SMOKE_SESSION_TOKEN': 'private-token'}, event)
                self.assertNotIn('private-token', str(child.call_args.args))
                self.assertNotIn('private-token', str(child.call_args.kwargs['env']))
                self.assertNotIn('private-token', str(event.call_args_list))
                self.assertNotIn('input', child.call_args.kwargs)
                self.assertEqual(child.call_args.kwargs['timeout'], 85)
                self.assertEqual(child.call_args.args[0], ['/usr/bin/python3', '-B',
                    '/opt/sosyospark-smoke-runner/run-public.py', '--approved-live'])

    def test_inaccessible_release_tree_is_never_used_or_widened(self):
        good = dict(classification='PASS', endpoint='admin_users', status=200,
                    evidence='browser_contracts')
        with patch.object(smoke.Path, 'resolve', side_effect=AssertionError('release tree accessed')), \
                patch.object(smoke.os, 'chmod', create=True) as chmod, \
                patch.object(smoke.os, 'chown', create=True) as chown, \
                patch.object(smoke.subprocess, 'run', return_value=subprocess.CompletedProcess(
                    [], 0, json.dumps(good).encode(), b'')) as child:
            smoke.public_browser_check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock())
        chmod.assert_not_called()
        chown.assert_not_called()
        self.assertNotIn('/opt/sosyospark/releases', str(child.call_args))

    def test_browser_readiness_uses_smoke_user_and_fails_closed(self):
        for code, output, passes in [(0, b'{"readiness":"PASS"}', True),
                                     (1, b'{"readiness":"FAIL"}', False),
                                     (0, b'bad json', False)]:
            event = Mock()
            with self.subTest(code=code, output=output), patch.object(
                    smoke.subprocess, 'run', return_value=subprocess.CompletedProcess(
                        [], code, output, b'private diagnostic')) as child:
                if passes:
                    smoke.browser_readiness_check(event)
                else:
                    with self.assertRaisesRegex(smoke.SmokeFailure, 'SMOKE_INFRASTRUCTURE'):
                        smoke.browser_readiness_check(event)
                command = child.call_args.args[0]
                self.assertEqual(command[:4], ['/usr/sbin/runuser', '-u', 'sosyospark-smoke', '--'])
                self.assertIn('/opt/sosyospark-smoke-runner/browser-readiness.mjs', command)
                self.assertNotIn('/opt/sosyospark/releases', str(child.call_args))
                self.assertNotIn('private diagnostic', str(event.call_args_list))

    def test_readiness_script_checks_import_path_launch_and_close(self):
        source = smoke.Path(__file__).with_name('browser-readiness.mjs').read_text()
        for contract in ["from 'playwright'", 'chromium.executablePath()',
                         'await access(browserPath)', "channel: 'chromium'",
                         'chromiumSandbox: true', 'await browser.close()']:
            self.assertIn(contract, source)
        self.assertNotIn('sosyospark.com', source)
        self.assertNotIn('ADMIN_SMOKE_SESSION_TOKEN', source)

    def test_timeout_fails_closed(self):
        with patch.object(smoke.subprocess, 'run', side_effect=subprocess.TimeoutExpired('node', 85)):
            with self.assertRaisesRegex(smoke.SmokeFailure, 'SMOKE_INFRASTRUCTURE'):
                smoke.public_browser_check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, Mock())

    def test_bad_token_never_starts_browser(self):
        with patch.object(smoke.subprocess, 'run') as child:
            with self.assertRaisesRegex(smoke.SmokeFailure, 'CREDENTIAL_FAILURE'):
                smoke.public_browser_check({'ADMIN_SMOKE_SESSION_TOKEN': 'bad\n'}, Mock())
            child.assert_not_called()