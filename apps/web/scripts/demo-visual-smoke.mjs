/**
 * Login as the development demo member and capture the home page
 * at the two review viewports.
 *
 *   DEMO_EMAIL=demo.member@sosyospark.local \
 *   DEMO_PASSWORD=DemoMember12 \
 *   node ./scripts/demo-visual-smoke.mjs
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const baseUrl = process.env.WEB_BASE_URL ?? process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const email = process.env.DEMO_EMAIL ?? 'demo.member@sosyospark.local';
const password = process.env.DEMO_PASSWORD ?? 'DemoMember12';
const outDir = path.resolve(process.cwd(), '.smoke');

const viewports = [
  { name: 'demo-home-desktop-1440', width: 1440, height: 900 },
  { name: 'demo-home-mobile-390', width: 390, height: 844 },
];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();

try {
  await mkdir(outDir, { recursive: true });
  await page.goto(`${baseUrl}/giris`, { waitUntil: 'networkidle' });
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: /Giriş yap|Sign in|Anmelden/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/giris'), { timeout: 30_000 });
  if (page.url().replace(/\/$/, '') === baseUrl.replace(/\/$/, '')) {
    await page.goto(`${baseUrl}/amasya/merkez`, { waitUntil: 'networkidle' });
  }
  await page.waitForLoadState('networkidle');
  await page
    .waitForFunction(
      () =>
        getComputedStyle(document.documentElement)
          .getPropertyValue('--ss-color-bg-canvas')
          .trim() !== '',
      null,
      { timeout: 15_000 },
    )
    .catch(() => {});
  await page.locator('.feed').waitFor({ timeout: 20_000 });

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.waitForTimeout(500);
    const file = path.join(outDir, `${viewport.name}.png`);
    await page.screenshot({ path: file, fullPage: true });
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth > doc.clientWidth + 1;
    });
    console.log(`${viewport.name}: ${file}${overflow ? ' OVERFLOW' : ''}`);
    if (overflow) {
      throw new Error(`Horizontal overflow at ${viewport.width}x${viewport.height}`);
    }
  }
} finally {
  await browser.close();
}
