"""Startup regression tests: mocked commands/sockets, no production mutations."""
from contextlib import ExitStack
from pathlib import Path
import subprocess
import unittest
from unittest.mock import MagicMock, patch

import deploy
import detached


class StartupRaceTests(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.clock = 0
        self.stack.enter_context(patch.object(deploy.time, 'monotonic', side_effect=lambda: self.clock))
        self.sleep = self.stack.enter_context(patch.object(deploy.time, 'sleep', side_effect=self.advance))
        self.run = self.stack.enter_context(patch.object(deploy, 'run', return_value=''))
        self.socket = self.stack.enter_context(patch.object(deploy.socket, 'create_connection'))
        self.http = self.stack.enter_context(patch.object(deploy, 'http'))

    def advance(self, seconds):
        self.clock += seconds

    def test_refused_then_ready_api_and_web(self):
        for kind in ('api', 'web'):
            with self.subTest(kind=kind):
                self.socket.side_effect = [ConnectionRefusedError(), TimeoutError(), MagicMock()]
                deploy.health(kind)
        self.assertEqual(self.sleep.call_count, 4)

    def test_persistent_refusal_is_activation_failure(self):
        self.socket.side_effect = ConnectionRefusedError('private details')
        with self.assertRaisesRegex(deploy.ActivationFailure, 'bounded retries') as error:
            deploy.health('api')
        self.assertNotIn('private', str(error.exception))
        self.assertEqual(self.socket.call_count, 12)
        self.http.assert_not_called()

    def test_http_pending_then_ready(self):
        self.http.side_effect = [deploy.HealthPending('pending'), None, None, None]
        deploy.health('api')
        self.assertEqual(self.sleep.call_count, 1)

    def test_deadline_limits_slow_probes(self):
        def slow(*args, **kwargs):
            self.advance(kwargs['startup_timeout'])
            raise deploy.HealthPending('pending')
        self.http.side_effect = slow
        with self.assertRaises(deploy.ActivationFailure):
            deploy.health('api')
        self.assertEqual(self.clock, 45)

    def test_tool_and_permission_errors_are_not_retried(self):
        for error in (RuntimeError('tool'), PermissionError('permission')):
            with self.subTest(error=type(error).__name__):
                self.run.side_effect = error
                with self.assertRaises(type(error)):
                    deploy.health('api')
        self.sleep.assert_not_called()

    def test_runtime_change_still_fails_stability(self):
        with patch.object(detached, 'api_readiness', return_value=('1', '0', 'a', '2')), \
                patch.object(detached, 'runtime_sample', return_value=('1', '1', 'b', '3')):
            with self.assertRaises(deploy.ActivationFailure):
                detached.strict_health('api', Path('/tmp/selected-release'))


class TransportTests(unittest.TestCase):
    def test_http_status_retry_policy_is_preserved(self):
        for retry in (True, False):
            with self.subTest(retry=retry), patch.object(deploy.subprocess, 'run',
                    return_value=subprocess.CompletedProcess([], 0, b'503', b'private')):
                with self.assertRaises(deploy.ActivationFailure) as error:
                    deploy.http('http://127.0.0.1/', startup_timeout=1, retry_http_status=retry)
                self.assertEqual(isinstance(error.exception, deploy.HealthPending), retry)
                self.assertNotIn('private', str(error.exception))

    def test_only_known_transport_exit_codes_retry(self):
        for code in (7, 28, 52, 56, 2, 60):
            with self.subTest(code=code), patch.object(deploy.subprocess, 'run',
                    return_value=subprocess.CompletedProcess([], code, b'000', b'private')):
                expected = deploy.HealthPending if code in (7, 28, 52, 56) else RuntimeError
                with self.assertRaises(expected) as error:
                    deploy.http('http://127.0.0.1/', startup_timeout=1)
                if code in (2, 60):
                    self.assertNotIsInstance(error.exception, deploy.ActivationFailure)
                self.assertNotIn('private', str(error.exception))

    def test_request_timeout_is_retryable(self):
        with patch.object(deploy.subprocess, 'run', side_effect=subprocess.TimeoutExpired('curl', 1)):
            with self.assertRaises(deploy.HealthPending):
                deploy.http('http://127.0.0.1/', startup_timeout=1)


if __name__ == '__main__':
    unittest.main()