import importlib.util
from pathlib import Path
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location('golden_verify', Path(__file__).with_name('golden_verify.py'))
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class GoldenSafetyTests(unittest.TestCase):
    def test_traversal_and_absolute_rejected(self):
        for value in ['../secret', '/etc/passwd', 'source/../../secret']:
            with self.assertRaises(ValueError):
                MODULE.safe_member(Path('/opt/recovery'), value)

    def test_symlink_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'link').symlink_to('/etc/passwd')
            with self.assertRaises(ValueError):
                MODULE.safe_member(root, 'link')

    def test_source_exclusions(self):
        self.assertTrue({'node_modules', '.next', 'dist', '.git', '.turbo', 'backups'} <= MODULE.FORBIDDEN)

    def test_digest(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'empty'
            path.write_bytes(b'')
            self.assertEqual(MODULE.digest(path), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')


if __name__ == '__main__':
    unittest.main()