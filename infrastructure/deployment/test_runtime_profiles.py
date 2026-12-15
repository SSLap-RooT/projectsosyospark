"""Offline service profile and rollback checks with dummy settings."""
import json
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from unittest.mock import patch

import candidate
import runtime_profiles as profiles


def fixture(role):
    return dict.fromkeys(profiles.REQUIRED[role], 'fixture') | {'NODE_ENV': 'production'}


class RuntimeProfileTests(unittest.TestCase):
    def test_services_do_not_inherit_unrelated_settings(self):
        for role, forbidden in [('web', ['POSTGRES_PASSWORD', 'REDIS_URL']),
                                ('worker', ['MINIO_SECRET_KEY', 'SESSION_SECRET']),
                                ('api', ['WORKER_CONCURRENCY', 'MINIO_ROOT_PASSWORD'])]:
            settings = fixture(role)
            self.assertEqual(profiles.profile(role, json.dumps(settings)), settings)
            for key in forbidden + ['NODE_OPTIONS', 'FCM_SERVICE_ACCOUNT_FILE']:
                extra = {**settings, key: 'fixture'}
                with self.subTest(role=role, key=key), self.assertRaises(ValueError):
                    profiles.profile(role, json.dumps(extra))

    def test_missing_invalid_and_duplicate_settings(self):
        for data in ['{}', '[]', '{"NODE_ENV":"production","NODE_ENV":"production"}',
                     '{"NODE_ENV":"production","API_INTERNAL_URL":23}', 'not json']:
            with self.assertRaises(ValueError):
                profiles.profile('web', data)

    def test_mobile_files_are_only_added_for_enabled_features(self):
        api = fixture('api') | {'MOBILE_API_ENABLED': 'true', 'MOBILE_PUSH_ENABLED': 'true'}
        values = profiles.profile('api', json.dumps(api))
        self.assertEqual(values['FCM_SERVICE_ACCOUNT_FILE'],
                         '/run/credentials/sosyospark-api.service/fcm.json')
        self.assertNotIn('GOOGLE_PLAY_SERVICE_ACCOUNT_FILE', values)

    def test_rollback_rejects_leaks_and_configuration_drift(self):
        expected = fixture('web')
        profiles.compare('web', expected, {**expected, 'PATH': '/usr/bin'})
        for extra in [{'REDIS_PASSWORD': 'fixture'}, {'API_INTERNAL_URL': 'changed'},
                      {'MINIO_ROOT_PASSWORD': 'fixture'}]:
            with self.assertRaises(ValueError):
                profiles.compare('web', expected, {**expected, **extra})

    def test_start_drops_inherited_secrets_and_locks_command(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / 'runtime.json').write_text(json.dumps(fixture('web')))
            with patch.object(profiles, 'credential_dir', return_value=folder), \
                    patch.object(profiles.pwd, 'getpwuid', return_value=SimpleNamespace(pw_name='sosyospark-web')), \
                    patch.dict(profiles.os.environ, {'SESSION_SECRET': 'fixture'}), \
                    patch.object(profiles.os, 'execve') as run, \
                    patch.object(profiles.sys, 'argv', ['wrapper', '/usr/local/bin/pnpm', '--filter',
                                                        '@sosyospark/web', 'start']):
                profiles.start()
                self.assertNotIn('SESSION_SECRET', run.call_args.args[2])
                self.assertEqual(run.call_args.args[2]['API_INTERNAL_URL'], 'fixture')
                profiles.sys.argv[3] = '@sosyospark/api'
                with self.assertRaises(ValueError):
                    profiles.start()
                run.assert_called_once()

    def test_profile_mode_never_silently_reverts_to_legacy(self):
        with patch.object(profiles, 'configured', return_value=True), \
                patch.object(candidate.subprocess, 'run') as legacy:
            with self.assertRaises(ValueError):
                candidate.runtime_environment(Path('/missing'), {'api': ('fixture',)})
            with self.assertRaises(ValueError):
                candidate.runtime_environment(Path('/missing'), {})
            legacy.assert_not_called()

    def test_profile_evidence_detects_changes_before_rollback(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            module = base / 'infrastructure/deployment/runtime_profiles.py'
            wrapper = base / 'infrastructure/scripts/run-release-env.sh'
            for path in (module, wrapper):
                path.parent.mkdir(parents=True)
                path.write_text('runtime_profiles.py')
            sources = {role + '.json': json.dumps(fixture(role)).encode() for role in profiles.ROLES}
            with patch.object(profiles, 'read_source', side_effect=sources.__getitem__):
                before = profiles.evidence(base, {})
                sources['web.json'] = json.dumps(fixture('web') | {'WEB_PORT': '3010'}).encode()
                self.assertNotEqual(before, profiles.evidence(base, {}))
