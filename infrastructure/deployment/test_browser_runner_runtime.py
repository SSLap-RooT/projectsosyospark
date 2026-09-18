"""Opt-in installed-runner regression. Run ONLY with unshare --net; no live smoke.

This module is deliberately not in the portable CI suite: the installed runner,
root/runuser and its pinned browser are mandatory (missing prerequisites FAIL).
Only reviewed source and package metadata are read, never smoke credentials.
"""
import ast
import io
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import detached
import smoke


class InstalledRunnerTests(unittest.TestCase):
    def test_real_runner_runtime_and_readiness_without_installed_entrypoint(self):
        self.assertEqual(os.geteuid(), 0, 'Run as root in an empty network namespace')
        self.assertEqual([name for _, name in socket.if_nameindex()], ['lo'], 'Use unshare --net')
        self.assertFalse(Path('/proc/net/route').read_text().splitlines()[1:])
        base = smoke.SMOKE_RUNNER
        self.assertFalse((base / 'browser-readiness.mjs').exists(),
                         'Regression requires the actual entrypoint-free runner layout')

        # Inspect ONLY the installed wrapper's command expression, not main():
        # no credential reader, public request or live approval is executed.
        tree = ast.parse((base / 'run-public.py').read_text())
        commands = [node.value for node in ast.walk(tree) if isinstance(node, ast.Assign)
                    and any(isinstance(t, ast.Name) and t.id == 'command' for t in node.targets)]
        self.assertEqual(len(commands), 1)
        command = eval(compile(ast.Expression(commands[0]), '<runner-command>', 'eval'),
                       {'__builtins__': {}, 'str': str, 'BASE': base})
        launches = [node for node in ast.walk(tree) if isinstance(node, ast.Call)
                    and isinstance(node.func, ast.Attribute) and node.func.attr == 'Popen']
        self.assertEqual(len(launches), 1)
        cwd = next(k.value for k in launches[0].keywords if k.arg == 'cwd')
        self.assertIsInstance(cwd, ast.Name)
        self.assertEqual(cwd.id, 'BASE')
        self.assertEqual(command[-1], str(base / 'public-edge-smoke.mjs'))

        # Compare exact launch settings with the installed manually working JS,
        # not just with a repository copy that may have drifted independently.
        def options(source):
            matches = re.findall(r'\b(?:browserType|chromium)\.launch\(\{([^{}]+)\}\)', source)
            self.assertEqual(len(matches), 1)
            return dict(part.strip().split(':', 1) for part in matches[0].split(',') if part.strip())
        installed_options = options((base / 'public-edge-smoke.mjs').read_text())
        probe_options = options(smoke.SMOKE_RUNNER_READINESS.read_text())
        self.assertEqual({k: v.strip() for k, v in installed_options.items()},
                         {k: v.strip() for k, v in probe_options.items()})

        # Run the production readiness function, keeping the real Popen/runuser/
        # Node/Playwright/browser. Only record its invocation for comparison.
        real_popen = subprocess.Popen
        invocations = []
        def launch(args, **kwargs):
            invocations.append((args, kwargs))
            return real_popen(args, **kwargs)
        poisoned = {'HOME': '/root', 'PATH': '/missing', 'NODE_PATH': '/release/node_modules',
                    'NODE_OPTIONS': '--require=/missing', 'PLAYWRIGHT_BROWSERS_PATH': '/root/cache',
                    'TMPDIR': '/missing', 'HTTP_PROXY': 'http://127.0.0.1:1'}
        original_cwd = os.getcwd()
        try:
            os.chdir('/root')  # Not traversable by sosyospark-smoke.
            log = io.StringIO()
            with patch.dict(os.environ, poisoned), patch.object(smoke.subprocess, 'Popen', launch):
                smoke.browser_readiness_check(detached.Events(log))
        finally:
            os.chdir(original_cwd)
        self.assertEqual(len(invocations), 1)
        args, kwargs = invocations[0]
        self.assertEqual(args[:-2], command[:-1])
        self.assertEqual(args[-2:], ['--input-type=module', '-'])
        self.assertEqual(kwargs['cwd'], base)
        self.assertEqual(json.loads(log.getvalue())['readiness_reason'], 'browser_ready')

        # Confirm which pinned full Chromium executable was actually launched.
        # No page/context is ever created. This uses exactly the same child env.
        proof = b"""
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
const require = createRequire(import.meta.url);
const root = dirname(require.resolve('playwright-core/package.json'));
const pinned = JSON.parse(readFileSync(join(root, 'browsers.json'))).browsers
  .find(browser => browser.name === 'chromium');
assert.equal(process.getuid(), Number(process.argv[2]));
assert.ok(root.startsWith(process.cwd() + '/node_modules/'));
assert.ok(chromium.executablePath().startsWith(process.env.PLAYWRIGHT_BROWSERS_PATH + '/'));
assert.ok(chromium.executablePath().includes('/chromium-' + pinned.revision + '/'));
const server = await chromium.launchServer({
  channel: 'chromium', headless: true, chromiumSandbox: true, timeout: 15000,
});
try {
  assert.equal(readFileSync('/proc/' + server.process().pid + '/cmdline', 'utf8')
    .split('\\0')[0], chromium.executablePath());
  console.log(JSON.stringify({ pinned_chromium: pinned.revision, readiness: 'PASS' }));
} finally { await server.close(); }
"""
        import pwd
        uid = pwd.getpwnam('sosyospark-smoke').pw_uid
        result = subprocess.run([*args, str(uid)], cwd=base, env=kwargs['env'],
                                input=proof, capture_output=True, timeout=30)
        self.assertEqual(result.returncode, 0, 'Pinned executable proof failed (raw logs withheld)')
        self.assertEqual(json.loads(result.stdout)['readiness'], 'PASS')


if __name__ == '__main__':
    unittest.main()