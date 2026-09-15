# Archived non-secret legacy smoke source; offline regression fixture only.
#!/usr/bin/env python3
"""Güvenli smoke: PASS=0, PARTIAL=10 (runner kabul eder), FAIL=1.

Mevcut oturum token'ı environment veya gizli terminal girdisinden alınır.
Login/password/payment endpoint'i kullanılmaz. Hiçbir yanıt/kimlik/token loglanmaz.
Premium, ban, badge ve post mutation'ları kasıtlı olarak desteklenmez.
Designated mesaj testi kalıcı tek mesaj/bildirim ve audit kaydı bırakır; yalnız
disposable, ödeme geçmişi olmayan ve operatörce açıkça belirtilen hesap içindir.
"""
import getpass
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

ORIGIN = 'https://sosyospark.com'
TEXT = 'SosyoSpark deploy smoke testi'


def require(value):
    if not value:
        raise ValueError('Smoke kontrolü başarısız; ayrıntılar gizlendi')


def identifier(value):
    require(isinstance(value, str))
    require(str(uuid.UUID(value)) == value.lower())
    return value


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Client:
    def __init__(self, token=''):
        require(not token or re.fullmatch(r'[A-Za-z0-9_\-.~+/=]+', token))
        self.token = token
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

    def request(self, method, path, body=None, expected=(200,)):
        require(path.startswith('/') and not path.startswith('//'))
        headers = {'Accept': 'application/json', 'Origin': ORIGIN}
        if self.token:
            headers['Cookie'] = '__Host-sosyospark_session=' + self.token
        payload = None if body is None else json.dumps(body).encode()
        if payload is not None:
            headers['Content-Type'] = 'application/json'
        req = urllib.request.Request(ORIGIN + '/api/v1' + path, data=payload,
                                     headers=headers, method=method)
        try:
            response = self.opener.open(req, timeout=8)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            require(response.code in expected)
            raw = response.read(2 * 1024 * 1024 + 1)
            require(len(raw) <= 2 * 1024 * 1024)
            data = json.loads(raw)
            require(isinstance(data, dict))
            return data


def session(client):
    data = client.request('GET', '/auth/session')
    require(data.get('authenticated') is True)
    return identifier(data['user']['id'])


def page(client, path, key):
    data = client.request('GET', path)
    require(isinstance(data.get(key), list) and 'nextCursor' in data)
    require(data['nextCursor'] is None or isinstance(data['nextCursor'], str))
    return data


def read_only(admin, anonymous):
    own_id = session(admin)
    users = page(admin, '/admin/users?limit=1', 'users')
    # Own account only for reads; never inferred as mutation target.
    detail = admin.request('GET', '/admin/users/' + own_id + '/management')['user']
    require(detail['publicId'] == own_id and 'membership' in detail)
    require(isinstance(detail['badges'], list) and isinstance(detail['activeSanctions'], list))
    require(admin.request('GET', '/admin/users/' + own_id)['user']['publicId'] == own_id)
    path = '/admin/users/' + own_id + '/posts?limit=1'
    posts = page(admin, path, 'posts')
    if posts['nextCursor']:
        next_page = page(admin, path + '&' + urllib.parse.urlencode({'cursor': posts['nextCursor']}), 'posts')
        require(not ({p['publicId'] for p in posts['posts']} &
                     {p['publicId'] for p in next_page['posts']}))
        require(next_page['nextCursor'] != posts['nextCursor'])
    else:
        require(len(posts['posts']) <= 1)
    require(isinstance(admin.request('GET', '/admin/badges')['badges'], list))
    require(isinstance(admin.request('GET', '/admin/premium/settings')['settings'], dict))
    page(admin, '/admin/moderation/sanctions?limit=1', 'sanctions')
    page(admin, '/system-messages?limit=1', 'messages')
    require(type(admin.request('GET', '/system-messages/unread-count')['unreadCount']) is int)
    # POST-only management routes: unauthenticated requests must be rejected by
    # SessionGuard before validation/service execution. Never send a valid body.
    for endpoint in ('/admin/users/' + own_id + '/premium',
                     '/admin/users/' + own_id + '/system-messages',
                     '/admin/moderation/sanctions'):
        anonymous.request('POST', endpoint, {}, expected=(401,))
    return own_id


def message_test(admin, target, target_id):
    require(session(target) == target_id)
    before = page(target, '/system-messages?limit=50', 'messages')
    notices = page(target, '/notifications?limit=50', 'notifications')
    # Refuse crowded fixtures rather than risk ambiguous pagination/cleanup.
    require(before['nextCursor'] is None and notices['nextCursor'] is None)
    require(len(before['messages']) < 49 and len(notices['notifications']) < 49)
    old_ids = {m['publicId'] for m in before['messages']}
    require(not any(m['subject'] == TEXT and m['body'] == TEXT for m in before['messages']))
    untouched = {n['publicId'] for n in notices['notifications'] if n['readAt'] is None}
    message_id = None
    try:
        require(admin.request('POST', '/admin/users/' + target_id + '/system-messages',
                              {'subject': TEXT, 'body': TEXT}, expected=(200, 201))['ok'] is True)
        after = page(target, '/system-messages?limit=50', 'messages')
        created = [m for m in after['messages'] if m['publicId'] not in old_ids
                   and m['subject'] == TEXT and m['body'] == TEXT]
        require(len(created) == 1)
        message_id = identifier(created[0]['publicId'])
        require(created[0]['readAt'] is None and after['unreadCount'] == before['unreadCount'] + 1)
        linked = [n for n in page(target, '/notifications?limit=50', 'notifications')['notifications']
                  if n['entityPublicId'] == message_id and n['type'] == 'system_message']
        require(len(linked) == 1 and linked[0]['readAt'] is None)
        require(target.request('POST', '/system-messages/' + message_id + '/read', {},
                               expected=(200, 201))['ok'] is True)
        require(target.request('GET', '/system-messages/' + message_id)['message']['readAt'] is not None)
        final = page(target, '/notifications?limit=50', 'notifications')['notifications']
        require(any(n['publicId'] == linked[0]['publicId'] and n['readAt'] is not None for n in final))
        require(untouched <= {n['publicId'] for n in final if n['readAt'] is None})
        require(target.request('GET', '/system-messages/unread-count')['unreadCount'] == before['unreadCount'])
    finally:
        # Only the identified test message; never read-all or another notification.
        if message_id:
            target.request('POST', '/system-messages/' + message_id + '/read', {}, expected=(200, 201))


def run(env, factory=Client):
    token = env.get('ADMIN_SMOKE_SESSION_TOKEN', '')
    require(token)
    admin = factory(token)
    own_id = read_only(admin, factory())
    target_id = env.get('DESIGNATED_TARGET_USER_ID', '')
    result = {'result': 'PARTIAL', 'read_only': 'PASS',
              'system_message': 'ATLA', 'premium_ban_badge_posts': 'ATLA',
              'policy': 'yalnız_okuma_ve_opsiyonel_designated_mesaj'}
    if not target_id:
        result['reason'] = 'designated_hedef_yok'
        return result
    identifier(target_id)
    if (env.get('DESIGNATED_TARGET_DISPOSABLE') != 'true' or
            env.get('DESIGNATED_TARGET_NO_PAYMENT_HISTORY') != 'true' or
            not env.get('TARGET_SMOKE_SESSION_TOKEN')):
        result['reason'] = 'designated_güvenlik_koşulları_eksik'
        return result
    require(target_id != own_id)
    detail = admin.request('GET', '/admin/users/' + target_id + '/management')['user']
    require(detail['publicId'] == target_id)
    require(detail['email'].strip().lower() != 'destek@sosyospark.com')
    require(detail['role'] == 'standard_user' and detail['accountStatus'] == 'active')
    require(detail['membership'] is None and not detail['activeSanctions'])
    message_test(admin, factory(env['TARGET_SMOKE_SESSION_TOKEN']), target_id)
    result.update(result='PASS', system_message='PASS', reason='seçilen_güvenli_kapsam_tamamlandı')
    return result


def main(env=None, factory=Client):
    try:
        values = dict(os.environ if env is None else env)
        if not values.get('ADMIN_SMOKE_SESSION_TOKEN') and sys.stdin.isatty():
            values['ADMIN_SMOKE_SESSION_TOKEN'] = getpass.getpass('Admin oturum tokenı (gizli): ')
        report = run(values, factory)
        code = 0 if report['result'] == 'PASS' else 10
    except BaseException:
        report = {'result': 'FAIL', 'read_only': 'FAIL', 'reason': 'ayrıntılar_güvenlik_için_gizlendi'}
        code = 1
    print(json.dumps(report, ensure_ascii=True, sort_keys=True))
    return code


if __name__ == '__main__':
    sys.exit(main())