"""Postmortem regression tests: fake HTTP and temporary releases only."""
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import Mock, patch

import baseline
import deploy
import detached
import smoke
import test_deploy


class SmokeTests(unittest.TestCase):
    def check(self, responses):
        opener = Mock()
        values = []
        for status, body in responses:
            response = io.BytesIO(json.dumps(body).encode())
            response.code = status
            values.append(response)
        opener.open.side_effect = values
        log = io.StringIO()
        smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'private-fixture'}, detached.Events(log), opener,
                    verifier=lambda _: 'CREDENTIAL_FAILURE' if any(
                        status in (401, 403) or body.get('authenticated') is False or
                        body.get('user', {}).get('platformRole') == 'standard_user'
                        for status, body in responses) else 'PASS')
        self.assertNotIn('private-fixture', log.getvalue())
        self.assertTrue(all(c.args[0].method == 'GET' for c in opener.open.call_args_list))
        return log.getvalue()

    def test_expired_credential(self):
        for status, body in [(401, {}), (200, {'authenticated': False})]:
            with self.subTest(status=status), self.assertRaisesRegex(smoke.SmokeFailure, 'CREDENTIAL_FAILURE'):
                self.check([(status, body)])

    def test_invalid_role(self):
        with self.assertRaisesRegex(smoke.SmokeFailure, 'CREDENTIAL_FAILURE'):
            self.check([(200, {'authenticated': True, 'user': {'platformRole': 'standard_user'}})])

    def test_healthy_and_5xx_and_contract(self):
        session = (200, {'authenticated': True, 'user': {'platformRole': 'super_admin'}})
        self.check([session, (200, {'users': [], 'nextCursor': None})])
        for response in [(500, {}), (200, {'wrong': []})]:
            with self.assertRaisesRegex(smoke.SmokeFailure, 'APPLICATION_REGRESSION'):
                self.check([session, response, response])

    def test_transport_and_harness(self):
        for error, classification in [(OSError('secret'), 'SMOKE_INFRASTRUCTURE'),
                                      (TypeError('secret'), 'SMOKE_INFRASTRUCTURE')]:
            opener = Mock()
            opener.open.side_effect = error
            log = io.StringIO()
            with self.assertRaisesRegex(smoke.SmokeFailure, classification):
                smoke.check({'ADMIN_SMOKE_SESSION_TOKEN': 'fixture'}, detached.Events(log), opener, lambda _: 'PASS')
            self.assertNotIn('secret', log.getvalue())

    def test_production_no_touch_guard(self):
        with patch.object(smoke.urllib.request, 'build_opener') as opener, \
                patch.object(smoke, 'credential_verdict', return_value='PASS'):
            smoke.production_check({}, detached.Events(io.StringIO()))
            opener.assert_not_called()

    def test_log_allowlist(self):
        for metadata in [{'endpoint': 'email@example.invalid'}, {'classification': 'secret'},
                         {'http_status': 'token'}, {'cookie': 'secret'}]:
            with self.assertRaises(ValueError):
                detached.Events(io.StringIO())('smoke', 'FAIL', **metadata)


class RollbackTests(test_deploy.DeployTests):
    def test_credential_failure_preserves_new_release(self):
        fake = self.fake()
        fake.admin_smoke = Mock(side_effect=smoke.SmokeFailure('SMOKE_CREDENTIAL_INVALID'))
        with self.assertRaises(smoke.SmokeFailure):
            deploy.workflow(fake, lambda: self.base / 'backup')
        self.assertEqual((self.base / 'current').resolve(), self.b)
        self.assertEqual((self.base / 'previous').resolve(), self.a)
        self.assertEqual(fake.versions, {k: self.b for k in deploy.SERVICES})
        self.assertFalse((self.b.parent / 'successful.json').exists())

    def test_application_regression_restores_all_services(self):
        fake = self.fake()
        fake.admin_smoke = Mock(side_effect=smoke.SmokeFailure('APPLICATION_REGRESSION'))
        with self.assertRaises(smoke.SmokeFailure):
            deploy.workflow(fake, lambda: self.base / 'backup')
        self.assertEqual(fake.versions, {k: self.a for k in deploy.SERVICES})

    def test_invalid_candidate_never_switched(self):
        fake = self.fake()
        def fail():
            (self.a / 'apps/api/dist/main.js').write_text('corrupt')
            raise smoke.SmokeFailure('APPLICATION_REGRESSION')
        fake.admin_smoke = fail
        fake.event = Mock()
        with self.assertRaises(ValueError):
            deploy.workflow(fake, lambda: self.base / 'backup')
        self.assertEqual((self.base / 'current').resolve(), self.b)
        self.assertEqual(len(fake.history), 3)
        fake.event.assert_any_call('ROLLBACK_CANDIDATE_INVALID', 'CRITICAL')

    def test_current_immutable_selected_not_legacy(self):
        ops = detached.FirstProduction(detached.Events(io.StringIO()))
        with patch.object(detached, 'BASE', self.base), \
                patch.object(detached, 'resource_gate'), patch.object(detached, 'strict_health'), \
                patch.object(detached, 'validate_candidate', return_value=self.a) as candidate, \
                patch.object(deploy, 'env_check'), patch.object(detached, 'validate_overrides'), \
                patch.object(deploy.Production, 'public'), patch.object(detached, 'release_prerequisites'), \
                patch.object(detached, 'approval_check'), patch.object(detached, 'migration_current'), \
                patch.object(detached, 'smoke_environment', return_value={}), \
                patch.object(ops, 'capture_rollback_evidence'), \
                patch.object(detached.snapshot, 'runtime_layout',
                             return_value={kind: self.a for kind in deploy.SERVICES}), \
                patch.object(detached.snapshot, 'capture', return_value=('fixture',)), \
                patch.object(smoke, 'production_check'), patch.object(smoke, 'browser_readiness_check'), \
                patch.object(detached, 'host_prerequisites'), \
                patch.object(baseline, 'select') as legacy:
            self.assertEqual(ops.preflight(True), self.a)
            candidate.assert_called_once_with(self.a)
            legacy.assert_not_called()

    def test_stale_preflight_stops_before_backup(self):
        fake = self.fake()
        fake.preflight = Mock(side_effect=smoke.SmokeFailure('SMOKE_CREDENTIAL_INVALID'))
        backup = Mock()
        with self.assertRaises(smoke.SmokeFailure):
            deploy.workflow(fake, backup)
        backup.assert_not_called()
        self.assertEqual((self.base / 'current').resolve(), self.a)


class DependencyTests(unittest.TestCase):
    def fixture(self, root):
        for name in ['apps/api/dist/main.js', 'apps/worker/dist/main.js',
                     'packages/config/dist/index.js', 'packages/database/dist/index.js']:
            p = root / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text('export const fixture = true;')
        package = root / 'node_modules/.pnpm/drizzle-orm@fixture/node_modules/drizzle-orm'
        (package / 'cache/core').mkdir(parents=True)
        (package / 'cache/core/index.js').write_text('export const value = 1;')
        (package / 'cache/core/index.cjs').write_text('module.exports = {};')
        (package / 'index.js').write_text("export * from './cache/core/index.js';")
        (package / 'package.json').write_text('{"main":"index.js","type":"module"}')
        (root / 'node_modules/drizzle-orm').symlink_to(package)
        (root / 'apps/api/dist/main.js').write_text("import 'drizzle-orm';")
        return package

    def run_check(self, root):
        return subprocess.run(['node', '--experimental-vm-modules',
            str(Path(__file__).with_name('dependency-check.mjs')), str(root)],
            capture_output=True, timeout=30).returncode

    def test_healthy_missing_drizzle_and_corrupt_dependency(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            package = self.fixture(root)
            self.assertEqual(self.run_check(root), 0)
            core = package / 'cache/core/index.js'
            core.unlink()
            self.assertNotEqual(self.run_check(root), 0)
            core.write_text('invalid javascript !!!')
            self.assertNotEqual(self.run_check(root), 0)

    def test_copy_filter_preserves_dependency_cache(self):
        self.assertEqual(baseline.ignore('/tmp/app/node_modules/.pnpm/drizzle/node_modules/drizzle-orm',
                                         ['cache', 'coverage', 'index.js']), [])
        self.assertEqual(baseline.ignore('/tmp/app/apps/web/.next', ['cache', 'server']), ['cache'])
