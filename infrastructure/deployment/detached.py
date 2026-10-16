#!/usr/bin/env python3
"""First-release detached adapter. No execution by default; no raw child logs."""
import argparse
from contextlib import redirect_stdout, redirect_stderr
import hashlib
import json
import os
from pathlib import Path
import secrets
import signal
import stat
import subprocess
import sys
import time
import tempfile
import threading

sys.dont_write_bytecode = True
import baseline
import bootstrap
import deploy
import migration
import smoke
import snapshot
import outcome
import diagnostics
import build_config
import change_detection
from candidate import validate_candidate, runtime_environment
from release import BASE, atomic_link, validate

HERE = Path(__file__).resolve().parent
APP = HERE.parents[1]
release_manifest = None
release_source_fingerprint = None
APPROVAL = BASE / 'first-deploy-approval.json'
SMOKE = BASE / 'admin-users-smoke.py'
SMOKE_INPUT = BASE / 'admin-users-smoke-input.json'
SQL_0055_SHA256 = 'bc79d5e78e1efeafb5f772d64bbe827a528f8d2e49271b323afd7f571be39316'
LOGS = BASE / 'deploy-logs'
SYSTEMD = Path('/etc/systemd/system')
API_STARTUP_TIMEOUT = 45
API_STARTUP_INTERVAL = 1
WEB_STARTUP_TIMEOUT = 45
WEB_STARTUP_INTERVAL = 1
WEB_VALIDATION_REASONS = frozenset({
    'service_not_running', 'main_pid_not_ready', 'process_not_ready',
    'release_identity_mismatch', 'listener_not_ready', 'listener_identity_mismatch',
    'http_not_ready', 'readiness_timeout', 'runtime_identity_mismatch', 'validation_error',
})


def web_validation_error(error, reason):
    # Ham exception metni yerine yalnız sabit sınıflandırma loglanır.
    error.validation_reason = reason
    return error


def startup_remaining(deadline, limit):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise web_validation_error(deploy.ActivationFailure('Startup readiness deadline exceeded'),
                                   'readiness_timeout')
    return min(limit, remaining)


def secure_file(path):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
        raise ValueError('Private root-owned regular file required')


class Events:
    """Allowlisted metadata only: no exception text, command output or env values."""
    def __init__(self, stream):
        self.stream = stream
        self.release_id = 'unassigned'

    def __call__(self, phase, status, **values):
        allowed = {'available_mib', 'minimum_mib', 'load1', 'cpus', 'backup_bytes', 'elapsed_seconds'}
        if not phase.replace('_', '').isalnum() or status not in {'START', 'PASS', 'FAIL', 'CRITICAL', 'RUNNING'}:
            raise ValueError('Invalid event')
        safe = {'endpoint': smoke.ENDPOINTS, 'classification': smoke.CLASSIFICATIONS,
                'reason_code': diagnostics.REASONS,
                'evidence': smoke.BROWSER_EVIDENCE,
                'readiness_reason': smoke.BROWSER_READINESS_REASONS,
                'validation_reason': WEB_VALIDATION_REASONS,
                'last_validation_reason': WEB_VALIDATION_REASONS}
        if any(not ((k in allowed and type(v) in (int, float)) or
                    (k == 'http_status' and type(v) is int and 0 <= v <= 599) or
                    (k == 'exit_code' and type(v) is int and -255 <= v <= 255) or
                    (k in safe and isinstance(v, str) and v in safe[k]))
               for k, v in values.items()):
            raise ValueError('Unsafe log metadata')
        if not deploy.re.fullmatch(r'[A-Za-z0-9_-]{1,96}', self.release_id):
            raise ValueError('Unsafe release identifier')
        record = dict(time=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
                      phase=phase, status=status, release_id=self.release_id, **values)
        line = json.dumps(record, sort_keys=True)
        self.stream.write(line + '\n')
        self.stream.flush()


def resource_gate(event):
    mem = dict((line.split(':')[0], int(line.split()[1]))
               for line in Path('/proc/meminfo').read_text().splitlines())
    event('resources', 'START', available_mib=mem['MemAvailable'] // 1024,
          minimum_mib=2816, load1=os.getloadavg()[0], cpus=os.cpu_count())
    try:
        deploy.resource_check()
    except Exception:
        event('resources', 'FAIL')
        raise
    event('resources', 'PASS')


def fingerprint():
    # Excludes secrets and caches using the existing baseline policy. Also binds
    # source, old dist, shared packages, dependencies and deployment code.
    data = baseline.fingerprint(APP)
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


def artifact_hashes():
    paths = [APP / 'packages/database/drizzle/0055_admin_user_membership_grants.sql',
             APP / 'packages/database/drizzle/meta/_journal.json', SMOKE]
    paths += sorted(HERE.glob('*.py')) + sorted(HERE.glob('*.sh')) + sorted(HERE.glob('*.mjs'))
    paths += [HERE / 'auth-runtime-review.json']
    paths += sorted((HERE / 'systemd').rglob('*.conf'))
    paths += sorted((HERE.parent / 'scripts').glob('*.sh'))
    return {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}


def approval_check():
    secure_file(APPROVAL)
    secure_file(SMOKE)
    data = json.loads(APPROVAL.read_text())
    if data.get('schema_version') != 2 or data.get('scope') != 'first-deploy-0055':
        raise ValueError('Unsupported approval schema')
    expected = {'old_api': True, 'new_api': True, 'worker': True, 'drain_required': False}
    if any(data.get('compatibility', {}).get(k) is not v for k, v in expected.items()):
        raise ValueError('Compatibility decision missing')
    if data.get('smoke_policy') != 'read-only-required-designated-message-optional':
        raise ValueError('Unsafe smoke policy')
    hashes = artifact_hashes()
    sql = str(APP / 'packages/database/drizzle/0055_admin_user_membership_grants.sql')
    if hashes[sql] != SQL_0055_SHA256 or data.get('artifact_sha256') != hashes:
        raise ValueError('Reviewed tooling or migration changed')
    if not time.time() < data.get('expires_unix', 0) <= time.time() + 86400:
        raise ValueError('Approval expired or exceeds 24-hour window')
    if data.get('runtime_source_sha256') != fingerprint():
        raise ValueError('Reviewed runtime/source changed')
    if data.get('smoke_sha256') != hashlib.sha256(SMOKE.read_bytes()).hexdigest():
        raise ValueError('Smoke review changed')
    return data


def legacy_db(script):
    return deploy.run(['./infrastructure/scripts/run-with-env.sh',
                       'pnpm', '--dir', 'packages/database', script], cwd=APP, timeout=600)


def migration_before(app):
    directory = app / 'packages/database/drizzle'
    journal = (directory / 'meta/_journal.json').read_bytes()
    entries = json.loads(journal)['entries']
    if ([e['tag'] for e in entries[-2:]] !=
            ['0054_welcome_system_notifications', '0055_admin_user_membership_grants']):
        raise ValueError('Expected release ending at migration 0055')
    wanted = deploy.journal_hashes(app)
    if (hashlib.sha256(journal).hexdigest() !=
            '9da9eb5fbb37eb4240446f338cbcac0e21f14bf2118bd15223e203287686b28b' or
            hashlib.sha256('\n'.join(sorted(wanted)).encode()).hexdigest() !=
            'b7b7631e33d80541a151c0e2eefa79a351bd2e3ead8fc1e9e7169769ca25d264' or
            deploy.journal_hashes(APP) != wanted):
        raise ValueError('Reviewed migration journal or SQL hashes changed')
    # Read-only production review: these SQL effects exist; only ledger rows
    # are absent. Never manufacture metadata or allow any other history gap.
    historical_gaps = {
        '2a4d65ec9a168b644664a95d1b787f5968fe9b91d8b5df82ed6db805c3a13477',  # 0008
        '33f33b7d7fb41c5ca2198f3dbad99636c3a5afc845c4cbccc4073300773673b3',  # 0047
    }
    before = deploy.applied(legacy_db('db:status'))
    expected = wanted - {SQL_0055_SHA256}
    if ('e34aa022fa06461d3b2c201d73d7c36f511e1f3e3784b4752864442513f58330' not in before or
            SQL_0055_SHA256 in before or before - expected or
            (expected - before) - historical_gaps):
        raise ValueError('Require 0054 applied, only reviewed historical gaps and 0055 pending')
    # The post-apply validator must expect only the new 0055 ledger row.
    return before | {SQL_0055_SHA256}


def migration_current(app, old=None, runtime=None):
    sql = app / 'packages/database/drizzle/0055_admin_user_membership_grants.sql'
    if hashlib.sha256(sql.read_bytes()).hexdigest() != SQL_0055_SHA256:
        raise ValueError('0055 hash changed: HARD STOP')
    old = old or (BASE / 'current').resolve()
    result = migration.plan(app, old, runtime or old)
    if SQL_0055_SHA256 not in {row['hash'] for row in result[1]}:
        raise ValueError('Immutable migration history mismatch')
    return result


def runtime_sample(kind, app, *, startup=None):
    # Startup kimlikleri API/Web beklemesi boyunca sabit tutulur.
    def pending(message, reason):
        if startup is not None:
            raise web_validation_error(deploy.HealthPending(message), reason)
        raise web_validation_error(ValueError(message), reason)

    def fail(error, reason='runtime_identity_mismatch'):
        raise web_validation_error(error, reason)

    def remember(key, value):
        if startup is not None:
            if key in startup and startup[key] != value:
                fail(deploy.ActivationFailure('Runtime changed during startup'))
            startup[key] = value

    def timeout():
        return startup_remaining(startup['deadline'], 10) if startup is not None else 10

    service = deploy.SERVICES[kind]
    text = deploy.run(['systemctl', 'show', service, '-p', 'MainPID', '-p', 'NRestarts',
                       '-p', 'InvocationID', '-p', 'ControlGroup', '-p', 'ActiveState', '-p', 'SubState'], timeout=timeout())
    state = dict(line.split('=', 1) for line in text.splitlines() if '=' in line)
    if state.get('ActiveState') != 'active' or state.get('SubState') != 'running':
        if kind == 'web' and startup is not None and state.get('ActiveState') != 'activating':
            fail(deploy.ActivationFailure('Web runtime is not starting or running'), 'service_not_running')
        if startup is not None and 'launcher' in startup:
            fail(deploy.ActivationFailure('Runtime stopped during startup'), 'service_not_running')
        pending('Inactive runtime', 'service_not_running')
    if state.get('ControlGroup') != '/system.slice/' + service:
        fail(ValueError('Wrong cgroup'))
    if not deploy.re.fullmatch('[a-f0-9]{32}', state.get('InvocationID', '')):
        fail(ValueError('Missing invocation'))
    if not state.get('NRestarts', '').isdigit():
        fail(ValueError('Missing launcher'))
    # Yalnız ilk, geçerli invocation örneğinde yayımlanmamış PID beklenir.
    # Pozitif ama yanlış PID veya daha önce görülen launcher'ın kaybı retry edilmez.
    if (kind == 'web' and startup is not None and 'launcher' not in startup
            and state.get('MainPID') == '0'):
        remember('invocation', (state['InvocationID'], state['NRestarts']))
        pending('Web main PID pending', 'main_pid_not_ready')
    if kind == 'web' and startup is not None:
        remember('invocation', (state['InvocationID'], state['NRestarts']))
    pids = (Path('/sys/fs/cgroup/system.slice') / service / 'cgroup.procs').read_text().split()
    if state.get('MainPID') not in pids:
        fail(ValueError('Missing launcher'))
    remember('launcher', (state['MainPID'], state['NRestarts'], state['InvocationID']))
    runtime = []
    for pid in pids:
        proc = Path('/proc') / pid
        try:
            cmd = (proc / 'cmdline').read_bytes()
            match = b'dist/main.js' in cmd if kind == 'api' else b'next-server' in cmd
            if match and Path(os.readlink(proc / 'exe')).name == 'node':
                if (proc / 'cwd').resolve() != app.resolve() / ('apps/' + kind):
                    fail(ValueError('Wrong runtime release'), 'release_identity_mismatch')
                runtime.append(pid)
        except FileNotFoundError:
            continue
    if not runtime:
        if startup is not None and 'runtime' in startup:
            fail(deploy.ActivationFailure('Runtime disappeared during startup'))
        pending('Expected one component runtime', 'process_not_ready')
    if len(runtime) != 1:
        fail(ValueError('Expected one component runtime'))
    remember('runtime', runtime[0])
    port = '4000' if kind == 'api' else '3000'
    listener = deploy.run(['ss', '-H', '-ltnp', 'sport = :' + port], timeout=timeout())
    if not listener.strip():
        pending('Runtime listener pending', 'listener_not_ready')
    if any('pid=' + runtime[0] + ',' not in line for line in listener.splitlines()):
        fail(ValueError('Port not owned by selected runtime'), 'listener_identity_mismatch')
    if kind == 'web' and any(set(deploy.re.findall(r'pid=(\d+),', line)) != {runtime[0]}
                             for line in listener.splitlines()):
        fail(ValueError('Port shared with another runtime'), 'listener_identity_mismatch')
    return state['MainPID'], state['NRestarts'], state['InvocationID'], runtime[0]


def api_readiness(app):
    # Pointer hedefi bekleme boyunca sabittir; mevcut kimlik ve port sahipliği zorunludur.
    app = app.resolve()
    deadline = time.monotonic() + API_STARTUP_TIMEOUT
    startup = {'deadline': deadline}
    while True:
        startup_remaining(deadline, API_STARTUP_INTERVAL)
        try:
            first = runtime_sample('api', app, startup=startup)
            for endpoint, expected in (('health/live', (200,)), ('health/ready', (200,)),
                                       ('auth/session', (200, 401))):
                deploy.http('http://127.0.0.1:4000/api/v1/' + endpoint, expected,
                            startup_timeout=startup_remaining(deadline, 5))
            if runtime_sample('api', app, startup=startup) != first:
                raise deploy.ActivationFailure('Runtime changed during startup')
            startup_remaining(deadline, API_STARTUP_INTERVAL)
            return first
        except deploy.HealthPending:
            time.sleep(startup_remaining(deadline, API_STARTUP_INTERVAL))


def web_readiness(app):
    # Next.js launcher -> next-server -> listener sırası transient olabilir.
    # Yerel / endpoint'inde beklenmeyen HTTP durumları readiness kanıtı değildir.
    app = app.resolve()
    deadline = time.monotonic() + WEB_STARTUP_TIMEOUT
    startup = {'deadline': deadline}
    last_reason = None

    def remaining(limit):
        try:
            return startup_remaining(deadline, limit)
        except deploy.ActivationFailure as error:
            if last_reason is not None:
                error.last_validation_reason = last_reason
            raise

    while True:
        remaining(WEB_STARTUP_INTERVAL)
        try:
            first = runtime_sample('web', app, startup=startup)
            request_timeout = remaining(5)
            try:
                deploy.http('http://127.0.0.1:3000/',
                            startup_timeout=request_timeout, retry_http_status=False)
            except (RuntimeError, ValueError) as error:
                raise web_validation_error(error, 'http_not_ready')
            if runtime_sample('web', app, startup=startup) != first:
                raise web_validation_error(deploy.ActivationFailure('Runtime changed during startup'),
                                           'runtime_identity_mismatch')
            remaining(WEB_STARTUP_INTERVAL)
            return first
        except deploy.HealthPending as error:
            last_reason = getattr(error, 'validation_reason', 'validation_error')
            time.sleep(remaining(WEB_STARTUP_INTERVAL))


def strict_health(kind, app):
    # Pin the selected release through startup and the stability window.
    app = app.resolve()
    if kind == 'api':
        first = api_readiness(app)
    elif kind == 'web':
        first = web_readiness(app)
    else:
        deploy.health(kind, app)
    if kind == 'worker':
        return
    if kind not in ('api', 'web'):
        first = runtime_sample(kind, app)
    for _ in range(5):
        time.sleep(2)
        if runtime_sample(kind, app) != first:
            raise web_validation_error(deploy.ActivationFailure('Runtime restarted during observation'),
                                       'runtime_identity_mismatch')


def validate_overrides():
    # Verify merged units without writing /etc or contacting the running services.
    with tempfile.TemporaryDirectory(prefix='sosyospark-unit-review-') as tmp:
        paths = []
        for kind, service in deploy.SERVICES.items():
            data = (HERE / 'systemd' / (kind + '-release.conf')).read_text()
            expected = ('[Service]\nWorkingDirectory=/opt/sosyospark/current\nExecStart=\n'
                        'ExecStart=/usr/bin/bash /opt/sosyospark/current/infrastructure/scripts/'
                        'run-release-env.sh /usr/local/bin/pnpm --filter @sosyospark/' + kind + ' start\n')
            if data not in (expected, expected.removesuffix('\n')):
                raise ValueError('Unreviewed release override')
            unit = Path(tmp) / service
            unit.write_text(deploy.run(['systemctl', 'cat', service]) + '\n' + data)
            paths.append(str(unit))
        deploy.run(['systemd-analyze', 'verify', *paths], timeout=30)


def release_prerequisites():
    """Read-only checks for later backup/stage/build; never execute those steps."""
    for name in ('releases', 'backups', 'shared', '.local/share/pnpm/store'):
        path = BASE / name
        if path.resolve() != path or not path.is_dir():
            raise ValueError('Canonical prerequisite directory required')
    # Sabit yollar kontrol edilir; ambient PATH veya alternatif binary kabul edilmez.
    for executable in deploy.EXECUTABLES.values():
        if not Path(executable).is_file() or not os.access(executable, os.X_OK):
            raise ValueError('Missing deployment executable')
    deploy.run([deploy.EXECUTABLES['runuser'], '-u', 'sosyospark', '--', '/usr/bin/python3', '-B', '-c',
                'import os; from pathlib import Path; '
                'assert all(os.access(p, os.W_OK | os.X_OK) for p in '
                '["/opt/sosyospark/releases", "/opt/sosyospark/.local/share/pnpm/store"]); '
                'assert os.access("/opt/sosyospark/shared/production.env", os.R_OK)'])
    if deploy.run([deploy.EXECUTABLES['runuser'], '-u', 'sosyospark', '--', deploy.EXECUTABLES['pnpm'], '--version'], cwd=APP).strip() != '9.15.9':
        raise ValueError('Pinned pnpm required')
    for name in ('pnpm-lock.yaml', 'pnpm-workspace.yaml'):
        if not (APP / name).is_file():
            raise ValueError('Missing workspace prerequisite')
    build_config.transformed((APP / 'apps/web/next.config.ts').read_text())
    for service in deploy.SERVICES.values():
        path = Path('/etc/systemd/system') / (service + '.d')
        if path.is_symlink():
            raise ValueError('Unsafe override directory')
    deploy.run([deploy.EXECUTABLES['runuser'], '-u', 'sosyospark', '--', deploy.EXECUTABLES['bash'],
                str(HERE.parent / 'scripts/prepare-release.sh'), '--dry-run'])
    deploy.run([deploy.EXECUTABLES['docker'], 'exec', 'sosyospark-postgres', 'sh', '-ec',
                'command -v pg_dump >/dev/null; command -v pg_restore >/dev/null'])


def host_prerequisites(event):
    # The verified adapter installs the host gate; retired legacy path has none.
    raise diagnostics.Failure('CONTROL_PLANE_INCOMPATIBLE')


def auth_runtime_binding(app):
    """Üretilen release'i kendi auth review manifestine bağlar.

    Manifest kendi ağacıyla eşleşmezse kapalı sözlükten tek bir sebep döner;
    komut çıktısı veya ayrıntı yayınlanmaz.
    """
    deploy.run(['/usr/local/bin/node', str(HERE / 'auth-runtime-bind.mjs'), str(app)],
               timeout=60)


class FirstProduction(deploy.Production):
    def __init__(self, event):
        super().__init__(None)
        self.event = event
        self.approval = None
        self.outcome = dict(status='RUNNING', failure_phase=None, failure_reason=None,
                            migration_applied='NO', migration_verified=False,
                            cutover=False, rollback='NOT_ATTEMPTED',
                            recovery='NOT_REQUIRED')
        self.result_log = None

    def release_policy(self, old):
        policy = self.phase('release_classification', self._release_policy, old)
        self.selected_services = policy['services']
        return policy

    def _provenance(self, path, label):
        """Read one immutable {source_manifest, source_fingerprint} record."""
        if path.is_symlink() or not path.is_file():
            raise change_detection.ClassificationFailure(
                'CHANGE_CLASSIFICATION_UNKNOWN: %s invalid' % label)
        try:
            data = json.loads(path.read_text())
        except (OSError, ValueError):
            raise change_detection.ClassificationFailure(
                'CHANGE_CLASSIFICATION_UNKNOWN: %s invalid' % label) from None
        deployed = data.get('source_manifest') if isinstance(data, dict) else None
        if (not isinstance(deployed, dict) or
                data.get('source_fingerprint') != bootstrap.fingerprint(deployed)):
            raise change_detection.ClassificationFailure(
                'CHANGE_CLASSIFICATION_UNKNOWN: %s fingerprint mismatch' % label)
        return data, deployed

    def _release_policy(self, old):
        if (release_manifest is None or
                release_source_fingerprint != bootstrap.fingerprint(release_manifest)):
            raise change_detection.ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: candidate manifest missing')
        proof = old.parent / 'successful.json'
        evidence = old.parent / 'cutover.json'
        if os.path.lexists(proof):
            data, deployed = self._provenance(proof, 'deployed manifest')
            release_path, changed = change_detection.classify(deployed, release_manifest)
            self.outcome.update(release_path=release_path, changed_files=len(changed))
        elif os.path.lexists(evidence):
            # Cut over but never completed: the source delta is still knowable from
            # the cutover record, so classify against it instead of guessing.
            data, deployed = self._provenance(evidence, 'cutover evidence')
            if data.get('release') != str(old):
                raise change_detection.ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: cutover evidence invalid')
            release_path, changed = change_detection.classify(deployed, release_manifest)
            self.outcome.update(release_path=release_path, changed_files=len(changed))
        else:
            gate = old.parent / 'production-gate.json'
            seal = old.parent / 'validated.json'
            try:
                production = json.loads(gate.read_text())
            except (OSError, ValueError):
                raise change_detection.ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: legacy evidence missing') from None
            legacy_keys = {'release', 'backup', 'backup_verified', 'migration_verified',
                           'old_code_schema_compatible'}
            # Legacy evidence must carry every legacy field with the right value, but
            # additive controller fields (e.g. migration_required) are not corruption.
            if (gate.is_symlink() or seal.is_symlink() or not seal.is_file()
                    or not isinstance(production, dict)
                    or not legacy_keys <= set(production)
                    or production.get('release') != str(old)
                    or not all(production.get(name) is True for name in
                               ('backup_verified', 'migration_verified',
                                'old_code_schema_compatible'))):
                raise change_detection.ClassificationFailure('CHANGE_CLASSIFICATION_UNKNOWN: legacy evidence invalid')
            # The old source delta is unknowable. Use the existing most complete
            # release policy once; never manufacture provenance for the old release.
            release_path = change_detection.LEGACY_BASELINE
            self.outcome.update(release_path=release_path, changed_files='UNKNOWN')
        self.release_manifest = release_manifest
        self.source_fingerprint = release_source_fingerprint
        return change_detection.policy(release_path)

    def phase(self, name, fn, *args):
        self.outcome['phase'] = name
        if self.result_log is not None:
            outcome.publish(self.result_log, self.outcome)
        self.event(name, 'START')
        stopped = threading.Event()
        started = time.monotonic()
        def heartbeat():
            while not stopped.wait(15):
                try:
                    self.event(name, 'RUNNING', elapsed_seconds=int(time.monotonic() - started))
                except Exception:
                    return
        thread = threading.Thread(target=heartbeat, daemon=True)
        thread.start()
        try:
            value = fn(*args)
        except BaseException as error:
            if self.outcome['failure_phase'] is None:
                self.outcome['failure_phase'] = name
                reason = getattr(error, 'validation_reason', None)
                self.outcome['failure_reason'] = (reason if reason in WEB_VALIDATION_REASONS else
                    'interrupted' if isinstance(error, (InterruptedError, KeyboardInterrupt)) else
                    'resource_blocked_mem2816_load_cpu_disk8GiB' if name == 'resource_gate' else 'phase_failed')
                if isinstance(error, (diagnostics.Failure, change_detection.ClassificationFailure)):
                    self.outcome['failure_reason'] = error.reason_code
                    self.outcome['exit_code'] = error.exit_code
            try:
                metadata = {}
                if isinstance(error, (diagnostics.Failure, change_detection.ClassificationFailure)):
                    metadata.update(reason_code=error.reason_code, exit_code=error.exit_code)
                if name in ('validate_web', 'validate_worker'):
                    reason = getattr(error, 'validation_reason', None)
                    metadata['validation_reason'] = (reason if isinstance(reason, str)
                        and reason in WEB_VALIDATION_REASONS else 'validation_error')
                    last = getattr(error, 'last_validation_reason', None)
                    if isinstance(last, str) and last in WEB_VALIDATION_REASONS:
                        metadata['last_validation_reason'] = last
                self.event(name, 'FAIL', **metadata)
            except Exception:
                pass
            raise
        finally:
            stopped.set()
            thread.join()
        self.event(name, 'PASS')
        return value

    def preflight(self, preflight_only=False):
        if (BASE / 'current').is_symlink():
            return self.immutable_preflight(preflight_only)
        resource_failed = False
        try:
            resource_gate(self.event)
        except Exception:
            if not preflight_only:
                raise
            resource_failed = True
        for kind in deploy.SERVICES:
            self.phase('preflight_' + kind, strict_health, kind, APP)
        self.phase('nginx', deploy.run, ['systemctl', 'is-active', '--quiet', 'nginx'])
        for name in ('postgres', 'redis', 'minio'):
            state = deploy.run(['docker', 'inspect', '--format',
                              '{{.State.Running}} {{if .State.Health}}{{.State.Health.Status}}{{end}}',
                              'sosyospark-' + name])
            if state.strip() != 'true healthy':
                self.event(name, 'FAIL')
                raise ValueError('Dependency must have healthy container probe')
            self.event(name, 'PASS')
        for name in ('current', 'previous', 'baseline'):
            if os.path.lexists(BASE / name):
                raise ValueError('First release requires absent pointers')
        if deploy.shutil.disk_usage(BASE).free < 8 * 1024**3:
            raise ValueError('Insufficient disk')
        for kind, service in deploy.SERVICES.items():
            override = SYSTEMD / (service + '.d/20-release.conf')
            if os.path.lexists(override):
                raise ValueError('Release override already installed')
            wd = deploy.run(['systemctl', 'show', service, '-p', 'WorkingDirectory', '--value']).strip()
            if wd != str(APP):
                raise ValueError('Expected legacy working directory')
        self.approval = self.phase('compatibility_coherence_approval', approval_check)
        self.phase('smoke_input', smoke_environment)
        self.phase('smoke_credentials', smoke.production_check, smoke_environment(), self.event)
        self.phase('browser_harness_readiness', smoke.browser_readiness_check, self.event)
        self.phase('systemd_template_validation', validate_overrides)
        self.phase('migration_pending', migration_before, APP)
        self.phase('release_prerequisites', release_prerequisites)
        self.baseline = str(self.phase('baseline_reuse', baseline.select, True, not preflight_only))
        self.phase('shared_env_validation', deploy.env_check)
        old = self.phase('baseline_validation', super().preflight, not preflight_only)
        if preflight_only:
            self.event('non_mutating_preflight', 'PASS')
            if resource_failed:
                raise ValueError('Resource gate failed; non-mutating gates passed')
        return old

    def immutable_preflight(self, preflight_only=False):
        from release import release
        old = release(BASE, str((BASE / 'current').resolve()))
        self.old_current = old
        self.event.release_id = old.parent.name
        failures = []

        def gate(name, fn, *args):
            try:
                return self.phase(name, fn, *args)
            except Exception:
                failures.append(name)
                if not preflight_only:
                    raise

        self.runtime_releases = gate('runtime_layout', snapshot.runtime_layout, BASE, old)
        self.deployment_snapshot = gate('seal_inventory_identity_snapshot', snapshot.capture,
                                        BASE, old, self.runtime_releases)
        gate('resource_gate', resource_gate, self.event)
        for kind in deploy.SERVICES:
            gate('preflight_' + kind, strict_health, kind,
                 (self.runtime_releases or {}).get(kind, old))
        gate('rollback_current_immutable', validate_candidate, old)
        gate('rollback_live_environment', self.capture_rollback_evidence, old)
        gate('shared_env_validation', deploy.env_check)
        gate('systemd_template_validation', validate_overrides)
        gate('public_https', super().public)
        gate('release_prerequisites', release_prerequisites)
        self.approval = gate('compatibility_coherence_approval', approval_check)
        gate('migration_forward_pending', migration_current, APP, old, old)
        values = gate('smoke_input', smoke_environment)
        if values is not None:
            gate('smoke_credentials', smoke.production_check, values, self.event)
        gate('browser_harness_readiness', smoke.browser_readiness_check, self.event)
        if not failures:
            gate('host_build_prerequisites', host_prerequisites, self.event)
        if (BASE / 'current').resolve() != old:
            failures.append('current_changed')
        gate('deployment_snapshot_unchanged', self.assert_snapshot)
        non_resource_failures = [name for name in failures if name != 'resource_gate']
        self.event('non_mutating_preflight', 'FAIL' if non_resource_failures else 'PASS')
        if 'resource_gate' in failures:
            self.event('RESOURCE_NOT_READY', 'FAIL')
        if failures:
            raise ValueError('Non-mutating preflight failed')
        return old

    def assert_snapshot(self):
        if not hasattr(self, 'deployment_snapshot'):
            return
        try:
            if snapshot.capture(BASE, self.old_current, self.runtime_releases) != self.deployment_snapshot:
                raise ValueError('Concurrent/manual state change')
        except Exception:
            if hasattr(self, 'deployment_state'):
                self.deployment_state.concurrent_change = True
            self.event('CONCURRENT_STATE_CHANGE', 'CRITICAL')
            raise ValueError('CONCURRENT_STATE_CHANGE: HARD STOP') from None

    def capture_rollback_evidence(self, old):
        layout = getattr(self, 'runtime_releases', {kind: old for kind in deploy.SERVICES})
        samples = {kind: deploy.worker_sample(app) if kind == 'worker' else
                   runtime_sample(kind, app) for kind, app in layout.items()}
        environment = runtime_environment(old, samples)
        seal = hashlib.sha256((old.parent / 'validated.json').read_bytes()).digest()
        self.rollback_evidence = (old, seal, environment, samples)

    def rollback_validate(self, old):
        validate_candidate(old)
        if hasattr(self, 'deployment_snapshot'):
            if (snapshot.identity(old.parent / 'validated.json') != self.deployment_snapshot[1] or
                    snapshot.identity(BASE / 'shared/production.env') != self.deployment_snapshot[2]):
                raise ValueError('rollback_candidate_invalid: seal/env identity changed')
        if not hasattr(self, 'rollback_evidence'):
            raise ValueError('rollback_candidate_invalid: runtime/env UNKNOWN')
        target, seal, environment, _ = self.rollback_evidence
        if target != old or hashlib.sha256((old.parent / 'validated.json').read_bytes()).digest() != seal:
            raise ValueError('rollback_candidate_invalid: OLD_CURRENT seal changed')
        deploy.env_check()
        if runtime_environment(old, {}) != environment:
            raise ValueError('rollback_candidate_invalid: shared environment changed')

    def prepare(self):
        app = self.phase('stage', super().prepare)
        self.event.release_id = app.parent.name
        self.event('release_selected', 'PASS')
        return app

    def build(self, app):
        resource_gate(self.event)
        self.phase('offline_install_serial_shared_api_worker_web_build_seal', self.sealed_build, app)

    def sealed_build(self, app):
        # Build sonrası derlenmiş auth runtime, release ile gelen review manifestine
        # bağlanır: bayat manifest aynı deploy içinde kapalı bir sebeple yakalanır.
        value = super().build(app)
        auth_runtime_binding(app)
        return value

    def migrate(self, app):
        self.assert_snapshot()
        self.phase('source_freeze_recheck', approval_check)
        if hasattr(self, 'old_current'):
            self.phase('migration_release_seal', validate, app)
            before = self.phase('migration_forward_plan', migration_current,
                                app, self.old_current, app)
            if migration.chain(APP) != before[0]:
                raise ValueError('Staged migration source differs from approved source')
            try:
                if before[2]:
                    self.outcome['migration_applied'] = 'UNKNOWN'
                    self.phase('migration_forward_apply', deploy.db, app, 'db:migrate')
                self.phase('migration_forward_verify', migration.verify, app, self.old_current, before)
                self.outcome['migration_applied'] = 'YES' if before[2] else 'NO'
                self.outcome['migration_verified'] = True
            except BaseException:
                try:
                    rows = migration.ledger(app)
                    if rows == before[1]:
                        self.outcome['migration_applied'] = 'NO'
                    elif rows[:len(before[1])] == before[1] and len(rows) > len(before[1]):
                        self.outcome['migration_applied'] = 'YES'
                except Exception:
                    pass
                self.event('migration_no_database_rollback', 'CRITICAL')
                raise
            return
        wanted = self.phase('migration_0054_applied_0055_pending', migration_before, app)
        try:
            self.phase('migration_0055_apply', legacy_db, 'db:migrate')
            if deploy.applied(legacy_db('db:status')) != wanted:
                raise ValueError('Migration verification failed')
            self.event('migration_0055_verified', 'PASS')
        except BaseException:
            self.event('migration_no_database_rollback', 'CRITICAL')
            raise

    def activate(self, app, old):
        self.phase('new_seal', validate, app)
        self.phase('old_seal', validate_candidate, old)
        self.phase('env_before_switch', deploy.env_check)
        self.phase('systemd_template_revalidation', validate_overrides)
        if hasattr(self, 'old_current'):
            if old != self.old_current or (BASE / 'current').resolve() != old:
                raise ValueError('OLD_CURRENT changed before cutover')
            self.rollback_validate(old)
            layout = self.runtime_releases
            for kind, runtime in layout.items():
                strict_health(kind, runtime)
            samples = {kind: deploy.worker_sample(runtime) if kind == 'worker' else
                       runtime_sample(kind, runtime) for kind, runtime in layout.items()}
            if samples != self.rollback_evidence[3]:
                raise ValueError('OLD_CURRENT service identity changed before cutover')
            self.assert_snapshot()
            try:
                self.phase('atomic_switch', deploy.switch, BASE, str(app), False, True)
            finally:
                self.outcome['cutover'] = (BASE / 'current').resolve() == app
            return
        # Bootstrap current to the baseline first; no service references current
        # until validated overrides are installed. Then switch to the new release.
        gate = json.loads((app.parent / 'production-gate.json').read_text())
        if not all(gate.get(k) is True for k in ('backup_verified', 'migration_verified', 'old_code_schema_compatible')):
            raise ValueError('Missing production gate')
        for name in ('baseline', 'previous', 'current'):
            atomic_link(BASE, name, old)
        self.event('bootstrap_baseline_pointers', 'PASS')
        try:
            self.phase('overrides_daemon_reload', super().configure)
        except BaseException:
            # No separate catch-all recovery path: the central state machine owns it.
            self.event('baseline_configuration', 'CRITICAL')
            raise
        self.phase('atomic_switch', deploy.switch, BASE, str(app), False, True)

    def configure(self):
        self.phase('overrides_daemon_reload', super().configure)

    def restart(self, kind):
        self.phase('restart_' + kind, deploy.run, ['systemctl', 'restart', deploy.SERVICES[kind]], None, 90)
        self.phase('validate_' + kind, strict_health, kind, BASE / 'current')

    def public(self):
        self.phase('public_https', super().public)

    def admin_smoke(self):
        self.phase('authenticated_admin_users_smoke', smoke.check,
                   smoke_environment(), self.event)

    def final_runtime(self, app):
        def verify():
            observed = outcome.observe(BASE, deploy.run, deploy.SERVICES)
            self.outcome['runtime'] = observed
            selected = set(getattr(self, 'selected_services', deploy.SERVICES))
            retained = set(deploy.SERVICES) - selected
            layout = getattr(self, 'runtime_releases', {})
            expected = {kind: str(app) if kind in selected else str(layout.get(kind))
                        for kind in deploy.SERVICES}
            if (not observed['stable_current'] or observed['current'] != str(app)
                    or not selected <= set(deploy.SERVICES)
                    or not retained <= set(layout)
                    or set(observed['services']) != set(deploy.SERVICES)
                    or any(item['state'] != 'active' or item['observation'] != 'OBSERVED'
                           or item['releases'] != [expected[kind]]
                           for kind, item in observed['services'].items())):
                raise deploy.validation_error(RuntimeError('Son runtime kimliği doğrulanamadı'),
                                              'runtime_identity_mismatch')
            # Unchanged services must be the very same verified invocation/process,
            # not just another process with the same release working directory.
            for kind in retained:
                validate_candidate(layout[kind])
                strict_health(kind, layout[kind])
                sample = (deploy.worker_sample(layout[kind]) if kind == 'worker' else
                          runtime_sample(kind, layout[kind]))
                if (not hasattr(self, 'rollback_evidence') or
                        sample != self.rollback_evidence[3].get(kind)):
                    raise deploy.validation_error(RuntimeError('Retained runtime identity changed'),
                                                  'runtime_identity_mismatch')
            if outcome.observe(BASE, deploy.run, deploy.SERVICES) != observed:
                raise deploy.validation_error(RuntimeError('Runtime changed during final verification'),
                                              'runtime_identity_mismatch')
        self.phase('final_runtime', verify)


def execute(event, result_log=None):
    def interrupted(*_):
        raise InterruptedError('Interrupted')
    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGINT, interrupted)
    with deploy.deployment_lock(BASE):
        event('lock', 'PASS')
        ops = FirstProduction(event)
        ops.result_log = result_log
        def backup():
            path = ops.phase('postgres_backup_verified', deploy.backup)
            event('backup_size', 'PASS', backup_bytes=path.stat().st_size)
            # Exact backup path is retained in production-gate/successful metadata.
            return path
        if result_log is not None:
            outcome.publish(result_log, ops.outcome)
        try:
            deploy.workflow(ops, backup)
            ops.outcome['status'] = 'SUCCESS'
        except BaseException as error:
            ops.outcome['status'] = 'FAIL'
            if ops.outcome['failure_phase'] is None:
                ops.outcome['failure_phase'] = 'orchestration'
                ops.outcome['failure_reason'] = 'interrupted' if isinstance(error, (InterruptedError, KeyboardInterrupt)) else 'orchestration_failed'
            raise
        finally:
            blocked = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM, signal.SIGINT})
            try:
                if ops.outcome['status'] != 'SUCCESS':
                    ops.outcome['runtime'] = outcome.observe(BASE, deploy.run, deploy.SERVICES)
                if result_log is not None:
                    outcome.publish(result_log, ops.outcome)
            finally:
                signal.pthread_sigmask(signal.SIG_SETMASK, blocked)
        try:
            event('deployment', 'PASS')
        except Exception:
            pass  # Başarı kaydı sonrası telemetry deployment sonucunu değiştirmez.


def smoke_environment():
    # A system-manager service does not inherit the SSH environment. Read only
    # this private operator-supplied input, never the production/payment env.
    secure_file(SMOKE_INPUT)
    data = json.loads(SMOKE_INPUT.read_text())
    allowed = {'ADMIN_SMOKE_SESSION_TOKEN', 'DESIGNATED_TARGET_USER_ID',
               'TARGET_SMOKE_SESSION_TOKEN', 'DESIGNATED_TARGET_DISPOSABLE',
               'DESIGNATED_TARGET_NO_PAYMENT_HISTORY'}
    if not isinstance(data, dict) or set(data) - allowed:
        raise ValueError('Invalid smoke input')
    if not all(isinstance(v, str) and v and '\n' not in v and '\r' not in v for v in data.values()):
        raise ValueError('Invalid smoke input values')
    if not data.get('ADMIN_SMOKE_SESSION_TOKEN'):
        raise ValueError('Admin session required')
    return {'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', **data}


def run_smoke(event):
    result = subprocess.run(['/usr/bin/python3', '-B', str(SMOKE)], cwd=APP,
                            env=smoke_environment(), stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)
    expected = {0: 'PASS', 10: 'PARTIAL'}
    try:
        report = json.loads(result.stdout)
        if report.get('result') != expected.get(result.returncode) or result.returncode not in expected:
            raise ValueError('Smoke failed')
        if report.get('read_only') != 'PASS':
            raise ValueError('Required smoke failed')
    except (ValueError, TypeError, AttributeError):
        raise RuntimeError('Smoke failed; details suppressed') from None
    event('admin_smoke_safe_skip' if result.returncode == 10 else 'admin_smoke_complete', 'PASS')


def service_command(unit, log):
    return ['/usr/bin/systemd-run', '--quiet', '--collect', '--unit=' + unit,
            '--property=Type=exec', '--property=User=root', '--property=UMask=0077',
            '--property=WorkingDirectory=' + str(APP), '--property=Restart=no',
            '--property=KillMode=control-group', '--property=TimeoutStopSec=600',
            '--property=StandardInput=null', '--property=StandardOutput=null',
            '--property=StandardError=null', '--property=Nice=15',
            '--property=IOSchedulingClass=idle',
            '/usr/bin/python3', '-B', str(HERE / 'detached.py'), '--service', str(log)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--start', action='store_true')
    group.add_argument('--dry-run', action='store_true')
    group.add_argument('--preflight-only', action='store_true')
    group.add_argument('--service', type=Path, help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not args.start and args.service is None and not args.preflight_only:
        print('DRY-RUN: system transient service -> lock -> resources/dependencies -> reviewed compatibility/coherence -> baseline -> env -> backup -> stage/offline serial limited build/seal -> exact 0055 migration -> baseline bootstrap/overrides/reload -> switch -> API/Worker/Web -> HTTPS/Admin smoke -> success. No execution.')
        return
    if os.geteuid() != 0:
        raise ValueError('Root required')
    os.umask(0o077)
    if args.preflight_only:
        event = Events(sys.stdout)
        with deploy.deployment_lock(BASE, read_only=True):
            event('lock', 'PASS')
            FirstProduction(event).preflight(preflight_only=True)
        return
    if args.start:
        # Missing review artifacts block even launch; never invent approvals.
        approval_check()
        smoke_environment()
        if LOGS.resolve() != LOGS:
            raise ValueError('Unsafe log directory')
        LOGS.mkdir(mode=0o700, exist_ok=True)
        info = LOGS.stat()
        if info.st_uid != 0 or info.st_mode & 0o077:
            raise ValueError('Log directory must be private/root-owned')
        unit = 'sosyospark-deploy-' + time.strftime('%Y%m%dT%H%M%SZ', time.gmtime()) + '-' + secrets.token_hex(4)
        log = LOGS / (unit + '.jsonl')
        with log.open('x'):
            pass
        outcome.publish(log, dict(status='STARTING', failure_phase=None,
            migration_applied='NO', cutover=False, rollback='NOT_ATTEMPTED',
            recovery='NOT_REQUIRED'))
        try:
            subprocess.run(service_command(unit, log), check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30)
        except Exception:
            # Timeout does not prove systemd refused the start. Status checks the unit.
            outcome.publish(log, dict(status='UNKNOWN', failure_phase='detached_start',
                failure_reason='start_not_acknowledged', migration_applied='UNKNOWN',
                cutover='UNKNOWN', rollback='UNKNOWN', recovery='UNKNOWN'))
            raise
        print('ATTEMPT STARTED:', unit)
        print('Detached unit:', unit + '.service')
        print('Follow: sudo tail -F -- ' + str(log))
        print('Kalıcı sonuç: ' + str(log.with_suffix('.result.json')))
        print('Başlatıldı; bu çıktı deployment SUCCESS anlamına gelmez.')
        return
    log = args.service
    if log.parent != LOGS or not deploy.re.fullmatch(r'sosyospark-deploy-[A-Za-z0-9_-]+\.jsonl', log.name):
        raise ValueError('Unsafe log path')
    secure_file(log)
    with os.fdopen(os.open(log, os.O_WRONLY | os.O_APPEND | os.O_NOFOLLOW), 'w') as stream:
        event = Events(stream)
        with open(os.devnull, 'w') as sink, redirect_stdout(sink), redirect_stderr(sink):
            try:
                execute(event, log)
            except BaseException:
                event('deployment', 'FAIL')
                raise SystemExit(1)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        print('Deployment launcher refused or failed; check private approval artifacts and dedicated phase log. Details suppressed.', file=sys.stderr)
        sys.exit(1)
