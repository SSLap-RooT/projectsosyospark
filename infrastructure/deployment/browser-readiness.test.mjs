import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const source = readFileSync(new URL('./browser-readiness.mjs', import.meta.url));

function probe(mode = 'ready') {
  const base = mkdtempSync(join(tmpdir(), 'browser-readiness-'));
  try {
    const runner = join(base, 'runner');
    const dependency = join(runner, 'node_modules/playwright');
    mkdirSync(dependency, { recursive: true });
    writeFileSync(
      join(dependency, 'package.json'),
      JSON.stringify({ type: 'module', main: 'index.js' }),
    );
    // No browser-readiness.mjs is installed here: this is the production layout
    // that the previous mocked-only tests failed to exercise. No real browser,
    // credential, HTTP, permission change or release dependency is used.
    writeFileSync(
      join(dependency, 'index.js'),
      `import assert from 'node:assert/strict';
       import { writeFileSync } from 'node:fs';
       const runner = ${JSON.stringify(runner)};
       const mode = ${JSON.stringify(mode)};
       if (mode === 'import') throw new Error('fixture-private');
       assert.equal(process.cwd(), runner);
       assert.equal(process.env.HOME, runner + '/home');
       assert.equal(process.env.PLAYWRIGHT_BROWSERS_PATH, runner + '/browsers');
       assert.equal(process.env.PATH, '/usr/local/bin:/usr/bin:/bin');
       assert.equal(process.env.LANG, 'C.UTF-8');
       for (const key of ['NODE_PATH', 'NODE_OPTIONS', 'ADMIN_SMOKE_SESSION_TOKEN']) {
         assert.equal(process.env[key], undefined);
       }
       writeFileSync(runner + '/imported', 'yes');
       export const chromium = {
         executablePath() {
           if (mode === 'path') return runner + '/missing-browser';
           if (mode === 'permission') return runner + '/node_modules/playwright/package.json';
           if (mode === 'empty-path') return '';
           return process.execPath;
         },
         async launch(options) {
           assert.deepEqual(options, {
             channel: 'chromium', headless: true, chromiumSandbox: true, timeout: 15000,
           });
           if (mode === 'launch') throw new Error('fixture-private');
           if (mode === 'timeout') {
             const error = new Error('fixture-private');
             error.name = 'TimeoutError';
             throw error;
           }
           writeFileSync(runner + '/launched', 'yes');
           return { async close() {
             if (mode === 'close') throw new Error('fixture-private');
             writeFileSync(runner + '/closed', 'yes');
           } };
         },
       };`,
    );
    assert.equal(existsSync(join(runner, 'browser-readiness.mjs')), false);
    const child = spawnSync(process.execPath, ['--input-type=module', '-'], {
      input: source,
      cwd: runner,
      env: {
        PATH: '/usr/local/bin:/usr/bin:/bin',
        LANG: 'C.UTF-8',
        HOME: join(runner, 'home'),
        PLAYWRIGHT_BROWSERS_PATH: join(runner, 'browsers'),
      },
      encoding: 'utf8',
      timeout: 5000,
    });
    assert.equal(child.error, undefined);
    assert.equal(child.signal, null);
    assert.equal(child.stderr, '');
    assert.ok(!child.stdout.includes('fixture-private'));
    return {
      status: child.status,
      report: JSON.parse(child.stdout),
      imported: existsSync(join(runner, 'imported')),
      launched: existsSync(join(runner, 'launched')),
      closed: existsSync(join(runner, 'closed')),
    };
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

test('stdin resolves runner-local Playwright without installed readiness or release access', () => {
  assert.deepEqual(probe(), {
    status: 0,
    report: { readiness: 'PASS', reason: 'browser_ready' },
    imported: true,
    launched: true,
    closed: true,
  });
});

for (const [mode, reason] of [
  ['import', 'playwright_import_failed'],
  ['path', 'browser_executable_unavailable'],
  ['permission', 'browser_executable_unavailable'],
  ['empty-path', 'browser_executable_unavailable'],
  ['launch', 'browser_launch_failed'],
  ['timeout', 'browser_launch_timeout'],
  ['close', 'browser_close_failed'],
]) {
  test(`${mode} failure is closed and secret-safe`, () => {
    const result = probe(mode);
    assert.equal(result.status, 1);
    assert.deepEqual(result.report, { readiness: 'FAIL', reason });
    assert.equal(result.closed, false);
    assert.equal(result.launched, mode === 'close');
  });
}
