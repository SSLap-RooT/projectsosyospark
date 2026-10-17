"""Conservative release retention. Caller MUST hold the canonical deployment lock.

Never touch backups, failed/unclassified attempts or files outside releases/.
Only completed successes beyond the newest two are eligible. Live, previous,
baseline and process working-directory targets are protected independently.
"""
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import stat


KEEP_SUCCESSES = 2


def directory(path):
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or path.resolve() != path:
        raise ValueError('Non-canonical retention directory')
    return (info.st_dev, info.st_ino)


def proof(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > 8 * 1024**2:
            raise ValueError('Unsafe success proof')
        content = stream.read(8 * 1024**2 + 1)
        value = json.loads(content)
        timestamp = value.get('time') if isinstance(value, dict) else None
        if type(timestamp) not in (int, float) or not math.isfinite(timestamp) or timestamp <= 0:
            raise ValueError('Invalid success time')
        return timestamp, hashlib.sha256(content).hexdigest()


def protected_targets(base):
    root = base / 'releases'
    protected, pointers = set(), {}
    for name in ('current', 'previous', 'baseline'):
        pointer = base / name
        if name == 'baseline' and not os.path.lexists(pointer):
            continue
        if not pointer.is_symlink():
            raise ValueError('Missing or invalid retention pointer')
        target = pointer.resolve(strict=True)
        if target.name != 'app' or target.parent.parent != root:
            raise ValueError('Retention pointer outside releases')
        directory(target)
        protected.add(target.parent.name)
        pointers[name] = (os.readlink(pointer), pointer.lstat().st_ino)
    # Preserve old generations still held by a service or maintenance process.
    # Permission errors fail closed; vanished processes/kernel threads have no cwd.
    for process in Path('/proc').iterdir():
        if not process.name.isdigit():
            continue
        try:
            target = Path(os.readlink(process / 'cwd'))
        except (FileNotFoundError, ProcessLookupError):
            continue
        if target.is_relative_to(root):
            parts = target.relative_to(root).parts
            if parts:
                protected.add(parts[0])
    return protected, pointers


def plan(base, keep=KEEP_SUCCESSES):
    base = Path(base)
    if type(keep) is not int or keep < 2:
        raise ValueError('Keep at least two successful releases')
    directory(base)
    root = base / 'releases'
    root_identity = directory(root)
    protected, pointers = protected_targets(base)
    successes = []
    for entry in root.iterdir():
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,95}', entry.name):
            continue
        # Unknown/baseline/failed entries are never automatic cleanup targets.
        if (entry.is_symlink() or not entry.is_dir() or entry.name.startswith('baseline-')
                or os.path.lexists(entry / 'baseline.json')):
            continue
        try:
            identity = directory(entry)
            timestamp, digest = proof(entry / 'successful.json')
            directory(entry / 'app')
        except (OSError, ValueError):
            continue
        successes.append((timestamp, entry.name, identity, digest))
    successes.sort(reverse=True)
    protected.update(item[1] for item in successes[:keep])
    candidates = [dict(name=name, identity=identity, proof=digest)
                  for _, name, identity, digest in successes if name not in protected]
    return dict(root_identity=root_identity, pointers=pointers, keep=keep,
                candidates=candidates, protected=sorted(protected))


def apply_locked(base, reviewed):
    """Compare the plan under the same lock; fd-safe rmtree never follows links."""
    base = Path(base)
    if not shutil.rmtree.avoids_symlink_attacks:
        raise RuntimeError('Symlink-safe deletion unavailable')
    if plan(base, reviewed['keep']) != reviewed:
        raise ValueError('Retention plan changed')
    removed = []
    for candidate in reviewed['candidates']:
        protected, pointers = protected_targets(base)
        if (pointers != reviewed['pointers'] or candidate['name'] in protected
                or directory(base / 'releases') != reviewed['root_identity']):
            raise ValueError('Retention protection changed')
        path = base / 'releases' / candidate['name']
        if os.path.ismount(path):
            raise ValueError('Mounted retention candidate')
        if directory(path) != candidate['identity'] or proof(path / 'successful.json')[1] != candidate['proof']:
            raise ValueError('Retention candidate changed')
        # The fd-based stdlib implementation unlinks internal symlinks, not their
        # targets. Reject mounts/devices first; never traverse another filesystem.
        device = path.stat().st_dev
        for parent, dirs, files in os.walk(path, followlinks=False):
            for name in dirs + files:
                child = Path(parent) / name
                if child.is_symlink():
                    continue
                info = child.lstat()
                if info.st_dev != device or os.path.ismount(child):
                    raise ValueError('Mount inside retention candidate')
        shutil.rmtree(path)
        removed.append(candidate['name'])
    return removed


def prune_locked(base, event):
    reviewed = plan(base)
    event('release_retention', 'START')
    removed = apply_locked(base, reviewed)
    event('release_retention', 'PASS', removed_releases=len(removed))
    return removed
