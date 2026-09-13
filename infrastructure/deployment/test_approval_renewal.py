"""Yalnız geçici fixture'larda approval yaşam döngüsü/güvenlik regresyonları."""
import copy
import json
import os
from pathlib import Path
import stat
import time
import unittest
from unittest.mock import patch

import bootstrap as b
import controlled
import deploy
import test_bootstrap


class ApprovalRenewalTests(unittest.TestCase):
    def setUp(self):
        # Ortak manifest/commit fixture'ı; production yolları kullanılmaz.
        self.fixture = test_bootstrap.BootstrapTests()
        self.fixture.setUp()
        self.addCleanup(self.fixture.doCleanups)
        self.root = self.fixture.root
        self.state = self.fixture.state
        self.candidate = self.fixture.candidate
        self.data = copy.deepcopy(self.fixture.data)
        self.target = self.state / 'approval.json'
        self.old = self.target.read_bytes()
        self.old_sha = b.digest(self.old)
        previous_umask = os.umask(0o022)
        os.umask(previous_umask)
        self.addCleanup(os.umask, previous_umask)
        self.data['expires_unix'] += 60
        self.reviewed = self.root / 'reviewed.json'
        self.save_reviewed()
        self.lock = self.root / '.release-switch.lock'
        self.lock.touch(mode=0o600)
        # Ordinary-user CI: yalnız privilege/ownership sınırı uyarlanır.
        # Gerçek mode/type/link/hash/flock/fsync/rename kontrolleri çalışır.
        self.patches = []
        self.addCleanup(self.stop_patches)
        self.start_patch(patch.object(b, 'DEPLOYMENT_LOCK', self.lock))
        self.start_patch(patch.object(b, 'protected'))
        self.start_patch(patch.object(b.os, 'geteuid', return_value=0))
        if os.getuid() != 0:
            real_lstat, real_fstat = Path.lstat, os.fstat

            class RootInfo:
                def __init__(self, info):
                    self.info = info
                    self.st_uid = self.st_gid = 0

                def __getattr__(self, key):
                    return getattr(self.info, key)

                def __eq__(self, other):
                    return isinstance(other, RootInfo) and self.info == other.info

            self.start_patch(patch.object(Path, 'lstat', lambda path: RootInfo(real_lstat(path))))
            self.start_patch(patch.object(os, 'fstat', lambda fd: RootInfo(real_fstat(fd))))
            self.start_patch(patch.object(os, 'fchown'))

    def start_patch(self, patcher):
        self.patches.append(patcher)
        return patcher.start()

    def stop_patches(self):
        for patcher in reversed(self.patches):
            patcher.stop()

    def save_reviewed(self):
        self.reviewed.write_text(json.dumps(self.data))
        self.reviewed.chmod(0o600)
        self.sha = b.digest(self.reviewed.read_bytes())

    def install(self, renew=True, **kwargs):
        return b.install_approval(self.state, self.candidate,
            kwargs.get('commit', self.data['commit']), self.reviewed,
            kwargs.get('reviewed_sha', self.sha),
            kwargs.get('expected', self.old_sha) if renew else None)

    def unchanged(self):
        self.assertEqual(self.target.read_bytes(), self.old)

    def test_initial_absent_pass_existing_fail(self):
        with self.assertRaisesRegex(ValueError, 'absent'):
            self.install(renew=False)
        self.unchanged()
        self.target.unlink()
        self.install(renew=False)
        self.assertEqual(b.digest(self.target.read_bytes()), self.sha)
        self.assertEqual(self.target.stat().st_nlink, 1)
        self.assertFalse((self.state / 'approval-history').exists())

    def test_renew_exact_bytes_archive_and_permissions(self):
        self.install()
        self.assertEqual(self.target.read_bytes(), self.reviewed.read_bytes())
        self.assertEqual(b.digest(self.target.read_bytes()), self.sha)
        history = self.state / 'approval-history'
        archive = history / (self.old_sha + '.json')
        self.assertEqual(archive.read_bytes(), self.old)
        self.assertEqual(stat.S_IMODE(history.stat().st_mode), 0o700)
        for path in (archive, self.target):
            info = path.lstat()
            self.assertEqual((info.st_uid, info.st_gid), (0, 0))
            self.assertEqual(stat.S_IMODE(info.st_mode), 0o600)
            self.assertTrue(stat.S_ISREG(info.st_mode))
            self.assertEqual(info.st_nlink, 1)

    def test_wrong_or_malformed_cas(self):
        for sha in ('0' * 64, '', '../escape', 'F' * 64):
            with self.subTest(sha=sha), self.assertRaises(ValueError):
                self.install(expected=sha)
            self.unchanged()

    def test_missing_target_cannot_renew(self):
        self.target.unlink()
        with self.assertRaises(FileNotFoundError):
            self.install()
        self.assertFalse(self.target.exists())

    def test_reviewed_hash_is_independent_trust_anchor(self):
        with self.assertRaisesRegex(ValueError, 'Independently reviewed'):
            self.install(reviewed_sha='0' * 64)
        self.unchanged()

    def test_invalid_schema_expiry_binding_fingerprints_and_policies(self):
        original = copy.deepcopy(self.data)
        changes = [('schema_version', 2), ('expires_unix', time.time() - 1),
            ('expires_unix', time.time() + 90000), ('candidate', str(self.root)),
            ('candidate_root', str(self.candidate / 'outside')),
            ('commit', '0' * 40), ('commit_object', 'wrong'),
            ('source_fingerprint', '0' * 64), ('tooling_fingerprint', '0' * 64),
            ('compatibility', {}), ('smoke_policy', 'REVIEW_REQUIRED'),
            ('actions', ['--start']), ('files', {})]
        for key, value in changes:
            self.data = copy.deepcopy(original)
            self.data[key] = value
            self.save_reviewed()
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.install(commit=original['commit'])
            self.unchanged()

    def test_invalid_json(self):
        self.reviewed.write_bytes(b'{invalid')
        self.sha = b.digest(self.reviewed.read_bytes())
        with self.assertRaises(ValueError):
            self.install()
        self.unchanged()

    def test_candidate_bytes_and_tree_binding(self):
        source = self.candidate / 'infrastructure/deployment/controlled.py'
        original = source.read_bytes()
        source.write_bytes(b'changed')
        with self.assertRaisesRegex(ValueError, 'hash'):
            self.install()
        source.write_bytes(original)
        self.data['files']['infrastructure/deployment/controlled.py']['mode'] = '100755'
        self.data['source_fingerprint'] = b.fingerprint(self.data['files'])
        self.data['tooling_fingerprint'] = self.data['source_fingerprint']
        self.save_reviewed()
        with self.assertRaisesRegex(ValueError, 'tree identity'):
            self.install()
        self.unchanged()

    def test_target_and_artifact_symlink_hardlink_fifo_directory(self):
        for path in (self.target, self.reviewed):
            original = path.read_bytes()
            for kind in ('symlink', 'hardlink', 'fifo', 'directory'):
                path.unlink()
                other = self.root / 'other'
                other.write_bytes(original)
                if kind == 'symlink':
                    path.symlink_to(other)
                elif kind == 'hardlink':
                    os.link(other, path)
                elif kind == 'fifo':
                    os.mkfifo(path)
                else:
                    path.mkdir()
                with self.subTest(path=path.name, kind=kind), self.assertRaises((ValueError, OSError)):
                    self.install()
                if path == self.reviewed:
                    self.unchanged()
                if kind == 'directory':
                    path.rmdir()
                else:
                    path.unlink()
                other.unlink()
                path.write_bytes(original)
                path.chmod(0o600)

    def test_unsafe_modes_and_nonroot(self):
        for path in (self.target, self.reviewed):
            path.chmod(0o644)
            with self.assertRaises(ValueError):
                self.install()
            path.chmod(0o600)
        with patch.object(b.os, 'geteuid', return_value=998), self.assertRaisesRegex(ValueError, 'Root'):
            self.install()
        self.unchanged()

    def test_real_canonical_deployment_lock_contention_both_directions(self):
        with deploy.deployment_lock(self.root):
            with self.assertRaises(BlockingIOError):
                self.install()
        with b.approval_lock():
            with self.assertRaises(BlockingIOError):
                with deploy.deployment_lock(self.root):
                    self.fail('Deployment lock bypass')
        self.unchanged()

    def test_failures_before_replace_preserve_old(self):
        for operation in ('prepared_approval', 'archive_approval', 'sync_directory'):
            with self.subTest(operation=operation), patch.object(b, operation, side_effect=OSError('fixture')):
                with self.assertRaises(OSError):
                    self.install()
            self.unchanged()
        with patch.object(b.os, 'replace', side_effect=OSError('fixture')), self.assertRaises(OSError):
            self.install()
        self.unchanged()
        self.assertEqual(list(self.state.glob('.approval-*')), [])

    def test_file_fsync_failure_preserves_old(self):
        with patch.object(b.os, 'fsync', side_effect=OSError('fixture')), self.assertRaises(OSError):
            self.install()
        self.unchanged()

    def test_final_directory_fsync_failure_leaves_complete_new_and_archive(self):
        original = b.sync_directory

        def fail_after_replace(path):
            if self.target.read_bytes() != self.old:
                raise OSError('fixture')
            original(path)

        with patch.object(b, 'sync_directory', side_effect=fail_after_replace), self.assertRaises(OSError):
            self.install()
        self.assertEqual(b.digest(self.target.read_bytes()), self.sha)
        self.assertEqual((self.state / 'approval-history' / (self.old_sha + '.json')).read_bytes(), self.old)

    def test_concurrent_change_cas_recheck(self):
        original = b.archive_approval
        changed = self.old + b'\n'

        def race(*args):
            original(*args)
            self.target.write_bytes(changed)

        with patch.object(b, 'archive_approval', side_effect=race), self.assertRaisesRegex(ValueError, 'CAS'):
            self.install()
        self.assertEqual(self.target.read_bytes(), changed)

    def test_same_bytes_replaced_inode_rejected(self):
        original = b.archive_approval

        def race(*args):
            original(*args)
            other = self.state / 'concurrent.json'
            other.write_bytes(self.old)
            other.chmod(0o600)
            os.replace(other, self.target)

        with patch.object(b, 'archive_approval', side_effect=race), self.assertRaisesRegex(ValueError, 'CAS'):
            self.install()
        self.unchanged()

    def test_expiry_rechecked_after_archive(self):
        original = b.archive_approval

        def expire(*args):
            original(*args)
            self.start_patch(patch.object(b.time, 'time', return_value=self.data['expires_unix'] + 1))

        with patch.object(b, 'archive_approval', side_effect=expire), self.assertRaisesRegex(ValueError, 'expiry'):
            self.install()
        self.unchanged()

    def test_existing_history_verified_never_overwritten(self):
        b.archive_approval(self.state, self.old, self.old_sha)
        b.archive_approval(self.state, self.old, self.old_sha)
        archive = self.state / 'approval-history' / (self.old_sha + '.json')
        archive.write_bytes(b'corrupt')
        with self.assertRaisesRegex(ValueError, 'history'):
            self.install()
        self.unchanged()
        self.assertEqual(archive.read_bytes(), b'corrupt')

    def test_expired_previous_approval_can_be_archived(self):
        old_data = json.loads(self.old)
        old_data['expires_unix'] = time.time() - 3600
        self.old = json.dumps(old_data).encode()
        self.old_sha = b.digest(self.old)
        self.target.write_bytes(self.old)
        self.install()
        self.assertEqual((self.state / 'approval-history' / (self.old_sha + '.json')).read_bytes(), self.old)

    def test_queued_stage_superseded_by_renewal_cannot_deploy(self):
        app = b.stage(self.state, self.candidate, self.fixture.data)
        with patch.object(controlled, 'APP', app), patch.object(controlled, 'STATE', self.state):
            controlled.check()
            self.install()
            with self.assertRaisesRegex(ValueError, 'superseded'):
                controlled.check()

    def test_mutable_cli_rejected_for_renewal(self):
        with patch.object(b.sys, 'argv', ['bootstrap', '--candidate', str(self.candidate),
                '--commit', self.data['commit'], '--approval-renew']), self.assertRaisesRegex(ValueError, 'installed'):
            b.main()

    def test_cli_explicit_actions_and_required_cas(self):
        base = ['bootstrap', '--candidate', str(self.candidate), '--commit', self.data['commit']]
        artifact = ['--reviewed-approval', str(self.reviewed), '--reviewed-approval-sha256', self.sha]
        with patch.object(b, 'INSTALLED', Path(b.__file__).absolute()), patch.object(b, 'STATE', self.state):
            for args in (['--approval-renew', *artifact],
                         ['--approval-install', *artifact, '--expected-current-sha256', self.old_sha],
                         ['--start', *artifact]):
                with patch.object(b.sys, 'argv', base + args), self.assertRaises(ValueError):
                    b.main()
            with patch.object(b.sys, 'argv', base + ['--approval-renew', *artifact,
                    '--expected-current-sha256', self.old_sha]):
                b.main()
        self.assertEqual(b.digest(self.target.read_bytes()), self.sha)

    def test_initial_race_never_overwrites(self):
        self.target.unlink()
        original = b.prepared_approval

        def race(*args):
            temporary = original(*args)
            self.target.write_bytes(self.old)
            self.target.chmod(0o600)
            return temporary

        with patch.object(b, 'prepared_approval', side_effect=race), self.assertRaises(FileExistsError):
            self.install(renew=False)
        self.unchanged()

    def test_temporary_corruption_rejected(self):
        original = b.archive_approval

        def corrupt(*args):
            original(*args)
            for path in self.state.glob('.approval-*'):
                path.write_bytes(self.reviewed.read_bytes() + b'\n')

        with patch.object(b, 'archive_approval', side_effect=corrupt), self.assertRaisesRegex(ValueError, 'SHA256'):
            self.install()
        self.unchanged()

    def test_history_symlink_and_writable_directory_rejected(self):
        history = self.state / 'approval-history'
        history.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(ValueError):
            self.install()
        history.unlink()
        history.mkdir(mode=0o777)
        history.chmod(0o777)
        with self.assertRaises(ValueError):
            self.install()
        self.unchanged()

    def test_lock_missing_special_and_replaced_rejected(self):
        self.lock.unlink()
        with self.assertRaises(FileNotFoundError):
            self.install()
        os.mkfifo(self.lock)
        with self.assertRaises(ValueError):
            self.install()
        self.lock.unlink()
        self.lock.touch(mode=0o600)
        original = b.archive_approval

        def race(*args):
            original(*args)
            self.lock.unlink()
            self.lock.touch(mode=0o600)

        with patch.object(b, 'archive_approval', side_effect=race), self.assertRaisesRegex(ValueError, 'lock changed'):
            self.install()
        self.unchanged()

    def test_manifest_traversal_rejected(self):
        self.data['files']['../escape'] = {'mode': '100644', 'sha256': '0' * 64}
        self.save_reviewed()
        with self.assertRaisesRegex(ValueError, 'relative path'):
            self.install()
        self.unchanged()


if __name__ == '__main__':
    unittest.main()