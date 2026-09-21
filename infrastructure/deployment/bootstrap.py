#!/usr/bin/python3 -I
"""Installed trust boundary. Candidate files are data, never imports or commands."""
import argparse
from contextlib import contextmanager
import fcntl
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
import urllib.request
import shlex

REPOSITORY = 'SSLap-RooT/projectsosyospark'
GIT_SSH_KEY = Path('/opt/sosyospark/.ssh/sosyospark-projectsosyospark-github')
GIT_KNOWN_HOSTS = Path('/opt/sosyospark/.ssh/known_hosts')
AUTHORIZATION_POLICY = 'canonical-main-exact-ci-operator-v1'
PREFLIGHT_SCOPE = 'canonical-main-host-preflight-v1'
# Installed as part of this single-file trust boundary. Never import candidate
# code to decide authorization. Workflow literals are regression-tested against it.
CI_CONTRACT = {
    'version': 'portable-release-v1',
    'workflow': '.github/workflows/ci.yml',
    'job_id': 'quality',
    'required_check': 'Quality gates',
    'branch': 'main',
    'event': 'push',
    'approval_schema': 1,
}


class ReleaseBlocked(ValueError):
    """Only fixed, secret-free operator diagnostics cross the launcher boundary."""


def github(path, token):
    request = urllib.request.Request('https://api.github.com/repos/' + REPOSITORY + path,
        headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json',
                 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'sosyospark-deploy'})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except Exception:
        raise ReleaseBlocked('GITHUB_ACCESS_FAILED: repository/Actions read credential gerekli.') from None


def resolve_target(token):
    sha = github('/git/ref/heads/main', token).get('object', {}).get('sha', '')
    if not re.fullmatch('[a-f0-9]{40}', sha):
        raise ReleaseBlocked('TARGET_INVALID: exact main çözümlenemedi.')
    return sha


def verify_ci(sha, token):
    if not re.fullmatch('[a-f0-9]{40}', sha):
        raise ReleaseBlocked('TARGET_INVALID')
    runs = github('/actions/workflows/ci.yml/runs?event=push&head_sha=' + sha + '&per_page=100', token)
    matches = [run for run in runs.get('workflow_runs', [])
               if run.get('head_sha') == sha and run.get('head_branch') == CI_CONTRACT['branch']
               and run.get('event') == CI_CONTRACT['event'] and run.get('path') == CI_CONTRACT['workflow']
               and run.get('repository', {}).get('full_name') == REPOSITORY]
    if not matches:
        raise ReleaseBlocked('CI_MISSING: pinned exact main için CI push run yok.')
    latest = max(matches, key=lambda item: item['id'])
    if latest.get('status') != 'completed' or latest.get('conclusion') != 'success':
        raise ReleaseBlocked('CI_NOT_GREEN: pinned exact commit CI tamamlanmış ve başarılı olmalı.')
    jobs = github('/actions/runs/' + str(latest['id']) + '/jobs?per_page=100', token)
    quality = [job for job in jobs.get('jobs', []) if job.get('name') == CI_CONTRACT['required_check']]
    if (len(quality) != 1 or quality[0].get('conclusion') != 'success'
            or quality[0].get('status') != 'completed'
            or quality[0].get('head_sha') != sha):
        raise ReleaseBlocked('CI_REQUIRED_JOB_FAILED: Quality gates başarılı değil.')
    return {'run_id': latest['id'], 'head_sha': sha, 'conclusion': 'success',
            'contract_version': CI_CONTRACT['version'],
            'required_check': CI_CONTRACT['required_check']}


def source_git_environment():
    """No ambient Git config, SSH agent, user SSH config or API credentials."""
    ssh = ['/usr/bin/ssh', '-F', '/dev/null', '-i', str(GIT_SSH_KEY),
        '-o', 'IdentitiesOnly=yes', '-o', 'IdentityAgent=none',
        '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
        '-o', 'UserKnownHostsFile=' + str(GIT_KNOWN_HOSTS),
        '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no',
        '-o', 'PasswordAuthentication=no', '-o', 'KbdInteractiveAuthentication=no',
        '-o', 'ConnectTimeout=15']
    return dict(PATH='/usr/bin:/bin', LANG='C.UTF-8', HOME='/nonexistent',
        GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_SYSTEM='/dev/null',
        GIT_CONFIG_GLOBAL='/dev/null', GIT_TERMINAL_PROMPT='0',
        GIT_ALLOW_PROTOCOL='ssh', GIT_SSH_COMMAND=shlex.join(ssh), GIT_SSH_VARIANT='ssh')


def fetch_candidate(sha, directory):
    """Fetch Git data in a fresh unprivileged repository, never a development checkout.

    Source read uses the existing explicit SSH identity, independently of CI API auth.
    Root parses Git objects as data after fetch; no checkout hooks or candidate code.
    """
    import pwd
    if not re.fullmatch('[a-f0-9]{40}', sha):
        raise ReleaseBlocked('SOURCE_TARGET_INVALID')
    account = pwd.getpwnam('sosyospark')
    repo = directory / 'git'
    repo.mkdir(mode=0o700)
    os.chown(repo, account.pw_uid, account.pw_gid)
    environment = source_git_environment()
    # Clear the environment again after runuser/PAM, not just in the parent.
    prefix = ['/usr/sbin/runuser', '-u', 'sosyospark', '--', '/usr/bin/env', '-i',
              *[key + '=' + value for key, value in environment.items()], '/usr/bin/git',
              '-c', 'core.hooksPath=/dev/null', '-c', 'credential.helper=', '-C', str(repo)]
    for args in (['init', '--bare', '--template='], ['fetch', '--no-tags', '--depth=1',
                 'git@github.com:' + REPOSITORY + '.git', sha]):
        try:
            result = subprocess.run(prefix + args, env=environment, cwd='/',
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)
        except (OSError, subprocess.TimeoutExpired):
            raise ReleaseBlocked('SOURCE_FETCH_FAILED: SSH source read başarısız; çıktı gizlendi.') from None
        if result.returncode:
            raise ReleaseBlocked('SOURCE_FETCH_FAILED: pinned source alınamadı; çıktı gizlendi.')
    def git(*args):
        return subprocess.check_output(['/usr/bin/git', '-c', 'safe.directory=' + str(repo),
            '-c', 'core.hooksPath=/dev/null', '-C', str(repo), *args],
            env=environment, cwd='/', stderr=subprocess.DEVNULL, timeout=60)
    if git('rev-parse', 'FETCH_HEAD').decode().strip() != sha:
        raise ReleaseBlocked('SOURCE_IDENTITY_MISMATCH')
    candidate = directory / 'candidate'
    candidate.mkdir(mode=0o755)
    files = {}
    for record in git('ls-tree', '-rz', '--full-tree', sha).split(b'\0'):
        if not record:
            continue
        header, raw_name = record.split(b'\t', 1)
        mode, kind, oid = header.decode().split()
        name = relative(raw_name.decode())
        if kind != 'blob' or mode not in ('100644', '100755'):
            raise ReleaseBlocked('SOURCE_SPECIAL_FILE_REJECTED')
        content = git('cat-file', 'blob', oid)
        target = candidate / name
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
        target.write_bytes(content)
        target.chmod(0o755 if mode == '100755' else 0o644)
        files[name] = {'mode': mode, 'sha256': digest(content)}
    tooling = {k: v for k, v in files.items() if k.startswith(('infrastructure/deployment/', 'infrastructure/scripts/'))}
    return candidate, dict(schema_version=1, scope='immutable-forward-deploy',
        actions=['--preflight-only', '--start'], candidate=str(candidate),
        candidate_root=str(directory), commit=sha,
        commit_object=git('cat-file', 'commit', sha).decode(), files=files,
        source_fingerprint=fingerprint(files), tooling_fingerprint=fingerprint(tooling),
        expires_unix=int(time.time()) + 86400, authorization_policy=AUTHORIZATION_POLICY,
        smoke_policy='read-only-required-designated-message-optional')


def release_command():
    protected(STATE)
    credential = STATE / 'github-token'
    try:
        token = private_bytes(credential)[0].decode().strip()
    except Exception:
        raise ReleaseBlocked('GITHUB_CREDENTIAL_MISSING: root:root 0600 /var/lib/sosyospark-deploy/github-token gerekli.') from None
    if not token or any(ch.isspace() for ch in token):
        raise ReleaseBlocked('GITHUB_CREDENTIAL_INVALID')
    sha = resolve_target(token)
    ci = verify_ci(sha, token)
    print('Hedef canonical main:', sha, '| exact CI: PASS', flush=True)
    if not sys.stdin.isatty():
        raise ReleaseBlocked('CONFIRMATION_REQUIRED: production onayı için interaktif terminal gerekli.')
    if input('PRODUCTION deploy onayı: DEPLOY yazın: ').strip() != 'DEPLOY':
        print('CANCELLED: production değiştirilmedi.')
        return
    release_resources()
    # Serialize preparation and prevent queued approval replacement while a service runs.
    with approval_lock():
        active = subprocess.run(['/usr/bin/systemctl', 'list-units', '--no-legend',
            '--state=activating,active,deactivating', 'sosyospark-deploy-*.service'],
            env=ENV, capture_output=True, timeout=15, check=True)
        if active.stdout.strip():
            raise ReleaseBlocked('DEPLOYMENT_BUSY: mevcut attempt için status kullanın.')
        pending = STATE / 'launch-pending.json'
        if pending.exists():
            raise ReleaseBlocked('LAUNCH_PENDING: önceki başlatma belirsiz; status ve operatör uzlaştırması gerekli.')
        sources = STATE / 'sources'
        sources.mkdir(mode=0o711, exist_ok=True)
        protected(sources)
        directory = Path(tempfile.mkdtemp(prefix='release-', dir=sources))
        directory.chmod(0o711)
        candidate, data = fetch_candidate(sha, directory)
        data['ci'] = ci
        data['operator_confirmed'] = True
        validate_approval(json.dumps(data), candidate, sha, '--start')
        verify_copy(candidate, data)
        # The running engine must advertise this policy; never execute stale adapters.
        if AUTHORIZATION_POLICY.encode() not in read_at(candidate, 'infrastructure/deployment/controlled.py'):
            raise ReleaseBlocked('CONTROL_PLANE_UPDATE_REQUIRED: canonical main yeni policy adapter içermiyor.')
        atomic_private(STATE / 'approval.json', json.dumps(data, sort_keys=True).encode())
        app = stage(STATE, candidate, data)
        atomic_private(pending, json.dumps({'commit': sha, 'time': int(time.time())}).encode())
    launch(app, data, '--start')
    pending.unlink()
    sync_directory(STATE)


def release_resources():
    import shutil
    mem = {line.split(':')[0]: int(line.split()[1])
           for line in Path('/proc/meminfo').read_text().splitlines()}
    if (mem['MemAvailable'] < 2816 * 1024 or os.getloadavg()[0] > os.cpu_count()
            or shutil.disk_usage('/opt/sosyospark').free < 8 * 1024**3):
        raise ReleaseBlocked('RESOURCE_BLOCKED: MemAvailable >=2816 MiB, load1 <=CPU, disk >=8 GiB gerekli; yükü azaltıp yeniden deneyin. Süreçler otomatik öldürülmez.')


def atomic_private(target, content):
    fd, name = tempfile.mkstemp(prefix='.state-', dir=target.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, target)
        sync_directory(target.parent)
    finally:
        Path(name).unlink(missing_ok=True)


def status_command(identifier=None):
    logs = STATE / 'logs'
    protected(logs, private=True)
    if identifier is not None and not re.fullmatch(r'sosyospark-deploy-[A-Za-z0-9_-]+', identifier):
        raise ReleaseBlocked('INVALID_ATTEMPT_ID')
    candidates = sorted(logs.glob('sosyospark-deploy-*.jsonl'))
    log = logs / (identifier + '.jsonl') if identifier else (candidates[-1] if candidates else None)
    if log is None:
        print('NO_ATTEMPT')
        return
    if not log.exists():
        raise ReleaseBlocked('ATTEMPT_NOT_FOUND: ' + identifier)
    protected(log, private=True)
    result = log.with_suffix('.result.json')
    data = json.loads(private_bytes(result)[0]) if result.exists() else {'status': 'UNKNOWN'}
    unit = subprocess.run(['/usr/bin/systemctl', 'show', log.stem + '.service',
        '-p', 'ActiveState', '--value'], env=ENV, capture_output=True, timeout=10)
    active = unit.returncode == 0 and unit.stdout.strip() in (b'active', b'activating', b'deactivating')
    if data.get('status') in ('RUNNING', 'STARTING') and not active:
        # Read-only status cannot infer migration outcome or manufacture SUCCESS.
        data = dict(data, status='UNKNOWN', failure_reason='controller_not_active_reconcile_required')
    events = private_bytes(log)[0].splitlines()
    try:
        last = json.loads(events[-1]) if events else {}
    except ValueError:
        last = {'phase': 'UNKNOWN', 'status': 'UNKNOWN'}
    runtime = {'current': 'UNKNOWN', 'services': {}}
    try:
        runtime['current'] = str(Path('/opt/sosyospark/current').resolve(strict=True))
    except OSError:
        pass
    for kind in ('api', 'worker', 'web'):
        releases = set()
        try:
            group = Path('/sys/fs/cgroup/system.slice/sosyospark-' + kind + '.service/cgroup.procs')
            for pid in group.read_text().split():
                if not pid.isdigit():
                    raise ValueError('Invalid PID')
                proc = Path('/proc') / pid
                cwd = (proc / 'cwd').resolve(strict=True)
                app = cwd.parent.parent
                if cwd == app / 'apps' / kind and app.parent.parent == Path('/opt/sosyospark/releases'):
                    releases.add(str(app))
            runtime['services'][kind] = sorted(releases) or 'UNKNOWN'
        except OSError:
            runtime['services'][kind] = 'UNKNOWN'
    classification = data.get('classification', data.get('release_path'))
    if classification is None:
        for raw in reversed(events):
            try:
                classification = json.loads(raw).get('classification')
            except ValueError:
                continue
            if classification is not None:
                break
    current_release = data.get('current_release')
    if current_release is None and data.get('status') in ('SUCCESS', 'NO_CHANGE'):
        current_release = runtime['current']
    summary = {
        'attempt': log.stem,
        'state': data.get('status', 'UNKNOWN'),
        'classification': classification or 'UNKNOWN',
        'failure_phase': data.get('failure_phase'),
        'failure_reason': data.get('failure_reason'),
        'cutover': data.get('cutover', 'UNKNOWN'),
        'rollback': data.get('rollback', 'UNKNOWN'),
        'recovery': data.get('recovery', 'UNKNOWN'),
        'current_release': current_release or 'UNKNOWN',
        'controller_active': active,
        'last_event': last,
        'runtime_now': runtime,
    }
    print(json.dumps(summary, sort_keys=True, ensure_ascii=False))

INSTALLED = Path('/usr/local/sbin/sosyospark-deploy')
STATE = Path('/var/lib/sosyospark-deploy')
DEPLOYMENT_LOCK = Path('/opt/sosyospark/.release-switch.lock')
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
    return validate_approval(read_at(state, 'approval.json'), candidate, commit, action)


def validate_approval(content, candidate, commit, action):
    data = json.loads(content)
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
    machine = data.get('authorization_policy') == AUTHORIZATION_POLICY
    if machine and (data.get('operator_confirmed') is not True or
            data.get('ci', {}).get('head_sha') != commit or
            data.get('ci', {}).get('conclusion') != 'success'):
        raise ValueError('Machine authorization evidence missing')
    if ((not machine and data.get('compatibility') != expected) or
            data.get('smoke_policy') != 'read-only-required-designated-message-optional'):
        raise ValueError('Compatibility/smoke review required')
    validate_manifest(data, commit)
    return data


def validate_manifest(data, commit):
    """Content identity only; neither provenance nor deployment authorization."""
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


def validate_preflight(content, candidate, commit):
    data = json.loads(content)
    canonical(candidate)
    root = Path(data['candidate_root'])
    canonical(root)
    if candidate != Path(data['candidate']) or candidate.parent != root:
        raise ValueError('Preflight candidate binding mismatch')
    if (data.get('schema_version') != 1 or data.get('scope') != PREFLIGHT_SCOPE or
            data.get('actions') != ['--preflight-only'] or
            data.get('repository') != REPOSITORY or data.get('main_commit') != commit or
            data.get('commit') != commit or not re.fullmatch('[a-f0-9]{40}', commit) or
            not time.time() < data.get('expires_unix', 0) <= time.time() + 3600 or
            any(k in data for k in ('authorization_policy', 'operator_confirmed',
                                   'compatibility', 'smoke_policy'))):
        raise ValueError('Preflight scope, identity or expiry mismatch')
    ci = data['ci']
    if (type(ci.get('run_id')) is not int or ci['run_id'] <= 0 or
            ci.get('head_sha') != commit or ci.get('conclusion') != 'success' or
            ci.get('contract_version') != CI_CONTRACT['version'] or
            ci.get('required_check') != CI_CONTRACT['required_check']):
        raise ValueError('Preflight CI evidence mismatch')
    validate_manifest(data, commit)
    return data


def immutable_preflight_copy(app, data):
    """Reject mutable paths, mode drift and extra files, not just changed bytes."""
    protected(app)
    paths = list(app.rglob('*'))
    for path in paths:
        protected(path)
    actual = {str(p.relative_to(app)) for p in paths if not p.is_dir()}
    if actual != set(data['files']):
        raise ValueError('Preflight file inventory mismatch')
    for name, entry in data['files'].items():
        mode = 0o755 if entry['mode'] == '100755' else 0o644
        if stat.S_IMODE((app / name).lstat().st_mode) != mode:
            raise ValueError('Preflight file mode mismatch')
    verify_copy(app, data)


def preflight_command(candidate, commit):
    """Fresh canonical provenance; never reads, manufactures or renews approval."""
    readable_stage(STATE)
    protected(candidate)
    if not re.fullmatch('[a-f0-9]{40}', commit):
        raise ReleaseBlocked('SOURCE_TARGET_INVALID')
    try:
        token = private_bytes(STATE / 'github-token')[0].decode().strip()
    except Exception:
        raise ReleaseBlocked('GITHUB_CREDENTIAL_MISSING') from None
    if not token or any(ch.isspace() for ch in token):
        raise ReleaseBlocked('GITHUB_CREDENTIAL_INVALID')
    if resolve_target(token) != commit:
        raise ReleaseBlocked('PREFLIGHT_EXACT_MAIN_MISMATCH')
    ci = verify_ci(commit, token)
    # Only disposable control-plane directories; no production release workspace.
    # 0711 allows the existing unprivileged SSH fetch helper to traverse.
    with tempfile.TemporaryDirectory(prefix='host-source-', dir=STATE / 'staging') as temporary:
        directory = Path(temporary)
        directory.chmod(0o711)
        fetched, source = fetch_candidate(commit, directory)
        data = {k: source[k] for k in ('commit', 'commit_object', 'files',
                                      'source_fingerprint', 'tooling_fingerprint')}
        data.update(schema_version=1, scope=PREFLIGHT_SCOPE, actions=['--preflight-only'],
                    candidate=str(candidate), candidate_root=str(candidate.parent),
                    repository=REPOSITORY, main_commit=commit, ci=ci,
                    expires_unix=int(time.time()) + 3600)
        validate_preflight(json.dumps(data), candidate, commit)
        immutable_preflight_copy(fetched, data)
        immutable_preflight_copy(candidate, data)
        if read_at(candidate, 'infrastructure/deployment/bootstrap.py') != INSTALLED.read_bytes():
            raise ReleaseBlocked('CONTROL_PLANE_UPDATE_REQUIRED')
        with tempfile.TemporaryDirectory(prefix='host-verified-', dir=STATE / 'staging') as staged:
            app = stage(STATE, candidate, data, directory=Path(staged), proof_name='provenance.json')
            # Reject a main/CI change during fetch/copy; there is no stale fallback.
            if resolve_target(token) != commit or verify_ci(commit, token) != ci:
                raise ReleaseBlocked('PREFLIGHT_CANONICAL_EVIDENCE_CHANGED')
            immutable_preflight_copy(candidate, data)
            launch(app, data, '--preflight-only')


def verify_copy(app, data):
    blobs = {}
    for name, entry in data['files'].items():
        content = read_at(app, name)
        if digest(content) != entry['sha256']:
            raise ValueError('Approved file hash mismatch')
        blobs[name] = (entry['mode'], git_object('blob', content))
    if data['commit_object'].splitlines()[0] != 'tree ' + tree_identity(blobs):
        raise ValueError('Approved source tree identity mismatch')


def file_identity(info):
    # atime okuma sırasında değişebilir; güvenlik/CAS kimliğine dahil edilmez.
    return (info.st_dev, info.st_ino, info.st_mode, info.st_nlink, info.st_uid,
            info.st_gid, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def private_bytes(path):
    protected(path, private=True)
    info = path.lstat()
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or
            (info.st_uid, info.st_gid, stat.S_IMODE(info.st_mode)) != (0, 0, 0o600)):
        raise ValueError('Root:root 0600 single-link regular approval required')
    content = read_at(path.parent, path.name)
    if file_identity(path.lstat()) != file_identity(info):
        raise ValueError('Approval changed while reading')
    return content, file_identity(info)


@contextmanager
def approval_lock():
    # deploy.deployment_lock ile AYNI inode/flock protokolü; mutable import yok.
    # Canonical base uygulama kullanıcısına aittir; lock dosyası root kontrollüdür.
    canonical(DEPLOYMENT_LOCK)
    fd = os.open(DEPLOYMENT_LOCK, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or
                info.st_uid != 0 or info.st_gid != 0 or info.st_mode & 0o022):
            raise ValueError('Unsafe canonical deployment lock')
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if file_identity(DEPLOYMENT_LOCK.lstat()) != file_identity(info):
            raise ValueError('Deployment lock changed')
        yield file_identity(info)
    finally:
        os.close(fd)


def sync_directory(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def prepared_approval(directory, content, expected_sha):
    fd, name = tempfile.mkstemp(prefix='.approval-', dir=directory)
    path = Path(name)
    try:
        with os.fdopen(fd, 'wb') as stream:
            os.fchown(stream.fileno(), 0, 0)
            os.fchmod(stream.fileno(), 0o600)
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        if digest(private_bytes(path)[0]) != expected_sha:
            raise ValueError('Prepared approval SHA256 mismatch')
        return path
    except BaseException:
        path.unlink()
        raise


def archive_approval(state, content, expected_sha):
    history = state / 'approval-history'
    history.mkdir(mode=0o700, exist_ok=True)
    protected(history, private=True)
    info = history.lstat()
    if (not stat.S_ISDIR(info.st_mode) or
            (info.st_uid, info.st_gid, stat.S_IMODE(info.st_mode)) != (0, 0, 0o700)):
        raise ValueError('Root:root 0700 approval history required')
    destination = history / (expected_sha + '.json')
    if os.path.lexists(destination):
        if private_bytes(destination)[0] != content:
            raise ValueError('Approval history SHA256 mismatch')
    else:
        temporary = prepared_approval(history, content, expected_sha)
        try:
            # No overwrite; geçici hardlink yalnız yayınlama sırasında, sonra kaldırılır.
            os.link(temporary, destination, follow_symlinks=False)
        finally:
            temporary.unlink()
    if digest(private_bytes(destination)[0]) != expected_sha:
        raise ValueError('Archived approval SHA256 mismatch')
    sync_directory(history)
    sync_directory(state)


def install_approval(state, candidate, commit, reviewed, reviewed_sha, expected_current_sha=None):
    if os.geteuid() != 0:
        raise ValueError('Root approval control-plane required')
    for value in (reviewed_sha, *([expected_current_sha] if expected_current_sha is not None else [])):
        if not isinstance(value, str) or not re.fullmatch('[a-f0-9]{64}', value):
            raise ValueError('Exact SHA256 required')
    readable_stage(state)
    with approval_lock() as lock_identity:
        target = state / 'approval.json'
        old = None
        if expected_current_sha is None:
            if os.path.lexists(target):
                raise ValueError('Initial approval installation requires absent target')
        else:
            old, identity = private_bytes(target)
            if digest(old) != expected_current_sha:
                raise ValueError('Current approval CAS mismatch')
        content, _ = private_bytes(reviewed)
        if digest(content) != reviewed_sha:
            raise ValueError('Independently reviewed approval SHA256 mismatch')
        for action in ('--start', '--preflight-only'):
            data = validate_approval(content, candidate, commit, action)
        verify_copy(candidate, data)
        temporary = prepared_approval(state, content, reviewed_sha)
        try:
            if old is not None:
                archive_approval(state, old, expected_current_sha)
            # Expiry, exact bytes ve CAS atomik yayınlamadan hemen önce yeniden kontrol edilir.
            validate_approval(private_bytes(temporary)[0], candidate, commit, '--start')
            if digest(private_bytes(temporary)[0]) != reviewed_sha:
                raise ValueError('Prepared approval SHA256 mismatch')
            if file_identity(DEPLOYMENT_LOCK.lstat()) != lock_identity:
                raise ValueError('Deployment lock changed')
            if old is not None:
                current, current_identity = private_bytes(target)
                if digest(current) != expected_current_sha or current_identity != identity:
                    raise ValueError('Current approval CAS mismatch')
                os.replace(temporary, target)
            else:
                # link is atomic no-clobber: initial install asla existing target ezmez.
                os.link(temporary, target, follow_symlinks=False)
                temporary.unlink()
            sync_directory(state)
        finally:
            if os.path.lexists(temporary):
                temporary.unlink()


def stage(state, candidate, data, *, directory=None, proof_name='approval.json'):
    root = state / 'staging'
    protected(root)
    if proof_name == 'provenance.json':
        validate_preflight(json.dumps(data), candidate, data['commit'])
        if directory is None or directory.parent != root:
            raise ValueError('Disposable preflight stage required')
        protected(directory)
    elif proof_name != 'approval.json' or directory is not None:
        raise ValueError('Invalid stage proof')
    if directory is None:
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
    fd = os.open(directory / proof_name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(data, stream)
    (directory / proof_name).chmod(0o600)
    return app


def command(app, action):
    return ['/usr/bin/python3', '-I', '-B', '-c',
            'import runpy,sys; sys.path.insert(0,sys.argv[1]); '
            'sys.argv=sys.argv[2:]; runpy.run_path(sys.argv[0],run_name="__main__")',
            str(app / 'infrastructure/deployment'),
            str(app / 'infrastructure/deployment/controlled.py'), action]


def launch(app, data, action):
    if action == '--preflight-only' or data.get('scope') == PREFLIGHT_SCOPE:
        if action != '--preflight-only':
            raise ValueError('Preflight evidence cannot authorize release')
        validate_preflight(json.dumps(data), Path(data['candidate']), data['commit'])
        if json.loads(private_bytes(app.parent / 'provenance.json')[0]) != data:
            raise ValueError('Preflight staged evidence mismatch')
        immutable_preflight_copy(app, data)
    if action not in data['actions'] or time.time() >= data['expires_unix']:
        raise ValueError('Approval expired before execution')
    protected(app)
    for name in data['files']:
        protected(app / name)
    verify_copy(app, data)
    subprocess.run(command(app, action), cwd='/', env=ENV, check=True)


def main():
    if sys.argv[1:2] in (['release'], ['status']):
        if os.geteuid() != 0 or Path(__file__).absolute() != INSTALLED:
            raise ValueError('Use installed root-controlled bootstrap only')
        protected(INSTALLED)
        if sys.argv[1] == 'release' and len(sys.argv) == 2:
            return release_command()
        if sys.argv[1] == 'status' and len(sys.argv) in (2, 3):
            return status_command(sys.argv[2] if len(sys.argv) == 3 else None)
        raise ReleaseBlocked('Usage: sosyospark-deploy release | status [attempt-id]')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidate', type=Path, required=True)
    parser.add_argument('--commit', required=True)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--preflight-only', action='store_true')
    group.add_argument('--start', action='store_true')
    group.add_argument('--approval-install', action='store_true')
    group.add_argument('--approval-renew', action='store_true')
    parser.add_argument('--reviewed-approval', type=Path)
    parser.add_argument('--reviewed-approval-sha256')
    parser.add_argument('--expected-current-sha256')
    args = parser.parse_args()
    if os.geteuid() != 0 or Path(__file__).absolute() != INSTALLED:
        raise ValueError('Use installed root-controlled bootstrap only')
    protected(INSTALLED)
    if INSTALLED.is_relative_to(args.candidate):
        raise ValueError('Bootstrap must be outside candidate')
    os.umask(0o022)
    if args.approval_install or args.approval_renew:
        if (args.reviewed_approval is None or args.reviewed_approval_sha256 is None or
                (args.approval_renew != (args.expected_current_sha256 is not None))):
            raise ValueError('Explicit reviewed artifact/hash and renewal CAS required')
        install_approval(STATE, args.candidate, args.commit, args.reviewed_approval,
                         args.reviewed_approval_sha256, args.expected_current_sha256)
        print('Approval işlemi başarılı; içerik gizlendi.')
        return
    if any(value is not None for value in (args.reviewed_approval,
            args.reviewed_approval_sha256, args.expected_current_sha256)):
        raise ValueError('Approval arguments require explicit approval action')
    if args.preflight_only:
        return preflight_command(args.candidate, args.commit)
    action = '--start'
    data = approval(STATE, args.candidate, args.commit, action)
    app = stage(STATE, args.candidate, data)
    launch(app, data, action)


if __name__ == '__main__':
    try:
        main()
    except ReleaseBlocked as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
    except Exception:
        print('Deployment trust verification failed; no unsafe fallback.', file=sys.stderr)
        sys.exit(1)