/* global console */
import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 1400 } });
const url = 'http://127.0.0.1:3000/etkinlikler/yapay-zeka-bulusmasi-95fd4e3e';
const r = await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
console.log('status', r.status());
await p.waitForTimeout(2500);
await p.screenshot({ path: '/tmp/current-event.png', fullPage: false });
console.log('title', await p.title());
await b.close();
