"""Yalnız mock HTTP/subprocess ve geçici dosyalar; canlı smoke çalıştırılmaz."""
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

import detached
import deploy
from test_deploy import DeployTests


class RootFixtureTests(unittest.TestCase):
    def setUp(self):
        original = Path.lstat
        def root_fixture(path, *args, **kwargs):
            info = original(path, *args, **kwargs)
            if path.is_relative_to(Path(tempfile.gettempdir())):
                values = list(info)
                values[4] = 0
                return os.stat_result(values)
            return info
        owner = patch.object(Path, 'lstat', root_fixture)
        owner.start()
        self.addCleanup(owner.stop)

spec = importlib.util.spec_from_file_location('admin_smoke', Path(__file__).with_name('legacy_smoke_fixture.py'))
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)
A = '11111111-1111-4111-8111-111111111111'
T = '22222222-2222-4222-8222-222222222222'
M = '33333333-3333-4333-8333-333333333333'


class FakeHTTP:
    def __init__(self):
        self.calls = []
        self.sent = False
        self.read = False
        self.email = 'disposable@example.invalid'
        self.failure = None

    def factory(self, token=''):
        outer = self
        class Client:
            def request(self, method, path, body=None, expected=(200,)):
                outer.calls.append((token, method, path, body))
                if path == outer.failure:
                    raise RuntimeError('PASSWORD=secret TOKEN=secret COOKIE=secret')
                if not token:
                    if expected != (401,) or body != {}:
                        raise AssertionError('Unsafe probe')
                    return {'code': 'UNAUTHORIZED'}
                if path == '/auth/session':
                    return {'authenticated': True, 'user': {'id': A if token == 'admin-secret' else T}}
                if '/management' in path:
                    return {'user': {'publicId': T if T in path else A, 'email': outer.email,
                            'membership': None, 'badges': [], 'activeSanctions': [],
                            'role': 'standard_user', 'accountStatus': 'active'}}
                if path == '/admin/users/' + A:
                    return {'user': {'publicId': A}}
                if path.startswith('/admin/users?'):
                    return {'users': [], 'nextCursor': None}
                if '/posts?' in path:
                    return {'posts': [], 'nextCursor': None}
                if path == '/admin/badges':
                    return {'badges': []}
                if path == '/admin/premium/settings':
                    return {'settings': {}}
                if path.startswith('/admin/moderation/sanctions?'):
                    return {'sanctions': [], 'nextCursor': None}
                if path == '/admin/users/' + T + '/system-messages':
                    outer.sent = True
                    return {'ok': True}
                if path == '/system-messages/' + M + '/read':
                    outer.read = True
                    return {'ok': True}
                message = {'publicId': M, 'subject': smoke.TEXT, 'body': smoke.TEXT,
                           'readAt': 'now' if outer.read else None}
                if path == '/system-messages/' + M:
                    return {'message': message}
                if path.startswith('/system-messages?'):
                    return {'messages': [message] if outer.sent else [], 'nextCursor': None,
                            'unreadCount': int(outer.sent and not outer.read)}
                if path == '/system-messages/unread-count':
                    return {'unreadCount': int(outer.sent and not outer.read)}
                if path.startswith('/notifications?'):
                    items = [{'publicId': 'untouched', 'readAt': None, 'entityPublicId': None, 'type': 'other'}]
                    if outer.sent:
                        items.append({'publicId': 'linked', 'entityPublicId': M,
                                      'type': 'system_message', 'readAt': 'now' if outer.read else None})
                    return {'notifications': items, 'nextCursor': None}
                raise AssertionError('Unexpected mock request')
        return Client()


class SmokeTests(unittest.TestCase):
    def env(self):
        return {'ADMIN_SMOKE_SESSION_TOKEN': 'admin-secret', 'DESIGNATED_TARGET_USER_ID': T,
                'TARGET_SMOKE_SESSION_TOKEN': 'target-secret', 'DESIGNATED_TARGET_DISPOSABLE': 'true',
                'DESIGNATED_TARGET_NO_PAYMENT_HISTORY': 'true'}

    def test_absent_partial_no_authenticated_mutation(self):
        fake = FakeHTTP()
        self.assertEqual(smoke.run({'ADMIN_SMOKE_SESSION_TOKEN': 'admin-secret'}, fake.factory)['result'], 'PARTIAL')
        self.assertFalse(any(token and method != 'GET' for token, method, _, _ in fake.calls))

    def test_present_pass_one_message_and_narrow_read(self):
        fake = FakeHTTP()
        self.assertEqual(smoke.run(self.env(), fake.factory)['result'], 'PASS')
        writes = [path for token, method, path, _ in fake.calls if token and method != 'GET']
        self.assertEqual(writes.count('/admin/users/' + T + '/system-messages'), 1)
        self.assertTrue(all(path.endswith('/system-messages') or path.endswith('/' + M + '/read') for path in writes))

    def test_present_without_attestation_skips(self):
        env = self.env()
        del env['DESIGNATED_TARGET_NO_PAYMENT_HISTORY']
        fake = FakeHTTP()
        self.assertEqual(smoke.run(env, fake.factory)['result'], 'PARTIAL')
        self.assertFalse(fake.sent)

    def test_support_target_rejected(self):
        fake = FakeHTTP()
        fake.email = 'destek@sosyospark.com'
        with self.assertRaises(ValueError):
            smoke.run(self.env(), fake.factory)
        self.assertFalse(fake.sent)

    def test_required_fail_and_redaction(self):
        for path in ('/auth/session', '/admin/users?limit=1', '/admin/badges',
                     '/admin/premium/settings', '/system-messages?limit=1',
                     '/admin/moderation/sanctions?limit=1', '/admin/users/' + A + '/management',
                     '/admin/users/' + A + '/posts?limit=1'):
            fake = FakeHTTP()
            fake.failure = path
            output = io.StringIO()
            with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
                code = smoke.main(self.env(), fake.factory)
            self.assertEqual(code, 1)
            self.assertEqual(json.loads(output.getvalue())['result'], 'FAIL')
            self.assertNotIn('secret', output.getvalue())

    def test_exit_codes(self):
        for report, code in [('PASS', 0), ('PARTIAL', 10)]:
            with patch.object(smoke, 'run', return_value={'result': report}), contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(smoke.main({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}), code)

    def test_transport_redaction_redirect_and_no_proxy(self):
        client = smoke.Client('fixture-secret')
        self.assertIsNone(smoke.NoRedirect().redirect_request(None, None, 302, '', {}, 'https://other.invalid'))
        with self.assertRaises(ValueError):
            smoke.Client('token\r\ninjection')
        with patch.object(client.opener, 'open', side_effect=RuntimeError('cookie=fixture-secret')):
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                self.assertEqual(smoke.main({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture-secret'}, lambda token='': client), 1)
            self.assertNotIn('fixture-secret', output.getvalue())


class ApprovalTests(RootFixtureTests):
    def test_reference_exclusion_does_not_allow_broken_dependencies(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / 'app'
            root.mkdir()
            (root / 'pnpm-workspace.yaml').write_text('packages: []')
            (root / 'reference-ui').symlink_to(root / 'absent')
            self.assertNotIn('reference-ui', detached.baseline.fingerprint(root))
            (root / 'broken-dependency').symlink_to(root / 'absent')
            with self.assertRaises(ValueError):
                detached.baseline.fingerprint(root)

    def test_private_environment_allowlist(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'input.json'
            with patch.object(detached, 'SMOKE_INPUT', path):
                with self.assertRaises(FileNotFoundError):
                    detached.smoke_environment()
                path.write_text(json.dumps({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}))
                path.chmod(0o600)
                self.assertEqual(detached.smoke_environment()['ADMIN_SMOKE_SESSION_TOKEN'], 'fixture')
                path.chmod(0o644)
                with self.assertRaises(ValueError):
                    detached.smoke_environment()
                path.chmod(0o600)
                path.write_text(json.dumps({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture', 'PAYMENT_SECRET': 'forbidden'}))
                with self.assertRaises(ValueError):
                    detached.smoke_environment()

    def test_parser_and_invalidation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            approval, script = root / 'approval.json', root / 'smoke.py'
            script.write_text('fixture')
            script.chmod(0o600)
            sql = str(detached.APP / 'packages/database/drizzle/0055_admin_user_membership_grants.sql')
            hashes = {sql: detached.SQL_0055_SHA256, 'tool': 'reviewed'}
            data = {'schema_version': 2, 'scope': 'first-deploy-0055',
                    'compatibility': {'old_api': True, 'new_api': True, 'worker': True, 'drain_required': False},
                    'smoke_policy': 'read-only-required-designated-message-optional',
                    'expires_unix': time.time() + 3600, 'runtime_source_sha256': 'source',
                    'smoke_sha256': hashlib.sha256(script.read_bytes()).hexdigest(), 'artifact_sha256': hashes}
            def write(value):
                approval.write_text(json.dumps(value))
                approval.chmod(0o600)
            write(data)
            with patch.object(detached, 'APPROVAL', approval), patch.object(detached, 'SMOKE', script), \
                    patch.object(detached, 'fingerprint', return_value='source'), \
                    patch.object(detached, 'artifact_hashes', return_value=hashes):
                self.assertEqual(detached.approval_check(), data)
                with patch.object(detached, 'artifact_hashes', return_value={**hashes, 'tool': 'changed'}):
                    with self.assertRaises(ValueError):
                        detached.approval_check()
                for field, value in [('runtime_source_sha256', 'changed'), ('smoke_sha256', 'changed'),
                                     ('expires_unix', 0), ('schema_version', 1), ('artifact_sha256', {}),
                                     ('compatibility', {'old_api': True})]:
                    changed = copy.deepcopy(data)
                    changed[field] = value
                    write(changed)
                    with self.assertRaises(ValueError):
                        detached.approval_check()
                write(data)
                script.write_text('changed')
                with self.assertRaises(ValueError):
                    detached.approval_check()
                script.unlink()
                with self.assertRaises(FileNotFoundError):
                    detached.approval_check()

    def test_runner_smoke_results(self):
        for code, result, accepted in [(0, 'PASS', True), (10, 'PARTIAL', True),
                                       (1, 'FAIL', False), (0, 'FAIL', False), (10, 'PASS', False)]:
            completed = type('Result', (), {'returncode': code,
                'stdout': json.dumps({'result': result, 'read_only': 'PASS'}).encode()})()
            with patch.object(detached, 'smoke_environment', return_value={}), \
                    patch.object(detached.subprocess, 'run', return_value=completed):
                if accepted:
                    detached.run_smoke(lambda *args: None)
                else:
                    with self.assertRaises(RuntimeError):
                        detached.run_smoke(lambda *args: None)


class IntegratedRollbackTests(DeployTests):
    def test_unclassified_smoke_adapter_failure_never_rolls_back(self):
        fake = self.fake()
        fake.admin_smoke = lambda: detached.run_smoke(lambda *args: None)
        result = type('Result', (), {'returncode': 1, 'stdout': b'{"result":"FAIL"}'})()
        with patch.object(detached, 'smoke_environment', return_value={}), \
                patch.object(detached.subprocess, 'run', return_value=result):
            with self.assertRaises(RuntimeError):
                deploy.workflow(fake, lambda: Path('/tmp/fake.dump'))
        self.assertEqual(fake.versions, {kind: self.b for kind in deploy.SERVICES})
        self.assertEqual(fake.calls.count('migrate'), 1)
        self.assertFalse((self.b.parent / 'successful.json').exists())


if __name__ == '__main__':
    unittest.main()