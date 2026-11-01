/* global console */
import { chromium } from 'playwright';
const b = await chromium.launch();
const pages = [
  ['grup', '/gruplar/'],
  ['isletme', '/isletmeler/'],
  ['kampanya', '/kampanyalar/'],
  ['profil', '/kullanici/'],
];
const p = await b.newPage({ viewport: { width: 1280, height: 1400 } });
for (const [name, prefix] of pages) {
  const url = 'http://127.0.0.1:3100' + prefix;
  const r = await p.goto(url, { waitUntil: 'networkidle', timeout: 90000 });
  await p.waitForTimeout(1200);
  const actions = await p.locator('main button').count();
  console.log(
    name,
    r.status(),
    'buttons',
    actions,
    'nav',
    await p.locator('.app-sidenav__link').count(),
  );
  await p.screenshot({ path: '/tmp/new-' + name + '.png', fullPage: false });
}
await b.close();
