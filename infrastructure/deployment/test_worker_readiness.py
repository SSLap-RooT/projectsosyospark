"""Worker gecikmeli readiness ve kimlik korumaları; production erişimi yok."""
from contextlib import ExitStack
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch

import deploy
import detached
import diagnostics


class WorkerReadinessTests(unittest.TestCase):
    def setUp(self):
        self.now = 0.0
        self.process_at = self.ready_at = 0
        self.state = 'active'
        self.pid = '12'
        self.launcher = '10'
        self.restarts = '0'
        self.invocation = 'a' * 32
        self.cwd = Path('/fixture/app/apps/worker')
        self.error = ''
        self.tail_start = 0
        self.calls = []
        self.log = io.StringIO()
        self.ops = detached.FirstProduction(detached.Events(self.log))
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(patch.object(detached, 'BASE', Path('/fixture')))
        stack.enter_context(patch.object(deploy.time, 'monotonic', side_effect=lambda: self.now))
        self.sleep = stack.enter_context(patch.object(deploy.time, 'sleep', side_effect=self.advance))
        stack.enter_context(patch.object(deploy, 'run', side_effect=self.command))
        stack.enter_context(patch.object(deploy.subprocess, 'run', side_effect=AssertionError('Harici işlem yasak')))
        stack.enter_context(patch.object(Path, 'read_text', return_value='10 12 13'))
        stack.enter_context(patch.object(Path, 'read_bytes', autospec=True, side_effect=self.cmdline))
        stack.enter_context(patch.object(Path, 'resolve', autospec=True,
                                        side_effect=lambda p: self.cwd if str(p).startswith('/proc/')
                                        else Path('/fixture/app')))
        stack.enter_context(patch.object(deploy.os, 'readlink', return_value='/usr/bin/node'))

    def advance(self, seconds):
        self.now += seconds

    def cmdline(self, path):
        return (b'node\0dist/main.js\0' if path.parent.name == self.pid and self.now >= self.process_at
                else b'launcher\0')

    def command(self, args, cwd=None, timeout=120):
        if args[:2] == ['systemctl', 'restart']:
            self.assertEqual(args[2], deploy.SERVICES['worker'])
            return ''
        self.calls.append((self.now, timeout))
        if args[:2] == ['systemctl', 'show']:
            return (f'MainPID={self.launcher}\nNRestarts={self.restarts}\nInvocationID={self.invocation}'
                    f'\nControlGroup=/system.slice/sosyospark-worker.service\nActiveState={self.state}\nSubState=running')
        self.assertEqual(args[0], 'journalctl')
        self.assertIn('_SYSTEMD_INVOCATION_ID=' + self.invocation, args)
        ready = '{"level":30,"msg":"worker_ready"}' if self.now >= self.ready_at else ''
        if '-g' in args:
            # Sunucu tarafı filtre: yalnız eşleşen satırlar döner, satır kırpması yok.
            self.assertIn(deploy.WORKER_READY_MATCH, args)
            if not ready:
                # Gerçek journalctl -g eşleşme bulamazsa exit 1 ile biter.
                raise diagnostics.Failure('COMMAND_FAILED', 1)
            return ready
        self.assertIn('200', args)
        # Son 200 satırlık kuyruk: başlangıç kaydı pencereden taşmış olabilir.
        return (ready if self.ready_at >= self.tail_start else '') + '\n' + self.error

    def test_delayed_worker_ready_after_old_observation_window_passes(self):
        self.process_at = 3
        self.ready_at = 18
        self.ops.restart('worker')
        self.assertEqual(self.now, 28)
        rows = [json.loads(line) for line in self.log.getvalue().splitlines()]
        self.assertEqual([(row['phase'], row['status']) for row in rows],
                         [('restart_worker', 'START'), ('restart_worker', 'PASS'),
                          ('validate_worker', 'START'), ('validate_worker', 'PASS')])

    def test_worker_ready_outside_bounded_journal_tail_still_passes(self):
        # Saatlerdir çalışan sağlıklı worker: worker_ready artık son 200 satırda değil.
        # Kanıt invocation kapsamında aranmazsa sağlıklı worker readiness_timeout verir.
        self.ready_at = 0
        self.now = 15 * 3600
        self.tail_start = self.now - 90 * 60
        deploy.worker_health(Path('/fixture/app'))
        self.assertEqual(self.now, 15 * 3600 + 10)

    def test_worker_without_ready_evidence_anywhere_hits_readiness_timeout(self):
        # Kanıt hiç üretilmemişse retry deadline'a kadar sürer ve güvenli sebep döner.
        self.ready_at = float('inf')
        with self.assertRaises(deploy.ActivationFailure) as caught:
            deploy.worker_health(Path('/fixture/app'))
        self.assertEqual(caught.exception.validation_reason, 'readiness_timeout')
        self.assertEqual(self.now, deploy.WORKER_STARTUP_TIMEOUT)

    def test_worker_error_still_fails_when_ready_evidence_is_old(self):
        # Readiness kanıtı eski olsa da hata taraması zayıflatılmaz.
        self.ready_at = 0
        self.now = 15 * 3600
        self.tail_start = self.now - 90 * 60
        self.error = '{"level":50,"msg":"fixture-secret"}'
        with self.assertRaises(RuntimeError):
            deploy.worker_health(Path('/fixture/app'))
        self.sleep.assert_not_called()
        self.assertNotIn('fixture-secret', self.log.getvalue())

    def test_worker_never_ready_or_missing_process_hits_deadline(self):
        for attr in ('ready_at', 'process_at'):
            self.now = 0
            self.calls.clear()
            setattr(self, attr, float('inf'))
            with self.subTest(attribute=attr), self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
                deploy.worker_health(Path('/fixture/app'))
            self.assertEqual(self.now, deploy.WORKER_STARTUP_TIMEOUT)
            for started, timeout in self.calls:
                self.assertLessEqual(started + timeout, deploy.WORKER_STARTUP_TIMEOUT)
            setattr(self, attr, 0)

    def test_worker_death_or_identity_change_during_startup_fails(self):
        self.ready_at = 18
        for attr, value in (('state', 'failed'), ('pid', '13'), ('process_at', 100),
                            ('launcher', '13'), ('restarts', '1'), ('invocation', 'b' * 32)):
            self.now = 0
            old = getattr(self, attr)
            def sleep(seconds):
                self.advance(seconds)
                setattr(self, attr, value)
            with self.subTest(attribute=attr), patch.object(deploy.time, 'sleep', side_effect=sleep):
                with self.assertRaises(deploy.ActivationFailure):
                    deploy.worker_health(Path('/fixture/app'))
            setattr(self, attr, old)
            self.assertEqual(self.now, 1)

    def test_worker_wrong_release_fails_without_retry(self):
        self.cwd = Path('/fixture/old/apps/worker')
        with self.assertRaisesRegex(deploy.ActivationFailure, 'wrong release'):
            deploy.worker_health(Path('/fixture/app'))
        self.sleep.assert_not_called()

    def test_worker_dead_service_fails_without_retry(self):
        for state in ('inactive', 'failed'):
            self.state = state
            with self.subTest(state=state), self.assertRaises(deploy.ActivationFailure):
                deploy.worker_health(Path('/fixture/app'))
        self.sleep.assert_not_called()

    def test_worker_activating_then_ready_passes(self):
        self.state = 'activating'
        def sleep(seconds):
            self.advance(seconds)
            self.state = 'active'
        with patch.object(deploy.time, 'sleep', side_effect=sleep):
            deploy.worker_health(Path('/fixture/app'))
        self.assertEqual(self.now, 11)

    def test_initial_zero_pid_then_valid_worker(self):
        self.launcher = '0'
        def sleep(seconds):
            self.advance(seconds)
            if self.now >= 3:
                self.launcher = '10'
        with patch.object(deploy.time, 'sleep', side_effect=sleep):
            self.ops.restart('worker')
        self.assertEqual(self.now, 13)

    def test_observed_launcher_disappears_is_permanent(self):
        self.ready_at = 10
        def sleep(seconds):
            self.advance(seconds)
            self.launcher = '0'
        with patch.object(deploy.time, 'sleep', side_effect=sleep):
            with self.assertRaises(deploy.ActivationFailure) as caught:
                self.ops.restart('worker')
        self.assertEqual(self.now, 1)
        self.assertEqual(caught.exception.validation_reason, 'runtime_identity_mismatch')

    def test_initial_zero_pid_deadline_has_safe_reason(self):
        self.launcher = '0'
        with self.assertRaises(deploy.ActivationFailure) as caught:
            self.ops.restart('worker')
        self.assertEqual(self.now, deploy.WORKER_STARTUP_TIMEOUT)
        self.assertEqual(caught.exception.validation_reason, 'readiness_timeout')
        rows = [json.loads(line) for line in self.log.getvalue().splitlines()]
        self.assertEqual(rows[-1]['validation_reason'], 'readiness_timeout')

    def test_worker_error_journal_fails_without_retry(self):
        for error in ('Worker failed to start', '{"level":50,"msg":"fixture-secret"}'):
            self.error = error
            with self.subTest(error=error), self.assertRaises(RuntimeError):
                self.ops.restart('worker')
        self.sleep.assert_not_called()
        self.assertNotIn('fixture-secret', self.log.getvalue())

    def test_worker_nontransient_command_failure_is_not_retried(self):
        with patch.object(deploy, 'run', side_effect=RuntimeError('komut hatası')):
            with self.assertRaises(RuntimeError):
                deploy.worker_health(Path('/fixture/app'))
        self.sleep.assert_not_called()

    def test_worker_ready_at_deadline_cannot_pass(self):
        original = self.command
        def command(args, **kwargs):
            if args[0] == 'journalctl':
                self.now = deploy.WORKER_STARTUP_TIMEOUT
            return original(args, **kwargs)
        with patch.object(deploy, 'run', side_effect=command):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'deadline'):
                deploy.worker_health(Path('/fixture/app'))

    def test_worker_identity_change_during_final_journal_cannot_pass(self):
        original = self.command
        def command(args, **kwargs):
            if args[0] == 'journalctl' and self.now >= 10:
                self.pid = '13'
            return original(args, **kwargs)
        with patch.object(deploy, 'run', side_effect=command):
            with self.assertRaisesRegex(deploy.ActivationFailure, 'final journal'):
                deploy.worker_health(Path('/fixture/app'))

    def test_worker_restart_or_error_during_stability_fails(self):
        for attr, value in (('pid', '13'), ('error', '{"level":50,"msg":"error"}')):
            self.now = 0
            old = getattr(self, attr)
            def sleep(seconds):
                self.advance(seconds)
                setattr(self, attr, value)
            with self.subTest(attribute=attr), patch.object(deploy.time, 'sleep', side_effect=sleep):
                with self.assertRaises(RuntimeError):
                    deploy.worker_health(Path('/fixture/app'))
            setattr(self, attr, old)


if __name__ == '__main__':
    unittest.main()