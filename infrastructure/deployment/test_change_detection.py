"""Pure change-classification and release-path tests; no production operations."""
import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import bootstrap
import change_detection as changes
import controlled
import detached
import deploy
import outcome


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
            'backup': False, 'migrate': False, 'configure': False,
            'services': ('api', 'worker', 'web')})

    def test_root_level_documentation_matches_the_docs_path(self):
        # Root-level Markdown (e.g. rapor.md, rapor-fix.md) is documentation and
        # must classify exactly like docs/, not as an unknown operational path.
        for name in ('docs/release-note.md', 'README.md', 'AGENTS.md',
                     'rapor.md', 'rapor-fix.md'):
            with self.subTest(name=name):
                release_path, changed = self.classify(name)
                self.assertEqual(release_path, changes.WEB_ONLY)
                self.assertIn(name, changed)
        # Only root-level documentation opens up; other unknown paths stay closed.
        for name in ('notes.txt', 'new-service/main.ts', 'config/settings.md'):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                self.classify(name)

    def test_database_change_selects_backup_migration_and_all_runtimes(self):
        for name in ('packages/database/drizzle/0060_fixture.sql',
                     'packages/database/src/schema.ts', 'packages/database/package.json',
                     'packages/database/drizzle.config.ts', 'packages/database/vitest.config.ts'):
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

    def test_backend_and_shared_packages_select_full_application_policy(self):
        for name in ('apps/api/src/finance/participation.integration.test.ts',
                     'apps/api/src/finance/finance.service.ts', 'apps/worker/src/main.ts',
                     'packages/contracts/src/participation.ts', 'packages/config/src/index.ts',
                     'packages/test-utils/src/index.ts'):
            with self.subTest(name=name):
                release_path, _ = self.classify(name)
                self.assertEqual(release_path, changes.APPLICATION_CHANGE)
                self.assertEqual(changes.policy(release_path), {
                    'backup': True, 'migrate': True, 'configure': True,
                    'services': ('api', 'worker', 'web')})

    def test_workspace_tooling_has_explicit_full_policy(self):
        for name in ('packages/eslint-config/index.js',
                     'packages/typescript-config/base.json', 'tsconfig.json',
                     '.editorconfig', '.gitignore', '.prettierignore', '.prettierrc',
                     'scripts/admin-routes.mjs', 'scripts/wrap-shell.mjs'):
            with self.subTest(name=name):
                self.assertEqual(self.classify(name)[0], changes.INFRA_OR_CONTROL_PLANE)

    def test_native_client_paths_retain_full_application_safety(self):
        for name in ('mobile/.gitignore', 'mobile/.npmrc', 'mobile/App.tsx',
                     'mobile/README.md', 'mobile/app.config.ts', 'mobile/pnpm-lock.yaml',
                     'mobile/Run-NativeReview.ps1', 'mobile/assets/logo.webp',
                     'mobile/src/auth-entry.tsx', 'mobile/scripts/build-aab.sh',
                     'mobile/tests/api-client.test.ts', 'mobile/change-impact.json'):
            with self.subTest(name=name):
                release_path, _ = self.classify(name)
                self.assertEqual(release_path, changes.APPLICATION_CHANGE)
                self.assertTrue(changes.policy(release_path)['backup'])
                self.assertTrue(changes.policy(release_path)['migrate'])
        release_path, _ = self.classify('mobile/App.tsx', extra='packages/database/drizzle/0102_mobile_push.sql')
        self.assertTrue(changes.policy(release_path)['backup'])
        self.assertTrue(changes.policy(release_path)['migrate'])
        for name in ('mobile-extra/App.tsx', 'mobiles/App.tsx'):
            with self.subTest(name=name), self.assertRaises(changes.ClassificationFailure):
                self.classify(name, extra='mobile/App.tsx')

    def test_attempt_shaped_mixed_delta_is_not_rejected_by_backend_paths(self):
        # 20260922T181215Z-240267b6: API/contracts + SQL + UI + release tooling.
        old = {'apps/web/src/app/page.tsx': entry('a')}
        new = dict(old)
        for name in ('apps/api/src/finance/finance.service.ts',
                     'packages/contracts/src/participation.ts',
                     'packages/database/drizzle/0063_fixture.sql',
                     'infrastructure/validation/release_ready.py'):
            new[name] = entry('b')
        release_path, changed = changes.classify(old, new)
        self.assertEqual(release_path, changes.INFRA_OR_CONTROL_PLANE)
        self.assertEqual(len(changed), 4)
        # Dependency precedence must never downgrade backend + DB to no migration.
        self.assertEqual(self.classify('apps/api/src/main.ts', extra='pnpm-lock.yaml')[0],
                         changes.APPLICATION_CHANGE)
        self.assertEqual(self.classify('packages/contracts/src/index.ts',
                                      extra='packages/database/src/schema.ts')[0],
                         changes.APPLICATION_CHANGE)

    def test_backend_add_delete_and_mode_changes_use_full_policy(self):
        name = 'apps/api/src/main.ts'
        unchanged = {'apps/web/src/app/page.tsx': entry('a')}
        for old, new in ((unchanged, dict(unchanged, **{name: entry('b')})),
                         (dict(unchanged, **{name: entry('b')}), unchanged),
                         ({name: entry('b')}, {name: entry('b', '100755')})):
            with self.subTest(old=old, new=new):
                self.assertEqual(changes.classify(old, new),
                                 (changes.APPLICATION_CHANGE, frozenset({name})))

    def test_unknown_paths_still_block_even_with_full_policy_changes(self):
        for name in ('apps/api-extra/src/main.ts', 'apps/new-service/src/main.ts',
                     'packages/contracts-extra/src/index.ts', 'packages/unknown/src/index.ts',
                     'scripts/unknown.py'):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                self.classify(name, extra='infrastructure/deployment/deploy.py')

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

    def test_legacy_evidence_accepts_additive_controller_fields(self):
        # The controller writes migration_required next to the legacy fields; an
        # additive field must never turn otherwise valid legacy evidence into UNKNOWN.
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
                'migration_verified': True, 'migration_required': True,
                'old_code_schema_compatible': True,
            }))
            ops = detached.FirstProduction(lambda *_args, **_values: None)
            self.assertEqual(ops.release_policy(old), changes.policy(changes.LEGACY_BASELINE))
            self.assertEqual(ops.outcome['release_path'], changes.LEGACY_BASELINE)
            self.assertEqual(ops.outcome['changed_files'], 'UNKNOWN')

    def test_legacy_evidence_missing_or_false_fields_fail_closed(self):
        candidate = {'apps/web/src/page.tsx': entry('b')}
        def gate(**overrides):
            value = {'release': 'CURRENT', 'backup': '/backup', 'backup_verified': True,
                     'migration_verified': True, 'old_code_schema_compatible': True}
            value.update(overrides)
            return value
        cases = [gate(release=None), gate(backup_verified=False),
                 gate(migration_verified=False), gate(old_code_schema_compatible=False)]
        for name in ('release', 'backup_verified', 'migration_verified',
                     'old_code_schema_compatible'):
            cases.append({k: v for k, v in gate().items() if k != name})
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(detached, 'release_manifest', candidate), \
                patch.object(detached, 'release_source_fingerprint',
                             bootstrap.fingerprint(candidate)):
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            (old.parent / 'validated.json').write_text('{}')
            for value in cases:
                with self.subTest(value=sorted(value)):
                    value = dict(value)
                    if value.get('release') == 'CURRENT':
                        value['release'] = str(old)
                    (old.parent / 'production-gate.json').write_text(json.dumps(value))
                    ops = detached.FirstProduction(lambda *_args, **_values: None)
                    with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                        ops.release_policy(old)

    def test_cutover_evidence_classifies_release_that_never_completed(self):
        # A release that cut over but never wrote successful.json keeps its source
        # provenance, so its successor still classifies a real delta instead of
        # falling back to an unknowable legacy baseline.
        deployed = {'apps/web/src/page.tsx': entry('a')}
        candidate = dict(deployed, **{'apps/web/src/new.css': entry('b')})
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(detached, 'release_manifest', candidate), \
                patch.object(detached, 'release_source_fingerprint',
                             bootstrap.fingerprint(candidate)):
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            (old.parent / 'validated.json').write_text('{}')
            (old.parent / 'production-gate.json').write_text(json.dumps({
                'release': str(old), 'backup': '/backup', 'backup_verified': True,
                'migration_verified': True, 'migration_required': True,
                'old_code_schema_compatible': True,
            }))
            (old.parent / 'cutover.json').write_text(json.dumps({
                'release': str(old), 'source_manifest': deployed,
                'source_fingerprint': bootstrap.fingerprint(deployed),
            }))
            ops = detached.FirstProduction(lambda *_args, **_values: None)
            self.assertEqual(ops.release_policy(old), changes.policy(changes.WEB_ONLY))
            self.assertEqual(ops.outcome['release_path'], changes.WEB_ONLY)
            self.assertEqual(ops.outcome['changed_files'], 1)

    def test_invalid_cutover_evidence_fails_closed_and_success_proof_still_wins(self):
        deployed = {'apps/web/src/page.tsx': entry('a')}
        candidate = dict(deployed, **{'apps/web/src/new.css': entry('b')})
        other = {'apps/web/src/page.tsx': entry('c')}
        with tempfile.TemporaryDirectory() as directory, \
                patch.object(detached, 'release_manifest', candidate), \
                patch.object(detached, 'release_source_fingerprint',
                             bootstrap.fingerprint(candidate)):
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            (old.parent / 'validated.json').write_text('{}')
            evidence = old.parent / 'cutover.json'
            invalid = [{'release': str(old), 'source_manifest': deployed,
                        'source_fingerprint': '0' * 64},
                       {'release': str(old.parent), 'source_manifest': deployed,
                        'source_fingerprint': bootstrap.fingerprint(deployed)},
                       {'release': str(old)}]
            for value in invalid:
                with self.subTest(value=sorted(value)):
                    evidence.write_text(json.dumps(value))
                    ops = detached.FirstProduction(lambda *_args, **_values: None)
                    with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                        ops.release_policy(old)
            evidence.unlink()
            evidence.symlink_to(old.parent / 'validated.json')
            ops = detached.FirstProduction(lambda *_args, **_values: None)
            with self.assertRaisesRegex(ValueError, 'UNKNOWN'):
                ops.release_policy(old)
            evidence.unlink()
            (old.parent / 'successful.json').write_text(json.dumps({
                'source_manifest': deployed,
                'source_fingerprint': bootstrap.fingerprint(deployed)}))
            evidence.write_text(json.dumps({
                'release': str(old), 'source_manifest': other,
                'source_fingerprint': bootstrap.fingerprint(other)}))
            ops = detached.FirstProduction(lambda *_args, **_values: None)
            self.assertEqual(ops.release_policy(old), changes.policy(changes.WEB_ONLY))
            # successful.json wins: the delta is measured against the completed release.
            self.assertEqual(ops.outcome['changed_files'], 1)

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

    def test_execute_classification_failure_is_named_private_and_pre_mutation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            old = root / 'releases/old/app'
            old.mkdir(parents=True)
            deployed = {'apps/web/src/page.tsx': entry('a')}
            candidate = dict(deployed, **{'unknown/fixture-secret': entry('b')})
            (old.parent / 'successful.json').write_text(json.dumps({
                'source_manifest': deployed,
                'source_fingerprint': bootstrap.fingerprint(deployed)}))
            event = detached.Events(io.StringIO())
            ops = detached.FirstProduction(event)
            ops.change_detection_required = True
            ops.preflight = Mock(return_value=old)
            mutations = ('prepare', 'build', 'migrate', 'activate', 'configure', 'restart')
            for name in mutations:
                setattr(ops, name, Mock(side_effect=AssertionError('mutation reached')))
            log = root / 'attempt.jsonl'
            with patch.object(detached, 'release_manifest', candidate), \
                    patch.object(detached, 'release_source_fingerprint', bootstrap.fingerprint(candidate)), \
                    patch.object(detached, 'FirstProduction', return_value=ops), \
                    patch.object(deploy, 'deployment_lock', return_value=contextlib.nullcontext()), \
                    patch.object(detached.signal, 'signal'), \
                    patch.object(outcome, 'observe', return_value={'current': str(old)}), \
                    patch.object(deploy, 'backup') as backup:
                with self.assertRaisesRegex(ValueError, 'CHANGE_CLASSIFICATION_UNKNOWN'):
                    detached.execute(event, log)
            backup.assert_not_called()
            for name in mutations:
                getattr(ops, name).assert_not_called()
            result = json.loads(log.with_suffix('.result.json').read_text())
            self.assertEqual(result['status'], 'FAIL')
            self.assertEqual(result['failure_phase'], 'release_classification')
            self.assertEqual(result['failure_reason'], 'CHANGE_CLASSIFICATION_UNKNOWN')
            self.assertFalse(result['cutover'])
            self.assertEqual(result['migration_applied'], 'NO')
            self.assertEqual(result['rollback'], 'NOT_ATTEMPTED')
            events = [json.loads(line) for line in event.stream.getvalue().splitlines()]
            failure = next(item for item in events if item['status'] == 'FAIL')
            self.assertEqual(failure['phase'], 'release_classification')
            self.assertEqual(failure['reason_code'], 'CHANGE_CLASSIFICATION_UNKNOWN')
            self.assertNotIn('fixture-secret', json.dumps(result) + event.stream.getvalue())

    def test_real_policy_reaches_backup_after_preflight_for_mixed_application_delta(self):
        with tempfile.TemporaryDirectory() as directory:
            old = Path(directory) / 'releases/old/app'
            old.mkdir(parents=True)
            deployed = {'apps/web/src/page.tsx': entry('a')}
            candidate = dict(deployed, **{
                'apps/api/src/finance/finance.service.ts': entry('b'),
                'packages/contracts/src/participation.ts': entry('c'),
                'packages/database/src/schema.ts': entry('d')})
            (old.parent / 'successful.json').write_text(json.dumps({
                'source_manifest': deployed,
                'source_fingerprint': bootstrap.fingerprint(deployed)}))
            ops = detached.FirstProduction(detached.Events(io.StringIO()))
            ops.change_detection_required = True
            ops.preflight = Mock(return_value=old)
            ops.prepare = Mock(side_effect=AssertionError('must stop at backup'))
            backup = Mock(side_effect=RuntimeError('fixture backup boundary'))
            with patch.object(detached, 'release_manifest', candidate), \
                    patch.object(detached, 'release_source_fingerprint', bootstrap.fingerprint(candidate)):
                with self.assertRaisesRegex(RuntimeError, 'fixture backup boundary'):
                    deploy.workflow(ops, backup)
            ops.preflight.assert_called_once_with()
            backup.assert_called_once_with()
            ops.prepare.assert_not_called()
            self.assertEqual(ops.outcome['release_path'], changes.APPLICATION_CHANGE)
            self.assertIn('"phase": "release_classification"', ops.event.stream.getvalue())
            self.assertIsNone(ops.outcome['failure_phase'])


if __name__ == '__main__':
    unittest.main()
