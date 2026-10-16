"""Private in-memory deployment identities; never serialize secret fingerprints."""
import hashlib
import json
import os
from pathlib import Path


def identity(path):
    info = path.stat()
    link = path.lstat()
    return (str(path.resolve()), link.st_ino, link.st_mtime_ns, info.st_ino,
            info.st_mtime_ns, info.st_size, info.st_mode, info.st_uid, info.st_gid,
            hashlib.sha256(path.read_bytes()).digest())


def source_manifest(app):
    """Read source provenance without manufacturing success for a cutover."""
    import bootstrap
    import change_detection
    proof = app.parent / 'successful.json'
    if not os.path.lexists(proof):
        proof = app.parent / 'cutover.json'
    if proof.is_symlink() or not proof.is_file():
        raise ValueError('Runtime source provenance unavailable')
    data = json.loads(proof.read_text())
    manifest = data.get('source_manifest')
    if (proof.name == 'cutover.json' and data.get('release') != str(app)):
        raise ValueError('Runtime cutover provenance mismatch')
    change_detection.changed_files(manifest, manifest)
    if data.get('source_fingerprint') != bootstrap.fingerprint(manifest):
        raise ValueError('Runtime source fingerprint mismatch')
    return manifest


def runtime_layout(base, old):
    """Allow retained backend runtimes only with a proven web-only source delta."""
    import change_detection
    import deploy
    import outcome
    from candidate import validate_candidate
    from release import release
    observed = outcome.observe(base, deploy.run, deploy.SERVICES)
    if (not observed['stable_current'] or observed['current'] != str(old)
            or set(observed['services']) != set(deploy.SERVICES)):
        raise ValueError('Runtime layout unavailable')
    layout = {}
    for kind, item in observed['services'].items():
        if (item['state'] != 'active' or item['observation'] != 'OBSERVED'
                or len(item['releases']) != 1):
            raise ValueError('Runtime layout unavailable')
        app = release(base, item['releases'][0])
        if app != old:
            if kind == 'web':
                raise ValueError('Web runtime does not match current')
            validate_candidate(app)
            delta, _ = change_detection.classify(source_manifest(app), source_manifest(old))
            if delta not in (change_detection.NO_CHANGE, change_detection.WEB_ONLY):
                raise ValueError('Retained runtime has non-web source changes')
        layout[kind] = app
    return layout


def capture(base, old, runtimes=None):
    import deploy
    import detached
    from release import validate
    validate(old)
    layout = runtimes if runtimes is not None else {kind: old for kind in deploy.SERVICES}
    if set(layout) != set(deploy.SERVICES):
        raise ValueError('Incomplete runtime layout')
    retained_seals = {}
    for app in set(layout.values()) - {old}:
        validate(app)
        retained_seals[str(app)] = identity(app.parent / 'validated.json')
    samples = {kind: deploy.worker_sample(app) if kind == 'worker' else
               detached.runtime_sample(kind, app) for kind, app in layout.items()}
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
            identity(base / 'shared/production.env'), samples, units, retained_seals)
