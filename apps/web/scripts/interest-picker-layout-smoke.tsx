/**
 * Isolated real-component/CSS checks; no server, account or production writes.
 * Run from apps/web: pnpm exec tsx --tsconfig scripts/tsconfig.smoke.json scripts/interest-picker-layout-smoke.tsx
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { renderToStaticMarkup } from 'react-dom/server';
import { postEligibilityResponseSchema } from '@sosyospark/contracts';
import { InterestPostPicker } from '../src/features/feed/interest-post-picker';
import { getMessages, type Locale } from '../src/features/locale';

const styles = [
  ...['tokens', 'base', 'components'].map((name) => `../../../packages/ui/src/styles/${name}.css`),
  ...['tokens', 'base', 'layout', 'components', 'social'].map(
    (name) => `../src/design/${name}.css`,
  ),
];
const css = (
  await Promise.all(styles.map((file) => readFile(new URL(file, import.meta.url), 'utf8')))
).join('\n');
const eligibility = postEligibilityResponseSchema.parse({
  interests: [
    'Doğa yürüyüşü',
    'Müzik',
    'Fotoğrafçılık',
    'Teknoloji ve bilim',
    'UzunKesintisizİlgiAlanı'.repeat(4),
  ].map((name, index) => ({
    publicId: `00000000-0000-4000-8000-00000000000${index}`,
    slug: `interest-${index}`,
    name,
  })),
  interestPostsToday: 0,
  interestPostsDailyLimit: 1,
  canPost: true,
  reason: null,
});
const browser = await chromium.launch({ headless: true });
try {
  for (const locale of ['tr', 'en', 'de'] as Locale[]) {
    const markup = renderToStaticMarkup(
      <InterestPostPicker
        eligibility={eligibility}
        locale={locale}
        messages={getMessages(locale)}
        onSelect={() => undefined}
      />,
    );
    for (const width of [320, 360, 390, 430, 768, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: true });
      await page.route('**/*', (route) => route.abort());
      const mobile = width < 768;
      await page.setContent(
        `<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style>${mobile ? '<div class="compose-sheet"><div class="compose-sheet__panel">' : '<main style="width:min(100%,640px);margin:32px auto"><div class="event-feed-composer">'}${markup}</div>${mobile ? '</div>' : '</main>'}`,
      );
      const metrics = await page.evaluate(() => {
        const list = document.querySelector<HTMLUListElement>('.interest-picker__list')!;
        const controls = Array.from(
          document.querySelectorAll('.interest-picker button, .interest-picker a'),
        ).map((el) => el.getBoundingClientRect());
        list.scrollLeft = 120;
        return {
          pageWidth: document.documentElement.scrollWidth,
          scroll: list.scrollLeft,
          overflow: list.scrollWidth > list.clientWidth,
          targets: controls.every((box) => box.height >= 44 && box.width >= 44),
          quota: document.querySelectorAll('[role="status"]').length,
          height: document.querySelector('.interest-picker')!.getBoundingClientRect().height,
        };
      });
      assert.ok(metrics.pageWidth <= width, `${locale} ${width}: page overflow`);
      assert.ok(metrics.overflow && metrics.scroll > 0, `${locale} ${width}: list must scroll`);
      assert.ok(metrics.targets, `${locale} ${width}: touch targets must be at least 44px`);
      assert.equal(metrics.quota, 1);
      // Longer translations may wrap; do not clip text to enforce a fixed height.
      assert.ok(metrics.height <= 200, `${locale} ${width}: picker too tall (${metrics.height}px)`);
      if (
        locale === 'tr' &&
        (width === 390 || width === 1280) &&
        process.env.INTEREST_PICKER_PREVIEW_DIR
      ) {
        await page.locator('.interest-picker__list').evaluate((el) => {
          el.scrollLeft = 0;
        });
        await page.locator('.interest-picker').screenshot({
          path: `${process.env.INTEREST_PICKER_PREVIEW_DIR}/interest-picker-${width}.png`,
        });
      }
      if (mobile) {
        const list = page.locator('.interest-picker__list');
        await list.evaluate((element) => {
          element.scrollLeft = 0;
        });
        const box = (await list.boundingBox())!;
        const touch = await page.context().newCDPSession(page);
        const x = box.x + box.width * 0.85;
        const y = box.y + box.height * 0.5;
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x, y }],
        });
        for (let step = 1; step <= 8; step++) {
          await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: x - box.width * 0.07 * step, y }],
          });
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForFunction(
          () => document.querySelector('.interest-picker__list')!.scrollLeft > 0,
        );
        await touch.detach();
      }
      console.log(`PASS interest picker ${locale} ${width}px (${metrics.height}px high)`);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
