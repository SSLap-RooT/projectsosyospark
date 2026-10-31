"""Portable runner contracts. No Docker, network or production access."""
import importlib.util
import json
import io
from contextlib import ExitStack, redirect_stdout, redirect_stderr
import subprocess
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location('runner', Path(__file__).with_name('release_ready.py'))
runner = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(runner)


class RunnerTests(unittest.TestCase):
    def test_failure_output_preserves_deployment_failure_before_long_discovery_record(self):
        with tempfile.TemporaryDirectory() as directory:
            report = Path(directory)
            record = dict(status='failed', tests=542, skipped=0, failed=1,
                          modules={'test_smoke_preflight': 6},
                          test_ids=['long-passed-test-name-' * 100] * 50)
            (report / 'deployment.log').write_text(
                'FAIL: test_verifier_sql_read_only_contract (test_smoke_preflight.PreflightTests)\n'
                '----------------------------------------------------------------------\n'
                'AssertionError: revoked role accepted token="private-deployment-value"\n'
                '======================================================================\n'
                + 'passed output\n' * 4000
                + 'DEPLOYMENT_RESULT=' + json.dumps(record) + '\n')
            output = io.StringIO()
            with redirect_stderr(output):
                runner.failure_output(ValueError('PORTABLE_CHECK_FAILED'), report)
            text = output.getvalue()
            self.assertIn('DEPLOYMENT_FAILURE=FAIL: test_verifier_sql_read_only_contract', text)
            self.assertIn('AssertionError: revoked role accepted', text)
            self.assertIn('DEPLOYMENT_SUMMARY=', text)
            self.assertIn('"failed": 1', text)
            self.assertNotIn('private-deployment-value', text)
            self.assertNotIn('long-passed-test-name', text)

    def test_failure_output_keeps_failed_assertions_outside_log_tail_redacted(self):
        with tempfile.TemporaryDirectory() as directory:
            report = Path(directory)
            (report / 'test-results').mkdir()
            (report / 'test-results/WEB_UNIT.json').write_text(json.dumps({'testResults': [{
                'name': '/workspace/example.test.tsx', 'assertionResults': [
                    {'fullName': 'asynchronous focus', 'status': 'failed',
                     'failureMessages': ['AssertionError token="private-value"']},
                    {'fullName': 'passed case', 'status': 'passed'},
                ]}]}))
            (report / 'test-results/inside.json').write_text('{}')
            output = io.StringIO()
            with redirect_stderr(output):
                runner.failure_output(ValueError('PORTABLE_CHECK_FAILED'), report)
            self.assertIn('FAILED_ASSERTION=', output.getvalue())
            self.assertIn('asynchronous focus', output.getvalue())
            self.assertNotIn('private-value', output.getvalue())
            self.assertNotIn('passed case', output.getvalue())

    def test_failure_output_preserves_message_traceback_and_redacts_owned_logs(self):
        with tempfile.TemporaryDirectory() as directory:
            report = Path(directory)
            (report / 'portable.log').write_text('test failed password="private value"\n')
            (report / 'deployment.log').write_text('AssertionError: expected readiness\n')
            output = io.StringIO()
            try:
                raise ValueError('invalid manifest field token=private-token')
            except ValueError as error:
                with redirect_stderr(output):
                    runner.failure_output(error, report)
            text = output.getvalue()
            self.assertIn('Traceback (most recent call last)', text)
            self.assertIn('ValueError: invalid manifest field', text)
            self.assertIn('test_release_ready.py', text)
            self.assertIn('test failed', text)
            self.assertIn('AssertionError: expected readiness', text)
            self.assertNotIn('private', text)
            with redirect_stderr(io.StringIO()), patch.object(
                    Path, 'read_text', side_effect=OSError('unavailable')):
                runner.failure_output(ValueError('ORIGINAL_FAILURE'), report)

    def test_participation_url_uses_disposable_credentials_and_dedicated_database(self):
        from urllib.parse import urlsplit, unquote
        spec = importlib.util.spec_from_file_location('inside', Path(__file__).with_name('inside.py'))
        inside = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(inside)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / '.env.example').write_text('POSTGRES_USER=test+runner\nPOSTGRES_DB=sosyospark\n')
            with patch.object(inside, 'ROOT', root):
                env = inside.environment()
        url = urlsplit(env['PARTICIPATION_TEST_DATABASE_URL'])
        self.assertEqual(url.hostname, '127.0.0.1')
        self.assertEqual(url.port, int(env['POSTGRES_PORT']))
        self.assertEqual(unquote(url.username), env['POSTGRES_USER'])
        self.assertEqual(unquote(url.password), env['POSTGRES_PASSWORD'])
        self.assertEqual(url.path, '/participation_test')
        self.assertNotEqual(url.path.lstrip('/'), env['POSTGRES_DB'])
        support_url = urlsplit(env['SUPPORT_TEST_DATABASE_URL'])
        self.assertEqual(support_url.hostname, '127.0.0.1')
        self.assertEqual(support_url.port, int(env['POSTGRES_PORT']))
        self.assertEqual(unquote(support_url.username), env['POSTGRES_USER'])
        self.assertEqual(unquote(support_url.password), env['POSTGRES_PASSWORD'])
        self.assertEqual(support_url.path, '/support_task_test')
        self.assertNotEqual(support_url.path, url.path)

    def test_structured_and_quoted_credentials_are_redacted(self):
        data = runner.redact_record({'state': {'Error': 'Authorization: Bearer private-bearer',
            'Output': 'password="private quoted value"', 'token': 'private-token',
            'json': '{"secret":"private-json"}'}, 'exit_code': 17})
        self.assertNotIn('private', json.dumps(data))
        self.assertEqual(data['exit_code'], 17)

    def test_setup_distinguishes_stopped_database_from_transient_readiness(self):
        for running in (False, True):
            with self.subTest(running=running), tempfile.TemporaryDirectory() as directory:
                diagnostics = runner.Diagnostics(Path(directory))
                probes = []
                def command(args, **kwargs):
                    if args[:2] == ['docker', 'exec']:
                        probes.append(args)
                        if len(probes) == 1:
                            raise subprocess.CalledProcessError(1, args)
                    if args[:2] == ['docker', 'inspect']:
                        if args[3] == '{{json .State}}':
                            return json.dumps(dict(Running=running, ExitCode=1 if not running else 0))
                        return '123'
                    return ''
                with patch.object(runner, 'DIAGNOSTICS', diagnostics), patch.object(
                        runner, 'run', side_effect=command), patch.object(runner.time, 'sleep') as sleep:
                    if running:
                        self.assertEqual(runner.setup_services(Path(directory), 'fixture', []), 123)
                        self.assertEqual(len(probes), 2)
                        sleep.assert_called_once_with(1)
                    else:
                        with self.assertRaisesRegex(ValueError, 'DISPOSABLE_DATABASE_EXITED'):
                            runner.setup_services(Path(directory), 'fixture', [])
                        sleep.assert_not_called()
                        rows = [json.loads(line) for line in
                                (Path(directory) / 'diagnostics.jsonl').read_text().splitlines()]
                        self.assertEqual(rows[-1]['event'], 'container_stopped_during_readiness')
                        self.assertEqual(rows[-1]['state']['ExitCode'], 1)

    def test_diagnostics_preserve_failure_output_and_timeout_without_credentials(self):
        with tempfile.TemporaryDirectory() as directory:
            diagnostics = runner.Diagnostics(Path(directory))
            diagnostics.enter('setup.pg.start')
            for error in (subprocess.CalledProcessError(17, ['fixture'],
                              output=b'password=private-value', stderr=b'failed to start'),
                          subprocess.TimeoutExpired(['fixture'], 3,
                              output=b'token=private-token', stderr=b'partial stderr')):
                with patch.object(runner, 'DIAGNOSTICS', diagnostics), patch.object(
                        runner.subprocess, 'run', side_effect=error):
                    with self.assertRaises(type(error)):
                        runner.run(['fixture', 'MINIO_ROOT_PASSWORD=private-value'], timeout=3)
            rows = [row for line in (Path(directory) / 'diagnostics.jsonl').read_text().splitlines()
                    if (row := json.loads(line))['event'] == 'command']
            self.assertEqual(rows[0]['exit_code'], 17)
            self.assertEqual(rows[0]['stderr'], 'failed to start')
            self.assertFalse(rows[0]['timed_out'])
            self.assertTrue(rows[1]['timed_out'])
            self.assertEqual(rows[1]['timeout_seconds'], 3)
            self.assertEqual(rows[1]['stderr'], 'partial stderr')
            self.assertNotIn('private-value', json.dumps(rows))
            self.assertNotIn('private-token', json.dumps(rows))

    def test_diagnostics_write_failure_does_not_mask_command_or_cleanup(self):
        with tempfile.TemporaryDirectory() as directory:
            diagnostics = runner.Diagnostics(Path(directory))
            error = subprocess.CalledProcessError(17, ['fixture'])
            with patch.object(Path, 'open', side_effect=OSError('disk full')), patch.object(
                    runner, 'DIAGNOSTICS', diagnostics), patch.object(
                    runner.subprocess, 'run', side_effect=error):
                with self.assertRaises(subprocess.CalledProcessError) as caught:
                    runner.run(['fixture'])
                self.assertIs(caught.exception, error)
                diagnostics.enter('cleanup')
            self.assertTrue(diagnostics.write_failed)

    def test_nested_container_error_and_health_output_are_redacted(self):
        with tempfile.TemporaryDirectory() as directory:
            diagnostics = runner.Diagnostics(Path(directory))
            state = dict(Running=False, ExitCode=1, Error='password=private-value',
                         Health={'Status': 'unhealthy', 'Log': [
                             {'ExitCode': 2, 'Output': 'token=private-token'}]})
            with patch.object(runner, 'run', side_effect=['owned', json.dumps(state), '']):
                diagnostics.snapshot(['fixture-pg'], 'owned')
            text = (Path(directory) / 'diagnostics.jsonl').read_text()
            self.assertNotIn('private-value', text)
            self.assertNotIn('private-token', text)
            actual = json.loads(text)['state']
            self.assertIs(actual['Running'], False)
            self.assertEqual(actual['ExitCode'], 1)
            self.assertEqual(actual['Health']['Log'][0]['ExitCode'], 2)

    def test_snapshot_requires_ownership_and_preserves_state_and_logs(self):
        with tempfile.TemporaryDirectory() as directory:
            diagnostics = runner.Diagnostics(Path(directory))
            with patch.object(runner, 'run', side_effect=['other']) as command:
                diagnostics.snapshot(['fixture-pg'], 'owned')
                self.assertEqual(command.call_count, 1)
            state = dict(Status='exited', Running=False, ExitCode=128,
                         Error='failed to initialize logging driver', Health={'Status': 'unhealthy'})
            with patch.object(runner, 'run', side_effect=['owned', json.dumps(state), 'logs']) as command:
                diagnostics.snapshot(['fixture-pg'], 'owned')
                self.assertEqual(command.call_args.args[0][:2], ['docker', 'logs'])
            rows = [json.loads(line) for line in
                    (Path(directory) / 'diagnostics.jsonl').read_text().splitlines()]
            self.assertEqual(rows[-1]['state'], state)

    def test_main_cleans_owned_resources_and_never_passes_failed_gates(self):
        # Exercise the real orchestration with external effects replaced, not
        # Docker/production commands. Real temporary directories prove cleanup.
        for failure in (None, 'preflight', 'start', 'portable', 'deployment', 'compose', 'cleanup'):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                report = root / 'report'
                report.mkdir()
                corepack = root / 'corepack'
                cache = corepack / 'v1/pnpm/9.15.9/bin/pnpm.cjs'
                cache.parent.mkdir(parents=True)
                cache.touch()
                workspace = tempfile.TemporaryDirectory(dir=root)
                workspace_path = Path(workspace.name)
                created, removed, children = [], [], []

                def command(args, **kwargs):
                    if args[-1:] == ['--version']:
                        if failure == 'preflight':
                            raise subprocess.CalledProcessError(1, ['fixture'])
                        return 'v22.0.0'
                    if args[:2] == ['docker', 'create']:
                        self.assertNotIn('-d', args)
                        self.assertIn('max-file=2', args)
                        created.append(args[args.index('--name') + 1])
                    if args[:2] == ['docker', 'start'] and failure == 'start':
                        raise subprocess.CalledProcessError(1, ['fixture'])
                    if args[:2] == ['docker', 'inspect']:
                        if args[3] == '{{json .State}}':
                            return json.dumps(dict(Running=True, Pid=123, ExitCode=0))
                        return '123' if 'Pid' in args[3] else 'fixture'
                    if args[:2] == ['docker', 'compose'] and failure == 'compose':
                        raise subprocess.CalledProcessError(1, ['fixture'])
                    if args[:2] == ['docker', 'rm']:
                        self.assertTrue(workspace_path.exists())
                        records = [json.loads(line) for line in (report / 'diagnostics.jsonl').read_text().splitlines()]
                        self.assertTrue(any(row.get('event') == 'container_state' for row in records))
                        self.assertNotIn('-v', args)
                        removed.append(args[-1])
                        if failure == 'cleanup':
                            raise subprocess.CalledProcessError(1, ['fixture'])
                    return ''

                def child(args, **kwargs):
                    name = 'portable' if not children else 'deployment'
                    children.append(name)
                    if name == 'portable':
                        evidence = workspace_path / 'workspace/node_modules/.portable-results'
                        evidence.mkdir(parents=True)
                        gates = {n: {'status': 'executed', 'exit_code': 0}
                                 for n in runner.evidence_contract.COMMAND_GATES}
                        gates.update({n: {'status': 'executed', 'tests': 1, 'skipped': 0, 'failed': 0}
                                      for n in runner.evidence_contract.TEST_GATES | runner.evidence_contract.OPTIONAL_UNIT})
                        (evidence / 'inside.json').write_text(json.dumps(gates))
                    else:
                        kwargs['stdout'].write('DEPLOYMENT_RESULT=' + json.dumps(dict(
                            status='executed', tests=1, skipped=0, failed=0,
                            modules={'test_fixture': 1}, test_ids=['test_fixture.one'])) + '\n')
                    return subprocess.CompletedProcess(args, int(failure == name))

                def fonts(tools, source):
                    (tools / 'font-inputs.json').write_text('{}')

                old_umask = runner.os.umask(0o077)
                try:
                    with ExitStack() as stack:
                        stack.enter_context(patch.object(runner.sys, 'argv', ['runner',
                            '--source', str(root), '--node', str(root / 'node'),
                            '--pnpm', str(root / 'bin/pnpm'), '--corepack-home', str(corepack)]))
                        stack.enter_context(patch.object(runner.os, 'geteuid', return_value=0))
                        stack.enter_context(patch.object(runner, 'run', side_effect=command))
                        stack.enter_context(patch.object(runner.subprocess, 'run', side_effect=child))
                        stack.enter_context(patch.object(runner.secrets, 'token_hex', return_value='fixture'))
                        stack.enter_context(patch.object(runner.tempfile, 'mkdtemp', return_value=str(report)))
                        stack.enter_context(patch.object(runner.tempfile, 'TemporaryDirectory', return_value=workspace))
                        stack.enter_context(patch.object(runner, 'copy_workspace', return_value={
                            'infrastructure/deployment/test_fixture.py': ('digest', 0o644)}))
                        stack.enter_context(patch.object(runner, 'copy_deployment_source'))
                        (root / 'infrastructure/deployment').mkdir(parents=True)
                        (root / 'infrastructure/deployment/test_fixture.py').touch()
                        stack.enter_context(patch.object(runner.candidate, 'inspect', return_value=({}, {})))
                        stack.enter_context(patch.object(runner.candidate, 'contract', return_value={'version': 'portable-release-v1'}))
                        stack.enter_context(patch.object(runner, 'assert_source_unchanged'))
                        stack.enter_context(patch.object(runner.font_inputs, 'prepare', side_effect=fonts))
                        stack.enter_context(redirect_stdout(io.StringIO()))
                        stack.enter_context(redirect_stderr(io.StringIO()))
                        if failure:
                            with self.assertRaises((ValueError, subprocess.CalledProcessError)):
                                runner.main()
                        else:
                            runner.main()
                finally:
                    runner.os.umask(old_umask)
                    if failure == 'preflight':
                        # Fixture directory was never acquired by the runner.
                        workspace.cleanup()
                self.assertFalse(workspace_path.exists())
                self.assertEqual(removed, list(reversed(created)))
                self.assertEqual((report / 'result').exists(), failure is None)
                result = json.loads((report / 'result.json').read_text())
                self.assertEqual(result['PORTABLE_READY'], 'FAIL' if failure else 'PASS')
                for level in ('HOST_READY', 'DEPLOY_SUCCESS', 'DR_COMPLETE'):
                    self.assertEqual(result[level], 'NOT_EVALUATED')
                self.assertEqual((report / 'cleanup').read_text(),
                                 'FAIL\n' if failure == 'cleanup' else 'PASS\n')
                if failure == 'portable':
                    self.assertEqual(children, ['portable', 'deployment'])
                if failure == 'start':
                    self.assertEqual(result['failure']['phase'], 'setup.pg.start')
                    self.assertEqual(result['failure']['type'], 'CalledProcessError')
                if failure == 'preflight':
                    self.assertEqual(result['failure']['phase'], 'preflight.tools')
                    self.assertEqual(created, [])
                    self.assertEqual(children, [])

    def test_independent_failures_are_collected_but_migration_is_fail_closed(self):
        spec = importlib.util.spec_from_file_location('inside', Path(__file__).with_name('inside.py'))
        inside = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(inside)
        output = io.StringIO()
        with redirect_stdout(output), patch.object(inside, 'save'), patch.object(inside.subprocess, 'run', side_effect=[
                subprocess.CompletedProcess([], 1), subprocess.CompletedProcess([], 0),
                subprocess.CompletedProcess([], 1)]):
            self.assertFalse(inside.step('UNIT', ['fixture'], {}))
            self.assertTrue(inside.step('BUILD', ['fixture'], {}))
            with self.assertRaisesRegex(RuntimeError, 'REQUIRED_PREREQUISITE_FAILED'):
                inside.step('MIGRATE', ['fixture'], {})
        self.assertEqual(inside.FAILURES, ['UNIT', 'MIGRATE'])
        self.assertIn('UNIT=FAIL', output.getvalue())
        self.assertNotIn('MIGRATE=PASS', output.getvalue())

    def test_source_identity_detects_edits_additions_deletions_and_modes(self):
        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary)
            file = source / 'source.py'
            file.write_text('original')
            def files(*args):
                import hashlib
                return {'source.py': (hashlib.sha256(file.read_bytes()).hexdigest(),
                                      file.stat().st_mode & 0o777)} if file.exists() else {}
            with patch.object(runner, 'source_files', side_effect=files):
                identity = runner.source_files(source)
                runner.assert_source_unchanged(source, identity)
                file.write_text('changed')
                with self.assertRaisesRegex(ValueError, 'SOURCE_CHANGED_DURING_VALIDATION'):
                    runner.assert_source_unchanged(source, identity)
                file.write_text('original')
                file.chmod(0o700)
                with self.assertRaisesRegex(ValueError, 'SOURCE_CHANGED_DURING_VALIDATION'):
                    runner.assert_source_unchanged(source, identity)
                file.unlink()
                with self.assertRaisesRegex(ValueError, 'SOURCE_CHANGED_DURING_VALIDATION'):
                    runner.assert_source_unchanged(source, identity)
            with patch.object(runner, 'source_files', return_value={'new.py': ('digest', 420)}):
                with self.assertRaisesRegex(ValueError, 'SOURCE_CHANGED_DURING_VALIDATION'):
                    runner.assert_source_unchanged(source, {})

    def test_bundled_font_inputs_match_production_bytes_without_transport_hook(self):
        font = runner.font_inputs
        source = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as temporary:
            tools = Path(temporary)
            font.prepare(tools, source)
            self.assertEqual(json.loads((tools / 'font-inputs.json').read_text()), font.FILES)
            self.assertEqual([p.name for p in tools.iterdir()], ['font-inputs.json'])

    def test_bundled_font_inputs_reject_missing_changed_or_symlinked_assets(self):
        font = runner.font_inputs
        original = Path(__file__).resolve().parents[2]
        for name in font.FILES:
            for failure in ('missing', 'changed', 'symlink'):
                with self.subTest(name=name, failure=failure), tempfile.TemporaryDirectory() as temporary:
                    source = Path(temporary) / 'source'
                    tools = Path(temporary) / 'tools'
                    tools.mkdir()
                    for asset in font.FILES:
                        path = source / asset
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_bytes((original / asset).read_bytes())
                    path = source / name
                    if failure == 'changed':
                        path.write_bytes(path.read_bytes() + b'changed')
                    else:
                        path.unlink()
                        if failure == 'symlink':
                            path.symlink_to(original / name)
                    with self.assertRaisesRegex(ValueError, 'FONT_INPUT_'):
                        font.prepare(tools, source)
                    self.assertFalse((tools / 'font-inputs.json').exists())

    def test_font_inputs_reject_reintroduced_google_download(self):
        font = runner.font_inputs
        original = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary) / 'source'
            tools = Path(temporary) / 'tools'
            tools.mkdir()
            for asset in font.FILES:
                path = source / asset
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes((original / asset).read_bytes())
            (source / 'apps/web/src/app/layout.tsx').write_text(
                "import { Plus_Jakarta_Sans } from 'next/font/google';")
            with self.assertRaisesRegex(ValueError, 'FONT_NETWORK_IMPORT_REJECTED'):
                font.prepare(tools, source)
            self.assertFalse((tools / 'font-inputs.json').exists())

    def test_sandbox_exposes_only_disposable_writes(self):
        args = runner.sandbox(Path('/fixture/work'), Path('/fixture/tools'),
                              Path('/fixture/corepack'), Path('/fixture/node'),
                              Path('/fixture/pnpm/bin/pnpm.cjs'), 123, Path('/fixture/socket'))
        self.assertEqual(args[:5], ['/usr/bin/nsenter', '-t', '123', '-n', '/usr/bin/bwrap'])
        self.assertIn('--clearenv', args)
        self.assertIn('--cap-drop', args)
        self.assertEqual(args[args.index('--cap-add') + 1], 'CAP_SETPCAP')
        self.assertIn('--bounding-set=-all', args)
        self.assertIn('--no-new-privs', args)
        writable = [args[i + 1:i + 3] for i, arg in enumerate(args) if arg == '--bind']
        self.assertEqual(writable, [
            ['/fixture/socket', '/tmp/sosyospark-passport-validation/socket'],
            ['/fixture/work', '/workspace']])
        self.assertFalse(any(path in args for path in ('/run', '/home', '/root', '/opt/sosyospark')))

    def test_working_tree_copy_includes_only_verified_candidate_not_env(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, target = root / 'source', root / 'copy'
            source.mkdir()
            target.mkdir()
            (source / 'node_modules').mkdir()
            (source / 'new.py').write_text('new source')
            (source / '.env.local').write_text('private fixture')
            import hashlib
            files = {'new.py': (hashlib.sha256(b'new source').hexdigest(), 0o644)}
            (source / 'new.py').chmod(0o644)
            with patch.object(runner, 'source_files', return_value=files):
                runner.copy_workspace(source, target)
            self.assertEqual((target / 'new.py').read_text(), 'new source')
            self.assertFalse((target / '.env.local').exists())

    def test_external_dependency_link_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, target = root / 'source', root / 'copy'
            (source / 'node_modules').mkdir(parents=True)
            target.mkdir()
            (source / 'node_modules/escape').symlink_to('/etc')
            with patch.object(runner, 'source_files', return_value={}):
                with self.assertRaisesRegex(ValueError, 'EXTERNAL_DEPENDENCY_LINK'):
                    runner.copy_workspace(source, target)

    def test_deployment_copy_excludes_non_candidate_helpers_and_detects_tampering(self):
        import hashlib
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, target = root / 'source', root / 'copy'
            helper = source / 'infrastructure/deployment/helper.py'
            helper.parent.mkdir(parents=True)
            helper.write_bytes(b'reviewed')
            helper.with_name('ignored.py').write_bytes(b'not in candidate')
            files = {'infrastructure/deployment/helper.py':
                     (hashlib.sha256(b'reviewed').hexdigest(), 0o644)}
            runner.copy_deployment_source(source, target, files)
            self.assertEqual((target / 'infrastructure/deployment/helper.py').read_bytes(), b'reviewed')
            self.assertFalse((target / 'infrastructure/deployment/ignored.py').exists())
            helper.write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'SOURCE_CHANGED_DURING_COPY'):
                runner.copy_deployment_source(source, target, files)

    def test_ci_and_local_use_one_gate_with_no_skips(self):
        root = Path(__file__).resolve().parents[2]
        workflow = (root / '.github/workflows/ci.yml').read_text()
        self.assertIn('run: pnpm release:ready', workflow)
        self.assertNotIn('pnpm db:migrate', workflow)
        self.assertNotIn('services:', workflow)
        inside = (root / 'infrastructure/validation/inside.py').read_text()
        self.assertIn("Path('/etc/nsswitch.conf').write_text('hosts: files\\n')", inside)
        self.assertIn("socket.gethostbyname('localhost') == '127.0.0.1'", inside)
        for gate in ('FORMAT', 'LINT', 'TYPECHECK', 'BUILD', 'AUTH_RUNTIME_BINDING',
                     'AUTH_RUNTIME_EQUIVALENCE',
                     'MIGRATE_NOOP', 'LEDGER_NOOP', 'PRIVATE_BUCKET'):
            self.assertIn("step('" + gate + "'", inside)
        outer = Path(runner.__file__).read_text()
        self.assertIn('test-isolated.sh', outer)
        self.assertNotIn("'--publish'", outer)
        self.assertNotIn("'--volume'", outer)
        wrapper = (root / 'infrastructure/scripts/release-ready.sh').read_text()
        self.assertIn('$(git -C "$root" rev-parse HEAD) == "$GITHUB_SHA"', wrapper)
        self.assertIn('git -C "$root" diff --cached --quiet HEAD --', wrapper)


def load_tests(loader, tests, pattern):
    # Explicitly include all validation regression modules; no silent new files.
    for path in sorted(Path(__file__).parent.glob('test_*.py')):
        if path.name == Path(__file__).name:
            continue
        spec = importlib.util.spec_from_file_location(path.stem, path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        suite = loader.loadTestsFromModule(module)
        if not suite.countTestCases():
            raise ValueError('EMPTY_VALIDATION_MODULE')
        tests.addTests(suite)
    return tests


if __name__ == '__main__':
    result = unittest.main(verbosity=2, exit=False).result
    raise SystemExit(not (result.wasSuccessful() and result.testsRun > 0
                         and not result.skipped and not result.expectedFailures))
