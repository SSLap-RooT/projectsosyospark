// Uses actual feature components/styles and mocked HTTP, never production services.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const webRoot = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const viteRequire = createRequire(require.resolve('vitest/package.json'));
const { createServer } = await import(pathToFileURL(viteRequire.resolve('vite')).href);
const artifacts = await mkdtemp(join(tmpdir(), 'ss-news-browser-'));
const server = await createServer({
  configFile: false,
  root: webRoot,
  cacheDir: join(artifacts, 'vite-cache'),
  esbuild: { jsx: 'automatic' },
  // Next normally replaces these at build time; the isolated fixture has no environment secrets.
  define: { 'process.env': JSON.stringify({ NODE_ENV: 'development' }) },
  optimizeDeps: {
    noDiscovery: true,
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'next/link',
      '@sosyospark/contracts',
    ],
  },
  server: { host: '127.0.0.1', port: 0, fs: { allow: [resolve(webRoot, '../..')] } },
  plugins: [
    {
      name: 'isolated-news-preview',
      configureServer(instance) {
        instance.middlewares.use((req, res, next) => {
          if (req.url !== '/') return next();
          res.setHeader('Content-Type', 'text/html');
          res.end(
            '<!doctype html><html lang="tr"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/scripts/fixtures/news-preview.tsx"></script></body></html>',
          );
        });
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.NEWS_SMOKE_CHROMIUM_PATH,
  });
  const id = '00000000-0000-4000-8000-000000000001';
  const item = {
    publicId: id,
    postPublicId: null,
    authorUserId: id,
    username: 'yerelmuhabir',
    provinceId: id,
    provinceName: 'Amasya',
    districtName: 'Merkez',
    status: 'pending',
    revision: 1,
    title: 'Mahallede yeni bir gelişme',
    body: 'Kendi çekimlerimle hazırladığım yerel haber.',
    reason: null,
    createdAt: '2026-10-17T12:00:00.000Z',
    publishedRevision: null,
    media: [],
  };
  for (const width of [320, 390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(`Isolated browser error: ${e.stack}`);
    });
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      let data;
      if (url.pathname.endsWith('/news/eligibility'))
        data = {
          provinceId: id,
          provinceName: 'Amasya',
          submissionsToday: 0,
          dailyLimit: 2,
          approvedCount: 3,
          reporterThreshold: 10,
          reporterStatus: 'none',
        };
      else if (/\/news\/(mine|review)$/.test(url.pathname))
        data = { items: [item], nextCursor: null };
      else if (url.pathname.endsWith('/news/reporters')) data = { reporters: [], nextOffset: null };
      else if (url.pathname.endsWith('/history')) data = { events: [] };
      else if (url.pathname.endsWith('/posts/eligibility'))
        data = {
          canPost: true,
          reason: null,
          events: [],
          interests: [],
          interestPostsToday: 0,
          interestPostsDailyLimit: 3,
        };
      else throw new Error(`Unexpected isolated request: ${url.pathname}`);
      await route.fulfill({ json: data });
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.getByRole('button', { name: 'Paylaş', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Serbest paylaşım/ }).waitFor();
    await dialog.getByRole('button', { name: /Etkinlik paylaşımı/ }).waitFor();
    await page.screenshot({ path: join(artifacts, `picker-${width}.png`) });
    await dialog.getByRole('button', { name: /Haber paylaşımı/ }).click();
    await dialog.getByLabel('Haber başlığı').waitFor();
    await dialog.getByRole('button', { name: 'Geri', exact: true }).waitFor();
    assert(
      await dialog
        .getByRole('button', { name: 'Geri', exact: true })
        .evaluate((button) => button.getBoundingClientRect().height >= 44),
    );
    assert(await dialog.getByRole('button', { name: 'Onaya gönder', exact: true }).isDisabled());
    const layout = await dialog.evaluate((node) => {
      const panel = node.querySelector('.compose-sheet__panel');
      const rect = panel.getBoundingClientRect();
      const input = node.querySelector('input');
      return {
        left: rect.left,
        right: rect.right,
        width: innerWidth,
        overflow: panel.scrollWidth - panel.clientWidth,
        inputHeight: input.getBoundingClientRect().height,
        inputFontSize: Number.parseFloat(getComputedStyle(input).fontSize),
        bodyLocked: document.body.style.overflow === 'hidden',
      };
    });
    assert(layout.left >= -1 && layout.right <= layout.width + 1, JSON.stringify(layout));
    assert(
      layout.overflow <= 1 && layout.inputHeight >= 44 && layout.bodyLocked,
      JSON.stringify(layout),
    );
    if (width < 768) assert(layout.inputFontSize >= 16, JSON.stringify(layout));
    await page.screenshot({ path: join(artifacts, `news-${width}.png`) });
    if (width === 390 || width === 1440) {
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      // Let theme transitions settle before checking or capturing the final colors.
      await page.waitForFunction(() => {
        const panel = document.querySelector('.compose-sheet__panel');
        const button = panel?.querySelector('.ss-button--ghost');
        return button && getComputedStyle(button).color === getComputedStyle(panel).color;
      });
      const colors = await dialog.getByLabel('Haber başlığı').evaluate((input) => ({
        text: getComputedStyle(input).color,
        surface: getComputedStyle(input).backgroundColor,
      }));
      assert.notEqual(colors.text, colors.surface);
      await page.screenshot({ path: join(artifacts, `news-dark-${width}.png`) });
      await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.body.style.overflow), '');
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.evaluate(() => {
        window.location.hash = '#news-composer';
      });
      await page.getByRole('dialog').getByLabel('Haber başlığı').waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => window.location.hash), '');
    }
    await page.getByRole('button', { name: 'Yönetimi göster' }).click();
    await page.getByText(item.title).waitFor();
    assert.equal(await page.getByLabel('Haber durumu').inputValue(), 'pending');
    assert(await page.getByRole('heading', { name: 'Muhabir yetkileri' }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    await page.screenshot({ path: join(artifacts, `admin-${width}.png`), fullPage: true });
    await page.close();
    console.log(
      `PASS: ${width}px picker, news form, admin, no horizontal overflow, Escape/body-lock`,
    );
  }
  console.log(`Artifacts: ${artifacts}`);
} finally {
  await browser?.close();
  await server.close();
}
