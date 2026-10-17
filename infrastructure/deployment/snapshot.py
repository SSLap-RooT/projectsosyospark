"""Private in-memory deployment identities; never serialize secret fingerprints."""
import hashlib
import json
import os
from pathlib import Path


BACKEND_ARTIFACTS = ('apps/api/dist/', 'apps/worker/dist/', 'packages/config/dist/',
                     'packages/contracts/dist/', 'packages/database/dist/')


def recovery_origin(base, old, inventory):
    """Read-only bridge for a previous WEB_ONLY cutover; never trust arbitrary cwd."""
    import bootstrap
    import change_detection
    from candidate import validate_candidate
    from release import release

    previous = release(base, str((base / 'previous').resolve()))
    if previous == old:
        raise ValueError('Mixed runtime has no distinct previous release')
    validate_candidate(previous)
    paths = (old.parent / 'cutover.json', previous.parent / 'successful.json')
    manifests = []
    for path in paths:
        if path.is_symlink() or not path.is_file():
            raise ValueError('Mixed runtime provenance missing')
        data = json.loads(path.read_text())
        manifest = data.get('source_manifest') if isinstance(data, dict) else None
        if (not isinstance(manifest, dict) or
                data.get('source_fingerprint') != bootstrap.fingerprint(manifest)):
            raise ValueError('Mixed runtime provenance invalid')
        if path == paths[0] and data.get('release') != str(old):
            raise ValueError('Mixed runtime cutover target invalid')
        manifests.append(manifest)
    if change_detection.classify(manifests[1], manifests[0])[0] != change_detection.WEB_ONLY:
        raise ValueError('Mixed runtime is not a proven web-only cutover')
    before = json.loads((previous.parent / 'validated.json').read_text())
    # Source equality alone is not evidence that the compiled backend is identical.
    def artifacts(entries):
        return {k: v for k, v in entries.items() if k.startswith(BACKEND_ARTIFACTS)}
    if artifacts(before) != artifacts(inventory):
        raise ValueError('Mixed runtime backend artifacts differ')
    evidence = tuple(identity(p) for p in (*paths, previous.parent / 'validated.json'))
    return previous, evidence


def runtime_targets(captured, old):
    import deploy
    targets = {kind: old for kind in deploy.SERVICES}
    if captured and len(captured) == 5:
        origins = captured[4].get('runtime_origins')
        if origins:
            targets.update(origins[0])
    return targets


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
    inventory = validate(old)
    samples, targets = {}, {}
    recovery = None
    for kind in deploy.SERVICES:
        def sample(app):
            return (deploy.worker_sample(app) if kind == 'worker' else
                    detached.runtime_sample(kind, app))
        try:
            samples[kind] = sample(old)
        except Exception as error:
            # Only a known backend release mismatch may use this narrow bridge.
            # Unknown/inactive/restarted processes and a stale web remain fatal.
            if (kind == 'web' or
                    getattr(error, 'validation_reason', None) != 'release_identity_mismatch'):
                raise
            if recovery is None:
                recovery = recovery_origin(base, old, inventory)
            targets[kind] = recovery[0]
            samples[kind] = sample(recovery[0])
    units = {}
    if recovery is not None:
        units['runtime_origins'] = (targets, recovery[1])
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
