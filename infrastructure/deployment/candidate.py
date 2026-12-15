"""Read-only rollback validation; never imports/evaluates application entrypoints."""
import os
from pathlib import Path
import subprocess


def dependencies(app):
    command = ['node', '--experimental-vm-modules',
               str(Path(__file__).with_name('dependency-check.mjs')), str(app)]
    if os.geteuid() == 0:
        command = ['/usr/sbin/runuser', '-u', 'sosyospark', '--'] + command
    result = subprocess.run(command, cwd=app, env={'PATH': '/usr/local/bin:/usr/bin:/bin'},
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    if result.returncode:
        raise ValueError('rollback_candidate_invalid: dependency closure')


def validate_candidate(app):
    from release import validate
    validate(app)
    dependencies(app)
    if app.parent.name.startswith('baseline-'):
        # Static ESM closure cannot establish legacy dynamic/native/env runtime.
        raise ValueError('rollback_candidate_invalid: legacy runtime/env UNKNOWN')
    return app


def runtime_environment(app, samples):
    """Compare in memory, never log environment values or secret-derived hashes."""
    import json
    import runtime_profiles
    if runtime_profiles.configured():
        return runtime_profiles.evidence(app, samples)
    wrapper = app / 'infrastructure/scripts/run-release-env.sh'
    command = ['/usr/bin/bash', str(wrapper), '/usr/bin/python3', '-I', '-B', '-c',
        'import json,os; print(json.dumps(dict(os.environ)))']
    if os.geteuid() == 0:
        command = ['/usr/sbin/runuser', '-u', 'sosyospark', '--'] + command
    result = subprocess.run(command,
        env={'PATH': '/usr/local/bin:/usr/bin:/bin'}, stdout=subprocess.PIPE,
        stderr=subprocess.PIPE, timeout=15)
    if result.returncode:
        raise ValueError('Runtime environment unavailable')
    expected = json.loads(result.stdout)
    ignored = {'PATH', 'PWD', 'SHLVL', '_', 'LC_CTYPE'}
    expected = {k: v for k, v in expected.items() if k not in ignored}
    if not expected.get('SESSION_SECRET'):
        raise ValueError('Runtime auth environment unavailable')
    for sample in samples.values():
        raw = (Path('/proc') / str(sample[-1]) / 'environ').read_bytes()
        actual = dict(item.decode().split('=', 1) for item in raw.split(b'\0') if b'=' in item)
        if any(actual.get(k) != v for k, v in expected.items()):
            raise ValueError('Live service environment differs from shared environment')
    return expected