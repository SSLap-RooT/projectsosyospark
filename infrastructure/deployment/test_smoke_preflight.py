"""No live HTTP/DB calls; closed verdicts and read-only subprocess contract."""
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import Mock, patch

import candidate
import deploy
import detached
import smoke


class PreflightTests(unittest.TestCase):
    def test_auth_status_classification(self):
        for status in (401, 403):
            for verdict, expected in [('PASS', 'APPLICATION_REGRESSION'),
                                      ('CREDENTIAL_FAILURE', 'CREDENTIAL_FAILURE'),
                                      ('SMOKE_INFRASTRUCTURE', 'SMOKE_INFRASTRUCTURE')]:
                with self.subTest(status=status, verdict=verdict):
                    response = io.BytesIO(b'{}')
                    response.code = status
                    opener = Mock()
                    second = io.BytesIO(b'{}')
                    second.code = status
                    opener.open.side_effect = [response, second]
                    log = io.StringIO()
                    with self.assertRaisesRegex(smoke.SmokeFailure, expected):
                        smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'},
                                    detached.Events(log), opener, lambda _: verdict)
                    record = json.loads(log.getvalue())
                    self.assertEqual(record['http_status'], status if verdict == 'PASS' else 0)
                    self.assertEqual(record['classification'], expected)

    def test_child_fail_closed_and_secret_stdin_only(self):
        for code, output, expected in [(0, b'{"classification":"PASS"}', 'PASS'),
                (0, b'{"classification":"CREDENTIAL_FAILURE"}', 'CREDENTIAL_FAILURE'),
                (1, b'{"classification":"PASS"}', 'SMOKE_INFRASTRUCTURE'),
                (0, b'bad json', 'SMOKE_INFRASTRUCTURE'),
                (0, b'{"classification":"PASS","token":"secret"}', 'SMOKE_INFRASTRUCTURE')]:
            with patch.object(smoke.subprocess, 'run', return_value=
                              subprocess.CompletedProcess([], code, output, b'secret')) as run:
                self.assertEqual(smoke.credential_verdict(
                    {'ADMIN_SMOKE_SESSION_TOKEN': 'private-token'}), expected)
                self.assertNotIn('private-token', str(run.call_args.args))
                self.assertNotIn('private-token', str(run.call_args.kwargs['env']))
                self.assertIn(b'private-token', run.call_args.kwargs['input'])

    def test_parser_error_is_infrastructure(self):
        response = io.BytesIO(b'not json')
        response.code = 200
        opener = Mock()
        opener.open.return_value = response
        with self.assertRaisesRegex(smoke.SmokeFailure, 'SMOKE_INFRASTRUCTURE'):
            smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, lambda *a, **k: None, opener, lambda _: 'PASS')

    def test_read_only_lock_never_creates_or_truncates(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            with self.assertRaises(FileNotFoundError):
                with deploy.deployment_lock(base, read_only=True):
                    pass
            lock = base / '.release-switch.lock'
            lock.write_text('keep')
            before = lock.stat().st_mtime_ns
            with deploy.deployment_lock(base, read_only=True):
                pass
            self.assertEqual(lock.read_text(), 'keep')
            self.assertEqual(lock.stat().st_mtime_ns, before)

    def test_legacy_unknown_rejected_even_with_static_success(self):
        with patch('release.validate'), patch.object(candidate, 'dependencies'):
            with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                candidate.validate_candidate(Path('/tmp/releases/baseline-fixture/app'))

    def test_verifier_sql_read_only_contract(self):
        source = Path(__file__).with_name('credential-diagnostic.mjs').read_text()
        source += Path(__file__).with_name('auth-eligibility.mjs').read_text()
        for required in ['hashSessionToken(', "sql.begin('read only'",
                         "default_transaction_read_only: 'on'", 's.token_hash = ${hash}',
                         's.revoked_at', 's.expires_at', 's.absolute_expires_at',
                         "row.status === 'active'", "r.role = 'super_admin'", 'r.active = true',
                         'r.revoked_at is null', 'row.emailVerifiedAt',
                         'profilePresent', 'show transaction_read_only']:
            self.assertIn(required, source)
        self.assertNotRegex(source.lower(), r'\b(insert|delete|update sessions|update users)\b')
