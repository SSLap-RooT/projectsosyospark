"""Verified-stage adapter; preserves detached seal/migration/rollback workflow."""
import json
import os
from pathlib import Path
import secrets
import shutil
import time

import bootstrap
import detached
import deploy

APP = Path(__file__).resolve().parents[2]
STATE = bootstrap.STATE
AUTHORIZATION_POLICY = 'canonical-main-exact-ci-operator-v1'


def check():
    bootstrap.protected(APP)
    proof = APP.parent / 'approval.json'
    bootstrap.protected(proof, private=True)
    data = json.loads(bootstrap.read_at(APP.parent, 'approval.json'))
    bootstrap.validate_approval(json.dumps(data), Path(data['candidate']), data['commit'], '--start')
    # Kuyruktaki eski stage renewal sonrasında deploy yetkisi taşımamalı.
    # execute/preflight canonical deployment lock altında check() çağırır.
    bootstrap.protected(STATE / 'approval.json', private=True)
    current = json.loads(bootstrap.read_at(STATE, 'approval.json'))
    if current != data:
        raise ValueError('Staged approval superseded; fresh bootstrap required')
    if not time.time() < data['expires_unix']:
        raise ValueError('Approval expired')
    for name in data['files']:
        bootstrap.protected(APP / name)
    bootstrap.verify_copy(APP, data)
    return data


def prepare(self):
    check()
    root = deploy.BASE / 'releases'
    if root.resolve() != root or not root.is_dir():
        raise ValueError('Unsafe release root')
    identifier = time.strftime('%Y%m%dT%H%M%SZ', time.gmtime()) + '-' + secrets.token_hex(6)
    parent = root / identifier
    parent.mkdir(mode=0o755)
    parent.chmod(0o755)
    app = parent / 'app'
    shutil.copytree(APP, app)
    bootstrap.verify_copy(app, check())
    (app / '.npmrc').write_text('auto-install-peers=true\nstrict-peer-dependencies=false\n'
                              'shamefully-hoist=false\nfund=false\naudit=false\n'
                              'prefer-workspace-packages=true\nlink-workspace-packages=true\n')
    # Build runs unprivileged; orchestration continues exclusively from APP.
    import pwd
    account = pwd.getpwnam('sosyospark')
    for path in [app, *app.rglob('*')]:
        os.chown(path, account.pw_uid, account.pw_gid)
    return app


def service_command(unit, log):
    check()
    return ['/usr/bin/systemd-run', '--quiet', '--collect', '--unit=' + unit,
            '--property=Type=exec', '--property=User=root', '--property=UMask=0077',
            '--property=WorkingDirectory=/', '--property=Restart=no',
            '--property=KillMode=control-group', '--property=TimeoutStopSec=600',
            '--property=StandardInput=null', '--property=StandardOutput=null',
            '--property=StandardError=null', '--property=Nice=15',
            '--property=IOSchedulingClass=idle',
            *bootstrap.command(APP, '--service'), str(log)]


def main():
    if os.geteuid() != 0 or APP.parent.parent != STATE / 'staging':
        raise ValueError('Verified control-plane stage required')
    check()
    # This adapter intentionally cannot enter the retired first-release path.
    if not (deploy.BASE / 'current').is_symlink():
        raise ValueError('Established immutable current required')
    detached.APP = APP
    detached.APPROVAL = APP.parent / 'approval.json'
    detached.SMOKE_INPUT = STATE / 'admin-users-smoke-input.json'
    bootstrap.protected(detached.SMOKE_INPUT, private=True)
    detached.LOGS = STATE / 'logs'
    bootstrap.protected(detached.LOGS, private=True)
    detached.approval_check = check
    detached.service_command = service_command
    deploy.Production.prepare = prepare
    detached.main()


if __name__ == '__main__':
    main()