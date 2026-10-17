"""Release cleanup operates only on disposable /tmp fixtures, never production."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import retention


class RetentionTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='ss-retention-test-')
        self.addCleanup(temporary.cleanup)
        self.base = Path(temporary.name)
        for number in range(1, 6):
            entry = self.base / 'releases' / f'r{number}'
            (entry / 'app').mkdir(parents=True)
            (entry / 'app/file').write_text('fixture')
            (entry / 'successful.json').write_text(json.dumps({'time': number}))
        for name, target in (('current', 'r5'), ('previous', 'r4'), ('baseline', 'r1')):
            (self.base / name).symlink_to(self.base / 'releases' / target / 'app')
        (self.base / 'backups').mkdir()
        (self.base / 'backups/precious.dump').write_text('backup')

    def candidates(self):
        return {item['name'] for item in retention.plan(self.base)['candidates']}

    def test_only_old_successes_are_eligible(self):
        self.assertEqual(self.candidates(), {'r2', 'r3'})
        removed = retention.apply_locked(self.base, retention.plan(self.base))
        self.assertEqual(set(removed), {'r2', 'r3'})
        for name in ('r1', 'r4', 'r5'):
            self.assertTrue((self.base / 'releases' / name / 'app/file').is_file())
        self.assertEqual((self.base / 'backups/precious.dump').read_text(), 'backup')
        self.assertEqual(self.candidates(), set())

    def test_failed_unclassified_and_baseline_marked_attempts_stay(self):
        (self.base / 'releases/r2/successful.json').unlink()
        (self.base / 'releases/r3/baseline.json').write_text('{}')
        unknown = self.base / 'releases/unknown'
        unknown.mkdir()
        self.assertEqual(self.candidates(), set())

    def test_previous_failed_cutover_remains_protected(self):
        (self.base / 'releases/r4/successful.json').unlink()
        self.assertEqual(self.candidates(), {'r2'})
        retention.apply_locked(self.base, retention.plan(self.base))
        self.assertTrue((self.base / 'previous').resolve().is_dir())

    def test_plan_is_read_only(self):
        before = sorted(str(p) for p in self.base.rglob('*'))
        retention.plan(self.base)
        self.assertEqual(before, sorted(str(p) for p in self.base.rglob('*')))

    def test_changed_pointer_blocks_apply(self):
        plan = retention.plan(self.base)
        (self.base / 'previous').unlink()
        (self.base / 'previous').symlink_to(self.base / 'releases/r2/app')
        with self.assertRaises(ValueError):
            retention.apply_locked(self.base, plan)
        self.assertTrue((self.base / 'releases/r2/app/file').is_file())

    def test_modified_proof_blocks_apply(self):
        plan = retention.plan(self.base)
        (self.base / 'releases/r2/successful.json').write_text('{"time":99}')
        with self.assertRaises(ValueError):
            retention.apply_locked(self.base, plan)

    def test_missing_broken_or_external_pointer_blocks(self):
        for target in (None, self.base / 'absent/app', self.base / 'backups'):
            with self.subTest(target=target):
                (self.base / 'previous').unlink(missing_ok=True)
                if target is not None:
                    (self.base / 'previous').symlink_to(target)
                with self.assertRaises((OSError, ValueError)):
                    retention.plan(self.base)

    def test_internal_symlink_never_deletes_external_target(self):
        (self.base / 'releases/r2/app/outside').symlink_to(self.base / 'backups', target_is_directory=True)
        retention.apply_locked(self.base, retention.plan(self.base))
        self.assertTrue((self.base / 'backups/precious.dump').is_file())

    def test_symlink_and_hardlink_proofs_are_not_eligible(self):
        for name, operation in (('r2', 'symlink'), ('r3', 'hardlink')):
            target = self.base / 'releases' / name / 'successful.json'
            target.unlink()
            source = self.base / 'releases/r5/successful.json'
            if operation == 'symlink':
                target.symlink_to(source)
            else:
                os.link(source, target)
        self.assertEqual(self.candidates(), set())

    def test_directory_symlink_outside_is_not_eligible(self):
        (self.base / 'backups/successful.json').write_text('{"time":1}')
        (self.base / 'releases/outside').symlink_to(self.base / 'backups')
        self.assertNotIn('outside', self.candidates())

    def test_live_working_directory_is_protected(self):
        original = retention.protected_targets
        def live(base):
            protected, pointers = original(base)
            return protected | {'r2'}, pointers
        with patch.object(retention, 'protected_targets', side_effect=live):
            self.assertEqual(self.candidates(), {'r3'})

    def test_unsafe_rmtree_implementation_blocks(self):
        with patch.object(retention.shutil.rmtree, 'avoids_symlink_attacks', False):
            with self.assertRaises(RuntimeError):
                retention.apply_locked(self.base, retention.plan(self.base))

    def test_mount_blocks_deletion(self):
        with patch.object(retention.os.path, 'ismount', return_value=True):
            with self.assertRaises(ValueError):
                retention.apply_locked(self.base, retention.plan(self.base))
        self.assertTrue((self.base / 'releases/r2/app').is_dir())

    def test_invalid_success_metadata_is_retained(self):
        for value in ('{}', '{"time":true}', '{"time":NaN}', '{"time":-1}', 'invalid'):
            with self.subTest(value=value):
                (self.base / 'releases/r2/successful.json').write_text(value)
                self.assertNotIn('r2', self.candidates())

    def test_keep_cannot_drop_below_two(self):
        for keep in (0, 1, True):
            with self.assertRaises(ValueError):
                retention.plan(self.base, keep=keep)

    def test_cleanup_runs_inside_deploy_lock_after_success_only(self):
        import contextlib
        import io
        import detached
        import deploy
        held, completed = [], []
        @contextlib.contextmanager
        def lock(_base):
            held.append(True)
            try:
                yield
            finally:
                held.pop()
        def cleanup(*_args):
            self.assertTrue(held)
            self.assertTrue(completed)
        for failure in (None, RuntimeError('failed workflow')):
            with self.subTest(failure=failure), \
                    patch.object(deploy, 'deployment_lock', side_effect=lock), \
                    patch.object(detached.signal, 'signal'), \
                    patch.object(detached.outcome, 'observe', return_value={}), \
                    patch.object(deploy, 'workflow', side_effect=failure if failure else lambda *_: completed.append(True)), \
                    patch.object(retention, 'prune_locked', side_effect=cleanup) as prune:
                event = detached.Events(io.StringIO())
                if failure:
                    with self.assertRaises(RuntimeError):
                        detached.execute(event)
                    prune.assert_not_called()
                else:
                    detached.execute(event)
                    prune.assert_called_once()

    def test_cleanup_failure_does_not_change_success_or_trigger_rollback(self):
        import contextlib
        import io
        import detached
        import deploy
        event = detached.Events(io.StringIO())
        with patch.object(deploy, 'deployment_lock', return_value=contextlib.nullcontext()), \
                patch.object(detached.signal, 'signal'), patch.object(deploy, 'workflow'), \
                patch.object(retention, 'prune_locked', side_effect=OSError('cleanup failed')):
            detached.execute(event)
        records = [json.loads(line) for line in event.stream.getvalue().splitlines()]
        self.assertTrue(any(r['phase'] == 'release_retention' and r['status'] == 'FAIL' for r in records))
        self.assertTrue(any(r['phase'] == 'deployment' and r['status'] == 'PASS' for r in records))


if __name__ == '__main__':
    unittest.main()
