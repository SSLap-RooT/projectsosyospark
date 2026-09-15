import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

// Yalnız loopback fixture API ve yerel build; gerçek API/DB kullanılmaz.
const shareId = '11111111-1111-4111-8111-111111111111';
const data = {
  profile: { displayName: 'Ada Test', avatarUrl: null, memberSince: '2026-01-01T00:00:00.000Z' },
  badges: Array.from({ length: 12 }, (_, index) => ({
    slug: `b${index}`,
    title: `Rozet ${index}`,
    earnedAt: '2026-09-01T00:00:00.000Z',
    iconUrl: null,
  })),
  attendance: Array.from({ length: 43 }, (_, index) => ({
    title: `Katılım ${index}`,
    startsAt: '2026-09-01T00:00:00.000Z',
    verifiedAt: '2026-09-01T00:00:00.000Z',
    venueName: null,
    province: null,
    district: null,
  })),
};
const api = createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.url !== `/api/v1/passport/share/${shareId}`) {
    res.writeHead(404).end('{}');
    return;
  }
  res.end(JSON.stringify(data));
});
await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
const port = 3108;
const server = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)],
  {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, API_INTERNAL_URL: `http://127.0.0.1:${api.address().port}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);
server.stdout.on('data', (chunk) => process.stdout.write(chunk));
server.stderr.on('data', (chunk) => process.stderr.write(chunk));
let browser;
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      await fetch(`http://127.0.0.1:${port}/passport/share/invalid`);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  browser = await chromium.launch();
  for (const width of [320, 390, 768, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 1000 },
      reducedMotion: width === 1440 ? 'no-preference' : 'reduce',
    });
    await page.route('**/api/**', (route) =>
      route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
    );
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}/passport/share/${shareId}`, {
      waitUntil: 'networkidle',
    });
    await page.getByRole('button', { name: 'SosyoSpark pasaportunu aç' }).click();
    await page.waitForSelector('[data-state="open"]');
    const book = page.locator('[data-single]');
    const contentWidth = await book.evaluate((el) => el.getBoundingClientRect().width);
    assert.equal(await book.getAttribute('data-single'), contentWidth < 660 ? 'true' : 'false');
    if (width === 1440) assert.equal(await book.getAttribute('data-single'), 'false');
    if (width === 390) {
      const surface = page.locator('[data-state="open"]');
      await surface.dispatchEvent('pointerdown', {
        pointerType: 'touch',
        clientX: 260,
        clientY: 300,
      });
      await surface.dispatchEvent('pointerup', {
        pointerType: 'touch',
        clientX: 100,
        clientY: 302,
      });
      await page.waitForSelector('[data-state="open"][aria-busy="false"]');
      assert.match(await page.getByRole('status').last().textContent(), /Sayfa 2/);
      await page.getByRole('button', { name: '← Önceki' }).focus();
      await page.keyboard.press('ArrowLeft');
      await page.waitForSelector('[data-state="open"][aria-busy="false"]');
      assert.match(await page.getByRole('status').last().textContent(), /Sayfa 1/);
    }
    const seen = new Set();
    for (;;) {
      for (const text of await page
        .getByRole('heading', { name: /^Katılım \d+$/ })
        .allTextContents())
        seen.add(text);
      const next = page.getByRole('button', { name: 'Sonraki →' });
      if (await next.isDisabled()) break;
      await next.click();
      await page.waitForSelector('[data-state="open"][aria-busy="false"]');
    }
    assert.equal(seen.size, 43);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: `/tmp/passport-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Pasaportu kapat' }).click();
    await page.waitForSelector('[data-state="closed"]');
    assert.equal(
      await page
        .getByRole('button', { name: 'SosyoSpark pasaportunu aç' })
        .evaluate((el) => el === document.activeElement),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: 43 katılım, taşma yok, kapanış odağı, hydration`);
    await page.close();
  }
  data.badges = [];
  data.attendance = [];
  const empty = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  await empty.route('**/api/**', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );
  await empty.goto(`http://127.0.0.1:${port}/passport/share/${shareId}`, {
    waitUntil: 'networkidle',
  });
  await empty.getByRole('button', { name: 'SosyoSpark pasaportunu aç' }).click();
  await empty.waitForSelector('[data-state="open"][aria-busy="false"]');
  await empty.getByRole('button', { name: 'Sonraki →' }).click();
  await empty.getByText('Henüz kazanılmış rozet yok.').waitFor();
  await empty.waitForSelector('[data-state="open"][aria-busy="false"]');
  await empty.getByRole('button', { name: 'Sonraki →' }).click();
  await empty.getByText('Henüz doğrulanmış etkinlik katılımı yok.').waitFor();
  console.log('PASS boş veri; mobil swipe ve klavye');
  await empty.close();
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise((resolve) => api.close(resolve));
}
