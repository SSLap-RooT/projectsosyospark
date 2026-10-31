"""Portable Linux gate. Only owned disposable containers/workspace are writable.

Dependencies must already be installed with the pinned pnpm. No deployments,
host ports, Docker volumes, production env, external test network or live smoke.
"""
import argparse
from contextlib import nullcontext
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import traceback

# -I deliberately excludes the source directory from sys.path.
import importlib.util
_font_spec = importlib.util.spec_from_file_location('font_inputs', Path(__file__).with_name('font_inputs.py'))
font_inputs = importlib.util.module_from_spec(_font_spec)
_font_spec.loader.exec_module(font_inputs)
_candidate_spec = importlib.util.spec_from_file_location('candidate_contract', Path(__file__).with_name('candidate.py'))
candidate = importlib.util.module_from_spec(_candidate_spec)
_candidate_spec.loader.exec_module(candidate)
_evidence_spec = importlib.util.spec_from_file_location('evidence', Path(__file__).with_name('evidence.py'))
evidence_contract = importlib.util.module_from_spec(_evidence_spec)
_evidence_spec.loader.exec_module(evidence_contract)

IMAGES = {
    'pg': 'postgres:16.9-alpine',
    'redis': 'redis:7.4.3-alpine',
    'minio': 'ghcr.io/sslap-root/sosyospark-minio@sha256:e4cfd69993796b860f18a72eee502c1f8a12f2e0ed00ee1b78ddc53dffa5146e',
}
ENV = {'PATH': '/usr/local/bin:/usr/bin:/bin', 'LANG': 'C.UTF-8'}
DIAGNOSTICS = None


def redact(value):
    """Only runner-owned commands/output enter diagnostics; never inspect Env."""
    text = value.decode(errors='replace') if isinstance(value, bytes) else str(value or '')
    text = text.replace('portable-fixture-only', '<redacted>')
    text = re.sub(r'(?i)\b(?:Bearer|Basic)\s+[^\s,;\"\']+', '<redacted>', text)
    text = re.sub(r'''(?i)((?:password|secret|token|authorization|cookie)[\w-]*["']?\s*[:=]\s*)["'][^"']*["']''',
                  r'\1"<redacted>"', text)
    text = re.sub(r'(?i)((?:password|secret|token|authorization|cookie)[\w-]*[\s=:]+)[^\s,;\"\']+',
                  r'\1<redacted>', text)
    text = re.sub(r'(://)[^/@\s]+:[^/@\s]+@', r'\1<redacted>@', text)
    return text


def redact_record(value):
    if isinstance(value, dict):
        return {key: '<redacted>' if re.search(
                    r'(?i)password|secret|token|authorization|cookie', key)
                else redact_record(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [redact_record(item) for item in value]
    return redact(value) if isinstance(value, (str, bytes)) else value


def failure_output(error, report=None):
    # No locals/environment or raw reports: only redacted exception/owned logs.
    print(redact(''.join(traceback.format_exception(type(error), error, error.__traceback__))),
          file=sys.stderr, flush=True)
    if report is not None:
        # Preserve the failing assertion even when subsequent suites push it out
        # of the log tail. Read only runner-owned reports and redact all output.
        for path in sorted((report / 'test-results').glob('*.json')):
            try:
                data = json.loads(path.read_text())
                for suite in data.get('testResults', []):
                    for assertion in suite.get('assertionResults', []):
                        if assertion.get('status') == 'passed':
                            continue
                        summary = {'report': path.name, 'file': suite.get('name'),
                                   'test': assertion.get('fullName'),
                                   'status': assertion.get('status'),
                                   'messages': assertion.get('failureMessages', [])}
                        print('FAILED_ASSERTION=' + json.dumps(redact_record(summary))[:12000],
                              file=sys.stderr, flush=True)
            except (OSError, ValueError, TypeError, AttributeError):
                print('TEST_REPORT_UNREADABLE=' + path.name, file=sys.stderr, flush=True)
        for name in ('portable.log', 'deployment.log'):
            try:
                text = (report / name).read_text(errors='replace')
            except OSError:
                continue
            if name == 'deployment.log':
                # The discovery record can be larger than the entire log tail.
                # Preserve unittest failures and concise counts before that tail.
                lines = text.splitlines()
                for index, line in enumerate(lines):
                    if line.startswith(('FAIL: ', 'ERROR: ')):
                        end = index + 1
                        while end < len(lines) and not lines[end].startswith(
                                ('======================================================================',
                                 'DEPLOYMENT_RESULT=')):
                            end += 1
                        detail = '\n'.join(lines[index:end])
                        print('DEPLOYMENT_FAILURE=' + redact(detail)[:12000],
                              file=sys.stderr, flush=True)
                    elif line.startswith('DEPLOYMENT_RESULT='):
                        try:
                            record = json.loads(line.removeprefix('DEPLOYMENT_RESULT='))
                            summary = {key: record.get(key) for key in
                                       ('status', 'tests', 'skipped', 'failed', 'modules')}
                            print('DEPLOYMENT_SUMMARY=' + json.dumps(redact_record(summary))[:12000],
                                  file=sys.stderr, flush=True)
                        except (ValueError, TypeError, AttributeError):
                            print('DEPLOYMENT_RESULT_UNREADABLE', file=sys.stderr, flush=True)
                text = '\n'.join(line for line in lines
                                 if not line.startswith('DEPLOYMENT_RESULT='))
            print(name + ' (redacted tail):\n' + redact(text)[-32768:],
                  file=sys.stderr, flush=True)


class Diagnostics:
    def __init__(self, report):
        self.report = report
        self.phase = 'preflight'
        self.started = time.monotonic()
        self.write_failed = False

    def record(self, **data):
        # Persist each event before cleanup; no locals, environment or raw inspect.
        try:
            with (self.report / 'diagnostics.jsonl').open('a') as stream:
                stream.write(json.dumps(redact_record(dict(phase=self.phase,
                    elapsed_seconds=round(time.monotonic() - self.started, 3), **data))) + '\n')
        except OSError:
            # A full disk must neither mask the original exception nor prevent
            # cleanup. Missing diagnostics still prevent a successful gate.
            self.write_failed = True

    def enter(self, phase):
        self.phase = phase
        self.record(event='phase')

    def failure(self, error):
        frames = []
        tb = error.__traceback__
        while tb:
            frames.append(dict(file=Path(tb.tb_frame.f_code.co_filename).name,
                               function=tb.tb_frame.f_code.co_name, line=tb.tb_lineno))
            tb = tb.tb_next
        data = dict(type=type(error).__name__, frames=frames)
        # Application errors are fixed codes, not arbitrary exception strings.
        if isinstance(error, ValueError) and re.fullmatch('[A-Z_]+', str(error)):
            data['reason'] = str(error)
        self.record(event='failure', **data)
        return dict(phase=self.phase, **data)

    def snapshot(self, containers, token):
        for name in containers:
            try:
                label = run(['docker', 'inspect', '--format', '{{index .Config.Labels "ss-ready"}}', name], timeout=10)
                if label != token:
                    raise ValueError('CONTAINER_OWNERSHIP_CHANGED')
                state = json.loads(run(['docker', 'inspect', '--format', '{{json .State}}', name], timeout=10))
                # Health Output and State.Error can include command output: redact.
                self.record(event='container_state', name=name, state=state)
                run(['docker', 'logs', '--tail', '150', '--timestamps', name], timeout=10)
            except Exception as error:
                self.record(event='snapshot_failed', name=name, type=type(error).__name__)


def run(args, **kwargs):
    timeout = kwargs.pop('timeout', 120)
    started = time.monotonic()
    data = dict(command=[redact(a) for a in args], timeout_seconds=timeout,
                timed_out=False, exit_code=None, stdout='', stderr='')
    if DIAGNOSTICS:
        DIAGNOSTICS.record(event='command_started', command=data['command'], timeout_seconds=timeout)
    try:
        child = subprocess.run(args, check=True, stdin=subprocess.DEVNULL, env=ENV,
                               capture_output=True, timeout=timeout, **kwargs)
        data.update(exit_code=child.returncode, stdout=redact(child.stdout), stderr=redact(child.stderr))
        return child.stdout.decode().strip()
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        data.update(exit_code=getattr(error, 'returncode', None),
                    timed_out=isinstance(error, subprocess.TimeoutExpired),
                    stdout=redact(error.stdout), stderr=redact(error.stderr))
        raise
    finally:
        if DIAGNOSTICS:
            # Image metadata is not needed, and must never expose image Env.
            if args[:3] == ['docker', 'image', 'inspect']:
                data['stdout'] = '<image metadata omitted>'
            for key in ('stdout', 'stderr'):
                data[key] = data[key][-32768:]
            DIAGNOSTICS.record(event='command', duration_seconds=round(time.monotonic() - started, 3), **data)


def source_files(source):
    return candidate.inspect(source)[0]


def assert_source_unchanged(source, expected):
    if source_files(source) != expected:
        raise ValueError('SOURCE_CHANGED_DURING_VALIDATION')


def copy_workspace(source, target):
    files = source_files(source)
    for name in files:
        path = source / name
        destination = target / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, destination)
        destination.chmod(files[name][1])
        if (hashlib.sha256(destination.read_bytes()).hexdigest(),
                destination.stat().st_mode & 0o777) != files[name]:
            raise ValueError('SOURCE_CHANGED_DURING_COPY')
    modules = [source / 'node_modules']
    modules += [p for group in ('apps', 'packages') for p in (source / group).glob('*/node_modules')]
    for path in modules:
        shutil.copytree(path, target / path.relative_to(source), symlinks=True,
                        ignore=shutil.ignore_patterns('.cache', '.vite', '.portable-results'))
    # pnpm workspace links must remain within the disposable copy.
    for path in target.rglob('*'):
        if path.is_symlink() and not path.resolve().is_relative_to(target):
            raise ValueError('EXTERNAL_DEPENDENCY_LINK')
    assert_source_unchanged(source, files)
    return files


def copy_deployment_source(source, target, files):
    # Separate from the build-writable workspace; never glob local ignored files.
    for name, (digest, mode) in files.items():
        if not (name.startswith(('infrastructure/', '.github/', 'packages/database/drizzle/'))
                or name in {'apps/web/next.config.ts', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'}):
            continue
        content = (source / name).read_bytes()
        if hashlib.sha256(content).hexdigest() != digest:
            raise ValueError('SOURCE_CHANGED_DURING_COPY')
        destination = target / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(content)
        destination.chmod(mode)


def sandbox(workspace, tools, corepack, node, pnpm, pid, socket_dir):
    command = ['/usr/bin/nsenter', '-t', str(pid), '-n', '/usr/bin/bwrap',
               '--unshare-pid', '--unshare-ipc', '--unshare-uts', '--die-with-parent',
               '--new-session', '--cap-drop', 'ALL', '--cap-add', 'CAP_SETPCAP']
    for directory in ('/usr', '/lib', '/lib64', '/bin'):
        if Path(directory).exists():
            command += ['--ro-bind', directory, directory]
    command += ['--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--dir', '/etc',
                '--bind', str(socket_dir), '/tmp/sosyospark-passport-validation/socket',
                '--bind', str(workspace), '/workspace', '--ro-bind', str(tools), '/tools',
                '--ro-bind', str(corepack), '/corepack', '--ro-bind', str(node), '/tools/node',
                '--ro-bind', str(pnpm.parent.parent), '/pnpm',
                '--clearenv', '--setenv', 'PATH', '/tools:/usr/local/bin:/usr/bin:/bin',
                '--setenv', 'HOME', '/tmp', '--setenv', 'LANG', 'C.UTF-8',
                '--setenv', 'COREPACK_HOME', '/corepack',
                '--setenv', 'COREPACK_ENABLE_NETWORK', '0',
                '--setenv', 'COREPACK_ENABLE_DOWNLOAD_PROMPT', '0',
                '--chdir', '/workspace', '/usr/bin/setpriv', '--bounding-set=-all',
                '--inh-caps=-all', '--ambient-caps=-all', '--no-new-privs',
                '/usr/bin/python3', '-I', '-B',
                '/workspace/infrastructure/validation/inside.py']
    return command


def setup_services(socket_dir, token, containers):
    # Shared by canonical validation and disposable setup regression.
    pg = 'ss-ready-' + token + '-pg'
    for kind, image in IMAGES.items():
        name = 'ss-ready-' + token + '-' + kind
        if DIAGNOSTICS:
            DIAGNOSTICS.enter('setup.' + kind + '.create')
        command = ['docker', 'create', '--name', name, '--label', 'ss-ready=' + token,
                   '--network', 'none' if kind == 'pg' else 'container:' + pg,
                   '--restart=no', '--memory=384m', '--cpus=0.5',
                   '--log-driver=local', '--log-opt', 'max-size=1m', '--log-opt', 'max-file=2']
        if kind == 'pg':
            command += ['--tmpfs', '/var/lib/postgresql/data:rw,nosuid,nodev,size=512m',
                        '--mount', f'type=bind,src={socket_dir},dst=/socket',
                        '-e', 'PGPORT=55486', '-e', 'POSTGRES_USER=sosyospark',
                        '-e', 'POSTGRES_DB=sosyospark', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust']
            tail = ['postgres', '-c', 'listen_addresses=127.0.0.1',
                    '-k', '/var/run/postgresql,/socket', '-p', '55486']
        elif kind == 'redis':
            command += ['--tmpfs', '/data:rw,nosuid,nodev,size=64m']
            tail = ['redis-server', '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no',
                    '--requirepass', 'portable-fixture-only']
        else:
            command += ['--tmpfs', '/data:rw,nosuid,nodev,size=256m',
                        '-e', 'MINIO_ROOT_USER=portable-fixture',
                        '-e', 'MINIO_ROOT_PASSWORD=portable-fixture-only']
            tail = ['server', '/data', '--address', '127.0.0.1:9000']
        run(command + [image] + tail)
        containers.append(name)
        if DIAGNOSTICS:
            DIAGNOSTICS.enter('setup.' + kind + '.start')
        run(['docker', 'start', name])
    if DIAGNOSTICS:
        DIAGNOSTICS.enter('setup.pg.readiness')
    deadline = time.monotonic() + 60
    while True:
        try:
            run(['docker', 'exec', pg, 'pg_isready', '-h', '127.0.0.1',
                 '-p', '55486', '-U', 'sosyospark', '-d', 'sosyospark'])
            break
        except subprocess.CalledProcessError:
            state = json.loads(run(['docker', 'inspect', '--format', '{{json .State}}', pg], timeout=10))
            if not state.get('Running'):
                if DIAGNOSTICS:
                    DIAGNOSTICS.record(event='container_stopped_during_readiness', name=pg, state=state)
                raise ValueError('DISPOSABLE_DATABASE_EXITED') from None
            if time.monotonic() >= deadline:
                raise ValueError('DISPOSABLE_DATABASE_NOT_READY') from None
            time.sleep(1)
    if DIAGNOSTICS:
        DIAGNOSTICS.enter('setup.pg.pid')
    return int(run(['docker', 'inspect', '--format', '{{.State.Pid}}', pg]))


def main():
    global DIAGNOSTICS
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('source', 'node', 'pnpm', 'corepack-home'):
        parser.add_argument('--' + name, type=Path, required=True)
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise ValueError('NAMESPACE_PRIVILEGE_REQUIRED')
    os.umask(0o077)
    source, node, pnpm = args.source.resolve(), args.node.resolve(), args.pnpm.resolve()
    report = Path(tempfile.mkdtemp(prefix='sosyospark-release-ready-report-'))
    DIAGNOSTICS = Diagnostics(report)
    print(f'REPORT_DIR={report}', flush=True)
    result = {'schema_version': 1, 'contract_version': None,
              'PORTABLE_READY': 'FAIL', 'HOST_READY': 'NOT_EVALUATED',
              'DEPLOY_SUCCESS': 'NOT_EVALUATED', 'DR_COMPLETE': 'NOT_EVALUATED',
              'source': None, 'suites': {}}
    def save_result():
        (report / 'result.json').write_text(json.dumps(result, sort_keys=True, indent=2) + '\n')
    save_result()
    containers = []
    token = secrets.token_hex(10)
    success = False
    temporary_workspace = None
    try:
        DIAGNOSTICS.enter('preflight.source')
        result['contract_version'] = candidate.contract(source)['version']
        _, result['source'] = candidate.inspect(source)
        save_result()
        DIAGNOSTICS.enter('preflight.tools')
        corepack = args.corepack_home.resolve()
        if not (corepack / 'v1/pnpm/9.15.9/bin/pnpm.cjs').is_file():
            raise ValueError('PINNED_COREPACK_CACHE_REQUIRED')
        if not run([str(node), '--version']).startswith('v22.'):
            raise ValueError('NODE_22_REQUIRED')
        DIAGNOSTICS.enter('preflight.images')
        # Pulls are setup only, before any test namespace exists.
        for image in IMAGES.values():
            try:
                run(['docker', 'image', 'inspect', image])
            except subprocess.CalledProcessError:
                run(['docker', 'pull', image])
        temporary_workspace = tempfile.TemporaryDirectory(prefix='sosyospark-release-ready-')
        with nullcontext(temporary_workspace.name) as temporary:
            DIAGNOSTICS.enter('setup.workspace')
            root = Path(temporary)
            workspace, tools = root / 'workspace', root / 'tools'
            workspace.mkdir()
            tools.mkdir()
            socket_dir = root / 'socket'
            socket_dir.mkdir(mode=0o777)
            socket_dir.chmod(0o777)  # Disposable PostgreSQL UID's socket, never a host socket.
            identity = copy_workspace(source, workspace)
            deployment_source = root / 'deployment-source'
            copy_deployment_source(source, deployment_source, identity)
            (report / 'source-manifest.json').write_text(json.dumps(identity, sort_keys=True) + '\n')
            (tools / 'pnpm').write_text('#!/bin/sh\nexec /tools/node /pnpm/' +
                                       str(pnpm.relative_to(pnpm.parent.parent)) + ' "$@"\n')
            (tools / 'pnpm').chmod(0o755)
            (tools / 'node').touch()
            DIAGNOSTICS.enter('setup.fonts')
            font_inputs.prepare(tools, workspace)
            shutil.copyfile(tools / 'font-inputs.json', report / 'font-inputs.json')
            pid = setup_services(socket_dir, token, containers)
            DIAGNOSTICS.enter('portable')
            command = sandbox(workspace, tools, corepack, node, pnpm, pid, socket_dir)
            with (report / 'portable.log').open('w') as log:
                child = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=log,
                                       stderr=subprocess.STDOUT, env=ENV, timeout=5400)
            (report / 'exit').write_text(str(child.returncode) + '\n')
            portable_ok = child.returncode == 0
            evidence = workspace / 'node_modules/.portable-results/inside.json'
            if evidence.is_file():
                result['suites'].update(json.loads(evidence.read_text()))
                shutil.copytree(evidence.parent, report / 'test-results')
                try:
                    evidence_contract.complete(result['suites'])
                except ValueError:
                    portable_ok = False
            else:
                portable_ok = False
            save_result()
            assert_source_unchanged(source, identity)
            # Deployment stdlib tests use their existing, separate rootless-cap sandbox.
            DIAGNOSTICS.enter('deployment')
            with (report / 'deployment.log').open('w') as log:
                child = subprocess.run(['/usr/bin/bash', str(deployment_source / 'infrastructure/deployment/test-isolated.sh')],
                                       env=dict(ENV, PATH=str(node.parent) + ':' + ENV['PATH']),
                                       stdin=subprocess.DEVNULL, stdout=log,
                                       stderr=subprocess.STDOUT, timeout=600)
            (report / 'deployment.exit').write_text(str(child.returncode) + '\n')
            deployment_ok = child.returncode == 0
            lines = (report / 'deployment.log').read_text().splitlines()
            records = [json.loads(line.removeprefix('DEPLOYMENT_RESULT=')) for line in lines
                       if line.startswith('DEPLOYMENT_RESULT=')]
            if len(records) != 1 or records[0]['status'] != 'executed':
                deployment_ok = False
            else:
                result['suites']['DEPLOYMENT'] = records[0]
                expected_modules = {Path(name).stem for name in identity
                                    if name.startswith('infrastructure/deployment/test_') and name.endswith('.py')
                                    and Path(name).stem not in {'test_browser_runner_runtime', 'test_offline_preflight_runtime'}}
                try:
                    evidence_contract.deployment(records[0], expected_modules)
                except ValueError:
                    deployment_ok = False
            save_result()
            # Validate Compose as data only, using fixture env in the disposable copy.
            DIAGNOSTICS.enter('compose')
            run(['docker', 'compose', '--env-file', str(workspace / '.env.local'),
                 '-f', str(workspace / 'infrastructure/docker/docker-compose.yml'), 'config', '--quiet'])
            assert_source_unchanged(source, identity)
            if candidate.inspect(source)[1] != result['source']:
                raise ValueError('SOURCE_IDENTITY_CHANGED_DURING_VALIDATION')
            if not portable_ok or not deployment_ok:
                raise ValueError('PORTABLE_CHECK_FAILED')
            success = True
    except Exception as error:
        result['failure'] = DIAGNOSTICS.failure(error)
        save_result()
        failure_output(error, report)
        raise
    finally:
        DIAGNOSTICS.snapshot(containers, token)
        DIAGNOSTICS.enter('cleanup')
        cleanup = True
        for name in reversed(containers):
            try:
                label = run(['docker', 'inspect', '--format', '{{index .Config.Labels "ss-ready"}}', name])
                if label != token:
                    raise ValueError('CONTAINER_OWNERSHIP_CHANGED')
                run(['docker', 'rm', '-f', name])  # Never -v; only owned containers.
            except Exception:
                cleanup = False
        # Stop owned services before removing their bind-mounted socket/workspace.
        try:
            if temporary_workspace is not None:
                temporary_workspace.cleanup()
        except Exception:
            cleanup = False
        (report / 'cleanup').write_text('PASS\n' if cleanup else 'FAIL\n')
        result['cleanup'] = 'PASS' if cleanup else 'FAIL'
        result['duration_seconds'] = round(time.monotonic() - DIAGNOSTICS.started, 3)
        result['diagnostics'] = 'FAIL' if DIAGNOSTICS.write_failed else 'PASS'
        save_result()
        DIAGNOSTICS = None
        if not cleanup:
            raise ValueError('DISPOSABLE_CLEANUP_FAILED')
        if result['diagnostics'] != 'PASS':
            raise ValueError('DIAGNOSTICS_WRITE_FAILED')
    if success:
        result['PORTABLE_READY'] = 'PASS'
        save_result()
        (report / 'result').write_text('PORTABLE_RELEASE_READY=PASS\n')
        print('PORTABLE_RELEASE_READY=PASS', flush=True)


if __name__ == '__main__':
    def interrupted(signum, frame):
        raise InterruptedError()
    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGINT, interrupted)
    try:
        main()
    except Exception as error:
        # Also cover pre-report and cleanup exceptions; never print locals/env.
        failure_output(error)
        print('PORTABLE_RELEASE_READY=FAIL (' + type(error).__name__ + ')', flush=True)
        sys.exit(1)
