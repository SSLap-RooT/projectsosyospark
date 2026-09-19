"""Opt-in host offline probe; no release, services, credentials or DB access.

Run explicitly as root with python3 -I -B. Not part of portable test discovery
in test-isolated.sh. The real installer writes only its disposable workspace;
host store/Corepack are mounted read-only, with no host network or runtime tree.
"""
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import diagnostics
import host_preflight as host


ACCESS_PROOF = r'''
import os
from pathlib import Path
import socket
import sys

uid, gid = map(int, sys.argv[1:])
assert (os.getuid(), os.getgid()) == (uid, gid)
assert os.getgroups() == []
root = Path('/workspace')
info = root.stat()
assert (info.st_uid, info.st_gid, info.st_mode & 0o777) == (uid, gid, 0o700)
assert Path.cwd() == root and os.access(root, os.R_OK | os.W_OK | os.X_OK)
status = dict(line.split(':', 1) for line in Path('/proc/self/status').read_text().splitlines() if ':' in line)
assert all(int(status[key].strip(), 16) == 0 for key in ('CapEff', 'CapPrm', 'CapAmb'))
assert status['NoNewPrivs'].strip() == '1'
for path in ('/opt/sosyospark/.local/share/pnpm/store', '/corepack'):
    assert os.statvfs(path).f_flag & os.ST_RDONLY
assert [name for _, name in socket.if_nameindex()] == ['lo']
assert not Path('/proc/net/route').read_text().splitlines()[1:]
assert not any(Path(path).exists() for path in (
    '/run', '/root', '/home', '/opt/sosyospark/current', '/opt/sosyospark/shared',
    '/workspace/.env.local', '/workspace/.pnpmfile.cjs'))
assert os.environ['COREPACK_ENABLE_NETWORK'] == '0'
assert os.access('/usr/local/bin/node', os.X_OK)
assert os.access('/corepack/v1/pnpm/9.15.9/bin/pnpm.cjs', os.R_OK)
# Prove the outer host identity using a file, not uid_map: bwrap may create
# nested namespaces, whose maps are relative to the immediate parent only.
with (root / '.identity-proof').open('x') as stream:
    stream.write('disposable identity proof\n')
print('SANDBOX_ACCESS_AND_ISOLATION=PASS', flush=True)
'''


class OfflineHostRuntimeTests(unittest.TestCase):
    def test_real_offline_install_with_private_workspace(self):
        self.assertEqual(os.geteuid(), 0, 'Explicit root host probe required')
        host.resources_and_build_lock()
        self.assertGreaterEqual(shutil.disk_usage('/var/tmp').free, 8 * 1024**3)
        account = pwd.getpwnam('sosyospark')
        real_run = subprocess.run
        workspaces = []

        def observed_run(command, **kwargs):
            root = Path(command[command.index('--bind') + 1])
            workspaces.append(root)
            self.assertEqual((kwargs['user'], kwargs['group']), (account.pw_uid, account.pw_gid))
            self.assertEqual(kwargs['extra_groups'], [])
            self.assertEqual(kwargs['cwd'], '/')
            info = root.stat()
            self.assertEqual((info.st_uid, info.st_gid, info.st_mode & 0o777),
                             (account.pw_uid, account.pw_gid, 0o700))
            self.assertEqual(command[-4:], ['--chdir', '/workspace', '/usr/bin/bash',
                                           'infrastructure/deployment/offline-install.sh'])
            proof_command = command[:-2] + [
                '/usr/bin/python3', '-I', '-B', '-c', ACCESS_PROOF,
                str(account.pw_uid), str(account.pw_gid)]
            proof = real_run(proof_command, **{**kwargs, 'timeout': 20})
            self.assertEqual(proof.returncode, 0,
                             'Sandbox access/isolation proof failed; child output withheld')
            self.assertEqual(proof.stdout.strip(), b'SANDBOX_ACCESS_AND_ISOLATION=PASS')
            marker = root / '.identity-proof'
            info = marker.stat()
            self.assertEqual((info.st_uid, info.st_gid, info.st_mode & 0o777),
                             (account.pw_uid, account.pw_gid, 0o600))
            marker.unlink()
            print('SANDBOX_ACCESS_AND_ISOLATION=PASS host_identity_verified=1 mode=0700', flush=True)
            print('REAL_OFFLINE_INSTALL=START', flush=True)
            result = real_run(command, **kwargs)
            # Closed codes only. Never publish pnpm output or command arguments.
            reason = diagnostics.classify(result.stdout + result.stderr) if result.returncode else 'OK'
            print(f'REAL_OFFLINE_INSTALL_EXIT={result.returncode} reason={reason}', flush=True)
            return result

        try:
            with patch.object(host.subprocess, 'run', side_effect=observed_run):
                host.offline_dependencies(Path(__file__).resolve().parents[2])
        finally:
            self.assertTrue(all(not path.exists() for path in workspaces), 'Workspace cleanup failed')
        self.assertEqual(len(workspaces), 1)
        print('WORKSPACE_CLEANUP=PASS', flush=True)
        print('OFFLINE_HOST_PROBE=PASS exit=0', flush=True)


if __name__ == '__main__':
    unittest.main(verbosity=2)