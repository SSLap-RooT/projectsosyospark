import { access } from 'node:fs/promises';
import { constants } from 'node:fs';

// Executed as an ESM stdin program with cwd set to the isolated runner. Bare
// imports therefore resolve its node_modules, not the controller/release tree.
// Keep launch options identical to the installed public-edge-smoke.mjs runner:
// full pinned Chromium, never the default headless shell or a system browser.
async function readiness() {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    return 'playwright_import_failed';
  }
  try {
    const browserPath = chromium.executablePath();
    if (!browserPath) return 'browser_executable_unavailable';
    await access(browserPath, constants.X_OK);
  } catch {
    return 'browser_executable_unavailable';
  }
  let browser;
  try {
    browser = await chromium.launch({
      channel: 'chromium',
      headless: true,
      chromiumSandbox: true,
      timeout: 15000,
    });
  } catch (error) {
    return error?.name === 'TimeoutError' ? 'browser_launch_timeout' : 'browser_launch_failed';
  }
  try {
    await browser.close();
  } catch {
    return 'browser_close_failed';
  }
  return 'browser_ready';
}

const reason = await readiness();
const ready = reason === 'browser_ready';
process.stdout.write(JSON.stringify({ readiness: ready ? 'PASS' : 'FAIL', reason }) + '\n');
process.exitCode = ready ? 0 : 1;
