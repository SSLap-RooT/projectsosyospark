"""Use temporary files only. Both database operations are simulated."""
import os
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch

import deploy


class BackupPermissionsTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name).resolve()
        self.folder = self.base / 'backups'
        self.folder.mkdir(mode=0o700)
        base = patch.object(deploy, 'BASE', self.base)
        base.start()
        self.addCleanup(base.stop)
        run = patch.object(deploy, 'run')
        self.run = run.start()
        self.addCleanup(run.stop)

    def test_private_at_creation_and_restore_list_reads_same_dump(self):
        def fake(args, *, timeout, output=None, input_file=None):
            if output is not None:
                self.assertIn('pg_dump', args[-1])
                self.assertEqual(stat.S_IMODE(os.fstat(output.fileno()).st_mode), 0o600)
                output.write(b'fixture')
            else:
                self.assertEqual(args[-2:], ['pg_restore', '--list'])
                self.assertEqual(input_file.read(), b'fixture')

        self.run.side_effect = fake
        previous = os.umask(0)
        try:
            path = deploy.backup()
        finally:
            os.umask(previous)
        self.assertEqual(self.run.call_count, 2)
        self.assertEqual(path.parent, self.folder)
        self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        self.assertEqual(path.read_bytes(), b'fixture')

    def test_shared_or_redirected_directory_blocks_dump(self):
        self.folder.chmod(0o755)
        with self.assertRaises(ValueError):
            deploy.backup()
        self.folder.rmdir()
        self.folder.symlink_to(self.base)
        with self.assertRaises(ValueError):
            deploy.backup()
        self.run.assert_not_called()

    def test_changed_permissions_stop_verification(self):
        def change_mode(args, *, output, timeout):
            output.write(b'fixture')
            os.fchmod(output.fileno(), 0o644)

        self.run.side_effect = change_mode
        with self.assertRaisesRegex(ValueError, 'Unsafe backup file'):
            deploy.backup()
        self.run.assert_called_once()

    def test_empty_file_is_not_verified(self):
        with self.assertRaisesRegex(RuntimeError, 'Empty backup'):
            deploy.backup()
        self.run.assert_called_once()
