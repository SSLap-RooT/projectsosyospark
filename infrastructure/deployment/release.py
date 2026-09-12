#!/usr/bin/env python3
"""Filesystem-only release primitives. No builds, services or database operations."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sys
sys.dont_write_bytecode = True

BASE = Path('/opt/sosyospark')
REQUIRED = (
    'apps/api/dist/main.js', 'apps/web/.next/BUILD_ID',
    'apps/worker/dist/main.js', 'apps/worker/dist/logger.js', 'apps/worker/dist/redis.js',
    'apps/web/.next/build-manifest.json', 'apps/web/.next/routes-manifest.json',
    'apps/web/.next/prerender-manifest.json', 'apps/web/.next/required-server-files.json',
    'apps/web/.next/server/app-paths-manifest.json',
    'packages/config/dist/index.js', 'packages/contracts/dist/index.js',
    'packages/database/dist/index.js', 'packages/ui/dist/index.js',
)


def release(base, value):
    p = Path(value)
    root = base / 'releases'
    if base.resolve() != base or root.is_symlink():
        raise ValueError('Release root must not traverse symlinks')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,95}', p.parent.name):
        raise ValueError('Invalid release ID')
    if p != root / p.parent.name / 'app' or p.resolve() != p or not p.is_dir():
        raise ValueError('Expected canonical releases/<id>/app directory')
    return p


def inventory(app):
    result = {}
    for p in sorted(app.rglob('*')):
        rel = p.relative_to(app).as_posix()
        # Next may write cache at runtime; it is not an executable artifact.
        if rel == 'apps/web/.next/cache' or rel.startswith('apps/web/.next/cache/'):
            continue
        if p.name.startswith('.env') and p.name != '.env.example':
            raise ValueError('Environment file inside release')
        if p.is_symlink():
            if not p.resolve().is_relative_to(app) or not p.exists():
                raise ValueError('External or broken symlink: ' + rel)
            result[rel] = 'link:' + os.readlink(p)
        elif p.is_file():
            h = hashlib.sha256()
            with p.open('rb') as stream:
                for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                    h.update(chunk)
            result[rel] = h.hexdigest()
    return result


def validate(app, sealed=True):
    # Validate link boundaries before reading any artifact contents.
    data = inventory(app)
    for name in REQUIRED:
        p = app / name
        if not p.is_file() or p.stat().st_size == 0:
            raise ValueError('Missing artifact: ' + name)
        if name.endswith('.json'):
            json.loads(p.read_text())
    for name in ['apps/web/.next/static', 'node_modules/.pnpm']:
        p = app / name
        if not p.is_dir() or not any(p.iterdir()):
            raise ValueError('Missing runtime directory: ' + name)
    required = json.loads((app / 'apps/web/.next/required-server-files.json').read_text())
    for name in required.get('files', []):
        p = app / 'apps/web' / name
        if not p.resolve().is_relative_to(app) or not p.is_file():
            raise ValueError('Missing Next required file')
    if sealed:
        manifest = app.parent / 'validated.json'
        if manifest.is_symlink() or json.loads(manifest.read_text()) != data:
            raise ValueError('Release changed after validation')
    return data


def atomic_link(base, name, target):
    dest = base / name
    if os.path.lexists(dest) and not dest.is_symlink():
        raise ValueError('Refusing to replace non-symlink ' + name)
    tmp = base / ('.' + name + '-' + secrets.token_hex(8))
    try:
        tmp.symlink_to(target)
        os.replace(tmp, dest)
        fd = os.open(base, os.O_DIRECTORY)
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    finally:
        if tmp.is_symlink():
            tmp.unlink()


def switch(base, target, rollback=False, execute=False):
    target = release(base, target)
    validate(target)
    from candidate import dependencies
    dependencies(target)
    current = base / 'current'
    if not current.is_symlink():
        raise ValueError('No current immutable release: manual bootstrap required')
    old = release(base, str(current.resolve()))
    if not rollback:
        validate(old)
        dependencies(old)
    if old == target:
        raise ValueError('Already current')
    if rollback:
        previous = base / 'previous'
        if not previous.is_symlink() or previous.resolve() != target:
            raise ValueError('Rollback target is not known previous release')
    if execute:
        if not rollback:
            gate = target.parent / 'production-gate.json'
            approval = json.loads(gate.read_text())
            if (approval.get('release') != str(target)
                    or approval.get('backup_verified') is not True
                    or approval.get('migration_verified') is not True
                    or approval.get('old_code_schema_compatible') is not True):
                raise ValueError('Backup/migration/compatibility approval required')
        if not rollback and (target.parent / 'production-gate.json').is_symlink():
            raise ValueError('Approval must not be a symlink')
        # previous is durable before current changes; neither release is deleted.
        if not rollback:
            atomic_link(base, 'previous', old)
        atomic_link(base, 'current', target)
    print(('SWITCH' if execute else 'DRY-RUN SWITCH'), old, '->', target)


def bootstrap(base, target, baseline, execute=False):
    target = release(base, target)
    baseline = release(base, baseline)
    if target == baseline or os.path.lexists(base / 'current') or os.path.lexists(base / 'previous'):
        raise ValueError('Bootstrap requires distinct releases and absent pointers')
    validate(target)
    validate(baseline)
    from candidate import dependencies
    dependencies(target)
    dependencies(baseline)
    proof = json.loads((baseline.parent / 'baseline.json').read_text())
    if proof.get('runtime_verified') is not True:
        raise ValueError('Verified runtime baseline required')
    gate = target.parent / 'production-gate.json'
    approval = json.loads(gate.read_text())
    if gate.is_symlink() or approval.get('release') != str(target) or not all(
        approval.get(k) is True for k in ('backup_verified', 'migration_verified', 'old_code_schema_compatible')
    ):
        raise ValueError('Production approval required')
    if execute:
        atomic_link(base, 'baseline', baseline)
        atomic_link(base, 'previous', baseline)
        atomic_link(base, 'current', target)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['validate', 'seal', 'activate', 'rollback'])
    parser.add_argument('path')
    parser.add_argument('--execute', action='store_true')
    args = parser.parse_args()
    if args.action in ('activate', 'rollback'):
        if args.execute:
            if os.geteuid() != 0:
                raise ValueError('Activation requires root')
            fd = os.open(BASE / '.release-switch.lock', os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
            with os.fdopen(fd, 'w') as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                switch(BASE, args.path, args.action == 'rollback', True)
        else:
            switch(BASE, args.path, args.action == 'rollback')
    else:
        app = release(BASE, args.path)
        data = validate(app, sealed=args.action == 'validate')
        if args.action == 'seal' and args.execute:
            with (app.parent / 'validated.json').open('x') as stream:
                json.dump(data, stream, sort_keys=True)
        print(args.action.upper(), app)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, json.JSONDecodeError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)