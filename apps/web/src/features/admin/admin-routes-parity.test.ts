import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { authPath, type AuthRouteKey } from '../auth/routes';

/*
 * Yönetim paneli üç dilde ayrı rota ağacında yaşıyor (`app/yonetim`,
 * `app/en/admin`, `app/de/admin`). `AUTH_PATHS` tipi anahtar eşitliğini zaten
 * zorluyor; bu test yolu bir adım ileri taşır: her yönetim anahtarı için üç
 * dilde de gerçekten bir `page.tsx` var mı. Çevrilmiş bir yolun dosyası
 * unutulursa kullanıcı 404 görür ve derleyici bunu yakalayamaz.
 */

/** Test hangi dizinden çalıştırılırsa çalıştırılsın `apps/web` kökünü bulur. */
function findWebRoot(): string {
  let current = process.cwd();
  for (let depth = 0; depth < 6; depth += 1) {
    if (existsSync(join(current, 'src', 'features', 'auth', 'routes.ts'))) return current;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error(`apps/web kökü bulunamadı (başlangıç: ${process.cwd()})`);
}

const webRoot = findWebRoot();
const routesFile = join(webRoot, 'src', 'features', 'auth', 'routes.ts');
const appDir = join(webRoot, 'src', 'app');

const LOCALES = ['tr', 'en', 'de'] as const;

/** `AUTH_PATHS` içindeki tr bloğunu kaynaktan okur (tablo düz metin biçiminde). */
function readTrRoutes(): { key: string; path: string }[] {
  const source = readFileSync(routesFile, 'utf8');
  const start = source.indexOf('  tr: {');
  const end = source.indexOf('  en: {');
  expect(start, 'AUTH_PATHS tr bloğu bulunamadı').toBeGreaterThan(-1);
  expect(end, 'AUTH_PATHS en bloğu bulunamadı').toBeGreaterThan(start);

  return [...source.slice(start, end).matchAll(/^ {4}(\w+): '([^']+)',$/gm)].map((match) => ({
    key: match[1] ?? '',
    path: match[2] ?? '',
  }));
}

/** `/yonetim/ihaleler` → `app/yonetim/ihaleler/page.tsx` */
function pageFileFor(routePath: string): string {
  const segments = routePath
    .split('/')
    .filter(Boolean)
    .map((segment) => (segment.startsWith(':') ? `[${segment.slice(1)}]` : segment));
  return join(appDir, ...segments, 'page.tsx');
}

function countPages(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) total += countPages(join(dir, entry.name));
    else if (entry.name === 'page.tsx') total += 1;
  }
  return total;
}

describe('admin route parity', () => {
  const trRoutes = readTrRoutes();
  const adminRoutes = trRoutes.filter((route) => route.key.startsWith('admin'));

  it('yönetim rotalarını kaynaktan okuyabilir', () => {
    // Ayrıştırma sessizce boş dönerse aşağıdaki testler hiçbir şey kontrol
    // etmez; bu yüzden tablonun makul büyüklükte olduğu burada doğrulanır.
    expect(adminRoutes.length).toBeGreaterThanOrEqual(25);
  });

  it('her yönetim rotasının üç dilde de sayfası var', () => {
    const missing: string[] = [];
    for (const route of adminRoutes) {
      for (const locale of LOCALES) {
        const path = authPath(locale, route.key as AuthRouteKey);
        if (!existsSync(pageFileFor(path))) missing.push(`${locale} ${route.key} → ${path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('üç dil ağacı aynı sayıda sayfa taşır', () => {
    const counts = LOCALES.map((locale) => ({
      locale,
      count: countPages(join(appDir, ...(locale === 'tr' ? ['yonetim'] : [locale, 'admin']))),
    }));
    const [first] = counts;
    expect(first).toBeDefined();
    expect(counts.every((entry) => entry.count === first?.count)).toBe(true);
    expect(first?.count).toBeGreaterThanOrEqual(adminRoutes.length);
  });
});
