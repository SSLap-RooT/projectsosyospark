#!/usr/bin/env python3
"""Fresh host için fail-closed restore. Production üzerinde çalıştırılmaz."""
import json
import os
from pathlib import Path
import pwd
import grp
import shutil
import subprocess
import sys
import time
from golden_verify import verify


def run(args, **kwargs):
    result = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                            **kwargs)
    if result.returncode:
        raise RuntimeError("Komut başarısız; secret içerebilen çıktı bastırıldı: " + args[0])
    return result.stdout


def fresh_guard(root):
    original = json.loads((root / "config/host/production-start.json").read_text())
    if Path('/etc/machine-id').read_text().strip() == original['machine_id']:
        raise RuntimeError("HARD STOP: kaynak production machine-id")
    for path in ["/opt/sosyospark/app", "/opt/sosyospark/current",
                 "/opt/sosyospark/previous", "/opt/sosyospark/releases",
                 "/opt/sosyospark/shared"]:
        if os.path.lexists(path):
            raise RuntimeError("HARD STOP: mevcut application state")
    if list(Path('/etc/systemd/system').glob('sosyospark-*')):
        raise RuntimeError("HARD STOP: mevcut application servisleri")
    # Dedicated fresh recovery host: herhangi bir mevcut container/volume reddedilir.
    if run(['docker', 'ps', '-aq']).strip() or run(['docker', 'volume', 'ls', '-q']).strip():
        raise RuntimeError("HARD STOP: Docker container/volume boş değil")


def preflight(root):
    assert os.geteuid() == 0, "root gerekli"
    fresh_guard(root)
    for binary in ['docker', 'pg_restore', 'node', 'pnpm', 'systemctl', 'nginx',
                   'runuser', 'useradd', 'groupadd', 'curl', 'bash', 'certbot']:
        assert shutil.which(binary), "Eksik prerequisite: " + binary
    manifest = verify(root)
    versions = json.loads((root / 'config/host/versions.json').read_text())
    assert 'VERSION_ID="22.04"' in Path('/etc/os-release').read_text()
    assert run(['node', '--version']).decode().strip() == versions['node']
    assert run(['pnpm', '--version']).decode().strip() == versions['pnpm']
    assert Path('/usr/local/bin/node').exists() and Path('/usr/local/bin/pnpm').exists()
    assert shutil.disk_usage('/opt').free > max(10 * 1024**3, 5 * sum(x['bytes'] for x in manifest['files'].values()))
    mem = dict(line.split(':', 1) for line in Path('/proc/meminfo').read_text().splitlines())
    assert int(mem['MemAvailable'].split()[0]) >= 2816 * 1024
    run(['docker', 'compose', 'version'])
    for name in ['postgres', 'redis', 'minio']:
        assert versions['images'][name]['digests']
    # TLS is provisioned separately on the recovery host, never copied from production.
    for name in ['/etc/letsencrypt/live/sosyospark.com/fullchain.pem',
                 '/etc/letsencrypt/live/sosyospark.com/privkey.pem',
                 '/etc/letsencrypt/options-ssl-nginx.conf', '/etc/letsencrypt/ssl-dhparams.pem']:
        assert Path(name).is_file(), "Önce README ACME önkoşulunu tamamlayın"
    return versions


def install(source, target, uid=0, gid=0, mode=0o600):
    target.parent.mkdir(parents=True, exist_ok=True)
    with source.open('rb') as inp, target.open('xb') as out:
        shutil.copyfileobj(inp, out)
    os.chmod(target, mode)
    os.chown(target, uid, gid)


def restore(root, versions):
    # Son guard herhangi bir mutation'dan hemen önce tekrarlanır.
    fresh_guard(root)
    uid, gid = versions['uid'], versions['gid']
    try:
        assert grp.getgrnam('sosyospark').gr_gid == gid
    except KeyError:
        try:
            grp.getgrgid(gid)
            raise RuntimeError('GID çakışması')
        except KeyError:
            run(['groupadd', '--system', '--gid', str(gid), 'sosyospark'])
    try:
        user = pwd.getpwnam('sosyospark')
        assert user.pw_uid == uid and user.pw_gid == gid
    except KeyError:
        try:
            pwd.getpwuid(uid)
            raise RuntimeError('UID çakışması')
        except KeyError:
            run(['useradd', '--system', '--uid', str(uid), '--gid', str(gid),
                 '--home-dir', '/opt/sosyospark', '--shell', '/usr/sbin/nologin', 'sosyospark'])
    base = Path('/opt/sosyospark')
    app = base / 'app'
    app.mkdir(mode=0o755, parents=True)
    os.chown(app, uid, gid)
    for source in (root / 'source').rglob('*'):
        target = app / source.relative_to(root / 'source')
        if source.is_dir():
            target.mkdir(mode=0o755, exist_ok=True)
            os.chown(target, uid, gid)
        else:
            install(source, target, uid, gid, 0o755 if source.stat().st_mode & 0o111 else 0o644)
    shared = base / 'shared'
    shared.mkdir(mode=0o750)
    os.chown(shared, uid, gid)
    install(root / 'secrets/production.env.local', app / '.env.local', uid, gid)
    (shared / 'production.env').symlink_to(app / '.env.local')
    # Env is trusted recovery material; shell semantics match production wrapper.
    raw = run(['bash', '-c', 'set -a; source "$1"; env -0', 'recovery', str(app / '.env.local')])
    env = dict(item.decode().split('=', 1) for item in raw.split(b'\0') if b'=' in item)
    for key in ['POSTGRES_USER', 'POSTGRES_DB', 'POSTGRES_PASSWORD', 'REDIS_PASSWORD',
                'MINIO_ACCESS_KEY', 'MINIO_SECRET_KEY']:
        assert env.get(key), 'Gerekli env alanı eksik'
    bootstrap = 'golden_recovery_bootstrap'
    assert env['POSTGRES_USER'] != bootstrap
    services = {}
    for name in ['postgres', 'redis', 'minio']:
        services[name] = {'image': versions['images'][name]['digests'][0],
                          'container_name': 'sosyospark-' + name, 'restart': 'unless-stopped'}
    services['postgres'].update(environment={'POSTGRES_USER': bootstrap,
        'POSTGRES_DB': 'postgres', 'POSTGRES_PASSWORD': env['POSTGRES_PASSWORD']},
        ports=[f"127.0.0.1:{env['POSTGRES_PORT']}:5432"],
        volumes=['sosyospark_postgres_data:/var/lib/postgresql/data'])
    services['redis'].update(environment={'REDIS_PASSWORD': env['REDIS_PASSWORD']},
        entrypoint=['/bin/sh', '-c'],
        command=['exec redis-server --requirepass "$$REDIS_PASSWORD" --appendonly yes'],
        ports=[f"127.0.0.1:{env['REDIS_PORT']}:6379"], volumes=['sosyospark_redis_data:/data'])
    services['minio'].update(environment={'MINIO_ROOT_USER': env['MINIO_ACCESS_KEY'],
        'MINIO_ROOT_PASSWORD': env['MINIO_SECRET_KEY']}, command=['server', '/data'],
        ports=[f"127.0.0.1:{env['MINIO_PORT']}:9000"], volumes=['sosyospark_minio_data:/data'])
    compose = {'name': 'sosyospark-recovery', 'services': services,
               'volumes': {f'sosyospark_{n}_data': {'name': f'sosyospark_{n}_data'}
                           for n in ['postgres', 'redis', 'minio']}}
    compose_path = shared / 'recovery-compose.json'
    with compose_path.open('x') as stream:
        # Compose interpolates environment values; preserve literal credential dollars.
        for service in compose['services'].values():
            service['environment'] = {key: value.replace('$', '$$')
                                      for key, value in service.get('environment', {}).items()}
        json.dump(compose, stream)
    os.chmod(compose_path, 0o600)
    run(['docker', 'compose', '-f', str(compose_path), 'up', '-d'])
    pg = ['docker', 'exec', '-i', 'sosyospark-postgres']
    for attempt in range(60):
        p = subprocess.run(pg + ['pg_isready', '-U', bootstrap], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if p.returncode == 0:
            break
        time.sleep(2)
    else:
        raise RuntimeError('PostgreSQL readiness timeout')
    sql = pg + ['psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', bootstrap, '-d', 'postgres']
    existing = run(sql + ['-Atc', "SELECT count(*) FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres'"])
    assert existing.strip() == b'0', 'HARD STOP: dolu DB'
    run(sql, input=(root / 'database/postgresql-globals.sql').read_bytes())
    run(pg + ['createdb', '-U', bootstrap, '-O', env['POSTGRES_USER'], env['POSTGRES_DB']])
    with (root / 'database/postgresql.dump').open('rb') as stream:
        run(pg + ['pg_restore', '--exit-on-error', '--single-transaction', '-U', bootstrap,
                  '-d', env['POSTGRES_DB']], stdin=stream)
    query = "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('users','sessions','ledger_entries','ledger_transactions','posts')"
    assert run(pg + ['psql', '-XAt', '-U', bootstrap, '-d', env['POSTGRES_DB'], '-c', query]).strip() == b'5'
    # MinIO restore uses Python stdlib SigV4; no dependency install before uploads.
    run(['python3', '-B', str(app / 'infrastructure/deployment/golden_minio.py'),
         str(root)], env=env)
    user_command = ['runuser', '-u', 'sosyospark', '--']
    run(user_command + ['/usr/local/bin/pnpm', 'install', '--frozen-lockfile'], cwd=app)
    run(user_command + ['bash', str(app / 'infrastructure/scripts/run-release-env.sh'),
                        '/usr/local/bin/pnpm', 'build'], cwd=app)
    releases = base / 'releases'
    release = releases / json.loads((root / 'MANIFEST.json').read_text())['recovery_id']
    release.mkdir(parents=True)
    (release / 'app').symlink_to(app)
    (base / 'current').symlink_to(release / 'app')
    for source in (root / 'config/systemd').rglob('*'):
        if source.is_file():
            install(source, Path('/etc/systemd/system') / source.relative_to(root / 'config/systemd'), mode=0o644)
    nginx = Path('/etc/nginx/sites-available/sosyospark.conf')
    install(root / 'config/nginx/sosyospark.conf', nginx, mode=0o644)
    Path('/etc/nginx/sites-enabled/sosyospark.conf').symlink_to(nginx)
    run(['nginx', '-t'])
    run(['systemctl', 'daemon-reload'])
    for name in ['api', 'worker', 'web']:
        run(['systemctl', 'enable', '--now', f'sosyospark-{name}.service'])
        if name == 'worker':
            command = user_command + ['bash', str(app / 'infrastructure/scripts/run-release-env.sh'),
                                     '/usr/local/bin/pnpm', '--filter', '@sosyospark/worker', 'health']
        else:
            url = 'http://127.0.0.1:4000/api/v1/health' if name == 'api' else 'http://127.0.0.1:3000/'
            command = ['curl', '--fail', '--silent', '--max-time', '10', url]
        for attempt in range(30):
            try:
                run(command, cwd=app)
                break
            except RuntimeError:
                time.sleep(2)
        else:
            raise RuntimeError('Service health başarısız')
    run(['systemctl', 'reload', 'nginx'])
    run(['curl', '--fail', '--silent', '--resolve', 'sosyospark.com:443:127.0.0.1',
         'https://sosyospark.com/api/v1/health'])
    print('ALTYAPI RESTORE TAMAMLANDI; login/admin smoke ve dış public health operatör doğrulaması PENDING.')
    print('README adımları tamamlanmadan trafik açmayın. Restore drill COMPLETE değildir.')


if __name__ == '__main__':
    try:
        if len(sys.argv) != 3 or sys.argv[2] not in ['--check', '--restore']:
            raise ValueError('Kullanım: restore.sh --check | --restore')
        os.umask(0o077)
        root = Path(sys.argv[1]).resolve()
        versions = preflight(root)
        if sys.argv[2] == '--check':
            print('PASS: salt okunur fresh-host önkontrolü; internet/DNS/smoke ayrıca doğrulanmalı')
        else:
            restore(root, versions)
    except Exception as exc:
        print('FAIL: ' + (str(exc) if isinstance(exc, (AssertionError, RuntimeError, ValueError)) else type(exc).__name__), file=sys.stderr)
        sys.exit(1)