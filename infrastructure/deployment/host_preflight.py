"""Pre-mutation host gates. Offline installation writes only a disposable workspace."""
import hashlib
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile

import bootstrap
import build_config
import diagnostics
import resources

STORE = Path('/opt/sosyospark/.local/share/pnpm/store')
COREPACK = Path('/opt/sosyospark/.cache/node/corepack')
NPMRC = ('auto-install-peers=true\nstrict-peer-dependencies=false\n'
         'shamefully-hoist=false\nfund=false\naudit=false\n'
         'prefer-workspace-packages=true\nlink-workspace-packages=true\n')


def launcher_compatible(app):
    bootstrap.protected(bootstrap.INSTALLED)
    if bootstrap.INSTALLED.read_bytes() != (app / 'infrastructure/deployment/bootstrap.py').read_bytes():
        raise diagnostics.Failure('CONTROL_PLANE_INCOMPATIBLE')


def runner_compatible(app):
    # Installed wrapper is a separately reviewed trust artifact, not imported.
    root = Path('/opt/sosyospark-smoke-runner')
    wrapper = root / 'run-public.py'
    bootstrap.protected(wrapper)
    if hashlib.sha256(wrapper.read_bytes()).hexdigest() != 'cf16c9f37f2af6a203aa830de05700c9524486cf0d9c390f40f7a83789d337ad':
        raise diagnostics.Failure('RUNNER_INCOMPATIBLE')
    installed = root / 'public-edge-smoke.mjs'
    bootstrap.protected(installed)
    content = installed.read_bytes()
    wanted = (app / 'apps/web/scripts/public-edge-smoke.mjs').read_bytes()
    # One explicitly reviewed formatting-only legacy representation. Never strip
    # arbitrary whitespace (which could change strings or comments).
    legacy = b"browserType.launch({ channel: 'chromium', headless: true, chromiumSandbox: true, timeout: 15000 });"
    canonical = (b"browserType.launch({\n      channel: 'chromium',\n      headless: true,\n"
                 b"      chromiumSandbox: true,\n      timeout: 15000,\n    });")
    if content != wanted and content.replace(legacy, canonical) != wanted:
        raise diagnostics.Failure('RUNNER_INCOMPATIBLE')


def resources_and_build_lock():
    try:
        resources.check()
    except resources.LoadBusy:
        raise
    except RuntimeError:
        raise diagnostics.Failure('RESOURCE_NOT_READY') from None
    if shutil.disk_usage('/opt/sosyospark').free < 8 * 1024**3:
        raise diagnostics.Failure('RESOURCE_NOT_READY')
    import fcntl
    path = Path('/opt/sosyospark/releases/.build.lock')
    # Do not create/truncate the existing build lock in a readiness probe.
    if path.exists():
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        finally:
            os.close(fd)


def sandbox_command(directory, uid, gid):
    args = ['/usr/bin/bwrap', '--unshare-all', '--die-with-parent', '--new-session',
            '--cap-drop', 'ALL', '--uid', str(uid), '--gid', str(gid)]
    for name in ('/usr', '/lib', '/lib64', '/bin'):
        if Path(name).exists():
            args += ['--ro-bind', name, name]
    args += ['--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp',
             '--dir', '/etc', '--bind', str(directory), '/workspace',
             '--ro-bind', str(STORE), str(STORE),
             '--ro-bind', str(COREPACK), '/corepack',
             '--clearenv', '--setenv', 'PATH', '/usr/local/bin:/usr/bin:/bin',
             '--setenv', 'HOME', '/tmp', '--setenv', 'LANG', 'C.UTF-8',
             '--setenv', 'COREPACK_HOME', '/corepack',
             '--setenv', 'COREPACK_ENABLE_NETWORK', '0',
             '--setenv', 'COREPACK_ENABLE_DOWNLOAD_PROMPT', '0',
             '--setenv', 'CI', '1', '--setenv', 'NODE_OPTIONS', '--max-old-space-size=1536',
             '--chdir', '/workspace', '/usr/bin/bash', 'infrastructure/deployment/offline-install.sh']
    return args


def offline_dependencies(app):
    """Same frozen/offline/ignore-scripts install as deploy, never a lockfile guess."""
    build_config.transformed((app / 'apps/web/next.config.ts').read_text())
    for path in (Path('/usr/bin/bwrap'), STORE, COREPACK):
        if not path.exists():
            raise diagnostics.Failure('DEPENDENCY_MISSING', 127)
    account = pwd.getpwnam('sosyospark')
    with tempfile.TemporaryDirectory(prefix='sosyospark-offline-', dir='/var/tmp') as temporary:
        root = Path(temporary)
        # Manifests are data; scripts/hooks/env and existing node_modules excluded.
        names = ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml']
        names += [str(p.relative_to(app)) for group in ('apps', 'packages')
                  for p in sorted((app / group).glob('*/package.json'))]
        names += ['infrastructure/deployment/offline-install.sh']
        for name in names:
            target = root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(bootstrap.read_at(app, name))
        (root / '.npmrc').write_text(NPMRC)
        for path in (root, *root.rglob('*')):
            os.chown(path, account.pw_uid, account.pw_gid)
        command = sandbox_command(root, account.pw_uid, account.pw_gid)
        try:
            # bwrap maps its caller's host ID, not the host ID named by --uid.
            # Starting it as root maps sandbox 998 -> host 0 and makes this
            # host-998-owned 0700 workspace appear unmapped/inaccessible.
            # Drop identity BEFORE namespace creation; never widen permissions.
            result = subprocess.run(command, capture_output=True, timeout=240,
                                    user=account.pw_uid, group=account.pw_gid,
                                    extra_groups=[], cwd='/', umask=0o077,
                                    stdin=subprocess.DEVNULL,
                                    env={'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8'})
        except (OSError, subprocess.TimeoutExpired) as error:
            raise diagnostics.from_exception(error) from None
        if result.returncode:
            raise diagnostics.Failure(diagnostics.classify(result.stdout + result.stderr), result.returncode)


def check(app, event):
    for name, fn in (('host_resources', resources_and_build_lock),
                     ('launcher_compatibility', lambda: launcher_compatible(app)),
                     ('runner_compatibility', lambda: runner_compatible(app)),
                     ('offline_dependencies', lambda: offline_dependencies(app))):
        event(name, 'START')
        try:
            if name == 'host_resources':
                # This second probe follows browser startup and may see a brief CPU spike.
                # Use the same bounded load-only wait as the earlier resource gate.
                try:
                    resources.wait_for_load(fn, on_wait=lambda: event('host_resources', 'RUNNING',
                                            load1=os.getloadavg()[0], cpus=os.cpu_count()))
                except resources.LoadBusy:
                    raise diagnostics.Failure('RESOURCE_NOT_READY') from None
            else:
                fn()
        except Exception as error:
            failure = error if isinstance(error, diagnostics.Failure) else diagnostics.from_exception(error)
            event(name, 'FAIL', reason_code=failure.reason_code, exit_code=failure.exit_code)
            raise failure from None
        event(name, 'PASS')
