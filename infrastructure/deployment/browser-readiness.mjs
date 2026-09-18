import { access } from 'node:fs/promises';
import { chromium } from 'playwright';

const fail = () => {
  process.stdout.write('{"readiness":"FAIL"}\n');
  process.exitCode = 1;
};

try {
  const browserPath = chromium.executablePath();
  if (!browserPath) throw new Error('browser path unavailable');
  await access(browserPath);
  const browser = await chromium.launch({
    channel: 'chromium',
    headless: true,
    chromiumSandbox: true,
  });
  await browser.close();
  process.stdout.write('{"readiness":"PASS"}\n');
} catch {
  fail();
}
