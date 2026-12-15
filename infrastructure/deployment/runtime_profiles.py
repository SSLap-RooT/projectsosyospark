"""Opt-in Linux service identities. No credential data in errors or on stdout."""
import hashlib
import json
import os
from pathlib import Path
import pwd
import stat
import sys

ROOT = Path('/etc/sosyospark-runtime')
ROLES = ('api', 'web', 'worker')
COMMON = set('NODE_ENV APP_NAME APP_VERSION LOG_LEVEL'.split())
DATABASE = set('POSTGRES_HOST POSTGRES_PORT POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD DATABASE_URL'.split())
REDIS = set('REDIS_HOST REDIS_PORT REDIS_PASSWORD REDIS_URL'.split())
WEB = set('''WEB_HOST WEB_PORT NEXT_PUBLIC_APP_ENV API_INTERNAL_URL NEXT_PUBLIC_SITE_URL
             NEXT_PUBLIC_TURNSTILE_SITE_KEY NEXT_TELEMETRY_DISABLED DO_NOT_TRACK'''.split())
WORKER = {'WORKER_CONCURRENCY', 'REDIS_MAX_RETRIES_PER_REQUEST'}
API = set('''API_HOST API_PORT API_REQUEST_BODY_LIMIT CORS_ORIGIN APP_ORIGIN
    MINIO_ENDPOINT MINIO_PORT MINIO_ACCESS_KEY MINIO_SECRET_KEY MINIO_BUCKET MINIO_USE_SSL MINIO_REGION
    RESEND_API_KEY RESEND_FROM_EMAIL SESSION_SECRET SESSION_ABSOLUTE_TTL_SECONDS
    SESSION_IDLE_TTL_SECONDS SESSION_LAST_SEEN_THROTTLE_SECONDS SESSION_COOKIE_SECURE
    PASSWORD_ARGON2_MEMORY_KIB PASSWORD_ARGON2_TIME_COST PASSWORD_ARGON2_PARALLELISM
    TURNSTILE_SECRET_KEY TERMS_DOCUMENT_VERSION PRIVACY_DOCUMENT_VERSION
    POST_MEDIA_MAX_BYTES ORGANIZATION_DOCUMENT_MAX_BYTES FINANCE_ENCRYPTION_KEY
    FINANCE_BANK_IBAN FINANCE_BANK_ACCOUNT_NAME FINANCE_BANK_NAME IYZICO_API_KEY
    IYZICO_SECRET_KEY IYZICO_BASE_URL NEWS_AI_ENCRYPTION_KEY NEWS_AI_TRUSTED_PRIVATE_ENDPOINTS
    NEWS_IMPORT_HOSTS CDN_BASE_URL STORY_VIDEO_MAX_BYTES POST_VIDEO_MAX_BYTES
    STORY_VIDEO_MAX_SECONDS POST_VIDEO_MAX_SECONDS MOBILE_API_ENABLED MOBILE_PUSH_ENABLED
    FCM_PROJECT_ID MOBILE_TURNSTILE_SITE_KEY MOBILE_PLAY_ENABLED MOBILE_PLAY_TEST_ONLY
    GOOGLE_PLAY_TEST_USER_IDS'''.split())
API.update('AUTH_RATE_LIMIT_' + limit + suffix
           for limit in ('REGISTER_IP', 'LOGIN_IP', 'LOGIN_ACCOUNT', 'CHANGE_PASSWORD', 'PASSWORD_RESET_IP')
           for suffix in ('_MAX', '_WINDOW_SECONDS'))
ALLOW = {'api': COMMON | DATABASE | REDIS | API,
         'web': COMMON | WEB, 'worker': COMMON | DATABASE | REDIS | WORKER}
REQUIRED = {'api': set('''POSTGRES_PASSWORD REDIS_PASSWORD SESSION_SECRET MINIO_ACCESS_KEY
             MINIO_SECRET_KEY MINIO_BUCKET FINANCE_ENCRYPTION_KEY TURNSTILE_SECRET_KEY APP_ORIGIN
             RESEND_API_KEY'''.split()), 'web': {'API_INTERNAL_URL'},
            'worker': {'POSTGRES_PASSWORD', 'REDIS_PASSWORD'}}
FILES = {'MOBILE_PUSH_ENABLED': ('FCM_SERVICE_ACCOUNT_FILE', 'fcm.json'),
         'MOBILE_PLAY_ENABLED': ('GOOGLE_PLAY_SERVICE_ACCOUNT_FILE', 'play.json')}


def configured():
    try:
        info = ROOT.lstat()
    except FileNotFoundError:
        return False
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or stat.S_IMODE(info.st_mode) != 0o700:
        raise ValueError('Invalid runtime profile directory')
    return True


def credential_dir(role):
    return Path('/run/credentials') / ('sosyospark-' + role + '.service')


def unique(pairs):
    pairs = list(pairs)
    result = dict(pairs)
    if len(pairs) != len(result):
        raise ValueError('Duplicate service setting')
    return result


def profile(role, data):
    try:
        values = json.loads(data, object_pairs_hook=unique)
    except (UnicodeError, ValueError):
        raise ValueError('Invalid service profile') from None
    if (not isinstance(values, dict) or role not in ROLES
            or not REQUIRED[role] <= values.keys() <= ALLOW[role]
            or values.get('NODE_ENV') != 'production'
            or any(not isinstance(v, str) or '\x00' in v for v in values.values())
            or any(not values[k].strip() for k in REQUIRED[role])):
        raise ValueError('Unrecognized or missing service setting')
    for flag, (key, filename) in FILES.items():
        if values.get(flag) == 'true':
            values[key] = str(credential_dir(role) / filename)
    return values


def read_source(name):
    fd = os.open(ROOT / name, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(fd)
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_nlink != 1
                or stat.S_IMODE(info.st_mode) != 0o600 or not 0 < info.st_size < 131072):
            raise ValueError('Invalid service credential')
        return stream.read(131072)


def compare(role, expected, actual):
    managed = (set.union(*ALLOW.values()) | {key for key, _ in FILES.values()}
               | {'MINIO_ROOT_USER', 'MINIO_ROOT_PASSWORD', 'GOOGLE_APPLICATION_CREDENTIALS'})
    if {k: actual[k] for k in actual.keys() & managed} != expected:
        raise ValueError('Service environment mismatch: ' + role)


def evidence(app, samples):
    # No fallback to legacy all-service equality when the host has opted in.
    if samples and set(samples) != set(ROLES):
        raise ValueError('Incomplete runtime evidence')
    wrapper = app / 'infrastructure/scripts/run-release-env.sh'
    if (not (app / 'infrastructure/deployment/runtime_profiles.py').is_file()
            or 'runtime_profiles.py' not in wrapper.read_text()):
        raise ValueError('Release does not support separate service users')
    proof = {}
    for role in ROLES:
        name = role + '.json'
        raw = read_source(name)
        expected = profile(role, raw)
        proof[name] = hashlib.sha256(raw).digest()
        for key, filename in FILES.values():
            if key in expected:
                proof[filename] = hashlib.sha256(read_source(filename)).digest()
        if samples:
            proc = Path('/proc') / str(samples[role][-1])
            if proc.stat().st_uid != pwd.getpwnam('sosyospark-' + role).pw_uid:
                raise ValueError('Incorrect service identity')
            entries = (proc / 'environ').read_bytes().split(b'\0')
            compare(role, expected, unique(item.decode().split('=', 1) for item in entries if b'=' in item))
            for key, filename in FILES.values():
                if key in expected:
                    live = proc / 'root' / expected[key].lstrip('/')
                    if hashlib.sha256(live.read_bytes()).digest() != proof[filename]:
                        raise ValueError('Stale service credential')
    return proof


def start():
    account = pwd.getpwuid(os.geteuid()).pw_name
    role = account.removeprefix('sosyospark-')
    if (role not in ROLES or account != 'sosyospark-' + role
            or sys.argv[1:] != ['/usr/local/bin/pnpm', '--filter', '@sosyospark/' + role, 'start']):
        raise ValueError('Incorrect service invocation')
    folder = credential_dir(role)
    values = profile(role, (folder / 'runtime.json').read_bytes())
    for key, _ in FILES.values():
        if key in values and not os.access(values[key], os.R_OK):
            raise ValueError('Missing service credential')
    env = dict(PATH='/usr/local/bin:/usr/bin:/bin', LANG='C.UTF-8',
               HOME='/run/sosyospark-' + role, COREPACK_ENABLE_NETWORK='0',
               COREPACK_HOME='/opt/sosyospark/.cache/node/corepack')
    os.execve(sys.argv[1], sys.argv[1:], {**env, **values})


if __name__ == '__main__':
    try:
        start()
    except Exception:
        sys.exit('Service profile validation failed')
