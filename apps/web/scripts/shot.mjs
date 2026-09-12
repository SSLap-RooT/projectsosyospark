/**
 * Screenshot helper for authenticated surfaces.
 *
 * Registers a throwaway member, completes location onboarding through the API,
 * then captures the requested paths at the requested widths. Companion to
 * visual-smoke.mjs, for iterating on a single screen without a full sweep.
 *
 * Usage: node scripts/shot.mjs /profil /cuzdan --widths=390,1440
 */
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const OUT = process.env.SMOKE_OUT ?? '.smoke';
const args = process.argv.slice(2);
const widths = (args.find((a) => a.startsWith('--widths='))?.slice(9) ?? '390,1440')
  .split(',')
  .map(Number);
const paths = args.filter((a) => !a.startsWith('--'));
if (paths.length === 0) {
  console.log('usage: node scripts/shot.mjs <path...> [--widths=390,1440]');
  process.exit(1);
}

const stamp = Date.now().toString(36);
const password = 'VisualTest12ab';

await mkdir(OUT, { recursive: true });
/**
 * Radix checkboxes silently ignore clicks until React has hydrated, and on a cold
 * dev server that can take a while. Retry until the control reports checked.
 */
async function checkWhenReady(page, name) {
  const box = page.getByRole('checkbox', { name });
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if ((await box.getAttribute('aria-checked')) === 'true') return;
    await box.click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
  }
  throw new Error(`checkbox never toggled: ${name}`);
}

const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();

try {
  await page.goto(`${BASE}/kayit`, { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: 'Ad', exact: true }).fill('Shot');
  await page.getByRole('textbox', { name: 'Soyad', exact: true }).fill('Probe');
  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill(`sh_${stamp.slice(0, 9)}`);
  await page.getByRole('textbox', { name: 'E-posta' }).fill(`sh_${stamp}@example.com`);
  await page.locator('input[name="birthDate"]').fill('1994-04-04');
  await page.locator('input[name="password"]').fill(password);
  await checkWhenReady(page, /Kullanım koşulları/i);
  await checkWhenReady(page, /Gizlilik/i);
  await page.getByRole('button', { name: 'Hesap oluştur' }).click();
  await page.waitForURL(/onboarding/, { timeout: 60_000 });

  const home = await page.evaluate(async () => {
    const get = async (path) =>
      (
        await fetch(path, { headers: { Accept: 'application/json' }, credentials: 'include' })
      ).json();
    const { provinces } = await get('/api/v1/locations/provinces');
    const { districts } = await get(`/api/v1/locations/provinces/${provinces[0].id}/districts`);
    const saved = await fetch('/api/v1/profile/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ provinceId: provinces[0].id, districtId: districts[0].id }),
    });
    const body = await saved.json();
    return `/${body.location.provinceSlug}/${body.location.districtSlug}`;
  });
  console.log(`home ${home}`);

  for (const raw of paths) {
    const path = raw === 'home' ? home : raw;
    for (const width of widths) {
      await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 });
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await page
        .waitForFunction(() => document.querySelectorAll('.ss-skeleton').length === 0, null, {
          timeout: 10_000,
        })
        .catch(() => {});
      await page.waitForTimeout(250);
      const name = `${path.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root'}-${width}`;
      await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: width >= 1024 });
      console.log(`shot ${name}`);
    }
  }
} finally {
  await browser.close();
}
