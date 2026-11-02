/**
 * Targeted Phase 04 auth browser smoke (Playwright).
 * Requires web + api running with migrated DB.
 *
 * Usage: node ./scripts/auth-smoke.mjs
 */
/* eslint-disable no-undef */
import { chromium } from 'playwright';

const BASE = process.env.WEB_BASE_URL ?? 'http://127.0.0.1:3000';
const stamp = Date.now().toString(36);
const email = `smoke_${stamp}@example.com`;
const username = `sm_${stamp.slice(0, 10)}`;
const password = 'SmokeTest12ab';
const newPassword = 'SmokeTest99xx';
const responsiveWidths = [320, 390, 430, 768, 1440];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function noHorizontalOverflow(page, width) {
  await page.setViewportSize({ width, height: 800 });
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth > doc.clientWidth + 1;
  });
  assert(!overflow, `Horizontal overflow at ${width}px`);
}

async function noHorizontalOverflowAtWidths(page, path) {
  for (const width of responsiveWidths) {
    await page.setViewportSize({ width, height: width >= 768 ? 900 : 840 });
    await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    await noHorizontalOverflow(page, width);
  }
}

async function expectText(page, text) {
  const content = await page.content();
  assert(content.includes(text), `Expected page to include: ${text}`);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();

try {
  await page.goto(`${BASE}/kayit`, { waitUntil: 'networkidle' });
  await noHorizontalOverflowAtWidths(page, '/kayit');
  await page.setViewportSize({ width: 390, height: 844 });

  // Registration is a two-step form: the account fields live in step 1, the
  // personal details in step 2, and each fieldset is `hidden` until its step is
  // current. Filling in that order is what a real visitor does.
  await page.getByRole('textbox', { name: 'E-posta' }).fill(email);
  await page.getByRole('textbox', { name: /Telefon/i }).fill('+90 555 123 45 67');
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('textbox', { name: 'Kullanıcı adı' }).fill(username);
  await page.getByRole('button', { name: 'Devam et' }).click();

  await page.getByRole('textbox', { name: 'Ad', exact: true }).fill('Smoke');
  await page.getByRole('textbox', { name: 'Soyad', exact: true }).fill('Tester');
  await page.locator('input[name="birthDate"]').fill('1995-06-15');
  await page.getByRole('checkbox', { name: /Kullanım koşulları/i }).check();
  await page.getByRole('checkbox', { name: /Gizlilik/i }).check();

  await page.getByRole('button', { name: 'Hesap oluştur' }).click();
  await page.waitForURL(/onboarding/, { timeout: 30_000 });
  await noHorizontalOverflowAtWidths(page, '/onboarding/konum');

  const cookies = await context.cookies();
  assert(
    cookies.some((c) => c.name.includes('sosyospark_session')),
    'Session cookie missing',
  );

  await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  await expectText(page, username);
  await noHorizontalOverflowAtWidths(page, '/profil');

  await page.goto(`${BASE}/profil/duzenle`, { waitUntil: 'networkidle' });
  await noHorizontalOverflowAtWidths(page, '/profil/duzenle');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/profil/duzenle`, { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: 'Ad', exact: true }).fill('Updated');
  const bio = page.locator('textarea[name="bio"], textarea#bio, textarea').first();
  if (await bio.count()) {
    await bio.fill('Smoke bio');
  }
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await page.waitForTimeout(800);
  await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  await expectText(page, 'Updated');

  await page.getByRole('button', { name: 'Çıkış yap' }).click();
  await page.waitForURL(/giris/, { timeout: 15_000 });

  await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  assert(page.url().includes('giris'), 'Protected redirect failed');

  await page.goto(`${BASE}/giris`, { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: 'E-posta' }).fill(email);
  await page.locator('input[name="password"], input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await page.waitForURL(/onboarding|profil/, { timeout: 30_000 });

  await page.goto(`${BASE}/ayarlar/guvenlik`, { waitUntil: 'networkidle' });
  await noHorizontalOverflowAtWidths(page, '/ayarlar/guvenlik');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/ayarlar/guvenlik`, { waitUntil: 'networkidle' });
  const passwords = page.locator('input[type="password"]');
  await passwords.nth(0).fill(password);
  await passwords.nth(1).fill(newPassword);
  await page.getByRole('button', { name: 'Şifreyi değiştir' }).click();
  await page.waitForTimeout(1000);
  await expectText(page, 'güncellendi');

  await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Çıkış yap' }).click();
  await page.waitForURL(/giris/, { timeout: 15_000 });

  await page.goto(`${BASE}/giris`, { waitUntil: 'networkidle' });
  await page.getByRole('textbox', { name: 'E-posta' }).fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await page.waitForTimeout(1500);
  assert(page.url().includes('giris'), 'Old password should fail');

  await page.locator('input[type="password"]').fill(newPassword);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await page.waitForURL(/onboarding|profil/, { timeout: 30_000 });

  for (const path of ['/en/login', '/de/anmelden', '/en/register', '/de/registrieren']) {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
    assert(res && res.ok(), `${path} failed`);
  }

  console.log('AUTH_SMOKE_OK');
} finally {
  await browser.close();
}
