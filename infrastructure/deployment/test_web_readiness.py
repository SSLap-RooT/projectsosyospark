"""Web başlangıç yarışı; bütün süreç, saat ve HTTP erişimleri sahtedir."""
from contextlib import ExitStack
import io
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

import deploy
import detached


class WebReadinessTests(unittest.TestCase):
    def setUp(self):
        self.now = 0.0
        self.process_at = self.listen_at = self.ready_at = 0
        self.state = 'active'
        self.pid = self.owner = '12'
        self.launcher = '10'
        self.restarts = '0'
        self.invocation = 'a' * 32
        self.cgroup = '/system.slice/sosyospark-web.service'
        self.cwd = Path('/fixture/app/apps/web')
        self.status = b'200'
        self.curl_code = 0
        self.calls = []
        self.http_calls = []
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
        if path.parent.name == self.pid and self.now >= self.process_at:
            return b'next-server (v15)\0'
        return b'launcher\0'

    def command(self, args, cwd=None, timeout=120):
        if args[:2] == ['systemctl', 'restart']:
            self.assertEqual(args[2], deploy.SERVICES['web'])
            return ''
        self.calls.append((self.now, timeout))
        if args[:2] == ['systemctl', 'show']:
            self.assertEqual(args[2], deploy.SERVICES['web'])
            return (f'MainPID={self.launcher}\nNRestarts={self.restarts}\nInvocationID={self.invocation}'
                    f'\nControlGroup={self.cgroup}\nActiveState={self.state}\nSubState=running')
        if args[0] == 'ss':
            self.assertEqual(args[-1], 'sport = :3000')
            return '' if self.now < self.listen_at else f'LISTEN users:(("node",pid={self.owner},fd=1))'
        raise AssertionError('Beklenmeyen harici komut')

    def request(self, args, **kwargs):
        self.assertEqual(args[0], 'curl')
        self.assertEqual(args[-1], 'http://127.0.0.1:3000/')
        self.http_calls.append((self.now, kwargs['timeout']))
        code = 7 if self.now < self.ready_at else self.curl_code
        return subprocess.CompletedProcess(args, code, self.status, b'fixture-secret')

    def events(self, status):
        rows = [json.loads(line) for line in self.log.getvalue().splitlines()]
        self.assertEqual([(row['phase'], row['status']) for row in rows],
                         [('restart_web', 'START'), ('restart_web', 'PASS'),
                          ('validate_web', 'START'), ('validate_web', status)])
        self.assertNotIn('fixture-secret', self.log.getvalue())
        if status == 'FAIL':
            self.assertIn(rows[-1]['validation_reason'], detached.WEB_VALIDATION_REASONS)

    def failure_reason(self):
        return json.loads(self.log.getvalue().splitlines()[-1])['validation_reason']

    def test_production_web_delayed_startup_passes_validate_web(self):
        # 01:12:24 restart/validate, 01:12:27 next-server, 01:12:30 Ready.
        self.process_at = 3
        self.listen_at = self.ready_at = 6
        self.ops.restart('web')
        self.events('PASS')
        self.assertEqual(self.http_calls[0][0], 6)
        self.assertEqual(self.now, 16)  # Ready ardından 10 saniye kararlılık.

    def test_production_web_restart_transition_eventually_passes_validate_web(self):
        # Restart döndü; ilk systemd örneğinde MainPID henüz yayımlanmamış.
        # Bu fixture olayın eksik ilk PID örneğini kanıtladığını iddia etmez.
        self.launcher = '0'
        self.process_at = 3
        self.listen_at = self.ready_at = 6
        def sleep(seconds):
            self.advance(seconds)
            if self.now >= 3:
                self.launcher = '10'
        with patch.object(detached.time, 'sleep', side_effect=sleep):
            self.ops.restart('web')
        self.events('PASS')
        self.assertEqual(self.http_calls[0][0], 6)
        self.assertEqual(self.now, 16)

    def test_initial_no_listener_then_ready_passes(self):
        self.listen_at = self.ready_at = 6
        self.ops.restart('web')
        self.events('PASS')
        self.assertEqual(self.http_calls[0][0], 6)
        self.assertEqual(self.now, 16)

    def test_missing_main_pid_times_out_with_reason(self):
        self.launcher = '0'
        with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
            self.ops.restart('web')
        self.events('FAIL')
        row = json.loads(self.log.getvalue().splitlines()[-1])
        self.assertEqual(row['validation_reason'], 'readiness_timeout')
        self.assertEqual(row['last_validation_reason'], 'main_pid_not_ready')
        self.assertEqual(self.now, detached.WEB_STARTUP_TIMEOUT)
        self.assertFalse(self.http_calls)

    def test_main_pid_zero_after_launcher_seen_fails_without_more_retry(self):
        self.listen_at = 6
        def sleep(seconds):
            self.advance(seconds)
            self.launcher = '0'
        with patch.object(detached.time, 'sleep', side_effect=sleep):
            with self.assertRaises((ValueError, deploy.ActivationFailure)):
                self.ops.restart('web')
        self.events('FAIL')
        self.assertEqual(self.now, 1)

    def test_missing_main_pid_does_not_hide_invalid_restart_evidence(self):
        self.launcher = '0'
        self.restarts = 'invalid'
        with self.assertRaises(ValueError):
            self.ops.restart('web')
        self.events('FAIL')
        self.sleep.assert_not_called()

    def test_invocation_change_while_main_pid_pending_fails(self):
        self.launcher = '0'
        def sleep(seconds):
            self.advance(seconds)
            self.invocation = 'b' * 32
        with patch.object(detached.time, 'sleep', side_effect=sleep):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'changed'):
                self.ops.restart('web')
        self.events('FAIL')
        self.assertEqual(self.now, 1)

    def test_failure_reasons_are_allowlisted_and_secret_free(self):
        for attr, value, reason in (
                ('state', 'failed', 'service_not_running'),
                ('cwd', Path('/fixture/old/apps/web'), 'release_identity_mismatch'),
                ('owner', '99', 'listener_identity_mismatch'),
                ('status', b'503', 'http_not_ready'),
                ('curl_code', 2, 'http_not_ready')):
            old = getattr(self, attr)
            setattr(self, attr, value)
            with self.subTest(attribute=attr), self.assertRaises((RuntimeError, ValueError)):
                self.ops.restart('web')
            self.assertEqual(self.failure_reason(), reason)
            self.assertNotIn('fixture-secret', self.log.getvalue())
            setattr(self, attr, old)
        self.sleep.assert_not_called()

    def test_unknown_exception_text_is_not_logged(self):
        with patch.object(detached, 'strict_health', side_effect=RuntimeError('fixture-secret')):
            with self.assertRaises(RuntimeError):
                self.ops.restart('web')
        self.events('FAIL')
        self.assertEqual(self.failure_reason(), 'validation_error')

    def test_log_rejects_unapproved_reason_values(self):
        for key in ('validation_reason', 'last_validation_reason'):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, 'Unsafe log metadata'):
                detached.Events(self.log)('validate_web', 'FAIL', **{key: 'fixture-secret'})
        self.assertEqual(self.log.getvalue(), '')

    def test_wrong_release_after_delayed_startup_fails(self):
        self.process_at = 3
        self.cwd = Path('/fixture/old/apps/web')
        with self.assertRaisesRegex(ValueError, 'release'):
            self.ops.restart('web')
        self.events('FAIL')
        self.assertEqual(self.failure_reason(), 'release_identity_mismatch')
        self.assertEqual(self.now, 3)
        self.assertFalse(self.http_calls)

    def test_six_to_ten_second_startup_passes(self):
        for delay in (6, 8, 10):
            with self.subTest(delay=delay):
                self.now = 0
                self.process_at = 3
                self.listen_at = self.ready_at = delay
                detached.strict_health('web', Path('/fixture/app'))
                self.assertEqual(self.now, delay + 10)

    def test_connection_refused_then_ready_passes(self):
        self.ready_at = 3
        detached.web_readiness(Path('/fixture/app'))
        self.assertEqual(self.now, 3)
        self.assertEqual(len(self.http_calls), 4)

    def test_transient_transport_failures_retry(self):
        for code in (7, 28, 52, 56):
            with self.subTest(code=code):
                self.now = 0
                def request(args, **kwargs):
                    return subprocess.CompletedProcess(args, code if self.now < 2 else 0, b'200', b'')
                with patch.object(deploy.subprocess, 'run', side_effect=request):
                    detached.web_readiness(Path('/fixture/app'))
                self.assertEqual(self.now, 2)

    def test_ready_immediately_has_no_startup_sleep(self):
        detached.web_readiness(Path('/fixture/app'))
        self.sleep.assert_not_called()

    def test_process_death_or_identity_change_fails_without_retry(self):
        self.listen_at = 10
        for attr, value in (('state', 'failed'), ('pid', '13'), ('process_at', 100),
                            ('launcher', '13'), ('restarts', '1'), ('invocation', 'b' * 32)):
            with self.subTest(attribute=attr):
                self.now = 0
                old = getattr(self, attr)
                def sleep(seconds):
                    self.advance(seconds)
                    setattr(self, attr, value)
                with patch.object(detached.time, 'sleep', side_effect=sleep):
                    with self.assertRaises(deploy.ActivationFailure):
                        detached.web_readiness(Path('/fixture/app'))
                setattr(self, attr, old)
                self.assertEqual(self.now, 1)

    def test_dead_service_at_first_sample_fails_immediately(self):
        for state in ('inactive', 'failed', 'deactivating'):
            self.state = state
            with self.subTest(state=state), self.assertRaises(deploy.ActivationFailure):
                detached.web_readiness(Path('/fixture/app'))
        self.sleep.assert_not_called()

    def test_activating_launcher_then_ready_passes(self):
        self.state = 'activating'
        def sleep(seconds):
            self.advance(seconds)
            self.state = 'active'
        with patch.object(detached.time, 'sleep', side_effect=sleep):
            detached.web_readiness(Path('/fixture/app'))
        self.assertEqual(self.now, 1)

    def test_wrong_release_identity_fails_immediately(self):
        self.cwd = Path('/fixture/old/apps/web')
        with self.assertRaisesRegex(ValueError, 'release'):
            self.ops.restart('web')
        self.events('FAIL')
        self.sleep.assert_not_called()
        self.assertFalse(self.http_calls)

    def test_wrong_or_shared_port_owner_fails_immediately(self):
        for owner in ('99', '12,fd=1),("node",pid=99'):
            self.owner = owner
            with self.subTest(owner=owner), self.assertRaisesRegex(ValueError, 'Port'):
                detached.web_readiness(Path('/fixture/app'))
        self.sleep.assert_not_called()
        self.assertFalse(self.http_calls)

    def test_invalid_process_evidence_fails_immediately(self):
        for attr, value in (('cgroup', '/wrong'), ('invocation', 'invalid'),
                            ('launcher', '99'), ('restarts', 'invalid')):
            old = getattr(self, attr)
            setattr(self, attr, value)
            with self.subTest(attribute=attr), self.assertRaises(ValueError):
                detached.web_readiness(Path('/fixture/app'))
            setattr(self, attr, old)
        self.sleep.assert_not_called()

    def test_never_ready_fails_at_monotonic_deadline(self):
        self.ready_at = float('inf')
        with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
            self.ops.restart('web')
        self.events('FAIL')
        self.assertEqual(self.now, detached.WEB_STARTUP_TIMEOUT)
        for started, timeout in self.calls + self.http_calls:
            self.assertLessEqual(started + timeout, detached.WEB_STARTUP_TIMEOUT)

    def test_missing_process_or_listener_exhausts_deadline(self):
        for attr in ('process_at', 'listen_at'):
            self.now = 0
            setattr(self, attr, float('inf'))
            with self.subTest(attribute=attr), self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
                detached.web_readiness(Path('/fixture/app'))
            setattr(self, attr, 0)
            self.assertEqual(self.now, detached.WEB_STARTUP_TIMEOUT)
        self.assertFalse(self.http_calls)

    def test_permanent_http_protocol_or_config_error_fails_immediately(self):
        for code, status in ((0, b'401'), (0, b'404'), (0, b'500'), (0, b'503'),
                             (0, b'invalid'), (2, b'000'), (35, b'000'), (47, b'302')):
            self.curl_code, self.status = code, status
            with self.subTest(code=code, status=status), self.assertRaises((RuntimeError, ValueError)):
                detached.web_readiness(Path('/fixture/app'))
        self.sleep.assert_not_called()

    def test_slow_request_timeout_and_late_success_cannot_pass(self):
        for late_success in (False, True):
            self.now = 0
            def request(args, **kwargs):
                if late_success:
                    self.now = detached.WEB_STARTUP_TIMEOUT
                    return subprocess.CompletedProcess(args, 0, b'200', b'')
                self.advance(kwargs['timeout'])
                raise subprocess.TimeoutExpired(args, kwargs['timeout'])
            with patch.object(deploy.subprocess, 'run', side_effect=request):
                with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
                    detached.web_readiness(Path('/fixture/app'))
            self.assertEqual(self.now, detached.WEB_STARTUP_TIMEOUT)

    def test_identity_change_during_http_cannot_pass(self):
        def request(args, **kwargs):
            self.pid = self.owner = '13'
            return subprocess.CompletedProcess(args, 0, b'200', b'')
        with patch.object(deploy.subprocess, 'run', side_effect=request):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'changed'):
                self.ops.restart('web')
        self.events('FAIL')

    def test_restart_during_stability_observation_fails(self):
        def sleep(seconds):
            self.advance(seconds)
            self.pid = self.owner = '13'
        with patch.object(detached.time, 'sleep', side_effect=sleep):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'restarted'):
                self.ops.restart('web')
        self.events('FAIL')


if __name__ == '__main__':
    unittest.main()