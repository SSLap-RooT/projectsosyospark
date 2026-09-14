"""Sonuç/heartbeat regresyonları; yalnız fixture ve mock kullanılır."""
import io
import json
from pathlib import Path
import tempfile
import contextlib
import unittest
from unittest.mock import patch

import deploy
import detached
import outcome


class OutcomeTests(unittest.TestCase):
    def test_atomic_private_result(self):
        with tempfile.TemporaryDirectory() as directory:
            log = Path(directory) / 'attempt.jsonl'
            outcome.publish(log, {'status': 'RUNNING'})
            outcome.publish(log, {'status': 'FAIL', 'cutover': True})
            target = log.with_suffix('.result.json')
            self.assertEqual(json.loads(target.read_text()), {'status': 'FAIL', 'cutover': True})
            self.assertEqual(target.stat().st_mode & 0o777, 0o600)
            self.assertEqual(list(Path(directory).iterdir()), [target])

    def test_unknown_runtime_is_not_invented(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(deploy, 'run', side_effect=RuntimeError('secret')):
                result = outcome.observe(Path(directory), deploy.run, deploy.SERVICES)
        self.assertIsNone(result['current'])
        self.assertFalse(result['stable_current'])
        self.assertTrue(all(x['observation'] == 'UNAVAILABLE' for x in result['services'].values()))
        self.assertNotIn('secret', json.dumps(result))

    def test_first_failure_survives_rollback_failure(self):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        def fail():
            raise deploy.validation_error(deploy.ActivationFailure('secret'), 'readiness_timeout')
        for phase in ('validate_worker', 'validate_web'):
            with self.assertRaises(deploy.ActivationFailure):
                ops.phase(phase, fail)
        self.assertEqual(ops.outcome['failure_phase'], 'validate_worker')
        self.assertEqual(ops.outcome['failure_reason'], 'readiness_timeout')
        self.assertNotIn('secret', json.dumps(ops.outcome))

    def test_running_event_is_safe(self):
        stream = io.StringIO()
        event = detached.Events(stream)
        event('build', 'RUNNING', elapsed_seconds=15)
        self.assertEqual(json.loads(stream.getvalue())['elapsed_seconds'], 15)
        with self.assertRaises(ValueError):
            event('build', 'RUNNING', output='secret')

    def test_final_runtime_mismatch_blocks_success(self):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        with patch.object(outcome, 'observe', return_value={
                'stable_current': False, 'current': None, 'services': {}}):
            with self.assertRaises(RuntimeError):
                ops.final_runtime(Path('/fixture/app'))
        self.assertEqual(ops.outcome['failure_phase'], 'final_runtime')

    def test_execute_persists_success_failure_and_interruption(self):
        for error in (None, RuntimeError('fixture-secret'), InterruptedError('fixture-secret')):
            with self.subTest(error=error), tempfile.TemporaryDirectory() as directory:
                log = Path(directory) / 'attempt.jsonl'
                event = detached.Events(io.StringIO())
                with patch.object(deploy, 'deployment_lock', return_value=contextlib.nullcontext()), \
                        patch.object(detached.signal, 'signal'), \
                        patch.object(deploy, 'workflow', side_effect=error), \
                        patch.object(outcome, 'observe', return_value={'current': 'UNKNOWN'}):
                    if error:
                        with self.assertRaises(type(error)):
                            detached.execute(event, log)
                    else:
                        detached.execute(event, log)
                result = json.loads(log.with_suffix('.result.json').read_text())
                self.assertEqual(result['status'], 'FAIL' if error else 'SUCCESS')
                self.assertNotIn('fixture-secret', json.dumps(result))

    def test_final_publication_failure_never_emits_deployment_pass(self):
        event = detached.Events(io.StringIO())
        with patch.object(deploy, 'deployment_lock', return_value=contextlib.nullcontext()), \
                patch.object(detached.signal, 'signal'), patch.object(deploy, 'workflow'), \
                patch.object(outcome, 'publish', side_effect=[None, OSError('disk')]):
            with self.assertRaises(OSError):
                detached.execute(event, Path('/fixture/attempt.jsonl'))
        self.assertNotIn('"phase": "deployment"', event.stream.getvalue())


if __name__ == '__main__':
    unittest.main()