#!/usr/bin/env python3
"""Read-only by default. --apply changes only the three push variables and restarts the API."""
import argparse
import json
import os
from pathlib import Path
import pwd
import re
import stat
import subprocess
import tempfile
import time
import urllib.request

ENV = Path('/opt/sosyospark/app/.env.local')
KEY = Path('/opt/sosyospark/shared/secrets/sosyospark-fcm.json')
SERVICE = 'sosyospark-api.service'
SETTINGS = dict(MOBILE_PUSH_ENABLED='true', FCM_PROJECT_ID='sosyospark', FCM_SERVICE_ACCOUNT_FILE=str(KEY))


def patch(data):
    lines = data.decode('utf-8').splitlines(keepends=True)
    for name, value in SETTINGS.items():
        hits = [i for i, line in enumerate(lines) if re.match(r'^\s*(?:export\s+)?'+name+r'=', line)]
        if len(hits)>1:
            raise RuntimeError('Duplicate FCM setting')
        expected = name+'='+value+'\n'
        if hits:
            lines[hits[0]]=expected
        else:
            if lines and not lines[-1].endswith('\n'):
                lines[-1]+='\n'
            lines.append(expected)
    return ''.join(lines).encode('utf-8')


def replace(old, new, info):
    fd, filename = tempfile.mkstemp(dir=ENV.parent, prefix='.android-push-')
    try:
        with os.fdopen(fd,'wb') as f:
            f.write(new)
            os.fchown(f.fileno(), info.st_uid, info.st_gid)
            f.flush()
            os.fsync(f.fileno())
        if ENV.is_symlink() or ENV.read_bytes()!=old:
            raise RuntimeError('Configuration changed concurrently')
        os.replace(filename,ENV)
    finally:
        Path(filename).unlink(missing_ok=True)


def enabled():
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
            'http://127.0.0.1:4000/api/v1/mobile/capabilities',timeout=3) as reply:
        result=json.load(reply)
        if result.get('androidPackage')!='com.sosyospark.app':
            raise RuntimeError('Unexpected API')
        return result.get('push') is True


def restart(target):
    subprocess.run(['systemctl','restart',SERVICE],check=True,timeout=90)
    for _ in range(45):
        try:
            if enabled()==target:
                return
        except (OSError,ValueError,RuntimeError):
            pass
        time.sleep(1)
    raise RuntimeError('API failed its readiness check')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply',action='store_true')
    apply=parser.parse_args().apply
    if os.geteuid()!=0:
        raise RuntimeError('Root required')
    info=ENV.lstat()
    if (not stat.S_ISREG(info.st_mode) or stat.S_IMODE(info.st_mode)!=0o600 or
        info.st_uid!=pwd.getpwnam('sosyospark').pw_uid or
        Path('/opt/sosyospark/shared/production.env').resolve()!=ENV):
        raise RuntimeError('Unexpected environment location or permissions')
    pid=int(subprocess.check_output(['systemctl','show','--value','-p','MainPID',SERVICE]))
    node=Path('/proc',str(pid),'exe').resolve(strict=True)
    checker=Path('/opt/sosyospark/current/mobile/scripts/check-fcm-server.mjs').resolve(strict=True)
    result=subprocess.run(['runuser','-u','sosyospark','--',str(node),str(checker),str(KEY)],capture_output=True,timeout=45)
    if result.returncode or json.loads(result.stdout).get('fcmValidationPassed') is not True:
        raise RuntimeError('FCM credential check failed, no changes made')
    previous=enabled()
    print('FCM_SERVER_CHECK_PASSED', 'PUSH_ENABLED='+str(previous), flush=True)
    before=ENV.read_bytes()
    after=patch(before)
    if apply and (after!=before or not previous):
        backup=Path('/var/lib/sosyospark-deploy/private-backups')
        backup.mkdir(mode=0o700,exist_ok=True)
        if backup.is_symlink() or backup.stat().st_uid or stat.S_IMODE(backup.stat().st_mode)!=0o700:
            raise RuntimeError('Unsafe backup location')
        if after!=before:
            with os.fdopen(os.open(backup/('before-android-push-'+str(time.time_ns())+'.env'),os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'wb') as f:
                f.write(before)
                f.flush()
                os.fsync(f.fileno())
            replace(before,after,info)
        try:
            restart(True)
        except Exception:
            if after!=before:
                replace(after,before,info)
                restart(previous)
            raise
        print('ANDROID_PUSH_ENABLED')
    subprocess.run(['docker','exec','sosyospark-postgres','sh','-c',
                    'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select count(*) as active_devices from mobile_push_devices d join sessions s on s.id=d.session_id where d.enabled and s.revoked_at is null and least(s.expires_at,s.absolute_expires_at)>now();select status,last_error_code,count(*) from mobile_push_jobs group by 1,2;"'],check=True)


if __name__=='__main__':
    main()
