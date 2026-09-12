#!/usr/bin/env python3
"""İzole recovery MinIO için stdlib AWS SigV4 object restore."""
import datetime
import hashlib
import hmac
import json
import os
from pathlib import Path
import time
import urllib.error
import urllib.parse
import urllib.request


def request(method, path, data=b'', extra=None):
    host = '127.0.0.1:' + os.environ['MINIO_PORT']
    now = datetime.datetime.now(datetime.timezone.utc)
    stamp, day = now.strftime('%Y%m%dT%H%M%SZ'), now.strftime('%Y%m%d')
    content_hash = hashlib.sha256(data).hexdigest()
    headers = {'host': host, 'x-amz-date': stamp, 'x-amz-content-sha256': content_hash}
    headers.update(extra or {})
    names = ';'.join(sorted(headers))
    canonical = ''.join(k + ':' + ' '.join(headers[k].split()) + '\n' for k in sorted(headers))
    uri = urllib.parse.quote(path, safe='/~')
    canonical_request = '\n'.join([method, uri, '', canonical, names, content_hash])
    scope = day + '/us-east-1/s3/aws4_request'
    message = '\n'.join(['AWS4-HMAC-SHA256', stamp, scope,
                          hashlib.sha256(canonical_request.encode()).hexdigest()])
    key = ('AWS4' + os.environ['MINIO_SECRET_KEY']).encode()
    for part in [day, 'us-east-1', 's3', 'aws4_request']:
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    signature = hmac.new(key, message.encode(), hashlib.sha256).hexdigest()
    headers['Authorization'] = ('AWS4-HMAC-SHA256 Credential=' + os.environ['MINIO_ACCESS_KEY']
                                + '/' + scope + ', SignedHeaders=' + names + ', Signature=' + signature)
    req = urllib.request.Request('http://' + host + uri, data=data if method == 'PUT' else None,
                                 headers=headers, method=method)
    # Never use an external proxy for restore credentials.
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=60) as result:
        return result.read()


def restore(root):
    rows = json.loads((root / 'minio/object-map.private.json').read_text())
    for attempt in range(60):
        try:
            request('GET', '/')
            break
        except (urllib.error.URLError, TimeoutError):
            time.sleep(2)
    else:
        raise RuntimeError('MinIO readiness timeout')
    for bucket in sorted({row['bucket'] for row in rows}):
        try:
            request('HEAD', '/' + bucket)
        except urllib.error.HTTPError as exc:
            if exc.code != 404:
                raise
        else:
            raise RuntimeError('HARD STOP: mevcut bucket; overwrite yok')
        request('PUT', '/' + bucket)
    for row in rows:
        data = (root / 'minio' / row['file']).read_bytes()
        assert len(data) == row['bytes'] and hashlib.sha256(data).hexdigest() == row['sha256']
        headers = {'content-type': row.get('contentType') or 'application/octet-stream'}
        headers.update({'x-amz-meta-' + key.lower(): value for key, value in row.get('metadata', {}).items()})
        path = '/' + row['bucket'] + '/' + row['key']
        request('PUT', path, data, headers)
        assert hashlib.sha256(request('GET', path)).hexdigest() == row['sha256']
    print('PASS: MinIO object restore/hash')


if __name__ == '__main__':
    import sys
    try:
        restore(Path(sys.argv[1]))
    except Exception as exc:
        print('FAIL: MinIO restore (' + type(exc).__name__ + ')', file=sys.stderr)
        sys.exit(1)