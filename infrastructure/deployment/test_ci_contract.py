"""Authorization ABI regressions; only fixture GitHub data and repository files."""
from pathlib import Path
import unittest
from unittest.mock import patch

import bootstrap as b


def workflow_contract(text):
    contract = b.CI_CONTRACT
    # Deliberately constrained YAML shape: drift fails for review, never guesses
    # at expressions, matrices, duplicate job IDs or conditional success aliases.
    required = [
        '  ' + contract['job_id'] + ':',
        '    name: ' + contract['required_check'],
        '      SS_RELEASE_CONTRACT: ' + contract['version'],
        '        run: pnpm release:ready',
        '  push:', '  pull_request:',
    ]
    lines = text.splitlines()
    if any(lines.count(line) != 1 for line in required):
        raise ValueError('CI_CONTRACT_DRIFT')
    if any(token in text for token in ('continue-on-error:', '    if:', 'strategy:', 'paths-ignore:')):
        raise ValueError('CI_CONTRACT_BYPASS')


class CIContractTests(unittest.TestCase):
    sha = 'a' * 40

    def run_data(self, **changes):
        return dict(dict(id=12, head_sha=self.sha, head_branch='main', event='push',
                         path=b.CI_CONTRACT['workflow'], repository={'full_name': b.REPOSITORY},
                         status='completed', conclusion='success'), **changes)

    def job_data(self, **changes):
        return dict(dict(name=b.CI_CONTRACT['required_check'], status='completed',
                         conclusion='success', head_sha=self.sha), **changes)

    def test_workflow_matches_installed_source_abi(self):
        text = (Path(__file__).resolve().parents[2] / b.CI_CONTRACT['workflow']).read_text()
        workflow_contract(text)
        # Workflow/step display labels are free to change; the required check is ABI.
        workflow_contract(text.replace('name: CI\n', 'name: Display label changed\n'))
        for before, after in [('name: Quality gates', 'name: Portable release-ready gates'),
                              ('portable-release-v1', 'portable-release-v2'),
                              ('run: pnpm release:ready', 'run: pnpm check'),
                              ('  push:', '  workflow_dispatch:')]:
            with self.subTest(after=after), self.assertRaises(ValueError):
                workflow_contract(text.replace(before, after))
        self.assertEqual(b.CI_CONTRACT['approval_schema'], 1)
        self.assertIn("data.get('schema_version') != 1", Path(b.__file__).read_text())

    def test_pr_feature_fork_wrong_sha_and_workflow_never_authorize(self):
        for change in ({'event': 'pull_request'}, {'head_branch': 'feature'},
                       {'conclusion': 'failure'}, {'status': 'in_progress'},
                       {'head_sha': 'b' * 40}, {'path': '.github/workflows/other.yml'},
                       {'repository': {'full_name': 'fork/project'}}):
            with self.subTest(change=change), patch.object(b, 'github', return_value={
                    'workflow_runs': [self.run_data(**change)]}):
                with self.assertRaises(b.ReleaseBlocked):
                    b.verify_ci(self.sha, 'fixture')

    def test_jobs_missing_duplicate_skipped_pending_wrong_sha_fail_closed(self):
        for jobs in ([], [self.job_data(), self.job_data()],
                     [self.job_data(name='Portable release-ready gates')],
                     [self.job_data(conclusion='skipped')], [self.job_data(status='in_progress')],
                     [self.job_data(head_sha='b' * 40)]):
            with self.subTest(jobs=jobs), patch.object(b, 'github', side_effect=[
                    {'workflow_runs': [self.run_data()]}, {'jobs': jobs}]):
                with self.assertRaises(b.ReleaseBlocked):
                    b.verify_ci(self.sha, 'fixture')

    def test_success_identifies_commit_and_contract_not_deployment(self):
        with patch.object(b, 'github', side_effect=[{'workflow_runs': [self.run_data()]},
                                                  {'jobs': [self.job_data()]}]):
            evidence = b.verify_ci(self.sha, 'fixture')
        self.assertEqual(evidence['head_sha'], self.sha)
        self.assertEqual(evidence['contract_version'], b.CI_CONTRACT['version'])
        self.assertNotIn('DEPLOY_SUCCESS', evidence)