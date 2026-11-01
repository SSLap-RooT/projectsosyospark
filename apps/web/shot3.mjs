/* global console */
import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1500 } });
const url = 'http://127.0.0.1:3100/etkinlikler/yapay-zeka-bulusmasi-95fd4e3e';
const r = await p.goto(url, { waitUntil: 'networkidle', timeout: 90000 });
console.log('status', r.status());
await p.waitForTimeout(1500);
await p.screenshot({ path: '/tmp/new-event.png', fullPage: true });
const btn = p.locator('.event-hero__actions button').first();
console.log('buttons', await p.locator('.event-hero__actions button').count());
await btn.click();
await p.waitForTimeout(700);
await p.screenshot({ path: '/tmp/new-event-popup.png', fullPage: false });
console.log('dialog', await p.locator('[role=dialog]').count());
console.log('href', await p.locator('[role=dialog] a').first().getAttribute('href'));
await b.close();
