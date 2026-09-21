"""Pure change-classification and release-path tests; no production operations."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import bootstrap
import change_detection as changes
import controlled
import detached


def entry(value, mode='100644'):
    return {'sha256': value * 64, 'mode': mode}


class ChangeDetectionTests(unittest.TestCase):
    def classify(self, name, *, extra=None):
        old = {'apps/web/src/app/page.tsx': entry('a')}
        new = dict(old)
        new[name] = entry('b')
        if extra:
            new[extra] = entry('c')
        return changes.classify(old, new)

    def test_web_only_css_text_and_ui_select_the_light_path(self):
        for name in ('apps/web/src/app/global.css', 'apps/web/messages/tr.json',
                     'packages/ui/src/button.tsx', 'docs/release-note.md'):
            with self.subTest(name=name):
                release_path, changed = self.classify(name)
                self.assertEqual(release_path, changes.WEB_ONLY)
                self.assertIn(name, changed)
        self.assertEqual(changes.policy(changes.WEB_ONLY), {
            'backup': False, 'migrate': False, 'configure': False, 'services': ('web',)})

    def test_database_change_selects_backup_migration_and_all_runtimes(self):
        for name in ('packages/database/drizzle/0060_fixture.sql',
                     'packages/database/src/schema.ts', 'packages/database/package.json'):
            with self.subTest(name=name):
                release_path, _ = self.classify(name)
                self.assertEqual(release_path, changes.DB_CHANGE)
                self.assertEqual(changes.policy(release_path)['services'], ('api', 'worker', 'web'))
                self.assertTrue(changes.policy(release_path)['backup'])
                self.assertTrue(changes.policy(release_path)['migrate'])

    def test_dependency_change_selects_all_runtimes_without_database_work(self):
        for name in ('pnpm-lock.yaml', 'apps/api/package.json'):
            with self.subTest(name=name):
                release_path, _ = self.classify(name)
                self.assertEqual(release_path, changes.DEPENDENCY_CHANGE)
                self.assertFalse(changes.policy(release_path)['backup'])
                self.assertFalse(changes.policy(release_path)['migrate'])

    def test_infrastructure_change_selects_the_full_path(self):
        release_path, _ = self.classify('infrastructure/deployment/deploy.py')
        self.assertEqual(release_path, changes.INFRA_OR_CONTROL_PLANE)
        self.assertTrue(changes.policy(release_path)['configure'])
        self.assertTrue(changes.policy(release_path)['migrate'])

    def test_highest_risk_change_wins_for_mixed_deltas(self):
        self.assertEqual(self.classify('apps/web/src/app/page.tsx',
                                      extra='packages/database/src/schema.ts')[0], changes.DB_CHANGE)
        self.assertEqual(self.classify('packages/database/src/schema.ts',
                                      extra='pnpm-lock.yaml')[0], changes.DEPENDENCY_CHANGE)
        self.assertEqual(self.classify('pnpm-lock.yaml',
                                      extra='infrastructure/scripts/deploy-release.sh')[0],
                         changes.INFRA_OR_CONTROL_PLANE)

    def test_add_delete_mode_changes_are_detected(self):
        old = {'apps/web/src/a.css': entry('a'), 'apps/web/src/deleted.css': entry('b')}
        new = {'apps/web/src/a.css': entry('a', '100755'), 'apps/web/src/added.css': entry('c')}
        release_path, changed = changes.classify(old, new)
        self.assertEqual(release_path, changes.WEB_ONLY)
        self.assertEqual(changed, frozenset(old.keys() | new.keys()))

    def test_identical_valid_manifests_select_no_change(self):
        manifest = {'apps/web/src/page.tsx': entry('a')}
        release_path, changed = changes.classify(manifest, dict(manifest))
        self.assertEqual(release_path, changes.NO_CHANGE)
        self.assertEqual(changed, frozenset())
        self.assertEqual(changes.policy(release_path), {
            'no_change': True, 'backup': False, 'migrate': False,
            'configure': False, 'services': ()})

    def test_unknown_empty_malformed_and_invalid_policy_fail_closed(self):
        valid = {'apps/web/src/page.tsx': entry('a')}
        cases = [({}, valid), (valid, {'scripts/unknown.py': entry('b')}),
                 (valid, {'../escape': entry('b')}),
                 (valid, {'apps/web/src/page.tsx': {'sha256': 'bad', 'mode': '100644'}})]
        for old, new in cases:
            with self.subTest(old=old, new=new), self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                changes.classify(old, new)
        with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
            changes.policy('FULLISH')

    def test_controller_binds_candidate_and_deployed_fingerprints(self):
        with tempfile.TemporaryDirectory() as directory:
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            deployed = {'apps/web/src/page.tsx': entry('a')}
            candidate = dict(deployed, **{'apps/web/src/new.css': entry('b')})
            (old.parent / 'successful.json').write_text(json.dumps({
                'source_manifest': deployed,
                'source_fingerprint': bootstrap.fingerprint(deployed),
            }))
            with patch.object(detached, 'release_manifest', candidate), \
                    patch.object(detached, 'release_source_fingerprint',
                                 bootstrap.fingerprint(candidate)):
                ops = detached.FirstProduction(lambda *_args, **_values: None)
                self.assertEqual(ops.release_policy(old), changes.policy(changes.WEB_ONLY))
                self.assertEqual(ops.outcome['release_path'], changes.WEB_ONLY)
                self.assertEqual(ops.release_manifest, candidate)

    def test_legacy_current_without_provenance_selects_full_safe_baseline(self):
        candidate = {'apps/web/src/page.tsx': entry('b')}
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(detached, 'release_manifest', candidate), \
                patch.object(detached, 'release_source_fingerprint',
                             bootstrap.fingerprint(candidate)):
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            (old.parent / 'validated.json').write_text('{}')
            (old.parent / 'production-gate.json').write_text(json.dumps({
                'release': str(old), 'backup': '/backup', 'backup_verified': True,
                'migration_verified': True, 'old_code_schema_compatible': True,
            }))
            ops = detached.FirstProduction(lambda *_args, **_values: None)
            self.assertEqual(ops.release_policy(old), changes.policy(changes.LEGACY_BASELINE))
            self.assertEqual(ops.outcome['release_path'], changes.LEGACY_BASELINE)
            self.assertEqual(ops.outcome['changed_files'], 'UNKNOWN')

    def test_missing_legacy_evidence_and_existing_bad_provenance_fail_closed(self):
        candidate = {'apps/web/src/page.tsx': entry('b')}
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(detached, 'release_manifest', candidate), \
                patch.object(detached, 'release_source_fingerprint',
                             bootstrap.fingerprint(candidate)):
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            ops = detached.FirstProduction(lambda *_args, **_values: None)
            with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                ops.release_policy(old)
            (old.parent / 'validated.json').write_text('{}')
            (old.parent / 'production-gate.json').write_text('{}')
            with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                ops.release_policy(old)
            for content in ('not-json', json.dumps({
                    'source_manifest': {'apps/web/src/page.tsx': entry('a')},
                    'source_fingerprint': '0' * 64})):
                (old.parent / 'successful.json').write_text(content)
                with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                    ops.release_policy(old)
            (old.parent / 'successful.json').unlink()
            (old.parent / 'successful.json').symlink_to(old.parent / 'validated.json')
            with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                ops.release_policy(old)

    def test_controller_accepts_verified_identical_source_as_no_change(self):
        with tempfile.TemporaryDirectory() as directory:
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            manifest = {'apps/web/src/page.tsx': entry('a')}
            fingerprint = bootstrap.fingerprint(manifest)
            (old.parent / 'successful.json').write_text(json.dumps({
                'source_manifest': manifest,
                'source_fingerprint': fingerprint,
            }))
            with patch.object(detached, 'release_manifest', dict(manifest)), \
                    patch.object(detached, 'release_source_fingerprint', fingerprint):
                ops = detached.FirstProduction(lambda *_args, **_values: None)
                self.assertEqual(ops.release_policy(old), changes.policy(changes.NO_CHANGE))
                self.assertEqual(ops.outcome['release_path'], changes.NO_CHANGE)
                self.assertEqual(ops.outcome['changed_files'], 0)
            (old.parent / 'successful.json').write_text(json.dumps({
                'source_manifest': {'apps/web/src/page.tsx': entry('a')},
                'source_fingerprint': '0' * 64,
            }))
            with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                ops.release_policy(old)

    def test_verified_controller_installs_approved_manifest_and_enables_detection(self):
        manifest = {'apps/web/src/page.tsx': entry('a')}
        data = {'files': manifest, 'source_fingerprint': bootstrap.fingerprint(manifest)}
        original = detached.FirstProduction.__init__
        try:
            detached.FirstProduction.__init__ = controlled.production_init(original)
            ops = detached.FirstProduction(lambda *_args, **_values: None)
            self.assertTrue(ops.change_detection_required)
            self.assertIsNone(detached.release_manifest)
            detached.release_manifest = data['files']
            detached.release_source_fingerprint = data['source_fingerprint']
            self.assertEqual(detached.release_manifest, manifest)
            self.assertEqual(detached.release_source_fingerprint, data['source_fingerprint'])
        finally:
            detached.FirstProduction.__init__ = original
            detached.release_manifest = None
            detached.release_source_fingerprint = None


if __name__ == '__main__':
    unittest.main()