"""GET-only smoke with closed diagnostic vocabulary; no response/identity logging."""
import json
import os
import re
import subprocess
from pathlib import Path
import urllib.error
import urllib.request

CLASSIFICATIONS = {'PASS', 'APPLICATION_REGRESSION', 'CREDENTIAL_FAILURE', 'SMOKE_INFRASTRUCTURE'}
ENDPOINTS = {'session', 'admin_users', 'input', 'harness', 'credential_db', 'edge'}
BROWSER_EVIDENCE = {'browser_contracts', 'browser_unavailable', 'edge_response',
                    'browser_signature_banned', 'challenge', 'public_contract'}
SMOKE_RUNNER = Path('/opt/sosyospark-smoke-runner')
SMOKE_RUNNER_ENTRYPOINT = SMOKE_RUNNER / 'run-public.py'
SMOKE_RUNNER_READINESS = SMOKE_RUNNER / 'browser-readiness.mjs'


class SmokeFailure(RuntimeError):
    def __init__(self, classification, endpoint='harness', status=0, evidence=None):
        self.classification = classification
        self.endpoint = endpoint
        self.status = status
        self.evidence = evidence
        super().__init__(classification)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def diagnostic(event, endpoint, status, classification):
    event('smoke_' + endpoint, 'PASS' if classification == 'PASS' else 'FAIL',
          endpoint=endpoint, http_status=status, classification=classification)


def credential_verdict(values):
    """Token travels only over stdin; child output/errors never reach logs."""
    token = values.get('ADMIN_SMOKE_SESSION_TOKEN', '')
    if not isinstance(token, str) or not re.fullmatch(r'[A-Za-z0-9_\-.~+/=]+', token):
        return 'CREDENTIAL_FAILURE'
    try:
        result = subprocess.run(['/usr/sbin/runuser', '-u', 'sosyospark', '--', '/usr/bin/bash',
            '/opt/sosyospark/current/infrastructure/scripts/run-release-env.sh',
            '/usr/local/bin/node', str(Path(__file__).with_name('credential-diagnostic.mjs'))],
            input=json.dumps({'ADMIN_SMOKE_SESSION_TOKEN': token}).encode(),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=20,
            env={'PATH': '/usr/local/bin:/usr/bin:/bin', 'LANG': 'C.UTF-8'})
        report = json.loads(result.stdout)
        if result.returncode == 0 and report in (
                {'classification': 'PASS'}, {'classification': 'CREDENTIAL_FAILURE'}):
            return report['classification']
    except Exception:
        pass
    return 'SMOKE_INFRASTRUCTURE'


def _check_once(values, event, opener=None, verifier=None, checks=None,
                base_url='https://sosyospark.com/api/v1'):
    verifier = verifier or credential_verdict
    token = values.get('ADMIN_SMOKE_SESSION_TOKEN', '')
    if not re.fullmatch(r'[A-Za-z0-9_\-.~+/=]+', token):
        diagnostic(event, 'input', 0, 'CREDENTIAL_FAILURE')
        raise SmokeFailure('CREDENTIAL_FAILURE', 'input')
    opener = opener or urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    for endpoint, path in checks or CRITICAL_CHECKS:
        status = 0
        try:
            request = urllib.request.Request(base_url + path,
                headers={'Cookie': '__Host-sosyospark_session=' + token,
                         'Accept': 'application/json'}, method='GET')
            try:
                response = opener.open(request, timeout=8)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                status = response.code
                if status in (401, 403):
                    verdict = verifier(values)
                    raise SmokeFailure('APPLICATION_REGRESSION' if verdict == 'PASS' else
                                       verdict, endpoint, status)
                if status >= 500:
                    raise SmokeFailure('APPLICATION_REGRESSION', endpoint, status, 'http_status')
                if status != 200:
                    raise SmokeFailure('SMOKE_INFRASTRUCTURE', endpoint, status)
                raw = response.read(2 * 1024 * 1024 + 1)
                try:
                    data = json.loads(raw) if len(raw) <= 2 * 1024 * 1024 else None
                except (ValueError, UnicodeError):
                    data = None
                if not isinstance(data, dict):
                    raise SmokeFailure('SMOKE_INFRASTRUCTURE', endpoint, status)
                if endpoint == 'session':
                    if data.get('authenticated') is not True:
                        verdict = verifier(values)
                        raise SmokeFailure('APPLICATION_REGRESSION' if verdict == 'PASS' else
                                           verdict, endpoint, status, 'authenticated')
                    user = data.get('user')
                    if not isinstance(user, dict):
                        raise SmokeFailure('APPLICATION_REGRESSION', endpoint, status, 'user_contract')
                    if user.get('platformRole') != 'super_admin':
                        verdict = verifier(values)
                        raise SmokeFailure('APPLICATION_REGRESSION' if verdict == 'PASS' else
                                           verdict, endpoint, status, 'super_admin')
                elif not isinstance(data.get('users'), list) or 'nextCursor' not in data:
                    raise SmokeFailure('APPLICATION_REGRESSION', endpoint, status, 'users_contract')
        except SmokeFailure as failure:
            diagnostic(event, endpoint, status, failure.classification)
            raise
        except (OSError, urllib.error.URLError):
            diagnostic(event, endpoint, status, 'SMOKE_INFRASTRUCTURE')
            raise SmokeFailure('SMOKE_INFRASTRUCTURE', endpoint, status) from None
        except Exception:
            diagnostic(event, endpoint, status, 'SMOKE_INFRASTRUCTURE')
            raise SmokeFailure('SMOKE_INFRASTRUCTURE', endpoint, status) from None
        diagnostic(event, endpoint, status, 'PASS')


CRITICAL_CHECKS = (('session', '/auth/session'), ('admin_users', '/admin/users?limit=1'))
EVIDENCE_ATTEMPTS = 2


def check(values, event, opener=None, verifier=None):
    """Require independent local API and public browser success; no fallback.

    An injected opener retains the isolated transport test interface.
    Never call during preflight: authenticated GET can update session timestamps.
    """
    if opener is not None:
        return local_check(values, event, opener, verifier)
    local_check(values, lambda phase, status, **fields:
                event('local_' + phase, status, **fields), verifier=verifier)
    public_browser_check(values, event)


def public_browser_check(values, event):
    """Run the isolated public browser wrapper; never traverse a release tree."""
    token = values.get('ADMIN_SMOKE_SESSION_TOKEN', '')
    if not isinstance(token, str) or not re.fullmatch(r'[A-Za-z0-9_\-.~+/=]+', token):
        raise SmokeFailure('CREDENTIAL_FAILURE', 'input')
    try:
        result = subprocess.run(['/usr/bin/python3', '-B', str(SMOKE_RUNNER_ENTRYPOINT),
                                 '--approved-live'],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=85,
            env={'PATH': '/usr/local/bin:/usr/bin:/bin', 'LANG': 'C.UTF-8'})
        report = json.loads(result.stdout)
        if (not isinstance(report, dict) or set(report) != {'classification', 'endpoint', 'status', 'evidence'}
                or report['classification'] not in ('PASS', 'SMOKE_INFRASTRUCTURE')
                or report['endpoint'] not in ('session', 'admin_users', 'edge', 'harness')
                or type(report['status']) is not int or not 0 <= report['status'] <= 599
                or report['evidence'] not in ('browser_contracts', 'browser_unavailable',
                    'edge_response', 'browser_signature_banned', 'challenge', 'public_contract')
                or result.returncode != (0 if report['classification'] == 'PASS' else 1)
                or (report['classification'] == 'PASS' and report != dict(
                    classification='PASS', endpoint='admin_users', status=200, evidence='browser_contracts'))):
            raise ValueError('Invalid browser report')
    except Exception:
        report = dict(classification='SMOKE_INFRASTRUCTURE', endpoint='harness',
                      status=0, evidence='browser_unavailable')
    event('public_browser_smoke', 'PASS' if report['classification'] == 'PASS' else 'FAIL',
          endpoint=report['endpoint'], http_status=report['status'],
          classification=report['classification'], evidence=report['evidence'])
    if report['classification'] != 'PASS':
        raise SmokeFailure(report['classification'], report['endpoint'], report['status'], report['evidence'])


def browser_readiness_check(event):
    """Non-mutating isolated harness check; performs no HTTP or credential access."""
    report = None
    try:
        command = ['/usr/sbin/runuser', '-u', 'sosyospark-smoke', '--', '/usr/bin/env', '-i',
                   'PATH=/usr/local/bin:/usr/bin:/bin', 'LANG=C.UTF-8',
                   'HOME=' + str(SMOKE_RUNNER / 'home'),
                   'PLAYWRIGHT_BROWSERS_PATH=' + str(SMOKE_RUNNER / 'browsers'),
                   '/usr/local/bin/node', str(SMOKE_RUNNER_READINESS)]
        result = subprocess.run(command, cwd=SMOKE_RUNNER, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, timeout=30)
        report = json.loads(result.stdout)
        if result.returncode != 0 or report != {'readiness': 'PASS'}:
            raise ValueError('Invalid readiness report')
    except Exception:
        report = {'readiness': 'FAIL'}
    event('browser_harness_readiness', report['readiness'], endpoint='harness', http_status=0,
          classification='PASS' if report['readiness'] == 'PASS' else 'SMOKE_INFRASTRUCTURE',
          evidence='browser_contracts' if report['readiness'] == 'PASS' else 'browser_unavailable')
    if report['readiness'] != 'PASS':
        raise SmokeFailure('SMOKE_INFRASTRUCTURE', 'harness', 0, 'browser_unavailable')


def local_check(values, event, opener=None, verifier=None):
    """Two identical failures of one allowlisted GET; no unbounded retries.

    Authenticated GET is reserved for deployment smoke, NEVER preflight.
    It may touch session timestamps; production_check below remains DB-only.
    """
    verifier = verifier or credential_verdict
    token = values.get('ADMIN_SMOKE_SESSION_TOKEN', '')
    if not isinstance(token, str) or not re.fullmatch(r'[A-Za-z0-9_\-.~+/=]+', token):
        raise SmokeFailure('CREDENTIAL_FAILURE', 'input')
    def credential():
        try:
            verdict = verifier(values)
        except Exception:
            verdict = 'SMOKE_INFRASTRUCTURE'
        return verdict if verdict in ('PASS', 'CREDENTIAL_FAILURE') else 'SMOKE_INFRASTRUCTURE'
    for endpoint, path in CRITICAL_CHECKS:
        evidence = []
        failure = None
        for attempt in range(EVIDENCE_ATTEMPTS):
            verdict = credential()
            if verdict != 'PASS':
                failure = SmokeFailure(verdict, endpoint)
                break
            try:
                _check_once(values, lambda *a, **k: None, opener, lambda _: credential(),
                            ((endpoint, path),), base_url='http://127.0.0.1:4000/api/v1')
            except SmokeFailure as error:
                failure = error
                if error.classification != 'APPLICATION_REGRESSION':
                    break
                evidence.append((error.endpoint, error.status, error.evidence))
            except Exception:
                failure = SmokeFailure('SMOKE_INFRASTRUCTURE', endpoint)
                break
            else:
                failure = SmokeFailure('SMOKE_INFRASTRUCTURE', endpoint) if evidence else None
                break
        if failure is not None:
            if failure.classification == 'APPLICATION_REGRESSION':
                verdict = credential()
                if verdict != 'PASS':
                    failure = SmokeFailure(verdict, endpoint, failure.status)
                elif len(evidence) != EVIDENCE_ATTEMPTS or len(set(evidence)) != 1:
                    failure = SmokeFailure('SMOKE_INFRASTRUCTURE', endpoint, failure.status)
            diagnostic(event, endpoint, failure.status, failure.classification)
            raise failure
        diagnostic(event, endpoint, 200, 'PASS')


def production_check(values, event):
    # Preflight is DB-only: authenticated GET may update session timestamps.
    verdict = credential_verdict(values)
    event('SMOKE_CREDENTIAL_PREFLIGHT', 'PASS' if verdict == 'PASS' else 'FAIL',
          endpoint='credential_db', http_status=0, classification=verdict)
    if verdict != 'PASS':
        raise SmokeFailure(verdict, 'credential_db')