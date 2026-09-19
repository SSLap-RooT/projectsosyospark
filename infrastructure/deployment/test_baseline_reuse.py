"""Baseline fixtures only; production identity and subprocess are mocked."""
import io
import json
import os
from pathlib import Path
from unittest.mock import patch

import baseline
import detached
import deploy
from test_release import ReleaseTests


class BaselineReuseTests(ReleaseTests):
    def setUp(self):
        super().setUp()
        original = Path.stat
        base = self.base
        def root_fixture(path, *args, **kwargs):
            info = original(path, *args, **kwargs)
            if path.is_relative_to(base):
                values = list(info)
                values[4] = 0
                return os.stat_result(values)
            return info
        owner = patch.object(Path, 'stat', root_fixture)
        owner.start()
        self.addCleanup(owner.stop)
        uid = patch.object(baseline.os, 'geteuid', return_value=0)
        uid.start()
        self.addCleanup(uid.stop)
        chown = patch.object(baseline.os, 'chown')
        chown.start()
        self.addCleanup(chown.stop)

    def test_reuse_stale_corrupt_and_partial(self):
        app = self.fixture('baseline-test')
        source = self.base / 'app'
        identity = {'service_starts': 'same', 'worker_identity': [1, '0', 'id', '2']}
        proof = app.parent / 'baseline.json'
        proof.write_text(json.dumps(dict(identity, runtime_verified=True, source=str(source))))
        proof.chmod(0o600)
        (app.parent / 'validated.json').chmod(0o600)
        with patch.object(baseline, 'BASE', self.base), \
                patch.object(baseline, 'identity', return_value=identity), \
                patch.object(baseline, 'runtime_fingerprint', return_value={'runtime': 'same'}), \
                patch.object(baseline.subprocess, 'run'), patch.object(baseline, 'main') as capture:
            self.assertEqual(baseline.select(), app)
            capture.assert_not_called()
            with patch.object(baseline, 'runtime_fingerprint', side_effect=[{'a': '1'}, {'a': '2'}]):
                with self.assertRaises(ValueError):
                    baseline.select()
            with patch.object(baseline, 'identity', return_value={}):
                proof.write_text('{}')
                with self.assertRaises(ValueError):
                    baseline.select()
            proof.write_text(json.dumps(dict(identity, runtime_verified=True, source=str(source))))
            (app / 'apps/api/dist/main.js').write_text('corrupt')
            with self.assertRaises(ValueError):
                baseline.select()
            (app.parent / 'validated.json').unlink()
            with self.assertRaises(ValueError):
                baseline.select()
            baseline.select(allow_capture=True)
            capture.assert_called_once_with(lock_held=True)

    def test_detached_umask_capture_boundary(self):
        (self.base / 'app').mkdir()
        old = os.umask(0o077)
        try:
            with patch.object(baseline, 'BASE', self.base), \
                    patch.object(baseline, 'capture'), patch.object(baseline, 'inventory', return_value={}), \
                    patch.object(baseline.subprocess, 'check_output', side_effect=[str(self.base / 'app') + '\n'] * 3 + ['same', 'same']), \
                    patch.object(baseline.subprocess, 'run') as run, \
                    patch.object(deploy, 'worker_sample', return_value=(1, '0', 'id', '2')):
                def check(args, **kwargs):
                    if args[0] == '/usr/sbin/runuser':
                        self.assertEqual(os.stat(os.path.dirname(args[-1])).st_mode & 0o777, 0o750)
                run.side_effect = check
                baseline.main(lock_held=True)
        finally:
            os.umask(old)

    def test_preflight_only_ram_does_not_reach_mutations(self):
        (self.base / 'current').unlink()
        log = io.StringIO()
        with patch.object(detached, 'BASE', self.base), \
                patch.object(detached, 'SYSTEMD', self.base / 'systemd'), \
                patch.object(detached.smoke, 'production_check'), \
                patch.object(detached.smoke, 'browser_readiness_check'), \
                patch.object(detached, 'APP', self.base / 'app'), \
                patch.object(detached, 'resource_gate', side_effect=RuntimeError('RAM')), \
                patch.object(deploy.shutil, 'disk_usage', return_value=deploy.shutil._ntuple_diskusage(
                    9 * 1024**3, 0, 9 * 1024**3)), \
                patch.object(detached, 'strict_health'), \
                patch.object(deploy, 'run', side_effect=lambda args, **kw: 'true healthy' if args[0] == 'docker' else str(self.base / 'app')), \
                patch.object(detached, 'approval_check'), patch.object(detached, 'smoke_environment'), \
                patch.object(detached, 'validate_overrides'), patch.object(detached, 'migration_before'), \
                patch.object(detached, 'release_prerequisites'), patch.object(deploy, 'env_check'), \
                patch.object(baseline, 'select', return_value=self.a) as select, \
                patch.object(deploy.Production, 'preflight', return_value=self.a) as final, \
                patch.object(deploy, 'backup') as backup, patch.object(deploy.Production, 'prepare') as stage:
            with self.assertRaisesRegex(ValueError, 'non-mutating gates passed'):
                detached.FirstProduction(detached.Events(log)).preflight(preflight_only=True)
            select.assert_called_once_with(True, False)
            final.assert_called_once_with(False)
            backup.assert_not_called()
            stage.assert_not_called()
            self.assertIn('non_mutating_preflight', log.getvalue())