/* global console */
import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1400 } });
const r = await p.goto('http://127.0.0.1:3100/kampanyalar/c9cc61ad-fbbd-45c5-8b48-0a47b994801b', {
  waitUntil: 'networkidle',
  timeout: 90000,
});
await p.waitForTimeout(1200);
console.log(r.status(), 'nav', await p.locator('.app-sidenav__link').count());
await p.screenshot({ path: '/tmp/v2-kampanya.png' });
await p.locator('main button').first().click();
await p.waitForTimeout(700);
console.log(
  'dialog',
  await p.locator('[role=dialog]').count(),
  await p.locator('[role=dialog] a').first().getAttribute('href'),
);
await p.screenshot({ path: '/tmp/v2-kampanya-popup.png' });
await b.close();
