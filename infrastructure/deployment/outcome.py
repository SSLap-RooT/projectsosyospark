"""Salt okunur runtime gözlemi ve mevcut private log yanında atomik sonuç."""
import json
import os
from pathlib import Path
import secrets
import stat


def observe(base, run, services):
    def pointer():
        try:
            return str((base / 'current').resolve(strict=True))
        except OSError:
            return None

    result = {'current': pointer(), 'services': {}}
    for kind, service in services.items():
        item = {'state': 'UNKNOWN', 'releases': [], 'observation': 'UNAVAILABLE'}
        try:
            text = run(['systemctl', 'show', service, '-p', 'ActiveState', '-p',
                        'SubState', '-p', 'InvocationID', '-p', 'ControlGroup'], timeout=5)
            state = dict(line.split('=', 1) for line in text.splitlines() if '=' in line)
            if state.get('ActiveState') in ('active', 'activating', 'inactive', 'failed', 'deactivating'):
                item['state'] = state['ActiveState']
            if state.get('ControlGroup') != '/system.slice/' + service:
                raise ValueError('Beklenmeyen cgroup')
            group = Path('/sys/fs/cgroup/system.slice') / service / 'cgroup.procs'
            for pid in group.read_text().split():
                if not pid.isdigit():
                    raise ValueError('Geçersiz PID')
                proc = Path('/proc') / pid
                before = (proc / 'stat').read_text().rsplit(')', 1)[1].split()[19]
                args = (proc / 'cmdline').read_bytes().split(b'\0')
                match = b'next-server' in args[0] if kind == 'web' else args[1:2] == [b'dist/main.js']
                if not match or Path(os.readlink(proc / 'exe')).name != 'node':
                    continue
                cwd = (proc / 'cwd').resolve(strict=True)
                app = cwd.parent.parent
                if (cwd != app / 'apps' / kind or app.name != 'app' or
                        app.parent.parent != base / 'releases'):
                    raise ValueError('Beklenmeyen runtime yolu')
                if (before != (proc / 'stat').read_text().rsplit(')', 1)[1].split()[19]
                        or pid not in group.read_text().split()):
                    raise ValueError('Runtime değişti')
                if str(app) not in item['releases']:
                    item['releases'].append(str(app))
            invocation = run(['systemctl', 'show', service, '-p', 'InvocationID', '--value'], timeout=5).strip()
            if not invocation or invocation != state.get('InvocationID'):
                raise ValueError('Invocation değişti')
            item['observation'] = 'OBSERVED' if item['releases'] else 'NO_RUNTIME'
        except Exception:
            pass
        result['services'][kind] = item
    result['current_after'] = pointer()
    result['stable_current'] = result['current'] is not None and result['current'] == result['current_after']
    return result


def publish(log, data):
    # Kurulu adapter zaten root kontrollü LOGS parent zincirini doğrular.
    info = log.parent.lstat()
    if (not stat.S_ISDIR(info.st_mode) or info.st_uid != os.geteuid()
            or info.st_mode & 0o077 or log.parent.resolve() != log.parent):
        raise ValueError('Private sonuç dizini gerekli')
    target = log.with_suffix('.result.json')
    temporary = log.parent / ('.result-' + secrets.token_hex(12))
    try:
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'w') as stream:
            json.dump(data, stream, sort_keys=True)
            stream.write('\n')
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, target)
        fd = os.open(log.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        temporary.unlink(missing_ok=True)