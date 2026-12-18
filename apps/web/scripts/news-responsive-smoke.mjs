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
  resolve: {
    alias: { 'next/navigation': join(webRoot, 'scripts/fixtures/next-navigation-preview.ts') },
  },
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
  const photoId = '00000000-0000-4000-8000-000000000002';
  const natureId = '00000000-0000-4000-8000-000000000003';
  const categoryId = '00000000-0000-4000-8000-000000000004';
  const interests = [
    {
      publicId: photoId,
      slug: 'fotografcilik',
      name: 'Fotoğrafçılık',
      categoryPublicId: categoryId,
      categoryName: 'Sanat ve Yaşam',
      mandatory: true,
      selected: true,
    },
    {
      publicId: natureId,
      slug: 'doga',
      name: 'Doğa gezileri',
      categoryPublicId: categoryId,
      categoryName: 'Sanat ve Yaşam',
      mandatory: false,
      selected: false,
    },
  ];
  const localized = (value) => ({ tr: value, en: value, de: value });
  const badges = [
    {
      slug: 'first-event',
      category: 'event',
      name: localized('İlk etkinlik'),
      description: localized('Etkinliğe katıl.'),
      earnedAt: '2026-10-18T12:00:00.000Z',
      iconUrl: null,
      requirementType: 'event_attendance_count',
      requirementThreshold: 1,
    },
    {
      slug: 'local_reporter',
      category: 'community',
      name: localized('SosyoSpark Muhabiri'),
      description: localized('Kendi ilinde 10 farklı haberini onaylat.'),
      earnedAt: null,
      iconUrl: null,
      requirementType: 'local_news_approved_count',
      requirementThreshold: 10,
    },
  ];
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
        data = {
          items: [
            url.pathname.endsWith('/review')
              ? { ...item, reviewable: true, approvalOnly: true }
              : item,
          ],
          nextCursor: null,
        };
      else if (url.pathname.endsWith('/news/reporters')) data = { reporters: [], nextOffset: null };
      else if (url.pathname.endsWith('/history')) data = { events: [] };
      else if (url.pathname.endsWith('/posts/eligibility'))
        data = {
          canPost: true,
          reason: null,
          events: [
            {
              publicId: id,
              slug: 'test-etkinlik',
              title: 'Katıldığım etkinlik',
              endsAt: '2026-10-18T12:00:00.000Z',
              postingClosesAt: '2026-10-21T12:00:00.000Z',
              usedPosts: 0,
              remainingPosts: 3,
              usedFeedPosts: 0,
              remainingFeedPosts: 2,
              maxPosts: 3,
              maxFeedPosts: 2,
            },
          ],
          interests: interests.map(({ publicId, slug, name }) => ({ publicId, slug, name })),
          interestPostsToday: 0,
          interestPostsDailyLimit: 3,
        };
      else if (url.pathname.endsWith('/survey/interests')) {
        const selected =
          route.request().method() === 'PUT'
            ? route.request().postDataJSON().interestPublicIds
            : [];
        data = {
          interests: interests.map((interest) => ({
            ...interest,
            selected: interest.mandatory || selected.includes(interest.publicId),
          })),
        };
      } else if (url.pathname.endsWith('/badges')) data = { badges };
      else if (url.pathname.endsWith('/cover')) {
        await route.fulfill({ status: 404 });
        return;
      } else throw new Error(`Unexpected isolated request: ${url.pathname}`);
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
    assert(
      await dialog
        .getByRole('button', { name: 'Herkese açık haber olarak onaya gönder', exact: true })
        .isDisabled(),
    );
    await dialog.getByRole('checkbox', { name: /Herkese açık arşivde yayımla/i }).uncheck();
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
    // Mobile keeps its existing bottom-share entry; desktop uses the feed card.
    if (width < 768) await page.getByRole('button', { name: 'Paylaş', exact: true }).click();
    else await page.locator('.event-feed-composer__open').click();
    await page.getByRole('button', { name: /Serbest paylaşım/ }).click();
    const free = page.getByRole('dialog');
    assert(await free.getByRole('button', { name: 'Geri', exact: true }).isVisible());
    assert.equal(await free.getByRole('button', { name: 'Etkinliği değiştir' }).count(), 0);
    const proceed = free.getByRole('button', { name: 'Devam et', exact: true });
    assert(await proceed.isDisabled());
    await free.getByRole('radio', { name: 'Fotoğrafçılık' }).check();
    await free.getByRole('radio', { name: 'Doğa gezileri' }).check();
    assert.equal(await free.getByRole('radio', { checked: true }).count(), 1);
    await page.screenshot({ path: join(artifacts, `free-picker-${width}.png`) });
    await proceed.click();
    await free.getByRole('textbox').waitFor();
    assert(await free.getByRole('button', { name: 'İlgi alanını değiştir' }).isVisible());
    assert(await free.getByRole('heading', { name: 'Doğa gezileri', exact: true }).isVisible());
    await page.keyboard.press('Escape');
    await free.waitFor({ state: 'detached' });
    if (width < 768) await page.getByRole('button', { name: 'Paylaş', exact: true }).click();
    else await page.locator('.event-feed-composer__open').click();
    await page.getByRole('button', { name: /Etkinlik paylaşımı/ }).click();
    const eventDialog = page.getByRole('dialog');
    await eventDialog.getByRole('button', { name: /Katıldığım etkinlik/ }).click();
    await eventDialog.getByRole('textbox').waitFor();
    assert(await eventDialog.getByRole('heading', { name: 'Katıldığım etkinlik' }).isVisible());
    await page.screenshot({ path: join(artifacts, `event-composer-${width}.png`) });
    await page.keyboard.press('Escape');
    await eventDialog.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'İlgileri göster' }).click();
    assert.equal(await page.getByRole('checkbox').count(), 0);
    await page.getByRole('button', { name: /Sanat ve Yaşam/ }).click();
    const required = page.getByRole('checkbox', { name: /Fotoğrafçılık/ });
    assert(await required.isChecked());
    assert(await required.isDisabled());
    await page.getByRole('checkbox', { name: 'Doğa gezileri' }).check();
    await page.getByRole('button', { name: 'Kaydet', exact: true }).click();
    await page.getByText('Profil güncellendi.').waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: join(artifacts, `interests-${width}.png`) });
    await page.getByRole('button', { name: 'Rozetleri göster' }).click();
    await page.getByRole('heading', { name: 'SosyoSpark Muhabiri' }).waitFor();
    await page.screenshot({ path: join(artifacts, `badges-${width}.png`) });
    await page.getByRole('button', { name: 'Kazandıklarım 1' }).click();
    assert.equal(await page.getByRole('heading', { name: 'SosyoSpark Muhabiri' }).count(), 0);
    assert(await page.getByRole('heading', { name: 'İlk etkinlik' }).isVisible());
    await page.getByLabel('Taslak dosyası').setInputFiles({
      name: 'test.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgEpHjEpFjgFAABk4A8YCCZIUAAAAASUVORK5CYII=',
        'base64',
      ),
    });
    const storyDialog = page.getByRole('dialog');
    await storyDialog.getByRole('textbox').fill('x'.repeat(60));
    assert.equal((await storyDialog.getByRole('textbox').inputValue()).length, 50);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: join(artifacts, `story-draft-${width}.png`) });
    await page.keyboard.press('Escape');
    await storyDialog.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Yönetimi göster' }).click();
    await page.getByText(item.title).waitFor();
    await page.getByText(/Bu haberi siz gönderdiniz/).waitFor();
    await page.getByRole('button', { name: 'Kendi haberimi onayla' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Kararı kaydet' }).count(), 0);
    assert.equal(
      await page
        .getByText('Editör ve otomatik haberler')
        .evaluate((el) => el.closest('details').open),
      false,
    );
    assert.equal(await page.getByLabel('Haber durumu').inputValue(), 'pending');
    assert(await page.getByRole('heading', { name: 'Muhabir yetkileri' }).isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    await page.screenshot({ path: join(artifacts, `admin-${width}.png`), fullPage: true });
    await page.close();
    console.log(
      `PASS: ${width}px news/event/free flows, interests, badges, story caption, admin, no overflow, Escape/body-lock`,
    );
  }
  console.log(`Artifacts: ${artifacts}`);
} finally {
  await browser?.close();
  await server.close();
}
