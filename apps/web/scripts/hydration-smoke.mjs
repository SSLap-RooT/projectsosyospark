/**
 * Playwright smoke for hydration on the public pages.
 *
 * A mismatched attribute does not fail a build, and the page still looks right
 * in a screenshot, so nothing else in this repo would catch it. The CSP nonce
 * broke exactly this way: the server emitted the value, the browser hid it once
 * the script ran, and React reported a mismatch in the console on every page.
 *
 * Run against a live web server:
 *   BASE_URL=http://127.0.0.1:3000 node scripts/hydration-smoke.mjs
 */
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:3000';

/**
 * One page per rendering shape: home, a list, three details, a city hub, a
 * district hub, and the login form. They all share the root layout, but a page
 * can add its own inline scripts (JSON-LD) on top of it.
 */
const publicPaths = [
  '/',
  '/giris',
  '/kesfet',
  '/etkinlikler',
  '/sehir/mersin',
  '/sehir/mersin/akdeniz',
  '/en/city/mersin/akdeniz',
  '/de/stadt/mersin/akdeniz',
];

const HYDRATION_SIGNAL = /hydrated but some attributes|did not match|hydration-mismatch/i;

async function checkPage(browser, path) {
  const page = await browser.newPage();
  const problems = [];

  page.on('console', (message) => {
    const text = message.text();
    if (HYDRATION_SIGNAL.test(text)) {
      problems.push(text.split('\n').slice(0, 6).join(' ').slice(0, 400));
    }
  });
  page.on('pageerror', (error) => {
    problems.push(`pageerror: ${error.message.slice(0, 300)}`);
  });

  try {
    await page.goto(`${baseUrl}${path}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    // Hydration happens after the first paint, so an immediate assertion proves
    // nothing. Three seconds is enough once the route is compiled.
    await page.waitForTimeout(3_000);
  } finally {
    await page.close();
  }

  if (problems.length > 0) {
    throw new Error(`${path}: ${problems.join(' | ')}`);
  }
  console.log(`OK ${path}`);
}

const browser = await chromium.launch({ headless: true });
try {
  for (const path of publicPaths) {
    await checkPage(browser, path);
  }
  console.log('HYDRATION_SMOKE_OK');
} finally {
  await browser.close();
}
