#!/usr/bin/env python3
"""Explicit future runtime snapshot; no builds, installs, pointer or service changes."""
import argparse
from contextlib import nullcontext
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
sys.dont_write_bytecode = True
from release import BASE, inventory, validate


def runtime_fingerprint(source):
    return {k: v for k, v in fingerprint(source).items() if
            k.startswith(('apps/api/dist/', 'apps/worker/dist/', 'apps/web/.next/', 'node_modules/',
                          'infrastructure/scripts/')) or '/node_modules/' in k or
            (k.startswith('packages/') and '/dist/' in k) or k.endswith('package.json') or
            k in ('pnpm-lock.yaml', 'pnpm-workspace.yaml', 'apps/web/next.config.ts')}


def identity(source):
    from deploy import SERVICES, run, worker_sample
    for service in SERVICES.values():
        if run(['systemctl', 'show', service, '-p', 'WorkingDirectory', '--value']).strip() != str(source):
            raise ValueError('Baseline requires legacy running services')
        run(['systemctl', 'is-active', '--quiet', service])
    return {'service_starts': run(['systemctl', 'show', *SERVICES.values(), '-p', 'ExecMainStartTimestamp']),
            'worker_identity': list(worker_sample(source))}


def revalidate(app, source):
    from deploy import EXECUTABLES
    from release import release
    release(BASE, str(app))
    for name in ('baseline.json', 'validated.json'):
        p = app.parent / name
        if p.is_symlink() or not p.is_file() or p.stat().st_uid != 0 or p.stat().st_mode & 0o022:
            raise ValueError('Unsafe or partial baseline proof')
    proof = json.loads((app.parent / 'baseline.json').read_text())
    before = identity(source)
    if proof.get('runtime_verified') is not True or proof.get('source') != str(source) or any(
            proof.get(k) != v for k, v in before.items()):
        raise ValueError('Stale baseline service identity; new capture required')
    validate(app)
    from candidate import dependencies
    dependencies(app)
    if runtime_fingerprint(source) != runtime_fingerprint(app):
        raise ValueError('Stale baseline runtime; new capture required')
    # Same production-account artifact/link checks as capture, without writing a seal.
    subprocess.run([EXECUTABLES['runuser'], '-u', 'sosyospark', '--', '/usr/bin/python3', '-B',
                    str(Path(__file__).with_name('release.py')), 'seal', str(app)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if before != identity(source):
        raise ValueError('Services changed during baseline validation')
    return app


def select(lock_held=True, allow_capture=False):
    for parent in sorted((BASE / 'releases').glob('baseline-*')):
        try:
            return revalidate(parent / 'app', BASE / 'app')
        except (ValueError, OSError, subprocess.SubprocessError):
            continue
    if not allow_capture:
        raise ValueError('No matching sealed baseline; explicit safe capture required')
    return main(lock_held=lock_held)


def ignore(directory, names):
    # Root-only design reference is excluded by tsconfig, not a runtime dependency.
    root_reference = Path(directory).name == 'app' and (Path(directory) / 'pnpm-workspace.yaml').is_file()
    # Dependency directories named cache are executable code (Drizzle included).
    # Never apply source/build-cache exclusions inside a dependency tree.
    if 'node_modules' in Path(directory).parts:
        return []
    return [n for n in names if (root_reference and n == 'reference-ui') or
        (Path(directory).name == '.next' and n == 'cache') or n.startswith('.env') or n in {
        '.git', '.turbo', 'coverage', 'test-results', 'playwright-report',
        'backups', '__pycache__', '.npmrc',
    } or n.endswith(('.log', '.dump', '.tsbuildinfo'))]


def fingerprint(source):
    # Same exclusions as copy; inventory itself rejects secrets/external links.
    result = {}
    import hashlib
    for root, dirs, files in os.walk(source, followlinks=False):
        excluded = ignore(root, dirs + files)
        dirs[:] = [n for n in dirs if n not in excluded]
        for name in dirs + files:
            if name in excluded:
                continue
            p = Path(root) / name
            rel = str(p.relative_to(source))
            if p.is_symlink():
                if not p.resolve().is_relative_to(source) or not p.exists():
                    raise ValueError('Baseline contains external/broken dependency link')
                result[rel] = 'link:' + str(p.resolve().relative_to(source))
            elif p.is_file():
                h = hashlib.sha256()
                with p.open('rb') as stream:
                    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                        h.update(chunk)
                result[rel] = h.hexdigest()
    return result


def capture(source, destination):
    before = fingerprint(source)
    shutil.copytree(source, destination, symlinks=True, ignore=ignore)
    for p in destination.rglob('*'):
        if p.is_symlink() and os.path.isabs(os.readlink(p)):
            target = Path(os.readlink(p)).relative_to(source)
            p.unlink()
            p.symlink_to(os.path.relpath(destination / target, p.parent))
    if before != fingerprint(source) or before != fingerprint(destination):
        raise ValueError('Source runtime changed during snapshot; retained failed snapshot, do not use')
    validate(destination, False)
    from candidate import dependencies
    dependencies(destination)
    return before


def main(lock_held=False):
    p = argparse.ArgumentParser()
    p.add_argument('--execute', action='store_true')
    p.add_argument('--confirm-runtime-coherence', action='store_true')
    args = p.parse_args(['--execute', '--confirm-runtime-coherence'] if lock_held else None)
    if not args.execute:
        print('DRY-RUN: copy live runtime/dependencies without env; compare source/copy hashes; seal; no pointers')
        return
    if os.geteuid() != 0 or not args.confirm_runtime_coherence:
        raise ValueError('Root and explicit on-disk/running-runtime coherence approval required')
    source = BASE / 'app'
    root = BASE / 'releases'
    if root.resolve() != root or not root.is_dir():
        raise ValueError('Provision canonical releases directory first')
    from deploy import EXECUTABLES, SERVICES, deployment_lock, worker_sample
    with (nullcontext() if lock_held else deployment_lock(BASE)):
        for service in SERVICES.values():
            wd = subprocess.check_output(['systemctl', 'show', service, '-p', 'WorkingDirectory', '--value'], text=True, timeout=10).strip()
            if wd != str(source):
                raise ValueError('Baseline requires legacy running services')
            subprocess.run(['systemctl', 'is-active', '--quiet', service], check=True, timeout=10)
        start_command = ['systemctl', 'show', *SERVICES.values(), '-p', 'ExecMainStartTimestamp']
        starts = subprocess.check_output(start_command, text=True, timeout=10)
        worker = worker_sample(source)
        dest = root / ('baseline-' + secrets.token_hex(8)) / 'app'
        dest.parent.mkdir(mode=0o750)
        capture(source, dest)
        # Root-owned copied tree remains readable by the production account.
        # Preserve original source metadata; only the newly created parent needs group access.
        import grp
        os.chown(dest.parent, 0, grp.getgrnam('sosyospark').gr_gid)
        # Detached launcher uses umask 0077: mkdir(0750) alone yields 0700.
        # Only this newly created release boundary is adjusted.
        os.chmod(dest.parent, 0o750)
        # Snapshot preserves source modes. Confirm actual runtime user can read it;
        # do not recursively repair ownership or permissions if this fails.
        subprocess.run([EXECUTABLES['runuser'], '-u', 'sosyospark', '--', '/usr/bin/python3', '-B',
                        str(Path(__file__).with_name('release.py')), 'seal', str(dest)], check=True)
        if starts != subprocess.check_output(start_command, text=True, timeout=10) or worker != worker_sample(source):
            raise ValueError('Services restarted during baseline capture')
        (dest.parent / 'validated.json').write_text(json.dumps(inventory(dest), sort_keys=True))
        (dest.parent / 'baseline.json').write_text(json.dumps({'runtime_verified': True, 'source': str(source), 'service_starts': starts, 'worker_identity': worker}))
        print(dest)
        return dest


if __name__ == '__main__':
    main()