"""Run the required gates only after verifying the disposable sandbox boundary."""
import os
import json
import importlib.util
from pathlib import Path
import socket
import subprocess
import sys
import time
from urllib.parse import quote

ROOT = Path('/workspace')
FAILURES = []
RESULTS = {}
REPORT = ROOT / 'node_modules/.portable-results'
_spec = importlib.util.spec_from_file_location('evidence', Path(__file__).with_name('evidence.py'))
evidence = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(evidence)


def save():
    REPORT.mkdir(parents=True, exist_ok=True)
    (REPORT / 'inside.json').write_text(json.dumps(RESULTS, indent=2) + '\n')


def tests(package, kind, env):
    group = 'apps' if package in {'api', 'web', 'worker'} else 'packages'
    root = ROOT / group / package
    name = package.upper().replace('-', '_') + '_' + kind.upper()
    all_files = sorted(p.resolve() for p in (root / 'src').rglob('*.test.*')
                       if p.suffix in {'.ts', '.tsx'})
    expected = [p for p in all_files if ('.integration.test.' in p.name) == (kind == 'integration')]
    if not expected and kind == 'unit' and package in {'worker', 'test-utils'}:
        RESULTS[name] = {'status': 'not_applicable', 'tests': 0,
                         'reason': 'No unit files; mandatory integration suite runs separately'}
        save()
        return
    output = REPORT / (name + '.json')
    output.unlink(missing_ok=True)
    ok = step(name, ['pnpm', '--filter', '@sosyospark/' + package, 'test:' + kind,
                     '--maxWorkers=1', '--reporter=default', '--reporter=json',
                     '--outputFile=' + str(output)], env, timeout=1800)
    try:
        record = evidence.vitest(output, expected)
        if not ok:
            raise ValueError('TEST_PROCESS_FAILED')
        RESULTS[name] = record
    except Exception:
        RESULTS[name] = {'status': 'failed', 'reason': 'Execution or discovery evidence invalid'}
        if name not in FAILURES:
            FAILURES.append(name)
    save()


def environment():
    # Parse the versioned example as data, never execute a developer env file.
    env = dict(os.environ)
    for line in (ROOT / '.env.example').read_text().splitlines():
        if line and not line.startswith('#') and '=' in line:
            key, value = line.split('=', 1)
            if value:
                env[key] = value
    env.update(NODE_ENV='test', NEXT_PUBLIC_APP_ENV='test', CI='true',
               CI_DISPOSABLE_SERVICES='true', POSTGRES_PORT='55486',
               POSTGRES_PASSWORD='portable-fixture-only',
               REDIS_PASSWORD='portable-fixture-only',
               MINIO_ACCESS_KEY='portable-fixture', MINIO_SECRET_KEY='portable-fixture-only',
               PASSPORT_DISPOSABLE_TEST='YES', NODE_OPTIONS='--max-old-space-size=1280',
               TURBO_TELEMETRY_DISABLED='1', NEXT_TELEMETRY_DISABLED='1', DO_NOT_TRACK='1')
    # The same disposable PostgreSQL instance, but a separate migrated database:
    # participation tests change global settings and must not affect other suites.
    env['PARTICIPATION_TEST_DATABASE_URL'] = (
        'postgresql://' + quote(env['POSTGRES_USER'], safe='') + ':' +
        quote(env['POSTGRES_PASSWORD'], safe='') + '@127.0.0.1:' +
        env['POSTGRES_PORT'] + '/participation_test')
    # Broadcast fault injection and audience counts must not touch other suites.
    env['SUPPORT_TEST_DATABASE_URL'] = (
        'postgresql://' + quote(env['POSTGRES_USER'], safe='') + ':' +
        quote(env['POSTGRES_PASSWORD'], safe='') + '@127.0.0.1:' +
        env['POSTGRES_PORT'] + '/support_task_test')
    return env


def guard():
    assert Path.cwd() == ROOT
    assert not any(Path(p).exists() for p in ('/run', '/root', '/home', '/opt/sosyospark'))
    assert not (ROOT / '.env.local').exists()
    assert not any(k in os.environ for k in ('DATABASE_URL', 'REDIS_URL', 'POSTGRES_PASSWORD'))
    assert [name for _, name in socket.if_nameindex()] == ['lo']
    assert not Path('/proc/net/route').read_text().splitlines()[1:]
    status = Path('/proc/self/status').read_text().splitlines()
    assert all(int(line.split()[1], 16) == 0 for line in status
               if line.startswith(('CapEff:', 'CapPrm:', 'CapBnd:')))
    # Vite resolves localhost even for Node-only suites. No host DNS/config mount.
    Path('/etc/hosts').write_text('127.0.0.1 localhost\n::1 localhost\n')
    Path('/etc/nsswitch.conf').write_text('hosts: files\n')
    assert socket.gethostbyname('localhost') == '127.0.0.1'
    # Bound concurrency for both local and CI, independent of host CPU count.
    os.sched_setaffinity(0, {min(os.sched_getaffinity(0))})


def step(name, args, env, timeout=1200):
    print(name + '=START', flush=True)
    result = subprocess.run(args, env=env, cwd=ROOT, timeout=timeout,
                            stdin=subprocess.DEVNULL)
    if result.returncode:
        RESULTS[name] = {'status': 'failed', 'exit_code': result.returncode}
        save()
        FAILURES.append(name)
        print(name + '=FAIL', flush=True)
        # Dependent DB checks must never run after a failed safety prerequisite.
        if name in {'RUNNER_CONTRACTS', 'ATOMIC_BUILD_CONFIG', 'CLEAN_DATABASE',
                    'MIGRATE', 'LEDGER', 'MIGRATE_NOOP', 'LEDGER_NOOP', 'PRIVATE_BUCKET'}:
            raise RuntimeError('REQUIRED_PREREQUISITE_FAILED')
        return False
    print(name + '=PASS', flush=True)
    RESULTS[name] = {'status': 'executed', 'exit_code': 0}
    save()
    return True


def main():
    FAILURES.clear()
    guard()
    print('SANDBOX_ISOLATION=PASS', flush=True)
    env = environment()
    # Empty workspace caches only; no restored Turbo artifacts or remote cache.
    print('TURBO_POLICY=upstream ^build retained; local fresh cache; direct uncached test suites', flush=True)
    # Compose validation must still run if an independent quality gate fails.
    (ROOT / '.env.local').write_text('\n'.join(k + '=' + v for k, v in env.items()) + '\n')
    step('RUNNER_CONTRACTS', ['/usr/bin/python3', '-I', '-B',
                            str(ROOT / 'infrastructure/validation/test_release_ready.py')], env)
    step('FORMAT', ['pnpm', 'format:check'], env)
    step('LINT', ['pnpm', 'lint', '--concurrency=1'], env)
    step('TYPECHECK', ['pnpm', 'typecheck', '--concurrency=1'], env)
    for package in ('config', 'contracts', 'database', 'test-utils', 'ui', 'api', 'worker', 'web'):
        tests(package, 'unit', env)
    browser = subprocess.run(['node', '--test', '--test-reporter=tap',
                              str(ROOT / 'apps/web/scripts/public-edge-smoke.test.mjs'),
                              str(ROOT / 'infrastructure/deployment/browser-readiness.test.mjs')],
                             env=env, cwd=ROOT, capture_output=True, timeout=120)
    text = browser.stdout.decode()
    print(text, flush=True)
    counts = {line.split()[1]: int(line.split()[2]) for line in text.splitlines()
              if len(line.split()) == 3 and line.startswith(('# tests ', '# pass ', '# fail ',
                                                            '# skipped ', '# todo ', '# cancelled '))}
    good = (browser.returncode == 0 and counts.get('tests', 0) > 0
            and counts.get('pass') == counts.get('tests')
            and all(counts.get(k, -1) == 0 for k in ('fail', 'skipped', 'todo', 'cancelled')))
    RESULTS['BROWSER_NODE'] = dict(status='executed' if good else 'failed',
                                   failed=counts.get('fail', -1), **counts)
    if not good:
        FAILURES.append('BROWSER_NODE')
    save()
    # Exactly the staged-build transformation, after checking unmodified source format.
    step('ATOMIC_BUILD_CONFIG', ['/usr/bin/python3', '-B',
                                str(ROOT / 'infrastructure/deployment/build_config.py')], env)
    # Only sanitized fixture env exists here. Pass the real-font transport hook
    # through Turbo without changing production env or the application source.
    build_env = dict(env, NEXT_FONT_GOOGLE_MOCKED_RESPONSES='/tools/font-responses.cjs')
    step('BUILD', ['pnpm', 'build', '--concurrency=1', '--env-mode=loose'], build_env)
    step('AUTH_RUNTIME_BINDING', ['node',
                                 str(ROOT / 'infrastructure/deployment/auth-runtime-bind.mjs'),
                                 str(ROOT)], env)
    step('AUTH_RUNTIME_EQUIVALENCE', ['node',
                                     str(ROOT / 'infrastructure/deployment/test-auth-equivalence.mjs')], env)
    for port in (55486, 6379, 9000):
        deadline = time.monotonic() + 60
        while True:
            try:
                with socket.create_connection(('127.0.0.1', port), timeout=1):
                    break
            except OSError:
                if time.monotonic() >= deadline:
                    raise RuntimeError('DISPOSABLE_SERVICE_NOT_READY') from None
                time.sleep(1)
    helper = str(ROOT / 'infrastructure/validation/services.mjs')
    step('CLEAN_DATABASE', ['node', helper, 'before'], env)
    step('MIGRATE', ['pnpm', '--filter', '@sosyospark/database', 'db:migrate'], env)
    step('LEDGER', ['node', helper, 'ledger'], env)
    step('MIGRATE_NOOP', ['pnpm', '--filter', '@sosyospark/database', 'db:migrate'], env)
    step('LEDGER_NOOP', ['node', helper, 'unchanged'], env)
    step('PRIVATE_BUCKET', ['node', helper, 'bucket'], env)
    tests('api', 'integration', env)
    # API suites leave suite-owned fixtures required by the database constraints suite.
    for package in ('database', 'test-utils', 'worker'):
        tests(package, 'integration', env)
    if FAILURES:
        print('FAILED_GATES=' + ','.join(FAILURES), flush=True)
        raise RuntimeError('PORTABLE_GATES_FAILED')
    evidence.complete(RESULTS)
    print('FULL_PORTABLE_GATES=PASS', flush=True)


if __name__ == '__main__':
    main()
