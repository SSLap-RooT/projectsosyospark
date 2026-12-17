#!/usr/bin/env python3
"""Future production orchestrator; default dry-run. Never rolls back databases."""
import argparse
from contextlib import contextmanager
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import stat
import subprocess
import sys
import time
sys.dont_write_bytecode = True
from release import BASE, bootstrap, release, switch, validate
from resources import check as resource_check
from candidate import validate_candidate
from smoke import SmokeFailure
import diagnostics
from rollback_state import DeploymentState, ActivationFailure, authorize

HERE = Path(__file__).resolve().parent
SERVICES = {'api': 'sosyospark-api.service', 'worker': 'sosyospark-worker.service', 'web': 'sosyospark-web.service'}
EXECUTABLES = {
    'rsync': '/usr/bin/rsync',
    'node': '/usr/local/bin/node',
    'pnpm': '/usr/local/bin/pnpm',
    'systemd-run': '/usr/bin/systemd-run',
    'runuser': '/usr/sbin/runuser',
    'docker': '/usr/bin/docker',
    'bash': '/usr/bin/bash',
}


@contextmanager
def deployment_lock(base, read_only=False):
    flags = os.O_RDONLY if read_only else os.O_CREAT | os.O_RDWR
    fd = os.open(base / '.release-switch.lock', flags | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'r' if read_only else 'w') as stream:
        fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def run(args, cwd=None, timeout=120, output=None, input_file=None):
    # Suppress child output, which may contain credentials on errors.
    try:
        p = subprocess.run(args, cwd=cwd, stdout=output or subprocess.PIPE,
                           stderr=subprocess.PIPE, stdin=input_file, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as error:
        raise diagnostics.from_exception(error) from None
    if p.returncode:
        raw = (p.stdout if isinstance(p.stdout, bytes) else b'') + getattr(p, 'stderr', b'')
        raise diagnostics.Failure(diagnostics.classify(raw), p.returncode)
    return p.stdout.decode() if p.stdout else ''


class HealthPending(ActivationFailure):
    """Yalnızca başlangıç sırasında yeniden denenebilir health sonucu."""


def http(url, expected=(200,), *, startup_timeout=None, retry_http_status=True):
    args = ['curl', '--silent', '--show-error', '--max-time',
            str(startup_timeout) if startup_timeout is not None else '5', '--max-redirs', '4',
            '-L', '-o', '/dev/null', '-w', '%{http_code}', url]
    if startup_timeout is None:
        code = run(args, timeout=25)
    else:
        # Çıktı/exception ayrıntıları loglanmaz; yalnızca bilinen transport hataları retry edilir.
        try:
            result = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                    timeout=startup_timeout)
        except subprocess.TimeoutExpired:
            raise HealthPending('Health request timed out') from None
        if result.returncode in (7, 28, 52, 56):
            raise HealthPending('Health transport pending')
        if result.returncode:
            raise RuntimeError('Health command failed (output suppressed)')
        code = result.stdout.decode()
    if int(code) not in expected:
        if startup_timeout is not None and retry_http_status:
            raise HealthPending('Health status pending')
        raise ActivationFailure('Unexpected HTTP status')


# One GET is safe to repeat after a transport failure. Never retry HTTP errors,
# certificate failures or invalid reports. Timings are cumulative from curl start.
PUBLIC_TIMES = ('dns_ms', 'connect_ms', 'tls_ms', 'first_byte_ms', 'total_ms')
PUBLIC_TRANSIENT = frozenset({6, 7, 28, 52, 56})


def public_https(event=None):
    report = ('%{http_code} %{time_namelookup} %{time_connect} %{time_appconnect} '
              '%{time_starttransfer} %{time_total}')
    args = ['/usr/bin/curl', '--disable', '--silent', '--max-time', '10',
            '--proto', '=https', '--proto-redir', '=https', '--max-redirs', '4',
            '-L', '-o', '/dev/null', '-w', report, 'https://sosyospark.com/']
    for attempt in range(1, 4):
        try:
            result = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                    stdin=subprocess.DEVNULL, timeout=12)
        except (OSError, subprocess.TimeoutExpired) as error:
            raise diagnostics.from_exception(error) from None
        fields = result.stdout.split()
        if (len(fields) != 6 or not re.fullmatch(rb'[0-5][0-9]{2}', fields[0]) or
                not all(re.fullmatch(rb'[0-9]{1,3}\.[0-9]{1,6}', value) for value in fields[1:])):
            if result.returncode:
                raise diagnostics.Failure('COMMAND_FAILED', result.returncode)
            raise diagnostics.Failure('INVALID_REPORT')
        status = int(fields[0])
        timings = {key: round(float(value) * 1000) for key, value in zip(PUBLIC_TIMES, fields[1:])}
        retry = attempt < 3 and result.returncode in PUBLIC_TRANSIENT and status in (0, 200)
        passed = result.returncode == 0 and status == 200
        if event is not None:
            event('public_https_attempt', 'RUNNING' if retry else 'PASS' if passed else 'FAIL',
                  attempt=attempt, exit_code=result.returncode, http_status=status, **timings)
        if passed:
            return
        if retry:
            time.sleep(attempt)
            continue
        if result.returncode:
            reason = 'TIMEOUT' if result.returncode == 28 else 'COMMAND_FAILED'
            raise diagnostics.Failure(reason, result.returncode)
        raise ActivationFailure('Unexpected HTTP status')


WORKER_STARTUP_TIMEOUT = 45
WORKER_STARTUP_INTERVAL = 1
# Readiness kanıtı invocation kapsamında sunucu tarafında filtrelenir; `-n` kuyruğu
# uzun ömürlü bir worker'da başlangıç kaydını kırpar.
WORKER_READY_MATCH = '"msg":"worker_ready"'


def validation_error(error, reason):
    error.validation_reason = reason
    return error


def worker_remaining(deadline, limit):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise validation_error(ActivationFailure('Worker startup readiness deadline exceeded'), 'readiness_timeout')
    return min(limit, remaining)


def worker_sample(app, *, startup=None):
    def remember(key, value):
        if startup is not None:
            if key in startup and startup[key] != value:
                raise validation_error(ActivationFailure('Worker changed during startup'), 'runtime_identity_mismatch')
            startup[key] = value

    service = SERVICES['worker']
    text = run(['systemctl', 'show', service, '-p', 'ActiveState', '-p', 'SubState',
                '-p', 'MainPID', '-p', 'NRestarts', '-p', 'InvocationID', '-p', 'ControlGroup'],
               timeout=worker_remaining(startup['deadline'], 10) if startup is not None else 10)
    state = dict(line.split('=', 1) for line in text.splitlines() if '=' in line)
    activating = state.get('ActiveState') == 'activating'
    if state.get('ActiveState') != 'active' or state.get('SubState') != 'running':
        if not (startup is not None and 'launcher' not in startup and activating):
            raise validation_error(ActivationFailure('Worker is not running'), 'service_not_running')
    raw_pid = state.get('MainPID', '')
    invocation = state.get('InvocationID', '')
    cgroup = state.get('ControlGroup', '')
    if (not raw_pid.isdigit() or not re.fullmatch('[a-f0-9]{32}', invocation)
            or not state.get('NRestarts', '').isdigit()
            or cgroup != '/system.slice/' + service):
        raise validation_error(ActivationFailure('Worker identity evidence invalid'),
                               'runtime_identity_mismatch')
    remember('invocation', (invocation, state['NRestarts']))
    pid = int(raw_pid)
    if pid == 0 and startup is not None and 'launcher' not in startup:
        raise validation_error(HealthPending('Worker initial launcher pending'), 'main_pid_not_ready')
    if pid <= 0:
        raise validation_error(ActivationFailure('Observed worker launcher disappeared'),
                               'runtime_identity_mismatch')
    processes = (Path('/sys/fs/cgroup') / cgroup.lstrip('/') / 'cgroup.procs').read_text().split()
    if str(pid) not in processes:
        raise validation_error(ActivationFailure('Worker launcher outside cgroup'),
                               'runtime_identity_mismatch')
    remember('launcher', (pid, state['NRestarts'], invocation))
    if activating:
        raise validation_error(HealthPending('Worker launcher pending'), 'service_not_running')
    runtime = []
    for value in processes:
        proc = Path('/proc') / value
        try:
            args = (proc / 'cmdline').read_bytes().split(b'\0')
            if Path(os.readlink(proc / 'exe')).name == 'node' and args[1:2] == [b'dist/main.js']:
                if (proc / 'cwd').resolve() != app.resolve() / 'apps/worker':
                    raise validation_error(ActivationFailure('Worker running from wrong release'), 'release_identity_mismatch')
                runtime.append(value)
        except FileNotFoundError:
            continue
    if not runtime and startup is not None and 'runtime' not in startup:
        raise validation_error(HealthPending('Worker compiled process pending'), 'process_not_ready')
    if len(runtime) != 1:
        raise validation_error(ActivationFailure('Expected exactly one compiled worker process'), 'runtime_identity_mismatch')
    remember('runtime', runtime[0])
    return pid, state.get('NRestarts'), invocation, runtime[0]


def worker_health(app):
    # Redis/queue probe yok; yalnız invocation kapsamlı salt okunur kanıt beklenir.
    app = app.resolve()
    deadline = time.monotonic() + WORKER_STARTUP_TIMEOUT
    startup = {'deadline': deadline}
    while True:
        worker_remaining(deadline, WORKER_STARTUP_INTERVAL)
        try:
            initial = worker_sample(app, startup=startup)
            worker_journal_ready(initial[2], timeout=worker_remaining(deadline, 10))
            if worker_sample(app, startup=startup) != initial:
                raise ActivationFailure('Worker restarted during readiness check')
            worker_remaining(deadline, WORKER_STARTUP_INTERVAL)
            break
        except HealthPending:
            time.sleep(worker_remaining(deadline, WORKER_STARTUP_INTERVAL))
    # A restart at any point in this observation window is a failed deployment.
    for _ in range(5):
        time.sleep(2)
        if worker_sample(app) != initial:
            raise ActivationFailure('Worker restarted during stability check')
    worker_journal_ready(initial[2])
    if worker_sample(app) != initial:
        raise ActivationFailure('Worker restarted during final journal check')


def worker_journal_ready(invocation, *, timeout=10):
    # Hata taraması invocation kapsamlı son 200 satırla sınırlı kalır.
    logs = run(['journalctl', '--no-pager', '-u', SERVICES['worker'],
                '_SYSTEMD_INVOCATION_ID=' + invocation, '-n', '200', '-o', 'cat'], timeout=timeout)
    for line in logs.splitlines():
        if 'Worker failed to start' in line:
            raise ActivationFailure('Worker startup error (details suppressed)')
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if isinstance(entry, dict):
            if isinstance(entry.get('level'), (int, float)) and entry['level'] >= 50:
                raise RuntimeError('Worker logged an error (details suppressed)')
    # Readiness kanıtı ayrı ve filtrelenmiş sorguyla alınır: worker_ready süreç
    # başlangıcında bir kez yazılır, bu yüzden satır sayısıyla sınırlı bir kuyruk
    # onu saatler sonra kaybeder ve sağlıklı worker readiness_timeout ile düşer.
    try:
        evidence = run(['journalctl', '--no-pager', '-u', SERVICES['worker'],
                        '_SYSTEMD_INVOCATION_ID=' + invocation, '-g', WORKER_READY_MATCH,
                        '-o', 'cat'], timeout=timeout)
    except diagnostics.Failure as error:
        # journalctl -g eşleşme bulamazsa exit 1 döner; kanıt yokluğu komut hatası değildir.
        if error.exit_code != 1:
            raise
        evidence = ''
    for line in evidence.splitlines():
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if isinstance(entry, dict) and entry.get('msg') == 'worker_ready':
            return
    raise HealthPending('Worker readiness evidence missing from invocation journal')


def health(kind, app=None):
    if kind == 'worker':
        worker_health(app or BASE / 'current')
        return
    port = 4000 if kind == 'api' else 3000
    deadline = time.monotonic() + 45

    def remaining(limit):
        budget = deadline - time.monotonic()
        if budget <= 0:
            raise ActivationFailure(kind + ' startup readiness deadline exceeded')
        return min(limit, budget)

    for attempt in range(12):
        try:
            run(['systemctl', 'is-active', '--quiet', SERVICES[kind]], timeout=remaining(10))
            try:
                with socket.create_connection(('127.0.0.1', port), timeout=remaining(2)):
                    pass
            except (ConnectionError, TimeoutError):
                raise HealthPending('Health listener pending') from None
            if kind == 'api':
                http('http://127.0.0.1:4000/api/v1/health/live', startup_timeout=remaining(5))
                http('http://127.0.0.1:4000/api/v1/health/ready', startup_timeout=remaining(5))
                http('http://127.0.0.1:4000/api/v1/auth/session', (200, 401), startup_timeout=remaining(5))
            else:
                http('http://127.0.0.1:3000/', startup_timeout=remaining(5))
            remaining(1)
            return
        except ActivationFailure:
            if attempt == 11:
                raise ActivationFailure(kind + ' health failed after bounded retries') from None
            time.sleep(remaining(2))


def env_check():
    import pwd
    p = BASE / 'shared/production.env'
    stat = p.stat()
    if stat.st_mode & 0o777 != 0o600 or stat.st_uid != pwd.getpwnam('sosyospark').pw_uid:
        raise ValueError('Unsafe shared environment owner/mode')
    if p.resolve() != BASE / 'app/.env.local':
        raise ValueError('Shared env must point to reviewed legacy environment')


def backup():
    root = BASE / 'backups'
    if root.resolve() != root or not root.is_dir():
        raise ValueError('Canonical existing backup directory required')
    p = root / (time.strftime('production-%Y%m%dT%H%M%SZ-', time.gmtime()) + secrets.token_hex(6) + '.dump')
    # Keep the directory and the dump pinned through verification. Never create
    # a readable file and narrow its permissions afterwards.
    directory = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        folder = os.fstat(directory)
        if folder.st_uid != os.geteuid() or stat.S_IMODE(folder.st_mode) != 0o700:
            raise ValueError('Private backup directory required')
        flags = os.O_RDWR | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW
        with os.fdopen(os.open(p.name, flags, 0o600, dir_fd=directory), 'w+b') as stream:
            def verify_permissions():
                info = os.fstat(stream.fileno())
                if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or
                        info.st_uid != os.geteuid() or stat.S_IMODE(info.st_mode) != 0o600 or
                        not os.path.samestat(info, p.lstat())):
                    raise ValueError('Unsafe backup file')
                return info

            verify_permissions()
            run(['docker', 'exec', 'sosyospark-postgres', 'sh', '-ec',
                 'exec pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"'], timeout=900, output=stream)
            stream.flush()
            os.fsync(stream.fileno())
            if verify_permissions().st_size == 0:
                raise RuntimeError('Empty backup')
            stream.seek(0)
            run(['docker', 'exec', '-i', 'sosyospark-postgres', 'pg_restore', '--list'],
                input_file=stream, timeout=120)
            verify_permissions()
    finally:
        os.close(directory)
    return p


def db(app, script):
    return run([EXECUTABLES['runuser'], '-u', 'sosyospark', '--', EXECUTABLES['bash'],
                str(app / 'infrastructure/scripts/run-release-env.sh'),
                '/usr/local/bin/pnpm', '--dir', 'packages/database', script], cwd=app, timeout=600)


def journal_hashes(app):
    directory = app / 'packages/database/drizzle'
    entries = json.loads((directory / 'meta/_journal.json').read_text())['entries']
    return {hashlib.sha256((directory / (entry['tag'] + '.sql')).read_bytes()).hexdigest() for entry in entries}


def applied(text):
    return set(re.findall(r'^- \d+ ([a-f0-9]{64})$', text, re.MULTILINE))


class Production:
    def __init__(self, baseline):
        self.base = BASE
        self.baseline = baseline

    def preflight(self, check_resources=True):
        if not self.baseline:
            import snapshot
            self.old_current = release(BASE, str((BASE / 'current').resolve()))
            self.deployment_snapshot = snapshot.capture(BASE, self.old_current)
            from candidate import runtime_environment
            self.rollback_environment = runtime_environment(self.old_current, self.deployment_snapshot[3])
        env_check()
        if check_resources:
            resource_check()
        if shutil.disk_usage(BASE).free < 8 * 1024**3:
            raise RuntimeError('At least 8 GiB free disk required')
        root = BASE / 'releases'
        if root.resolve() != root or not root.is_dir():
            raise ValueError('Provision releases root first')
        for kind, service in SERVICES.items():
            wd = run(['systemctl', 'show', service, '-p', 'WorkingDirectory', '--value']).strip()
            cmd = run(['systemctl', 'show', service, '-p', 'ExecStart', '--value'])
            expected = BASE / ('app' if self.baseline else 'current')
            wrapper = 'run-with-env.sh' if self.baseline else 'run-release-env.sh'
            if (wd != str(expected) or str(expected / 'infrastructure/scripts' / wrapper) not in cmd
                    or '@sosyospark/' + kind + ' start' not in cmd):
                raise ValueError('Unexpected systemd configuration')
            if self.baseline and (Path('/etc/systemd/system') / (service + '.d/20-release.conf')).exists():
                raise ValueError('Bootstrap override already exists; manual review required')
            health(kind, expected)
        run(['systemctl', 'is-active', '--quiet', 'nginx'])
        public_https(getattr(self, 'event', None))
        if self.baseline:
            if os.path.lexists(BASE / 'current') or os.path.lexists(BASE / 'previous'):
                raise ValueError('Bootstrap requires absent current/previous')
            old = release(BASE, self.baseline)
            if json.loads((old.parent / 'baseline.json').read_text()).get('runtime_verified') is not True:
                raise ValueError('Verified baseline required')
        else:
            if not (BASE / 'current').is_symlink() or not (BASE / 'previous').is_symlink():
                raise ValueError('Established current/previous required')
            old = release(BASE, str((BASE / 'current').resolve()))
        validate_candidate(old)
        return old

    def assert_snapshot(self):
        if not hasattr(self, 'deployment_snapshot'):
            return
        import snapshot
        try:
            if snapshot.capture(self.base, self.old_current) != self.deployment_snapshot:
                raise ValueError('State changed')
        except Exception:
            if hasattr(self, 'deployment_state'):
                self.deployment_state.concurrent_change = True
            raise ValueError('Concurrent/manual state change: HARD STOP') from None

    def rollback_validate(self, old):
        import snapshot
        validate_candidate(old)
        if not hasattr(self, 'deployment_snapshot') or old != self.old_current:
            raise ValueError('rollback_candidate_invalid: runtime/env UNKNOWN')
        if (snapshot.identity(old.parent / 'validated.json') != self.deployment_snapshot[1] or
                snapshot.identity(self.base / 'shared/production.env') != self.deployment_snapshot[2]):
            raise ValueError('rollback_candidate_invalid: seal/env changed')
        from candidate import runtime_environment
        if not hasattr(self, 'rollback_environment') or runtime_environment(old, {}) != self.rollback_environment:
            raise ValueError('ROLLBACK_CANDIDATE_INVALID: runtime/env UNKNOWN')

    def prepare(self):
        output = run([EXECUTABLES['runuser'], '-u', 'sosyospark', '--', EXECUTABLES['bash'], str(HERE.parent / 'scripts/prepare-release.sh'), '--execute'], timeout=600)
        return release(BASE, output.strip().splitlines()[-1])

    def build(self, app):
        run(['bash', str(HERE.parent / 'scripts/build-release.sh'), str(app), '--execute'], timeout=3700)
        validate(app)
        # Root-own the release boundary and seal, without recursive ownership changes.
        # Builder can no longer replace the seal by renaming its parent directory.
        os.chown(app.parent, 0, -1)

    def migrate(self, app):
        wanted = journal_hashes(app)
        before = applied(db(app, 'db:status'))
        if not before or not before.issubset(wanted):
            raise ValueError('Production journal does not match release history')
        db(app, 'db:migrate')
        if applied(db(app, 'db:status')) != wanted:
            raise ValueError('Post-migration hash verification failed')

    def activate(self, app, old):
        self.assert_snapshot()
        if self.baseline:
            bootstrap(BASE, str(app), str(old), True)
        else:
            switch(BASE, str(app), execute=True)

    def configure(self):
        if not self.baseline:
            return
        # Pointer now exists and previous is durable. No missing-current unit window.
        for kind, service in SERVICES.items():
            directory = Path('/etc/systemd/system') / (service + '.d')
            if directory.is_symlink():
                raise ValueError('Unsafe override directory')
            directory.mkdir(mode=0o755, exist_ok=True)
            destination = directory / '20-release.conf'
            data = (HERE / 'systemd' / (kind + '-release.conf')).read_bytes()
            if destination.exists():
                if destination.is_symlink() or destination.read_bytes() != data:
                    raise ValueError('Conflicting override')
                continue
            temporary = directory / ('.20-release-' + secrets.token_hex(8))
            with temporary.open('xb') as stream:
                stream.write(data)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, destination)
        run(['systemctl', 'daemon-reload'])

    def restart(self, kind):
        run(['systemctl', 'restart', SERVICES[kind]], timeout=90)
        health(kind)

    def public(self):
        run(['systemctl', 'is-active', '--quiet', 'nginx'])
        public_https(getattr(self, 'event', None))


def workflow(ops, backup_fn=backup):
    old = ops.preflight()
    state = DeploymentState()
    ops.deployment_state = state
    if hasattr(ops, 'outcome'):
        ops.outcome['recovery'] = 'NOT_REQUIRED'
    policy = (ops.release_policy(old) if getattr(ops, 'change_detection_required', False) else
              {'backup': True, 'migrate': True, 'configure': True,
               'services': tuple(SERVICES)})
    if policy.get('no_change') is True:
        return old
    if hasattr(ops, 'assert_snapshot'):
        ops.assert_snapshot()
    saved = backup_fn() if policy['backup'] else None
    if hasattr(ops, 'assert_snapshot'):
        ops.assert_snapshot()
    app = ops.prepare()
    if hasattr(ops, 'assert_snapshot'):
        ops.assert_snapshot()
    ops.build(app)
    migration_started = False
    try:
        if policy['migrate']:
            migration_started = True
            if hasattr(ops, 'assert_snapshot'):
                ops.assert_snapshot()
            ops.migrate(app)
        with (app.parent / 'production-gate.json').open('x') as stream:
            json.dump({'release': str(app), 'backup': str(saved),
                       'backup_verified': saved is not None or not policy['backup'],
                       'migration_verified': True,
                       'migration_required': policy['migrate'],
                       'old_code_schema_compatible': True}, stream)
        if hasattr(ops, 'assert_snapshot'):
            ops.assert_snapshot()
        try:
            ops.activate(app, old)
        finally:
            state.cutover = ((ops.base / 'current').is_symlink() and
                             (ops.base / 'current').resolve() == app)
        if state.cutover and hasattr(ops, 'release_manifest'):
            # Immutable cutover provenance, never a success marker: it records only
            # which source reached production. successful.json alone means a completed
            # release, so a release that cuts over and then fails keeps the baseline
            # delta its successor must be classified against.
            with (app.parent / 'cutover.json').open('x') as stream:
                json.dump({'release': str(app),
                           'source_manifest': ops.release_manifest,
                           'source_fingerprint': ops.source_fingerprint}, stream)
        if policy['configure']:
            ops.configure()
        for kind in policy['services']:
            ops.restart(kind)
        ops.public()
        state.activation_complete = True
        if hasattr(ops, 'admin_smoke'):
            try:
                ops.admin_smoke()
            except SmokeFailure as failure:
                # Only the smoke boundary may publish explicit application evidence.
                if failure.classification == 'APPLICATION_REGRESSION':
                    state.reason = 'APPLICATION_REGRESSION'
                raise
        if hasattr(ops, 'final_runtime'):
            ops.final_runtime(app)
        with (app.parent / 'successful.json').open('x') as stream:
            result = {'time': time.time(), 'previous': str(old), 'backup': str(saved)}
            if hasattr(ops, 'release_manifest'):
                result.update(release_path=ops.outcome['release_path'],
                              source_manifest=ops.release_manifest,
                              source_fingerprint=ops.source_fingerprint)
            json.dump(result, stream)
        print('Deployment successful:', app)
    except BaseException as failure:
        if hasattr(ops, 'outcome'):
            ops.outcome['cutover'] = state.cutover
        if state.cutover and not state.activation_complete and isinstance(failure, ActivationFailure):
            state.reason = 'RELEASE_ACTIVATION_FAILURE'
        if hasattr(ops, 'event'):
            try:
                ops.event('deployment', 'FAIL')
            except Exception:
                pass  # Telemetry cannot decide recovery or hide the original failure.
        if migration_started:
            print('WARNING: DB migrations may remain applied; NEVER automatically rolled back.', file=sys.stderr)
        if state.decision() is not None:
            if hasattr(ops, 'outcome'):
                ops.outcome['recovery'] = 'ROLLBACK_REQUIRED'
            try:
                try:
                    if (ops.base / 'current').resolve() != app:
                        state.concurrent_change = True
                        raise ValueError('CONCURRENT_STATE_CHANGE: HARD STOP')
                    if hasattr(ops, 'rollback_validate'):
                        ops.rollback_validate(old)
                    else:
                        validate_candidate(old)
                    if (ops.base / 'current').resolve() != app:
                        state.concurrent_change = True
                        raise ValueError('CONCURRENT_STATE_CHANGE: HARD STOP')
                except BaseException:
                    if hasattr(ops, 'event'):
                        ops.event('ROLLBACK_CANDIDATE_INVALID', 'CRITICAL')
                    raise
                authorize(state)
                switch(ops.base, str(old), rollback=True, execute=True)
                if hasattr(ops, 'outcome'):
                    ops.outcome['rollback'] = 'SWITCHED'
                ops.configure()
                failures = []
                for kind in SERVICES:
                    try:
                        ops.restart(kind)
                    except BaseException as error:
                        failures.append(error)
                if failures:
                    raise RuntimeError('Rollback component validation failed') from failures[0]
                ops.public()
                if hasattr(ops, 'outcome'):
                    ops.outcome['rollback'] = 'SUCCEEDED'
                    ops.outcome['recovery'] = 'ROLLED_BACK'
                    ops.outcome['current_release'] = str(old)
                print('APPLICATION ROLLBACK PASS; DB MIGRATIONS REMAIN APPLIED', file=sys.stderr)
                if hasattr(ops, 'event'):
                    ops.event('rollback', 'PASS')
            except BaseException:
                if hasattr(ops, 'outcome'):
                    ops.outcome['rollback'] = 'FAILED_OR_REJECTED'
                    ops.outcome['recovery'] = 'OPERATOR_REQUIRED'
                if hasattr(ops, 'event'):
                    ops.event('rollback', 'CRITICAL')
                print('CRITICAL: APPLICATION ROLLBACK FAILED; operator intervention required', file=sys.stderr)
                raise
        raise


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--execute', action='store_true')
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--bootstrap-baseline')
    parser.add_argument('--approve-schema-compatible', action='store_true')
    parser.add_argument('--confirm-source-frozen', action='store_true')
    parser.add_argument('--approve-first-systemd-install', action='store_true')
    args = parser.parse_args()
    if not args.execute or args.dry_run:
        print('DRY-RUN: lock -> preflight/resources/baseline -> backup -> snapshot -> offline dependencies/serial API/Worker/Web builds -> seal -> migration status/apply/verify -> atomic switch -> API health -> Worker stability/readiness -> Web health -> public smoke -> success; failure: synchronized API/Worker/Web rollback, never DB rollback')
        return
    if os.geteuid() != 0 or not args.approve_schema_compatible or not args.confirm_source_frozen:
        raise ValueError('Root, schema compatibility and source-freeze approvals required')
    if args.bootstrap_baseline and not args.approve_first_systemd_install:
        raise ValueError('First cutover requires explicit future systemd-install approval')
    os.umask(0o027)
    def interrupted(*_):
        raise InterruptedError('Deployment interrupted')
    signal.signal(signal.SIGTERM, interrupted)
    with deployment_lock(BASE):
        workflow(Production(args.bootstrap_baseline))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(type(error).__name__ + ': ' + str(error), file=sys.stderr)
        sys.exit(1)