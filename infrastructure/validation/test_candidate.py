"""Real disposable Git index tests. No commits or host services are created."""
import importlib.util
import json
import os
import subprocess
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('candidate_contract', Path(__file__).with_name('candidate.py'))
candidate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(candidate)


class CandidateTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        subprocess.run(['git', 'init', '--quiet', '--template=', str(self.root)], check=True)
        (self.root / '.git/info').mkdir(exist_ok=True)
        self.names = ['infrastructure/validation/required-source.json',
                      'infrastructure/deployment/helper.py', 'infrastructure/scripts/helper.sh',
                      'infrastructure/validation/helper.mjs', '.github/workflows/ci.yml',
                      'infrastructure/deployment/manifest.json']
        for name in self.names:
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('fixture\n')
        (self.root / self.names[0]).write_text(json.dumps(self.names))
        candidate.git(self.root, 'add', '.')
        self.real_git = candidate.git

    def inspect(self):
        def git(root, *args):
            if args[:1] == ('rev-parse',):
                return (('a' if args[1] == 'HEAD' else 'b') * 40).encode()
            return self.real_git(root, *args)
        with patch.object(candidate, 'git', side_effect=git):
            return candidate.inspect(self.root)

    def test_index_tree_is_exact_but_not_falsely_head(self):
        files, identity = self.inspect()
        self.assertEqual(set(files), set(self.names))
        self.assertIsNone(identity['source_commit_sha'])
        self.assertIsNone(identity['approved_source_commit_sha'])
        self.assertEqual(identity['candidate_tree_oid'],
                         candidate.git(self.root, 'write-tree').decode().strip())

    def test_manifest_is_independent_of_checkout_umask(self):
        before = self.inspect()
        for name in self.names:
            (self.root / name).chmod(0o600)
        self.assertEqual(before, self.inspect())

    def test_ci_wrapper_rejects_wrong_sha_or_index_before_privilege(self):
        import os
        root = Path(__file__).resolve().parents[2]
        wrapper = self.root / 'infrastructure/scripts/release-ready.sh'
        wrapper.write_bytes((root / 'infrastructure/scripts/release-ready.sh').read_bytes())
        tools = self.root / 'tools'
        tools.mkdir()
        git = tools / 'git'
        git.write_text('#!/bin/sh\ncase "$*" in\n*rev-parse*) printf "%s\\n" "$FIXTURE_HEAD";;\n*diff*) exit 1;;\nesac\n')
        git.chmod(0o755)
        for sha, message in [('b' * 40, 'CI_CHECKOUT_IDENTITY_MISMATCH'),
                             ('a' * 40, 'CI_INDEX_DIFFERS_FROM_EXACT_COMMIT')]:
            env = dict(PATH=str(tools) + ':/usr/bin:/bin', GITHUB_ACTIONS='true',
                       GITHUB_SHA=sha, FIXTURE_HEAD='a' * 40)
            result = subprocess.run(['/bin/bash', str(wrapper)], env=env,
                                    capture_output=True, timeout=10)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(message, result.stderr.decode())

    def test_untracked_modified_deleted_and_mode_drift_fail(self):
        file = self.root / self.names[1]
        for operation in ('untracked', 'modified', 'deleted', 'mode'):
            with self.subTest(operation=operation):
                if operation == 'untracked':
                    (self.root / 'forgotten.py').touch()
                elif operation == 'modified':
                    file.write_text('different')
                elif operation == 'deleted':
                    file.unlink()
                else:
                    file.chmod(0o755)
                with self.assertRaises(ValueError):
                    self.inspect()
                (self.root / 'forgotten.py').unlink(missing_ok=True)
                file.write_text('fixture\n')
                file.chmod(0o644)

    def test_required_membership_not_filesystem_presence(self):
        for name in self.names[1:]:
            with self.subTest(name=name):
                candidate.git(self.root, 'rm', '--cached', name)
                # Even an ignored helper present locally cannot satisfy inventory.
                (self.root / '.git/info/exclude').write_text(name + '\n')
                with self.assertRaisesRegex(ValueError, 'REQUIRED_SOURCE_MISSING'):
                    self.inspect()
                candidate.git(self.root, 'add', '-f', name)

    def test_new_infrastructure_requires_inventory_review(self):
        path = self.root / 'infrastructure/validation/new.py'
        path.touch()
        candidate.git(self.root, 'add', '.')
        with self.assertRaisesRegex(ValueError, 'INVENTORY_UPDATE_REQUIRED'):
            self.inspect()

    def test_repository_inventory_and_python_import_closure(self):
        import ast
        import sys
        root = Path(__file__).resolve().parents[2]
        required = set(json.loads((root / 'infrastructure/validation/required-source.json').read_text()))
        for name in required:
            self.assertTrue((root / name).is_file(), name)
        # Python tooling is stdlib-only; a missing local import is never assumed
        # to be an installed external package.
        for name in required:
            path = root / name
            if path.suffix != '.py':
                continue
            for node in ast.walk(ast.parse(path.read_text())):
                imports = ([a.name for a in node.names] if isinstance(node, ast.Import)
                           else [node.module] if isinstance(node, ast.ImportFrom) and node.module else [])
                for module in imports:
                    base = module.split('.')[0]
                    if base in sys.stdlib_module_names:
                        continue
                    self.assertIn(str((path.parent / (base + '.py')).relative_to(root)), required)

    def test_all_candidate_files_have_a_release_policy(self):
        # CI copies the index without .git, then adds dependencies and a test env.
        # A new directory can contain operational files without a package.json.
        root = Path(__file__).resolve().parents[2]
        if (root / '.git').exists():
            paths = candidate.git(root, 'ls-files', '-z').decode().split('\0')[:-1]
        else:
            paths = []
            for folder, dirs, files in os.walk(root):
                dirs[:] = [d for d in dirs if d not in {'node_modules', '__pycache__'}]
                paths.extend(str(Path(folder, name).relative_to(root)) for name in files
                             if name != '.env.local')
        self.assertIn('infrastructure/deployment/change_detection.py', paths)
        spec = importlib.util.spec_from_file_location(
            'change_detection', root / 'infrastructure/deployment/change_detection.py')
        changes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(changes)
        old = {'README.md': {'sha256': 'a' * 64, 'mode': '100644'}}
        for name in paths:
            new = {**old, name: {'sha256': 'b' * 64, 'mode': '100644'}}
            try:
                route, _ = changes.classify(old, new)
            except changes.ClassificationFailure:
                self.fail(f'Unclassified source path: {name}')
            if name.startswith('infrastructure/monitor/'):
                self.assertEqual(route, changes.INFRA_OR_CONTROL_PLANE, name)

    def test_every_workspace_package_has_a_source_change_policy(self):
        # Package manifests alone can hide missing source-prefix coverage because
        # /package.json has a separate dependency rule. Test a source path too.
        root = Path(__file__).resolve().parents[2]
        spec = importlib.util.spec_from_file_location(
            'change_detection', root / 'infrastructure/deployment/change_detection.py')
        changes = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(changes)
        manifests = (sorted(root.glob('apps/*/package.json')) + sorted(root.glob('packages/*/package.json'))
                     + ([root / 'mobile/package.json'] if (root / 'mobile/package.json').is_file() else []))
        self.assertTrue(manifests)
        for manifest in manifests:
            name = str(manifest.parent.relative_to(root) / 'src/fixture.ts')
            with self.subTest(package=name):
                old = {name: {'sha256': 'a' * 64, 'mode': '100644'}}
                new = {name: {'sha256': 'b' * 64, 'mode': '100644'}}
                release_path, changed = changes.classify(old, new)
                self.assertEqual(changed, frozenset({name}))
                self.assertTrue(changes.policy(release_path)['services'])