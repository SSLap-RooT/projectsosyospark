import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('evidence', Path(__file__).with_name('evidence.py'))
evidence = importlib.util.module_from_spec(spec)
spec.loader.exec_module(evidence)


class EvidenceTests(unittest.TestCase):
    def test_exit_zero_cannot_hide_missing_failed_or_skipped_gate(self):
        good = {n: dict(status='executed', exit_code=0) for n in evidence.COMMAND_GATES}
        good.update({n: dict(status='executed', tests=1, skipped=0, failed=0)
                     for n in evidence.TEST_GATES | evidence.OPTIONAL_UNIT})
        evidence.complete(good)
        for name in good:
            bad = copy.deepcopy(good)
            del bad[name]
            with self.assertRaises(ValueError):
                evidence.complete(bad)
            for status in ('skipped', 'failed', 'not_run'):
                bad = copy.deepcopy(good)
                bad[name]['status'] = status
                with self.assertRaises(ValueError):
                    evidence.complete(bad)
        for name in evidence.OPTIONAL_UNIT:
            good[name] = dict(status='not_applicable', tests=0, reason='No unit files')
        evidence.complete(good)
        good['API_INTEGRATION'] = dict(status='not_applicable', tests=0, reason='Missing env')
        with self.assertRaises(ValueError):
            evidence.complete(good)

    def test_deployment_module_omissions_and_skips_fail(self):
        good = dict(status='executed', tests=1, skipped=0, failed=0,
                    modules={'test_one': 1}, test_ids=['test_one.example'])
        evidence.deployment(good, {'test_one'})
        for bad in (dict(good, tests=0), dict(good, skipped=1), dict(good, modules={}),
                    dict(good, test_ids=[])):
            with self.assertRaises(ValueError):
                evidence.deployment(bad, {'test_one'})

    def test_zero_skip_todo_failed_missing_and_discovery_loss_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'result.json'
            expected = [Path('/fixture/test.ts')]
            good = dict(success=True, numTotalTests=1, numPassedTests=1,
                        testResults=[dict(name=str(expected[0]), status='passed',
                                          assertionResults=[dict(status='passed')])])
            path.write_text(json.dumps(good))
            self.assertEqual(evidence.vitest(path, expected)['tests'], 1)
            for status in ('pending', 'todo', 'failed', 'skipped'):
                bad = copy.deepcopy(good)
                bad['testResults'][0]['assertionResults'][0]['status'] = status
                path.write_text(json.dumps(bad))
                with self.assertRaises(ValueError):
                    evidence.vitest(path, expected)
            for bad in (dict(good, testResults=[]), dict(good, numTotalTests=0),
                        dict(good, numPassedTests=0), dict(good, success=False)):
                path.write_text(json.dumps(bad))
                with self.assertRaises(ValueError):
                    evidence.vitest(path, expected)
            path.write_text(json.dumps(good))
            with self.assertRaisesRegex(ValueError, 'DISCOVERY_MISMATCH'):
                evidence.vitest(path, expected + [Path('/fixture/forgotten.ts')])