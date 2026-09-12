import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const APP = 'apps/web/src/app';

/** locale -> [routeDir, activeKey, component, extra] */
const ROUTES = [
  ['tr', 'yonetim', 'dashboard', 'AdminPage', { view: 'dashboard' }],
  ['tr', 'yonetim/kullanicilar', 'users', 'AdminPage', { view: 'users' }],
  ['tr', 'yonetim/kuruluslar', 'organizations', 'AdminPage', { view: 'organizations' }],
  ['tr', 'yonetim/gruplar', 'groups', 'AdminPage', { view: 'groups' }],
  ['tr', 'yonetim/etkinlikler', 'events', 'AdminPage', { view: 'events' }],
  ['tr', 'yonetim/premium', 'premium', 'AdminPage', { view: 'premium' }],
  ['tr', 'yonetim/sikayetler', 'reports', 'AdminPage', { view: 'reports' }],
  ['tr', 'yonetim/yaptirimlar', 'sanctions', 'AdminPage', { view: 'sanctions' }],
  ['tr', 'yonetim/itirazlar', 'appeals', 'AdminPage', { view: 'appeals' }],
  ['tr', 'yonetim/audit', 'audit', 'AdminPage', { view: 'audit' }],
  ['tr', 'yonetim/reklamlar', 'ads', 'AdminAdsPage', {}],
  ['tr', 'yonetim/finans', 'finance', 'AdminFinancePage', {}],
  ['tr', 'yonetim/finans/eft', 'finance', 'AdminEftPage', {}],
  ['tr', 'yonetim/finans/odeme-saglayicilari', 'finance', 'AdminProvidersPage', {}],
  ['tr', 'yonetim/ihaleler', 'auctions', 'AdminAuctionsPage', {}],
  ['tr', 'yonetim/ihaleler/olustur', 'auctions', 'CreateAuctionPage', {}],
  ['tr', 'yonetim/ihaleler/[publicId]', 'auctions', 'AdminAuctionDetailPage', { param: true }],

  ['en', 'en/admin', 'dashboard', 'AdminPage', { view: 'dashboard' }],
  ['en', 'en/admin/users', 'users', 'AdminPage', { view: 'users' }],
  ['en', 'en/admin/organizations', 'organizations', 'AdminPage', { view: 'organizations' }],
  ['en', 'en/admin/groups', 'groups', 'AdminPage', { view: 'groups' }],
  ['en', 'en/admin/events', 'events', 'AdminPage', { view: 'events' }],
  ['en', 'en/admin/premium', 'premium', 'AdminPage', { view: 'premium' }],
  ['en', 'en/admin/reports', 'reports', 'AdminPage', { view: 'reports' }],
  ['en', 'en/admin/sanctions', 'sanctions', 'AdminPage', { view: 'sanctions' }],
  ['en', 'en/admin/appeals', 'appeals', 'AdminPage', { view: 'appeals' }],
  ['en', 'en/admin/audit', 'audit', 'AdminPage', { view: 'audit' }],
  ['en', 'en/admin/ads', 'ads', 'AdminAdsPage', {}],
  ['en', 'en/admin/finance', 'finance', 'AdminFinancePage', {}],
  ['en', 'en/admin/finance/eft', 'finance', 'AdminEftPage', {}],
  ['en', 'en/admin/finance/payment-providers', 'finance', 'AdminProvidersPage', {}],
  ['en', 'en/admin/auctions', 'auctions', 'AdminAuctionsPage', {}],
  ['en', 'en/admin/auctions/create', 'auctions', 'CreateAuctionPage', {}],
  ['en', 'en/admin/auctions/[publicId]', 'auctions', 'AdminAuctionDetailPage', { param: true }],

  ['de', 'de/admin', 'dashboard', 'AdminPage', { view: 'dashboard' }],
  ['de', 'de/admin/benutzer', 'users', 'AdminPage', { view: 'users' }],
  ['de', 'de/admin/organisationen', 'organizations', 'AdminPage', { view: 'organizations' }],
  ['de', 'de/admin/gruppen', 'groups', 'AdminPage', { view: 'groups' }],
  ['de', 'de/admin/veranstaltungen', 'events', 'AdminPage', { view: 'events' }],
  ['de', 'de/admin/premium', 'premium', 'AdminPage', { view: 'premium' }],
  ['de', 'de/admin/meldungen', 'reports', 'AdminPage', { view: 'reports' }],
  ['de', 'de/admin/sanktionen', 'sanctions', 'AdminPage', { view: 'sanctions' }],
  ['de', 'de/admin/einsprueche', 'appeals', 'AdminPage', { view: 'appeals' }],
  ['de', 'de/admin/audit', 'audit', 'AdminPage', { view: 'audit' }],
  ['de', 'de/admin/anzeigen', 'ads', 'AdminAdsPage', {}],
  ['de', 'de/admin/finanzen', 'finance', 'AdminFinancePage', {}],
  ['de', 'de/admin/finanzen/eft', 'finance', 'AdminEftPage', {}],
  ['de', 'de/admin/finanzen/zahlungsanbieter', 'finance', 'AdminProvidersPage', {}],
  ['de', 'de/admin/ausschreibungen', 'auctions', 'AdminAuctionsPage', {}],
  ['de', 'de/admin/ausschreibungen/erstellen', 'auctions', 'CreateAuctionPage', {}],
  [
    'de',
    'de/admin/ausschreibungen/[publicId]',
    'auctions',
    'AdminAuctionDetailPage',
    { param: true },
  ],
];

const SOURCES = {
  AdminPage: 'features/admin/admin-pages',
  AdminAdsPage: 'features/ads/ads-pages',
  AdminFinancePage: 'features/finance/finance-pages',
  AdminEftPage: 'features/finance/finance-pages',
  AdminProvidersPage: 'features/finance/finance-pages',
  AdminAuctionsPage: 'features/auctions/auctions-pages',
  AdminAuctionDetailPage: 'features/auctions/auctions-pages',
  CreateAuctionPage: 'features/auctions/auctions-pages',
};

for (const [locale, dir, active, component, extra] of ROUTES) {
  const depth = dir.split('/').length;
  const up = '../'.repeat(depth + 1);
  const shell = `${up}features/admin/admin-shell`;
  const source = `${up}${SOURCES[component]}`;
  const returnPath = extra.param ? `\`/${dir.replace('[publicId]', '${publicId}')}\`` : `'/${dir}'`;
  const props = [`locale="${locale}"`];
  if (extra.view) props.push(`view="${extra.view}"`);
  if (extra.param) props.push('publicId={publicId}');

  const body = `import { AdminShell } from '${shell}';
import { ${component} } from '${source}';

export default async function Page(${
    extra.param ? '{ params }: { params: Promise<{ publicId: string }> }' : ''
  }) {
${extra.param ? '  const { publicId } = await params;\n' : ''}  return (
    <AdminShell locale="${locale}" active="${active}" returnPath={${returnPath}}>
      <${component} ${props.join(' ')} />
    </AdminShell>
  );
}
`;

  const target = path.join(APP, dir, 'page.tsx');
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, body, 'utf8');
  console.log(`wrote ${target}`);
}
