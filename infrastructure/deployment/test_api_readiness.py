"""API başlangıç yarışı: sahte clock, süreç dosyaları ve komutlar; production erişimi yok."""
from contextlib import ExitStack
import io
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

import deploy
import detached


class ApiReadinessTests(unittest.TestCase):
    def setUp(self):
        self.now = 0.0
        self.process_at = 0
        self.listen_at = 0
        self.ready_at = 0
        self.state = 'active'
        self.runtime_pid = '12'
        self.owner = '12'
        self.cwd = Path('/fixture/app/apps/api')
        self.http_status = 200
        self.curl_code = 0
        self.http_calls = []
        self.command_timeouts = []
        self.log = io.StringIO()
        self.ops = detached.FirstProduction(detached.Events(self.log))
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(patch.object(detached, 'BASE', Path('/fixture')))
        stack.enter_context(patch.object(detached.time, 'monotonic', side_effect=lambda: self.now))
        self.sleep = stack.enter_context(patch.object(detached.time, 'sleep', side_effect=self.advance))
        stack.enter_context(patch.object(deploy, 'run', side_effect=self.command))
        stack.enter_context(patch.object(deploy.subprocess, 'run', side_effect=self.request))
        stack.enter_context(patch.object(Path, 'read_text', return_value='10 12 13'))
        stack.enter_context(patch.object(Path, 'read_bytes', autospec=True, side_effect=self.cmdline))
        stack.enter_context(patch.object(Path, 'resolve', autospec=True,
                                        side_effect=lambda p: self.cwd if str(p).startswith('/proc/')
                                        else Path('/fixture/app')))
        stack.enter_context(patch.object(detached.os, 'readlink', return_value='/usr/bin/node'))

    def advance(self, seconds):
        self.now += seconds

    def cmdline(self, path):
        if path.parent.name == self.runtime_pid and self.now >= self.process_at:
            return b'node\0dist/main.js\0'
        return b'launcher\0'

    def command(self, args, cwd=None, timeout=120):
        if args[:2] == ['systemctl', 'restart']:
            self.assertEqual(args[2], deploy.SERVICES['api'])
            return ''
        self.command_timeouts.append((self.now, timeout))
        if args[:2] == ['systemctl', 'show']:
            return ('MainPID=10\nNRestarts=0\nInvocationID=' + 'a' * 32 +
                    '\nControlGroup=/system.slice/sosyospark-api.service\nActiveState=' +
                    self.state + '\nSubState=running')
        if args[0] == 'ss':
            return '' if self.now < self.listen_at else 'LISTEN users:(("node",pid=' + self.owner + ',fd=1))'
        raise AssertionError('Beklenmeyen harici komut')

    def request(self, args, **kwargs):
        self.assertEqual(args[0], 'curl')
        self.http_calls.append((self.now, args[-1], kwargs['timeout']))
        code = 503 if self.now < self.ready_at else self.http_status
        return subprocess.CompletedProcess(args, self.curl_code, str(code).encode(), b'fixture-secret')

    def events(self, status):
        rows = [json.loads(line) for line in self.log.getvalue().splitlines()]
        self.assertEqual([(row['phase'], row['status']) for row in rows],
                         [('restart_api', 'START'), ('restart_api', 'PASS'),
                          ('validate_api', 'START'), ('validate_api', status)])
        for row in rows:
            self.assertEqual(set(row), {'time', 'phase', 'status', 'release_id'})
        self.assertNotIn('fixture-secret', self.log.getvalue())

    def test_production_nine_second_startup_passes_validate_api(self):
        # 12:53:09 validation, 12:53:12 süreç, 12:53:18 listen + ready.
        self.process_at = 3
        self.listen_at = self.ready_at = 9
        self.ops.restart('api')
        self.events('PASS')
        self.assertEqual(self.http_calls[0][0], 9)
        self.assertEqual(self.now, 19)  # Mevcut 10 saniyelik kararlılık contract'ı korunur.
        self.assertEqual([url.rsplit('/api/v1/', 1)[1] for _, url, _ in self.http_calls],
                         ['health/live', 'health/ready', 'auth/session'])

    def test_never_ready_fails_at_monotonic_deadline(self):
        self.ready_at = float('inf')
        with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
            self.ops.restart('api')
        self.events('FAIL')
        self.assertEqual(self.now, detached.API_STARTUP_TIMEOUT)
        self.assertEqual(len(self.http_calls), detached.API_STARTUP_TIMEOUT)
        for started, timeout in self.command_timeouts + [(t, limit) for t, _, limit in self.http_calls]:
            self.assertLessEqual(started + timeout, detached.API_STARTUP_TIMEOUT)

    def test_ready_immediately_has_no_startup_sleep(self):
        detached.api_readiness(Path('/fixture/app'))
        self.sleep.assert_not_called()
        self.assertEqual(self.now, 0)
        self.assertEqual(len(self.http_calls), 3)

    def test_non_200_readiness_retries_then_passes(self):
        self.ready_at = 3
        original = self.request
        def request(args, **kwargs):
            if not args[-1].endswith('/health/ready'):
                return subprocess.CompletedProcess(args, 0, b'200', b'')
            return original(args, **kwargs)
        with patch.object(deploy.subprocess, 'run', side_effect=request):
            detached.api_readiness(Path('/fixture/app'))
        self.assertEqual(self.now, 3)

    def test_ten_second_delayed_startup(self):
        self.process_at = self.listen_at = self.ready_at = 10
        self.ops.restart('api')
        self.events('PASS')
        self.assertEqual(self.now, 20)

    def test_permanent_http_status_is_not_retried(self):
        for status in (400, 403, 404, 429, 500):
            with self.subTest(status=status):
                self.http_status = status
                with self.assertRaisesRegex(deploy.ActivationFailure, 'HTTP status'):
                    detached.api_readiness(Path('/fixture/app'))
                self.assertEqual(self.now, 0)

    def test_shared_listener_is_rejected_for_api_too(self):
        self.owner = '12,fd=1)),(("node",pid=99'
        with self.assertRaisesRegex(ValueError, 'shared'):
            detached.api_readiness(Path('/fixture/app'))
        self.sleep.assert_not_called()

    def test_transient_transport_errors_retry_then_pass(self):
        for code in (7, 28, 52, 56):
            with self.subTest(code=code):
                self.now = 0
                def request(args, **kwargs):
                    return subprocess.CompletedProcess(args, code if self.now < 3 else 0, b'200', b'')
                with patch.object(deploy.subprocess, 'run', side_effect=request):
                    detached.api_readiness(Path('/fixture/app'))
                self.assertEqual(self.now, 3)

    def test_slow_requests_are_bounded_and_never_pass_after_deadline(self):
        def request(args, **kwargs):
            self.advance(kwargs['timeout'])
            raise subprocess.TimeoutExpired(args, kwargs['timeout'])
        with patch.object(deploy.subprocess, 'run', side_effect=request):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
                self.ops.restart('api')
        self.assertEqual(self.now, detached.API_STARTUP_TIMEOUT)
        self.events('FAIL')

    def test_successful_response_at_deadline_cannot_false_pass(self):
        def request(args, **kwargs):
            self.now = detached.API_STARTUP_TIMEOUT
            return subprocess.CompletedProcess(args, 0, b'200', b'')
        with patch.object(deploy.subprocess, 'run', side_effect=request):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
                self.ops.restart('api')
        self.events('FAIL')

    def test_missing_runtime_or_listener_exhausts_deadline(self):
        for attribute in ('process_at', 'listen_at'):
            with self.subTest(attribute=attribute):
                self.now = 0
                setattr(self, attribute, float('inf'))
                with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
                    detached.api_readiness(Path('/fixture/app'))
                setattr(self, attribute, 0)
                self.assertEqual(self.now, detached.API_STARTUP_TIMEOUT)
        self.assertFalse(self.http_calls)

    def test_runtime_security_evidence_is_not_retried(self):
        original = self.command
        for old, new in (('ControlGroup=/system.slice/sosyospark-api.service', 'ControlGroup=/wrong'),
                         ('InvocationID=' + 'a' * 32, 'InvocationID=invalid'),
                         ('MainPID=10', 'MainPID=99'), ('NRestarts=0', 'NRestarts=invalid')):
            with self.subTest(evidence=old):
                def command(args, *a, **kwargs):
                    return original(args, *a, **kwargs).replace(old, new)
                with patch.object(deploy, 'run', side_effect=command), self.assertRaises(ValueError):
                    detached.api_readiness(Path('/fixture/app'))
        self.sleep.assert_not_called()
        self.assertFalse(self.http_calls)

    def test_launcher_invocation_or_restart_count_change_fails(self):
        self.listen_at = 9
        original = self.command
        for old, new in (('MainPID=10', 'MainPID=13'), ('NRestarts=0', 'NRestarts=1'),
                         ('InvocationID=' + 'a' * 32, 'InvocationID=' + 'b' * 32)):
            with self.subTest(evidence=old):
                self.now = 0
                def command(args, *a, **kwargs):
                    result = original(args, *a, **kwargs)
                    return result.replace(old, new) if self.now else result
                with patch.object(deploy, 'run', side_effect=command):
                    with self.assertRaisesRegex(deploy.ActivationFailure, 'changed'):
                        detached.api_readiness(Path('/fixture/app'))
                self.assertEqual(self.now, 1)

    def test_inactive_or_failed_service_cannot_pass(self):
        for state in ('inactive', 'failed'):
            with self.subTest(state=state):
                self.now = 0
                self.state = state
                with self.assertRaisesRegex(deploy.ActivationFailure, 'not starting or running'):
                    detached.api_readiness(Path('/fixture/app'))
                self.assertEqual(self.now, 0)
        self.assertFalse(self.http_calls)

    def test_wrong_release_or_port_owner_is_immediate_failure(self):
        for attribute, value in (('cwd', Path('/fixture/old/apps/api')), ('owner', '99')):
            with self.subTest(attribute=attribute):
                old = getattr(self, attribute)
                setattr(self, attribute, value)
                with self.assertRaises(ValueError):
                    detached.api_readiness(Path('/fixture/app'))
                setattr(self, attribute, old)
        self.sleep.assert_not_called()
        self.assertFalse(self.http_calls)

    def test_process_death_or_replacement_during_startup_is_hard_failure(self):
        self.listen_at = 9
        for attribute, value in (('state', 'failed'), ('runtime_pid', '13'), ('process_at', 100)):
            with self.subTest(attribute=attribute):
                self.now = 0
                old = getattr(self, attribute)
                def sleep(seconds):
                    self.advance(seconds)
                    setattr(self, attribute, value)
                with patch.object(detached.time, 'sleep', side_effect=sleep):
                    with self.assertRaises(deploy.ActivationFailure):
                        detached.api_readiness(Path('/fixture/app'))
                setattr(self, attribute, old)
                self.assertEqual(self.now, 1)

    def test_nontransient_command_failure_is_not_swallowed(self):
        self.curl_code = 2
        with self.assertRaisesRegex(RuntimeError, 'command failed'):
            self.ops.restart('api')
        self.events('FAIL')
        self.sleep.assert_not_called()

    def test_runtime_restart_during_existing_observation_fails(self):
        def sleep(seconds):
            self.advance(seconds)
            self.runtime_pid = self.owner = '13'
        with patch.object(detached.time, 'sleep', side_effect=sleep):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'restarted'):
                self.ops.restart('api')
        self.events('FAIL')

    def test_worker_routing_and_web_stability_contract(self):
        with patch.object(deploy, 'health') as health, \
                patch.object(detached, 'runtime_sample', return_value=('runtime',)) as sample, \
                patch.object(detached, 'api_readiness') as readiness, \
                patch.object(detached, 'web_readiness', return_value=('runtime',)) as web:
            detached.strict_health('worker', Path('/fixture/app'))
            health.assert_called_once_with('worker', Path('/fixture/app'))
            sample.assert_not_called()
            self.sleep.assert_not_called()
            detached.strict_health('web', Path('/fixture/app'))
            web.assert_called_once_with(Path('/fixture/app'))
            self.assertEqual(sample.call_count, 5)
            self.assertEqual(self.sleep.call_count, 5)
            readiness.assert_not_called()
            sample.side_effect = [('old',), ('new',)]
            with self.assertRaises(deploy.ActivationFailure):
                detached.strict_health('web', Path('/fixture/app'))


if __name__ == '__main__':
    unittest.main()