/**
 * Isolated CSS regression fixtures, not authenticated end-to-end acceptance.
 * No server, account or production access is needed. Uses installed Playwright.
 * Run: pnpm --filter @sosyospark/web exec node scripts/mobile-media-layout-smoke.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const files = [
  ...['tokens', 'base', 'components'].map((name) => `../../../packages/ui/src/styles/${name}.css`),
  ...['tokens', 'base', 'layout', 'components', 'social', 'showcase'].map(
    (name) => `../src/design/${name}.css`,
  ),
];
const css = (
  await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url), 'utf8')))
).join('\n');
const longText = 'UzunKesintisizBaşlık'.repeat(6);
const showcase = `<div style="padding:16px"><div class="ss-page">
  <div><a class="ss-button ss-button--sm showcase-detail__back">${longText}</a></div>
  <div class="showcase-detail">
    <div style="display:flex;flex-direction:column">
      <div class="showcase-gallery"><div class="showcase-gallery__main"></div>
        <div class="showcase-gallery__thumbs">${Array.from({ length: 5 }, () => '<button class="showcase-gallery__thumb-btn">Foto</button>').join('')}</div>
      </div><p>${longText.repeat(3)}</p>
    </div>
    <div><div class="showcase-info-panel">
      <div class="showcase-info__summary"><div class="showcase-info__price">999.999,99 ₺</div><span class="showcase-card__status-badge">Satışta</span></div>
      <h1 class="showcase-info__title">${longText}</h1>
      <a class="showcase-seller-card"><span class="showcase-seller-card__avatar">AB</span><span class="showcase-seller-card__info">${longText}</span></a>
    </div></div>
  </div>
</div></div>`;
const story = `<main class="storyview"><div class="storyview__frame">
  <div class="storyview__stage"></div>
  <header class="storyview__bar"><a class="storyview__author"><span class="storyview__ident"><strong>${longText}</strong><span>az önce</span></span></a>
    <button class="storyview__action">Sil</button><a class="storyview__close">X</a>
  </header>
</div></main>`;
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [320, 360, 390, 430, 640, 767, 768, 844, 1024]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.route('**/*', (route) => route.abort());
    await page.setContent(`<style>${css}</style>${showcase}`);
    const metrics = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      edges: ['.showcase-gallery', '.showcase-info-panel'].map(
        (selector) => document.querySelector(selector).getBoundingClientRect().right,
      ),
      badge: getComputedStyle(document.querySelector('.showcase-card__status-badge')).position,
    }));
    assert.ok(metrics.scroll <= width, `showcase ${width}px: page overflow`);
    assert.ok(
      metrics.edges.every((edge) => edge <= width),
      `showcase ${width}px: panel overflow`,
    );
    assert.equal(metrics.badge, 'static');
    await page.close();
    console.log(`PASS showcase ${width}px`);
  }
  for (const viewport of [
    { width: 320, height: 640 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
  ]) {
    const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true });
    await page.route('**/*', (route) => route.abort());
    await page.setContent(
      `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${css}</style>${story}`,
    );
    // Exercise safe-area layout even on a desktop headless browser.
    await page.addStyleTag({
      content:
        ':root {--ss-safe-top:20px;--ss-safe-bottom:24px;--ss-safe-left:8px;--ss-safe-right:8px}',
    });
    const metrics = await page.evaluate(() => {
      const frame = document.querySelector('.storyview').getBoundingClientRect();
      const controls = ['.storyview__close', '.storyview__action'].map((selector) => {
        const box = document.querySelector(selector).getBoundingClientRect();
        return { width: box.width, height: box.height, right: box.right, bottom: box.bottom };
      });
      return { frame: [frame.x, frame.y, frame.width, frame.height], controls };
    });
    assert.deepEqual(metrics.frame, [0, 0, viewport.width, viewport.height]);
    for (const control of metrics.controls) {
      assert.ok(control.width >= 44 && control.height >= 44, 'story touch target collapsed');
      assert.ok(control.right <= viewport.width && control.bottom <= viewport.height);
    }
    await page.close();
    console.log(`PASS story ${viewport.width}x${viewport.height}`);
  }
} finally {
  await browser.close();
}
