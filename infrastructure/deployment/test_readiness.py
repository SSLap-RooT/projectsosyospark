"""Full detached adapter simulation; external effects mocked, pointers only in /tmp."""
from contextlib import ExitStack
import hashlib
import io
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

import baseline
import deploy
import detached
from test_release import ReleaseTests


class ReadinessTests(ReleaseTests):
    def test_full_detached_pipeline_and_failures(self):
        cases = (None, 'resources', 'baseline', 'backup', 'build', 'migration',
                 'api', 'worker', 'web', 'admin', 'final_runtime')
        for failure in cases:
            with self.subTest(failure=failure):
                self.setUp()
                (self.base / 'current').unlink()
                (self.b.parent / 'production-gate.json').unlink()
                (self.a.parent / 'baseline.json').write_text('{"runtime_verified":true}')
                (self.base / 'shared').mkdir()
                (self.base / 'shared/production.env').touch()
                log = io.StringIO()
                calls = []
                versions = {kind: self.a for kind in deploy.SERVICES}
                def step(name):
                    calls.append(name)
                    if name == failure and calls.count(name) == 1:
                        raise (deploy.ActivationFailure if name in ('api', 'worker', 'web')
                               else RuntimeError)('simulated ' + name)
                def resource(event):
                    step('resources')
                    event('resources', 'PASS')
                def capture(*args):
                    step('baseline')
                    return self.a
                def backup():
                    step('backup')
                    return self.base / 'mock.dump'
                def observe(*args):
                    return dict(stable_current=True,
                        current=str((self.base / 'current').resolve()),
                        services={kind: dict(state='active', observation='OBSERVED',
                            releases=[str(self.a if failure == 'final_runtime' else app)])
                            for kind, app in versions.items()})
                def command(args, *unused, **kwargs):
                    if args[:2] == ['docker', 'inspect']:
                        return 'true healthy'
                    if args[:2] == ['systemctl', 'show']:
                        return str(self.base / 'app')
                    if args[0] == '/usr/local/bin/node' and args[1].endswith('auth-runtime-bind.mjs'):
                        return ''
                    if args[:2] == ['systemctl', 'restart']:
                        kind = next(k for k, v in deploy.SERVICES.items() if v == args[2])
                        versions[kind] = (self.base / 'current').resolve()
                        step(kind)
                    elif args[:2] != ['systemctl', 'is-active']:
                        raise AssertionError('Unmocked external command')
                    return ''
                def database(action):
                    if action == 'db:migrate':
                        step('migration')
                        return ''
                    self.assertEqual(action, 'db:status')
                    return '- 1 ' + detached.SQL_0055_SHA256
                script = self.base / 'smoke.py'
                script.write_text('mock')
                approval = {'smoke_sha256': hashlib.sha256(script.read_bytes()).hexdigest()}
                with ExitStack() as stack:
                    patches = [
                        (detached, 'SYSTEMD', self.base / 'systemd'),
                        (detached.smoke, 'production_check', lambda *a: step('admin') if calls.count('build') else None),
                        (detached.smoke, 'browser_readiness_check', lambda *a: step('browser_readiness')),
                        (detached.smoke, 'check', lambda *a: step('admin')),
                        (detached.FirstProduction, 'rollback_validate', lambda *a: None),
                        (detached, 'BASE', self.base), (detached, 'APP', self.base / 'app'),
                        (detached, 'SMOKE', script), (detached, 'resource_gate', resource),
                        (detached, 'strict_health', lambda *a: None),
                        (detached, 'approval_check', lambda: approval),
                        (detached, 'smoke_environment', lambda: {}),
                        (detached, 'secure_file', lambda *a: None),
                        (detached, 'validate_overrides', lambda: None),
                        (detached, 'migration_before', lambda *a: {detached.SQL_0055_SHA256}),
                        (detached, 'legacy_db', database),
                        (detached, 'run_smoke', lambda *a: step('admin')),
                        (detached.outcome, 'observe', observe),
                        (baseline, 'select', capture),
                        (detached, 'release_prerequisites', lambda: None),
                        (deploy, 'env_check', lambda: None),
                        (deploy, 'run', command),
                        (deploy.Production, 'preflight', lambda *a: self.a),
                        (deploy.Production, 'prepare', lambda _: self.b),
                        (deploy.Production, 'build', lambda *a: step('build')),
                        (deploy.Production, 'configure', lambda _: step('configure')),
                        (deploy.Production, 'public', lambda _: step('public')),
                    ]
                    for obj, name, value in patches:
                        stack.enter_context(patch.object(obj, name, value))
                    stack.enter_context(patch.object(deploy.shutil, 'disk_usage', return_value=type('Disk', (), {'free': 20 * 1024**3})()))
                    stack.enter_context(patch.object(deploy.subprocess, 'run', side_effect=AssertionError('External effects forbidden')))
                    ops = detached.FirstProduction(detached.Events(log))
                    ops.base = self.base
                    if failure:
                        with self.assertRaises(RuntimeError):
                            deploy.workflow(ops, backup)
                    else:
                        deploy.workflow(ops, backup)
                if failure in ('resources', 'baseline', 'backup', 'build', 'migration'):
                    self.assertFalse((self.base / 'current').exists())
                    self.assertNotIn('configure', calls)
                    if failure != 'migration':
                        self.assertNotIn('migration', calls)
                else:
                    expected = self.a if failure and failure not in ('admin', 'final_runtime') else self.b
                    self.assertEqual((self.base / 'current').resolve(), expected)
                    self.assertEqual(versions, {k: expected for k in deploy.SERVICES})
                    self.assertTrue((self.base / 'previous').exists())
                    self.assertEqual((self.base / 'baseline').resolve(), self.a)
                    self.assertEqual(calls.count('migration'), 1)
                self.assertTrue(self.a.exists())
                self.assertEqual((self.b.parent / 'successful.json').exists(), failure is None)
                if failure is None:
                    self.assertLess(calls.index('browser_readiness'), calls.index('backup'))
                    phases = [json.loads(line)['phase'] for line in log.getvalue().splitlines()]
                    for phase in ('resources', 'preflight_api', 'preflight_worker', 'preflight_web',
                                  'nginx', 'postgres', 'redis', 'minio', 'migration_pending',
                                   'browser_harness_readiness',
                                   'baseline_reuse', 'shared_env_validation', 'baseline_validation',
                                  'stage', 'offline_install_serial_shared_api_worker_web_build_seal',
                                  'migration_0055_apply', 'bootstrap_baseline_pointers', 'atomic_switch',
                                  'restart_api', 'restart_worker', 'restart_web', 'public_https',
                                  'authenticated_admin_users_smoke', 'final_runtime'):
                        self.assertIn(phase, phases)


class BuildIsolationTests(unittest.TestCase):
    def test_live_artifacts_rejected_before_build(self):
        script = Path(__file__).resolve().parent.parent / 'scripts/build-release.sh'
        for suffix in ('', '/apps/api/dist', '/apps/worker/dist', '/apps/web/.next'):
            result = subprocess.run(['bash', str(script), '/opt/sosyospark/app' + suffix, '--dry-run'],
                                    capture_output=True, timeout=15)
            self.assertNotEqual(result.returncode, 0)

    def test_build_limits_offline_and_serial_contract(self):
        here = Path(__file__).resolve().parent
        launcher = (here.parent / 'scripts/build-release.sh').read_text()
        helper = (here / 'build-staged.sh').read_text()
        install = (here / 'offline-install.sh').read_text()
        for token in ('CPUQuota=100%', 'MemoryHigh=1920M', 'MemoryMax=2048M',
                      'MemorySwapMax=0', 'ProtectSystem=strict', 'ProtectHome=true',
                      'NODE_OPTIONS=--max-old-space-size=1536',
                      'ReadWritePaths=$APP /opt/sosyospark/.local/share/pnpm/store'):
            self.assertIn(token, launcher)
        for token in ('--offline --frozen-lockfile --ignore-scripts', '--package-import-method=copy'):
            self.assertIn(token, install)
        self.assertIn('cpus: 1, workerThreads: false', (here / 'build_config.py').read_text())
        for token in ('offline-install.sh', 'build_config.py', 'for package in config contracts database ui'):
            self.assertIn(token, helper)
        self.assertLess(helper.index('--dir apps/api build'), helper.index('--dir apps/worker build'))
        self.assertLess(helper.index('--dir apps/worker build'), helper.index('--dir apps/web build'))


if __name__ == '__main__':
    unittest.main()
