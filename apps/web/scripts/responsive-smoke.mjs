/**
 * Playwright smoke for the public (unauthenticated) SosyoSpark pages across the
 * target widths. The authenticated shell is covered by visual-smoke.mjs, which
 * can actually sign in — district feeds redirect to login without a session.
 *
 * Run against a live web server:
 *   BASE_URL=http://127.0.0.1:3000 node scripts/responsive-smoke.mjs
 */
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const publicPaths = [
  '/giris',
  '/kayit',
  '/en/login',
  '/en/register',
  '/de/anmelden',
  '/de/registrieren',
];

const viewports = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

/** The dev server injects CSS after first paint; measuring earlier is meaningless. */
async function waitForStyles(page) {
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
}

async function checkPublicPage(browser, pathToCheck, { width, height }) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${baseUrl}${pathToCheck}`, { waitUntil: 'networkidle' });
  await waitForStyles(page);
  // Radix controls render at zero size until hydration finishes, so wait for the
  // condition itself rather than guessing a delay.
  await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll('button, a, input, textarea, select')].every((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const visible =
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            rect.width > 0 &&
            rect.height > 0;
          return !visible || Math.min(rect.width, rect.height) >= 20;
        }),
      null,
      { timeout: 15_000 },
    )
    .catch(() => {});

  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const focusable = [...document.querySelectorAll('button, a, input, textarea, select')].map(
      (el) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          width: rect.width,
          height: rect.height,
          visible:
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            rect.width > 0 &&
            rect.height > 0,
        };
      },
    );

    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      smallestTouchHeight: Math.min(
        ...focusable
          .filter((item) => item.visible && item.height >= 1)
          .map((item) => Math.min(item.height, item.width)),
      ),
    };
  });

  await page.close();

  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    throw new Error(
      `${pathToCheck} ${width}px: horizontal overflow (scrollWidth=${metrics.scrollWidth})`,
    );
  }

  if (metrics.smallestTouchHeight + 0.5 < 20) {
    throw new Error(`${pathToCheck} ${width}px: visible control collapsed`);
  }

  console.log(`OK ${pathToCheck} ${width}x${height}`);
}

const browser = await chromium.launch({ headless: true });
try {
  for (const pathToCheck of publicPaths) {
    for (const viewport of viewports) {
      await checkPublicPage(browser, pathToCheck, viewport);
    }
  }
  console.log('RESPONSIVE_SMOKE_OK');
} finally {
  await browser.close();
}
