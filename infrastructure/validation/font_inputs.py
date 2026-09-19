"""Fetch real build inputs before isolation; no ambient proxy, redirects or credentials."""
import hashlib
import json
from pathlib import Path
import re
import urllib.request

CSS_URL = ('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:'
           'wght@400;500;600;700;800&display=swap')
USER_AGENT = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
              'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/104.0.0.0 Safari/537.36')


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError('FONT_REDIRECT_REJECTED')


def fetch(url):
    if url != CSS_URL and not re.fullmatch(
            r'https://fonts\.gstatic\.com/s/plusjakartasans/[A-Za-z0-9_./-]+\.woff2', url):
        raise ValueError('FONT_URL_REJECTED')
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with opener.open(urllib.request.Request(url, headers={'User-Agent': USER_AGENT}), timeout=30) as response:
        data = response.read(2 * 1024 * 1024 + 1)
        if response.status != 200 or len(data) > 2 * 1024 * 1024:
            raise ValueError('FONT_RESPONSE_REJECTED')
        return data


def prepare(tools):
    css = fetch(CSS_URL).decode('utf-8')
    urls = sorted(set(re.findall(r'url\(([^)]+)\)', css)))
    if not urls or len(urls) > 30 or '/* latin-ext */' not in css or '/* latin */' not in css:
        raise ValueError('FONT_CSS_REJECTED')
    evidence = {}
    for url in urls:
        data = fetch(url)
        if not data.startswith(b'wOF2'):
            raise ValueError('FONT_BINARY_REJECTED')
        digest = hashlib.sha256(data).hexdigest()
        name = digest + '.woff2'
        (tools / name).write_bytes(data)
        evidence[url] = digest
        css = css.replace(url, '/tools/' + name)
    # Next's test transport hook reads the real downloaded font bytes from disk.
    # No dummy font, fallback or source edit: unknown font requests still fail.
    (tools / 'font-responses.cjs').write_text('module.exports = ' + json.dumps({CSS_URL: css}) + ';\n')
    (tools / 'font-inputs.json').write_text(json.dumps(evidence, sort_keys=True) + '\n')