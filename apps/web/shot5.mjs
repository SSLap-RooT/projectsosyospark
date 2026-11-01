/* global console */
import { chromium } from 'playwright';
const b = await chromium.launch();
const pages = [
  ['grup', '/gruplar/sosyospark-amasya-7b7a78f8'],
  ['isletme', '/isletmeler/corelap-development-2bc8b61c'],
  ['profil', '/kullanici/SosyoSpark'],
];
const p = await b.newPage({ viewport: { width: 1280, height: 1400 } });
for (const [name, path] of pages) {
  const r = await p.goto('http://127.0.0.1:3100' + path, {
    waitUntil: 'networkidle',
    timeout: 90000,
  });
  await p.waitForTimeout(1200);
  console.log(
    name,
    r.status(),
    'nav',
    await p.locator('.app-sidenav__link').count(),
    'btn',
    await p.locator('main button').count(),
  );
  await p.screenshot({ path: '/tmp/v2-' + name + '.png', fullPage: false });
}
await b.close();
