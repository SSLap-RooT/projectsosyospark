/**
 * Wraps remaining authenticated route files in AuthenticatedAppShell so every
 * member page renders inside the social frame instead of bare content.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { globSync } from 'node:fs';
import path from 'node:path';

const APP = 'apps/web/src/app';

const SKIP = [
  /^page\.tsx$/,
  /^not-found-locale\//,
  /^offline\//,
  /\[province\]\/\[district\]\//,
  /^hikayeler\//,
  /^gonderi\//,
  /^(en|de)\/(stories|storys|geschichten|posts|beitraege)\//,
];

const NAV = [
  [/^(en\/|de\/)?(arkadaslar|friends|freunde)/, 'friends'],
  [/^(en\/|de\/)?(arkadaslik-istekleri|friend-requests|freundschaftsanfragen)/, 'friends'],
  [/^(en\/|de\/)?(gruplar|groups|gruppen|gruplarim|my-groups|meine-gruppen)/, 'groups'],
  [
    /^(en\/|de\/)?(etkinlikler|events|veranstaltungen|etkinliklerim|my-events|meine-veranstaltungen|biletlerim|biletler|tickets)/,
    'events',
  ],
  [
    /^(en\/|de\/)?(kuruluslar|organizations|organisationen|kurulus-basvurusu|organization-application|organisationsantrag|takip-ettiklerim|following|gefolgt)/,
    'businesses',
  ],
  [/^(en\/|de\/)?(kuruluslarim|my-organizations|meine-organisationen)/, 'myOrganizations'],
  [
    /^(en\/|de\/)?(ihaleler|auctions|ausschreibungen|tekliflerim|my-bids|meine-angebote)/,
    'auctions',
  ],
  [/^(en\/|de\/)?(cuzdan|wallet)/, 'wallet'],
  [/^(en\/|de\/)?premium/, 'premium'],
  [/^(en\/|de\/)?(bildirimler|notifications|benachrichtigungen)/, 'notifications'],
  [/^(en\/|de\/)?(profil|profile)/, 'profile'],
  [/^(en\/|de\/)?(ayarlar|settings|einstellungen|hesap|account|konto)/, 'settings'],
];

function localeFor(relative) {
  if (relative.startsWith('en/')) return 'en';
  if (relative.startsWith('de/')) return 'de';
  return 'tr';
}

function navFor(relative) {
  for (const [pattern, key] of NAV) {
    if (pattern.test(relative)) return key;
  }
  return 'home';
}

function indent(block, spaces) {
  const pad = ' '.repeat(spaces);
  return block
    .split('\n')
    .map((line) => (line.trim() ? pad + line : line))
    .join('\n');
}

const files = globSync(`${APP}/**/page.tsx`).sort();
let changed = 0;

for (const file of files) {
  const relative = path.relative(APP, file);
  if (SKIP.some((pattern) => pattern.test(relative))) continue;

  let source = await readFile(file, 'utf8');
  if (/AuthenticatedAppShell|AdminShell|AuthLayout|AppShell/.test(source)) continue;

  const dir = path.dirname(relative);
  const locale = localeFor(dir);
  const active = navFor(dir);
  const depth = dir === '.' ? 1 : dir.split('/').length + 1;
  const up = '../'.repeat(depth);

  const requireMatch = source.match(
    /await requireAuth\((?:'[a-z]{2}'|"[a-z]{2}"),\s*([^)]+)\);\n?/,
  );
  const returnPath = requireMatch ? requireMatch[1].trim() : `'/${dir}'`;
  if (requireMatch) {
    source = source.replace(requireMatch[0], '');
  }
  if (!/requireAuth\(/.test(source)) {
    source = source.replace(/import \{ requireAuth \} from '[^']+';\n/, '');
  }

  const returnMatch = source.match(/return (\([\s\S]*?\)|<[\s\S]*?\/>);\n?/);
  if (!returnMatch) {
    console.log(`skip (no return): ${relative}`);
    continue;
  }

  let element = returnMatch[1].trim();
  if (element.startsWith('(')) element = element.slice(1, -1).trim();

  const wrapped = `return (
    <AuthenticatedAppShell
      locale="${locale}"
      messages={getMessages('${locale}')}
      returnPath={${returnPath.startsWith("'") || returnPath.startsWith('`') ? returnPath : returnPath}}
      active="${active}"
    >
${indent(element, 6)}
    </AuthenticatedAppShell>
  );
`;

  source = source.replace(returnMatch[0], wrapped);

  const imports = `import { AuthenticatedAppShell } from '${up}features/shell/authenticated-app-shell';\nimport { getMessages } from '${up}features/locale';\n`;
  source = imports + source;

  await writeFile(file, source, 'utf8');
  changed += 1;
  console.log(`wrapped ${relative} (${locale}/${active})`);
}

console.log(`\nwrapped ${changed} files`);
