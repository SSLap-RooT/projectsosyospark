"""Public deployment probes with synthetic curl results and no network."""
import io
import json
import subprocess
import unittest
from contextlib import ExitStack
from unittest.mock import call, patch

import deploy
import detached
import diagnostics


def response(code=0, status=200):
    return subprocess.CompletedProcess([], code,
        b'%03d 0.012000 0.040000 0.132000 0.330000 0.333000' % status,
        b'private connection details')


class PublicHttpsTests(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.curl = stack.enter_context(patch.object(deploy.subprocess, 'run'))
        self.sleep = stack.enter_context(patch.object(deploy.time, 'sleep'))
        self.log = io.StringIO()
        self.event = detached.Events(self.log)

    def test_success_uses_only_verified_public_https_and_logs_numbers(self):
        self.curl.return_value = response()
        with patch.object(deploy, 'run') as command:
            detached.FirstProduction(self.event).public()
            command.assert_called_once_with(['systemctl', 'is-active', '--quiet', 'nginx'])
        args = self.curl.call_args.args[0]
        self.assertEqual(args[-1], 'https://sosyospark.com/')
        self.assertEqual(args[args.index('--max-time') + 1], '10')
        self.assertEqual(args[args.index('--proto-redir') + 1], '=https')
        self.assertNotIn('--insecure', args)
        self.assertNotIn('-k', args)
        self.assertNotIn('--resolve', args)
        self.sleep.assert_not_called()
        rows = [json.loads(line) for line in self.log.getvalue().splitlines()]
        self.assertEqual(rows[1]['first_byte_ms'], 330)
        self.assertEqual(rows[1]['http_status'], 200)
        self.assertEqual(rows[-1]['status'], 'PASS')
        self.assertNotIn('private', self.log.getvalue())

    def test_timeout_then_connection_reset_then_success(self):
        self.curl.side_effect = [response(28, 0), response(56, 200), response()]
        deploy.public_https(self.event)
        rows = [json.loads(line) for line in self.log.getvalue().splitlines()]
        self.assertEqual([r['status'] for r in rows], ['RUNNING', 'RUNNING', 'PASS'])
        self.assertEqual([r['exit_code'] for r in rows], [28, 56, 0])
        self.assertEqual(self.sleep.call_args_list, [call(1), call(2)])

    def test_timeout_after_headers_still_fails_with_original_code(self):
        self.curl.return_value = response(28, 200)
        with self.assertRaises(diagnostics.Failure) as caught:
            deploy.public_https(self.event)
        self.assertEqual((caught.exception.reason_code, caught.exception.exit_code), ('TIMEOUT', 28))
        self.assertEqual(self.curl.call_count, 3)
        self.assertEqual(self.sleep.call_count, 2)
        self.assertEqual(json.loads(self.log.getvalue().splitlines()[-1])['status'], 'FAIL')

    def test_http_failure_is_still_activation_evidence(self):
        for status in (301, 403, 429, 500, 503):
            self.curl.return_value = response(0, status)
            with self.assertRaises(deploy.ActivationFailure):
                deploy.public_https(self.event)
        self.sleep.assert_not_called()

    def test_certificate_and_configuration_errors_never_retry(self):
        for code, status in ((60, 0), (35, 0), (47, 301), (28, 503)):
            self.curl.return_value = response(code, status)
            with self.assertRaises(diagnostics.Failure) as caught:
                deploy.public_https(self.event)
            self.assertEqual(caught.exception.exit_code, code)
            self.assertNotIsInstance(caught.exception, deploy.ActivationFailure)
        self.sleep.assert_not_called()

    def test_malformed_report_cannot_pass_or_leak(self):
        self.curl.return_value = subprocess.CompletedProcess([], 0, b'200 private')
        with self.assertRaisesRegex(diagnostics.Failure, 'INVALID_REPORT'):
            deploy.public_https(self.event)
        self.assertEqual(self.log.getvalue(), '')

    def test_process_timeout_is_not_http_status_evidence(self):
        self.curl.side_effect = subprocess.TimeoutExpired('curl', 12)
        with self.assertRaisesRegex(diagnostics.Failure, 'TIMEOUT'):
            deploy.public_https(self.event)
        self.sleep.assert_not_called()
