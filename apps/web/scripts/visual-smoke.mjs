/**
 * Authenticated visual smoke for the rebuilt SosyoSpark frontend.
 *
 * Registers a throwaway member, completes location onboarding through the API,
 * then walks every major authenticated surface at the four target viewports.
 * Fails on horizontal overflow, content hidden behind the mobile tab bar, or a
 * page that renders no shell at all. Screenshots land in .smoke/.
 *
 * Usage: BASE_URL=http://127.0.0.1:3000 node scripts/visual-smoke.mjs
 */
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const OUT = process.env.SMOKE_OUT ?? '.smoke';
const stamp = Date.now().toString(36);
const email = `visual_${stamp}@example.com`;
const username = `vs_${stamp.slice(0, 10)}`;
const password = 'VisualTest12ab';

const viewports = [
  { name: 'mobile-390', width: 390, height: 844, tabbar: true },
  { name: 'mobile-430', width: 430, height: 932, tabbar: true },
  { name: 'tablet-768', width: 768, height: 1024, tabbar: false },
  { name: 'desktop-1440', width: 1440, height: 900, tabbar: false },
];

const shots = new Set(['mobile-390', 'desktop-1440']);
const failures = [];

function record(message) {
  failures.push(message);
  console.log(`FAIL ${message}`);
}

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

async function register(page) {
  await page.goto(`${BASE}/kayit`, { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: 'Ad', exact: true }).fill('Visual');
  await page.getByRole('textbox', { name: 'Soyad', exact: true }).fill('Smoke');
  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill(username);
  await page.getByRole('textbox', { name: 'E-posta' }).fill(email);
  await page.locator('input[name="birthDate"]').fill('1994-04-04');
  await page.locator('input[name="password"]').fill(password);
  await checkWhenReady(page, /Kullanım koşulları/i);
  await checkWhenReady(page, /Gizlilik/i);
  await page.getByRole('button', { name: 'Hesap oluştur' }).click();
  await page.waitForURL(/onboarding/, { timeout: 60_000 });
}

async function chooseLocation(page) {
  const result = await page.evaluate(async () => {
    const get = async (path) => {
      const response = await fetch(path, {
        headers: { Accept: 'application/json' },
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`${path} -> ${response.status}`);
      return response.json();
    };
    const { provinces } = await get('/api/v1/locations/provinces');
    const province = provinces[0];
    const { districts } = await get(`/api/v1/locations/provinces/${province.id}/districts`);
    const district = districts[0];
    const save = await fetch('/api/v1/profile/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ provinceId: province.id, districtId: district.id }),
    });
    if (!save.ok) throw new Error(`location -> ${save.status}`);
    const body = await save.json();
    return body.location;
  });
  return `/${result.provinceSlug}/${result.districtSlug}`;
}

async function inspect(page, label, path, viewport, options = {}) {
  const expectTabbar = options.tabbar ?? viewport.tabbar;
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  // Polling surfaces and the service worker keep the network busy, so
  // `networkidle` can never settle; the style and skeleton gates below are the
  // real readiness signal.
  const response = await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  if (!response || response.status() >= 500) {
    record(`${label} ${viewport.name}: HTTP ${response ? response.status() : 'no response'}`);
    return;
  }
  // The dev server injects CSS chunk by chunk after first paint. Token presence
  // alone is not enough, so gate on a shell rule that only lands with layout CSS.
  await page
    .waitForFunction(
      () => {
        const tokensReady =
          getComputedStyle(document.documentElement)
            .getPropertyValue('--ss-color-bg-canvas')
            .trim() !== '';
        if (!tokensReady) return false;
        const tabbar = document.querySelector('.app-tabbar');
        if (!tabbar) return true;
        return getComputedStyle(tabbar).position === 'fixed';
      },
      null,
      { timeout: 20_000 },
    )
    .catch(() => {});

  // Client surfaces fetch after hydration, so networkidle alone is too early.
  // Give placeholders a fair window to resolve before calling them persistent.
  await page
    .waitForFunction(() => document.querySelectorAll('.ss-skeleton').length === 0, null, {
      timeout: 10_000,
    })
    .catch(() => {});
  await page.waitForTimeout(250);

  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const tabbar = document.querySelector('.app-tabbar');
    const tabbarRect = tabbar?.getBoundingClientRect();
    const tabbarVisible = Boolean(
      tabbar && getComputedStyle(tabbar).display !== 'none' && (tabbarRect?.height ?? 0) > 0,
    );
    const main = document.querySelector('.app-main, .adm-main');
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.right > doc.clientWidth + 2;
      })
      .slice(0, 3)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 90));

    const skeletons = document.querySelectorAll('.ss-skeleton').length;
    const shellPresent = Boolean(document.querySelector('.app, .adm, .auth-layout'));
    const mainBottom = main ? main.getBoundingClientRect().bottom : 0;
    const bodyStyle = document.querySelector('.app-body')
      ? getComputedStyle(document.querySelector('.app-body'))
      : null;

    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      tabbarVisible,
      tabbarHeight: tabbarRect?.height ?? 0,
      bodyPaddingBottom: bodyStyle ? parseFloat(bodyStyle.paddingBottom) : 0,
      wide,
      skeletons,
      shellPresent,
      mainBottom,
      text: document.body.innerText.slice(0, 400),
    };
  });

  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    record(
      `${label} ${viewport.name}: horizontal overflow ${metrics.scrollWidth}>${metrics.clientWidth} ${metrics.wide.join(' | ')}`,
    );
  }
  if (!metrics.shellPresent) {
    record(`${label} ${viewport.name}: no shell rendered`);
  }
  if (metrics.tabbarVisible !== expectTabbar) {
    record(
      `${label} ${viewport.name}: tab bar visibility ${metrics.tabbarVisible} expected ${expectTabbar}`,
    );
  }
  if (expectTabbar && metrics.bodyPaddingBottom + 1 < metrics.tabbarHeight) {
    record(
      `${label} ${viewport.name}: content not cleared above tab bar (${metrics.bodyPaddingBottom} < ${metrics.tabbarHeight})`,
    );
  }
  if (metrics.skeletons > 0) {
    record(`${label} ${viewport.name}: ${metrics.skeletons} skeleton(s) still visible`);
  }

  if (shots.has(viewport.name)) {
    await page.screenshot({
      path: `${OUT}/${label}-${viewport.name}.png`,
      fullPage: viewport.width >= 1024,
    });
  }
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();

try {
  await register(page);
  const home = await chooseLocation(page);
  console.log(`registered ${username}, home ${home}`);

  const routes = [
    ['feed', home],
    ['profile', '/profil'],
    ['friends', '/arkadaslar'],
    ['friend-requests', '/arkadaslik-istekleri'],
    ['notifications', '/bildirimler'],
    ['groups', '/gruplar'],
    ['group-create', '/gruplar/olustur'],
    ['my-groups', '/gruplarim'],
    ['events', '/etkinlikler'],
    ['my-events', '/etkinliklerim'],
    ['tickets', '/biletlerim'],
    ['organizations', '/kuruluslar'],
    ['organization-apply', '/kurulus-basvurusu'],
    ['my-organizations', '/kuruluslarim'],
    ['auctions', '/ihaleler'],
    ['my-bids', '/tekliflerim'],
    ['wallet', '/cuzdan'],
    ['wallet-transactions', '/cuzdan/islemler'],
    ['wallet-topup', '/cuzdan/bakiye-yukle'],
    ['premium', '/premium'],
    ['settings-account', '/profil/duzenle'],
    ['settings-notifications', '/ayarlar/bildirimler'],
    ['my-reports', '/hesap/sikayetlerim'],
    ['my-appeals', '/hesap/itirazlar'],
    // The admin console is a separate shell on purpose: no social tab bar.
    ['admin-forbidden', '/yonetim', { tabbar: false }],
  ];

  for (const [label, path, options] of routes) {
    // Warm the route once so the first viewport is not measured against a
    // cold server-side render.
    await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    for (const viewport of viewports) {
      await inspect(page, label, path, viewport, options);
    }
    console.log(`checked ${label}`);
  }

  if (failures.length > 0) {
    console.log(`\nVISUAL_SMOKE_FAILURES ${failures.length}`);
    for (const failure of failures) console.log(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log('\nVISUAL_SMOKE_OK');
  }
} finally {
  await browser.close();
}
