"""Private in-memory deployment identities; never serialize secret fingerprints."""
import hashlib
import os
from pathlib import Path


def identity(path):
    info = path.stat()
    link = path.lstat()
    return (str(path.resolve()), link.st_ino, link.st_mtime_ns, info.st_ino,
            info.st_mtime_ns, info.st_size, info.st_mode, info.st_uid, info.st_gid,
            hashlib.sha256(path.read_bytes()).digest())


def capture(base, old):
    import deploy
    import detached
    from release import validate
    validate(old)
    samples = {kind: deploy.worker_sample(old) if kind == 'worker' else
               detached.runtime_sample(kind, old) for kind in deploy.SERVICES}
    units = {}
    for kind, service in deploy.SERVICES.items():
        text = deploy.run(['systemctl', 'show', service, '-p', 'WorkingDirectory',
                          '-p', 'ExecStart', '-p', 'DropInPaths', '-p', 'FragmentPath'])
        if ('WorkingDirectory=' + str(base / 'current') + '\n' not in text or
                str(base / 'current/infrastructure/scripts/run-release-env.sh') not in text or
                '@sosyospark/' + kind + ' start' not in text):
            raise ValueError('Concurrent/manual service configuration change')
        paths = []
        for line in text.splitlines():
            if line.startswith(('DropInPaths=', 'FragmentPath=')):
                paths.extend(line.split('=', 1)[1].split())
        units[kind] = (text, tuple((p, identity(Path(p))) for p in paths))
    pointers = {}
    for name in ('current', 'previous'):
        p = base / name
        if p.is_symlink():
            pointers[name] = (os.readlink(p), p.lstat().st_ino, p.lstat().st_mtime_ns, str(p.resolve()))
        else:
            raise ValueError('Concurrent/manual pointer change')
    if (base / 'current').resolve() != old:
        raise ValueError('Concurrent/manual current change')
    return (pointers, identity(old.parent / 'validated.json'),
            identity(base / 'shared/production.env'), samples, units)