"""Durable per-attempt outcome; diagnostic observation never authorizes recovery."""
from contextlib import contextmanager, ExitStack
import hashlib
import json
import os
from pathlib import Path
import secrets
import signal
import stat
import time


@contextmanager
def directory(path):
    """Pin every path component; never follow substituted directory symlinks."""
    path = Path(path)
    if not path.is_absolute() or '..' in path.parts:
        raise ValueError('Unsafe result directory')
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY)
    try:
        for part in path.parts[1:]:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        info = os.fstat(fd)
        if info.st_uid != os.geteuid() or info.st_mode & 0o022:
            raise ValueError('Protected result directory required')
        yield fd
    finally:
        os.close(fd)


def atomic_json(fd, name, data):
    """Private temp -> flush/fsync -> replace -> directory fsync. No target reads."""
    if '/' in name or name in ('.', '..'):
        raise ValueError('Unsafe result filename')
    try:
        info = os.stat(name, dir_fd=fd, follow_symlinks=False)
    except FileNotFoundError:
        pass
    else:
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_uid != os.geteuid():
            raise ValueError('Unsafe result target')
    temporary = '.result-' + secrets.token_hex(16)
    try:
        child = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=fd)
        with os.fdopen(child, 'w') as stream:
            json.dump(data, stream, sort_keys=True)
            stream.write('\n')
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, name, src_dir_fd=fd, dst_dir_fd=fd)
        os.fsync(fd)
    finally:
        try:
            os.unlink(temporary, dir_fd=fd)
        except FileNotFoundError:
            pass


def identity(base, app):
    import release
    identifier = None
    try:
        app = release.release(base, str(app))
        identifier = app.parent.name
        with directory(app.parent) as fd:
            child = os.open('validated.json', os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
            with os.fdopen(child, 'rb') as stream:
                info = os.fstat(stream.fileno())
                if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                    raise ValueError('Unsafe seal')
                digest = hashlib.sha256(stream.read()).hexdigest()
        return {'release_id': app.parent.name, 'seal_sha256': digest}
    except Exception:
        return {'release_id': identifier, 'seal_sha256': None}


def observe(ops):
    """Bounded, read-only, independent of readiness: retain identity even on FAIL."""
    import deploy
    base = ops.base
    result = {'current': identity(base, (base / 'current').resolve()), 'services': {}}
    for kind, service in deploy.SERVICES.items():
        sample = {'state': 'UNKNOWN', 'observation': 'UNAVAILABLE', 'releases': []}
        try:
            text = deploy.run(['systemctl', 'show', service, '-p', 'ActiveState', '-p', 'SubState',
                               '-p', 'MainPID', '-p', 'InvocationID', '-p', 'ControlGroup'], timeout=5)
            state = dict(line.split('=', 1) for line in text.splitlines() if '=' in line)
            if state.get('ActiveState') in {'active', 'activating', 'deactivating', 'inactive', 'failed'}:
                sample['state'] = state['ActiveState']
            if state.get('ControlGroup') != '/system.slice/' + service:
                raise ValueError('Unknown cgroup')
            group = Path('/sys/fs/cgroup/system.slice') / service / 'cgroup.procs'
            pids = group.read_text().split()
            found = []
            for pid in pids:
                if not pid.isdigit():
                    raise ValueError('Invalid PID')
                proc = Path('/proc') / pid
                try:
                    before = (proc / 'stat').read_text().rsplit(')', 1)[1].split()[19]
                    cmd = (proc / 'cmdline').read_bytes()
                    match = b'next-server' in cmd if kind == 'web' else b'dist/main.js' in cmd
                    if not match or Path(os.readlink(proc / 'exe')).name != 'node':
                        continue
                    cwd = (proc / 'cwd').resolve(strict=True)
                    app = cwd.parent.parent
                    if cwd != app / 'apps' / kind:
                        raise ValueError('Unknown runtime layout')
                    entry = identity(base, app)
                    after = (proc / 'stat').read_text().rsplit(')', 1)[1].split()[19]
                    if before != after or pid not in group.read_text().split():
                        raise ValueError('Runtime changed')
                    if entry not in found:
                        found.append(entry)
                except FileNotFoundError:
                    sample['observation'] = 'CHANGED'
            sample['releases'] = found
            again = deploy.run(['systemctl', 'show', service, '-p', 'InvocationID', '--value'], timeout=5).strip()
            if again != state.get('InvocationID'):
                sample['observation'] = 'CHANGED'
            elif sample['observation'] != 'CHANGED':
                sample['observation'] = 'OBSERVED' if found else 'NO_RUNTIME'
            if any(entry['release_id'] is None for entry in found):
                sample['observation'] = 'UNAVAILABLE'
        except Exception:
            pass
        result['services'][kind] = sample
    result['current_after'] = identity(base, (base / 'current').resolve())
    result['stable_current'] = result['current'] == result['current_after']
    return result


def runtime(ops):
    try:
        return ops.observe_runtime()
    except Exception:
        return {'current': {'release_id': None, 'seal_sha256': None},
                'services': {}, 'stable_current': False, 'observation': 'UNAVAILABLE'}


def verify_runtime(ops, app):
    expected = identity(ops.base, app)
    data = runtime(ops)
    if (expected['release_id'] is None or expected['seal_sha256'] is None or not data.get('stable_current') or
            data.get('current') != expected or any(
                data.get('services', {}).get(kind, {}).get('releases') != [expected] or
                data['services'][kind].get('state') != 'active' or
                data['services'][kind].get('observation') != 'OBSERVED'
                for kind in ('api', 'worker', 'web'))):
        raise RuntimeError('Final runtime verification failed')
    return data


@contextmanager
def interrupts():
    previous = {}
    def interrupted(*_):
        raise InterruptedError('Deployment interrupted')
    try:
        for signum in (signal.SIGTERM, signal.SIGINT):
            previous[signum] = signal.signal(signum, interrupted)
        yield
    finally:
        for signum, handler in previous.items():
            signal.signal(signum, handler)


class Attempt:
    def __init__(self, ops):
        self.ops = ops
        self.app = None
        self.phase = 'preflight'
        self.done = False
        self.data = dict(schema_version=1, attempt_id='attempt-' + secrets.token_hex(16),
            candidate={'release_id': None, 'seal_sha256': None}, status='PREFLIGHT_FAILED',
            last_completed_phase=None, failure_phase=None, failure_reason=None,
            migration_started=False, migration_applied='NO', migration_verified=False,
            cutover_started=False, rollback_attempted=False, rollback_result='NOT_ATTEMPTED',
            rollback_target=None, completed_at=None)

    def __enter__(self):
        self.stack = ExitStack()
        try:
            root_fd = self.stack.enter_context(directory(self.ops.base))
            try:
                os.mkdir('deploy-attempts', 0o700, dir_fd=root_fd)
            except FileExistsError:
                pass
            store_fd = os.open('deploy-attempts', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=root_fd)
            self.stack.callback(os.close, store_fd)
            info = os.fstat(store_fd)
            if info.st_uid != os.geteuid() or info.st_mode & 0o077:
                raise ValueError('Private attempt store required')
            os.mkdir(self.data['attempt_id'], 0o700, dir_fd=store_fd)
            self.fd = os.open(self.data['attempt_id'], os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=store_fd)
            self.stack.callback(os.close, self.fd)
            os.fsync(store_fd)
            os.fsync(root_fd)
            self.ops.attempt = self
            return self
        except BaseException:
            self.stack.close()
            raise

    def call(self, phase, fn, *args):
        self.phase = phase
        value = fn(*args)
        self.data['last_completed_phase'] = phase
        return value

    def fail(self, error):
        if self.done:
            return
        if self.data['failure_phase'] is None:
            self.data['failure_phase'] = self.phase
            self.data['failure_reason'] = 'PHASE_FAILED'
            self.data['status'] = {
                'preflight': 'PREFLIGHT_FAILED', 'backup': 'BACKUP_FAILED',
                'build': 'BUILD_FAILED', 'migration': 'MIGRATION_FAILED',
                'cutover': 'CUTOVER_FAILED', 'smoke': 'SMOKE_FAILED',
            }.get(self.phase, 'VALIDATION_FAILED')
        if isinstance(error, (InterruptedError, KeyboardInterrupt, SystemExit)):
            self.data['status'] = 'INTERRUPTED'
            self.data['failure_reason'] = 'CONTROLLED_INTERRUPTION'

    def finish(self):
        if self.done:
            return
        # Repeated TERM/INT must not interrupt durable finalization.
        blocked = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM, signal.SIGINT})
        try:
            self.data['runtime'] = getattr(self, 'success_runtime', None) or runtime(self.ops)
            if self.app is not None:
                self.data['candidate'] = identity(self.ops.base, self.app)
            if self.data['status'] != 'SUCCESS' and self.data['migration_started']:
                try:
                    self.ops.observe_migration(self.app)
                except Exception:
                    pass
            applied = getattr(self.ops, 'migration_applied', self.data['migration_applied'])
            self.data['migration_applied'] = applied if applied in ('YES', 'NO', 'UNKNOWN') else 'UNKNOWN'
            self.data['completed_at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
            atomic_json(self.fd, 'final-result.json', self.data)
            self.done = True
        finally:
            signal.pthread_sigmask(signal.SIG_SETMASK, blocked)

    def __exit__(self, kind, error, traceback):
        try:
            if error is not None:
                self.fail(error)
            self.finish()
        finally:
            self.stack.close()
