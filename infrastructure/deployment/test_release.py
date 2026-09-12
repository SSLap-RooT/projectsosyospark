#!/usr/bin/env python3
"""Only temporary filesystem fixtures; never invokes builds or production tools."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('release', Path(__file__).with_name('release.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        # Synthetic artifact fixtures are not JavaScript. Real closure cases live
        # in test_postmortem; never run a child against production from these tests.
        self.dependency_patch = patch('candidate.dependencies')
        self.dependency_patch.start()
        self.addCleanup(self.dependency_patch.stop)
        self.tmp = tempfile.TemporaryDirectory(prefix='sosyospark-deploy-test-')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.a = self.fixture('old')
        self.b = self.fixture('new')
        (self.base / 'current').symlink_to(self.a)

    def fixture(self, name):
        app = self.base / 'releases' / name / 'app'
        app.mkdir(parents=True)
        for f in module.REQUIRED:
            p = app / f
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text('{}' if f.endswith('.json') else 'fixture')
        for f in ['apps/web/.next/static/chunk.js', 'node_modules/.pnpm/fixture']:
            p = app / f
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text('fixture')
        (app.parent / 'validated.json').write_text(json.dumps(module.validate(app, False)))
        (app.parent / 'production-gate.json').write_text(json.dumps({
            'release': str(app), 'backup_verified': True,
            'migration_verified': True, 'old_code_schema_compatible': True,
        }))
        return app

    def test_switch_and_explicit_rollback(self):
        module.switch(self.base, str(self.b), execute=True)
        self.assertEqual((self.base / 'current').resolve(), self.b)
        self.assertEqual((self.base / 'previous').resolve(), self.a)
        module.switch(self.base, str(self.a), rollback=True, execute=True)
        self.assertEqual((self.base / 'current').resolve(), self.a)
        self.assertTrue(self.b.exists())

    def test_dry_run_does_not_switch(self):
        module.switch(self.base, str(self.b))
        self.assertEqual((self.base / 'current').resolve(), self.a)
        self.assertFalse((self.base / 'previous').exists())

    def test_modified_artifact_rejected(self):
        (self.b / module.REQUIRED[0]).write_text('tampered')
        with self.assertRaises(ValueError):
            module.switch(self.base, str(self.b), execute=True)
        self.assertEqual((self.base / 'current').resolve(), self.a)

    def test_outside_and_symlink_paths_rejected(self):
        for p in [self.base, self.b / '..' / 'app', Path('/opt/sosyospark/app')]:
            with self.assertRaises(ValueError):
                module.release(self.base, str(p))
        link = self.base / 'releases' / 'link'
        link.symlink_to(self.b.parent)
        with self.assertRaises(ValueError):
            module.release(self.base, str(link / 'app'))

    def test_unknown_rollback_rejected(self):
        with self.assertRaises(ValueError):
            module.switch(self.base, str(self.b), rollback=True, execute=True)

    def test_missing_artifact_and_external_link_rejected(self):
        (self.b / 'external').symlink_to('/etc/hostname')
        with self.assertRaises(ValueError):
            module.validate(self.b, False)
        (self.b / 'external').unlink()
        (self.b / module.REQUIRED[0]).unlink()
        with self.assertRaises(ValueError):
            module.validate(self.b, False)

    def test_non_symlink_current_and_missing_gate_rejected(self):
        (self.b.parent / 'production-gate.json').unlink()
        with self.assertRaises(OSError):
            module.switch(self.base, str(self.b), execute=True)
        self.assertEqual((self.base / 'current').resolve(), self.a)
        (self.base / 'current').unlink()
        (self.base / 'current').mkdir()
        with self.assertRaises(ValueError):
            module.switch(self.base, str(self.b), execute=True)

    def test_runtime_cache_excluded_but_secret_rejected(self):
        p = self.b / 'apps/web/.next/cache/item'
        p.parent.mkdir()
        p.write_text('runtime cache')
        module.validate(self.b)
        (self.b / '.env.local').write_text('fake fixture')
        with self.assertRaises(ValueError):
            module.validate(self.b, False)


if __name__ == '__main__':
    unittest.main()