/**
 * Core Web Vitals against a production build.
 *
 * Run it against `next start`, never `next dev`: the dev server compiles routes
 * on demand and ships unminified bundles, so its numbers say nothing about what
 * a visitor gets.
 *
 * The numbers come from the PerformanceObserver entries the browser itself uses
 * for field data (LCP, CLS, long tasks) plus the navigation timing for TTFB and
 * FCP. That makes them comparable with each other run to run; they are still lab
 * numbers and must not be compared with CrUX field data.
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3100 node scripts/cwv-smoke.mjs
 */
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:3100';

/**
 * One page per rendering shape, matching the hydration smoke: home, both list
 * kinds, a detail page, a city hub, a district hub, and the login form.
 */
const paths = [
  '/',
  '/etkinlikler',
  '/isletmeler',
  '/etkinlikler/web-yazilimlari-guvenlik-bulusmasi-191971f2',
  '/sehir/mersin',
  '/sehir/mersin/akdeniz',
  '/giris',
];

/** Google's "good" thresholds, in the metric's own unit. */
const GOOD = { ttfb: 800, fcp: 1800, lcp: 2500, cls: 0.1, tbt: 200 };

const MEASURE = () => {
  const metrics = { ttfb: 0, fcp: 0, lcp: 0, cls: 0, tbt: 0, tasks: 0 };

  const lcpEntry = { value: 0 };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) lcpEntry.value = entry.startTime;
  }).observe({ type: 'largest-contentful-paint', buffered: true });

  const cls = { value: 0 };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      // Matches the CLS definition: no layout shift inside an input.
      if (!entry.hadRecentInput) cls.value += entry.value;
    }
  }).observe({ type: 'layout-shift', buffered: true });

  const longTasks = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) longTasks.push(entry.duration);
  }).observe({ type: 'longtask', buffered: true });

  const paint = () => {
    const navigation = performance.getEntriesByType('navigation')[0];
    if (navigation) {
      metrics.ttfb = navigation.responseStart;
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      metrics.fcp = fcp ? fcp.startTime : 0;
    }
    metrics.lcp = lcpEntry.value;
    metrics.cls = cls.value;
    metrics.tasks = longTasks.length;
    // Total Blocking Time: the slice of each long task past 50ms.
    metrics.tbt = longTasks.reduce((sum, duration) => sum + Math.max(0, duration - 50), 0);
    return metrics;
  };

  window.__cwv = paint;
  return new Promise((resolve) => {
    // Let late layout shifts and LCP candidates land before reading.
    setTimeout(() => resolve(paint()), 4000);
  });
};

function verdict(metric, value) {
  const display = metric === 'cls' ? value.toFixed(3) : `${Math.round(value)} ms`;
  return { display, good: value <= GOOD[metric] };
}

const browser = await chromium.launch({ headless: true });
const rows = [];
let failures = 0;

try {
  for (const path of paths) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    // A cold load is what a crawler sees; the cache would hide the real cost.
    await page.goto(`${baseUrl}${path}`, {
      waitUntil: 'load',
      timeout: 120_000,
    });
    const metrics = await page.evaluate(MEASURE);
    await context.close();

    const cells = {};
    for (const key of ['ttfb', 'fcp', 'lcp', 'cls', 'tbt']) {
      const { display, good } = verdict(key, metrics[key]);
      cells[key] = display;
      if (!good) failures += 1;
    }
    rows.push({ path, ...cells });
  }

  const line = (path, ttfb, fcp, lcp, cls, tbt) =>
    `${path.padEnd(52)}${ttfb.padStart(8)}${fcp.padStart(8)}${lcp.padStart(8)}${cls.padStart(8)}${tbt.padStart(8)}`;

  console.log(`CWV (production build, ${baseUrl}, 390x844, cold load)`);
  console.log(line('path', 'TTFB', 'FCP', 'LCP', 'CLS', 'TBT'));
  for (const row of rows) {
    console.log(line(row.path, row.ttfb, row.fcp, row.lcp, row.cls, row.tbt));
  }
  console.log(
    'CWV_SMOKE_DONE',
    failures === 0 ? 'all within "good"' : `${failures} metric(s) over`,
  );
} finally {
  await browser.close();
}
