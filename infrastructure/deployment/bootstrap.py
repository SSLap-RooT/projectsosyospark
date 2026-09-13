#!/usr/bin/python3 -I
"""Installed trust boundary. Candidate files are data, never imports or commands."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys
import tempfile
import time

INSTALLED = Path('/usr/local/sbin/sosyospark-deploy')
STATE = Path('/var/lib/sosyospark-deploy')
ENV = {'PATH': '/usr/local/bin:/usr/bin:/bin', 'LANG': 'C.UTF-8',
       'PYTHONNOUSERSITE': '1', 'PYTHONDONTWRITEBYTECODE': '1'}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def fingerprint(files):
    return digest(json.dumps(files, sort_keys=True, separators=(',', ':')).encode())


def relative(name):
    if (not isinstance(name, str) or not name or '\\' in name or
            any(x in ('', '.', '..') for x in name.split('/')) or
            PurePosixPath(name).is_absolute()):
        raise ValueError('Unsafe relative path')
    return name


def canonical(path):
    if not path.is_absolute() or '..' in path.parts or path.resolve() != path:
        raise ValueError('Noncanonical path')
    for part in [*reversed(path.parents), path]:
        if part.is_symlink():
            raise ValueError('Symlink in path')


def protected(path, private=False):
    canonical(path)
    for part in [*reversed(path.parents), path]:
        info = part.lstat()
        if info.st_uid != 0 or info.st_mode & 0o022:
            raise ValueError('Untrusted owner or writable parent')
    info = path.lstat()
    if not (stat.S_ISREG(info.st_mode) or stat.S_ISDIR(info.st_mode)):
        raise ValueError('Unexpected trusted file type')
    if private and info.st_mode & 0o077:
        raise ValueError('Private state required')


def readable_stage(state):
    # Private approval files, but unprivileged build/DB helpers must traverse.
    protected(state)
    protected(state / 'staging')
    if stat.S_IMODE(state.stat().st_mode) != 0o711:
        raise ValueError('State requires execute-only public traversal (0711)')


def read_at(root, name):
    """Pin each directory inode; reject links/devices before reading any bytes."""
    parts = relative(name).split('/')
    if not root.is_absolute() or '..' in root.parts:
        raise ValueError('Absolute canonical root required')
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY)
    try:
        for part in [*root.parts[1:], *parts[:-1]]:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        child = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(child, 'rb') as stream:
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                raise ValueError('Regular unlinked source file required')
            data = stream.read()
            after = os.fstat(stream.fileno())
            if (after.st_ino, after.st_size, after.st_mtime_ns, after.st_ctime_ns) != (
                    info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns):
                raise ValueError('Source changed while reading')
            return data
    finally:
        os.close(fd)


def git_object(kind, data):
    return hashlib.sha1(kind.encode() + b' ' + str(len(data)).encode() + b'\0' + data).hexdigest()


def tree_identity(blobs):
    tree = {}
    for name, entry in blobs.items():
        cursor = tree
        parts = relative(name).split('/')
        for part in parts[:-1]:
            cursor = cursor.setdefault(part, {})
            if not isinstance(cursor, dict):
                raise ValueError('Path collision')
        if parts[-1] in cursor:
            raise ValueError('Path collision')
        cursor[parts[-1]] = entry

    def encode(node):
        data = b''
        for name, value in sorted(node.items(), key=lambda item:
                (item[0] + ('/' if isinstance(item[1], dict) else '')).encode()):
            mode, oid = ('40000', encode(value)) if isinstance(value, dict) else value
            data += mode.encode() + b' ' + name.encode() + b'\0' + bytes.fromhex(oid)
        return git_object('tree', data)
    return encode(tree)


def approval(state, candidate, commit, action):
    readable_stage(state)
    path = state / 'approval.json'
    protected(path, private=True)
    data = json.loads(read_at(state, 'approval.json'))
    canonical(candidate)
    root = Path(data['candidate_root'])
    canonical(root)
    if candidate != Path(data['candidate']) or not candidate.is_relative_to(root):
        raise ValueError('Candidate outside approved root')
    if (data.get('schema_version') != 1 or data.get('scope') != 'immutable-forward-deploy' or
            action not in data.get('actions', []) or data.get('commit') != commit or
            not re.fullmatch('[a-f0-9]{40}', commit) or
            not time.time() < data.get('expires_unix', 0) <= time.time() + 86400):
        raise ValueError('Approval identity, scope or expiry mismatch')
    expected = {'old_api': True, 'new_api': True, 'worker': True, 'drain_required': False}
    if data.get('compatibility') != expected or data.get('smoke_policy') != 'read-only-required-designated-message-optional':
        raise ValueError('Compatibility/smoke review required')
    files = data['files']
    if not isinstance(files, dict) or not files:
        raise ValueError('Empty approved manifest')
    for name, entry in files.items():
        relative(name)
        if (not isinstance(entry, dict) or set(entry) != {'sha256', 'mode'} or
                entry['mode'] not in ('100644', '100755') or
                not re.fullmatch('[a-f0-9]{64}', entry['sha256'])):
            raise ValueError('Invalid approved manifest')
    tooling = {k: v for k, v in files.items() if k.startswith(('infrastructure/deployment/', 'infrastructure/scripts/'))}
    if (data.get('source_fingerprint') != fingerprint(files) or
            data.get('tooling_fingerprint') != fingerprint(tooling) or
            'infrastructure/deployment/auth-runtime-review.json' not in tooling or
            'infrastructure/deployment/controlled.py' not in tooling):
        raise ValueError('Source/tooling fingerprint mismatch')
    raw = data['commit_object'].encode()
    if git_object('commit', raw) != commit:
        raise ValueError('Commit object mismatch')
    return data


def verify_copy(app, data):
    blobs = {}
    for name, entry in data['files'].items():
        content = read_at(app, name)
        if digest(content) != entry['sha256']:
            raise ValueError('Approved file hash mismatch')
        blobs[name] = (entry['mode'], git_object('blob', content))
    if data['commit_object'].splitlines()[0] != 'tree ' + tree_identity(blobs):
        raise ValueError('Approved source tree identity mismatch')


def stage(state, candidate, data):
    root = state / 'staging'
    protected(root)
    directory = Path(tempfile.mkdtemp(prefix='verified-', dir=root))
    directory.chmod(0o755)
    app = directory / 'app'
    app.mkdir(mode=0o755)
    app.chmod(0o755)
    for name, entry in data['files'].items():
        content = read_at(candidate, name)
        if digest(content) != entry['sha256']:
            raise ValueError('Candidate hash mismatch')
        target = app / name
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
        for parent in target.parents:
            if parent == app:
                break
            parent.chmod(0o755)
        with target.open('xb') as stream:
            stream.write(content)
        target.chmod(0o755 if entry['mode'] == '100755' else 0o644)
    verify_copy(app, data)
    fd = os.open(directory / 'approval.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(data, stream)
    (directory / 'approval.json').chmod(0o600)
    return app


def command(app, action):
    return ['/usr/bin/python3', '-I', '-B', '-c',
            'import runpy,sys; sys.path.insert(0,sys.argv[1]); '
            'sys.argv=sys.argv[2:]; runpy.run_path(sys.argv[0],run_name="__main__")',
            str(app / 'infrastructure/deployment'),
            str(app / 'infrastructure/deployment/controlled.py'), action]


def launch(app, data, action):
    if action not in data['actions'] or time.time() >= data['expires_unix']:
        raise ValueError('Approval expired before execution')
    protected(app)
    for name in data['files']:
        protected(app / name)
    verify_copy(app, data)
    subprocess.run(command(app, action), cwd='/', env=ENV, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidate', type=Path, required=True)
    parser.add_argument('--commit', required=True)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--preflight-only', action='store_true')
    group.add_argument('--start', action='store_true')
    args = parser.parse_args()
    if os.geteuid() != 0 or Path(__file__).absolute() != INSTALLED:
        raise ValueError('Use installed root-controlled bootstrap only')
    protected(INSTALLED)
    if INSTALLED.is_relative_to(args.candidate):
        raise ValueError('Bootstrap must be outside candidate')
    os.umask(0o022)
    action = '--start' if args.start else '--preflight-only'
    data = approval(STATE, args.candidate, args.commit, action)
    app = stage(STATE, args.candidate, data)
    launch(app, data, action)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        print('Deployment trust verification failed; no unsafe fallback.', file=sys.stderr)
        sys.exit(1)