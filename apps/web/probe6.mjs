/* global console */
import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1400 } });
const r = await p.goto('http://127.0.0.1:3100/kampanyalar/c9cc61ad-fbbd-45c5-8b48-0a47b994801b', {
  waitUntil: 'networkidle',
  timeout: 90000,
});
await p.waitForTimeout(1500);
console.log(
  'status',
  r.status(),
  'mainBtn',
  await p.locator('main button').count(),
  'anyBtn',
  await p.locator('button').count(),
);
console.log('title', await p.title());
console.log('body', (await p.locator('main').innerText()).slice(0, 300).replace(/\n/g, ' | '));
await p.screenshot({ path: '/tmp/v3-kampanya.png' });
await b.close();
