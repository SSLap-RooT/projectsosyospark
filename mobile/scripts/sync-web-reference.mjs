import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '../..');
const check = process.argv.includes('--check');
function canonical(input) {
  const file = ts.createSourceFile('reference.ts', input, ts.ScriptTarget.Latest, true);
  function tree(node) {
    if (ts.isParenthesizedExpression(node)) return tree(node.expression);
    const children = [];
    ts.forEachChild(node, (child) => {
      children.push(tree(child));
    });
    const value = !ts.isSourceFile(node) && typeof node.text === 'string' ? node.text : null;
    return [node.kind, value, children];
  }
  return JSON.stringify(tree(file));
}
function emit(path, content) {
  if (check) {
    const actual = readFileSync(path, 'utf8');
    const data = (input) => {
      const file = ts.createSourceFile(path, input, ts.ScriptTarget.Latest, true);
      const statement = file.statements.find(ts.isVariableStatement);
      return literal(statement.declarationList.declarations[0].initializer);
    };
    if (
      path.endsWith('.json')
        ? JSON.stringify(JSON.parse(actual)) !== JSON.stringify(JSON.parse(content))
        : /\/(?:feature-copy|catalog)\.ts$/.test(path)
          ? JSON.stringify(data(actual)) !== JSON.stringify(data(content))
          : canonical(actual) !== canonical(content)
    )
      throw new Error(
        `Native reference drift: ${path.slice(root.length + 1)}; run the sync adapter and review the native impact`,
      );
  } else writeFileSync(path, content);
}

const sources = {
  events: 'events/events-api.ts',
  groups: 'groups/groups-api.ts',
  organizations: 'organizations/organizations-api.ts',
  auctions: 'auctions/auctions-api.ts',
  finance: 'finance/finance-api.ts',
  premium: 'premium/premium-api.ts',
  hosting: 'event-hosting/event-hosting-api.ts',
  campaigns: 'campaigns/campaigns-api.ts',
  moderation: 'moderation/moderation-api.ts',
  governance: 'governance/governance-api.ts',
  showcase: 'showcase/showcase-api.ts',
  systemMessages: 'messages/system-messages-api.ts',
  settings: 'settings/settings-api.ts',
  support: 'support/support-api.ts',
  social: 'social/social-api.ts',
  reviews: 'reviews/reviews-api.ts',
  calendar: 'calendar/calendar-api.ts',
  passport: 'passport/passport-api.ts',
  survey: 'survey/survey-api.ts',
  ads: 'ads/ads-api.ts',
  saved: 'saved/saved-api.ts',
  paths: 'auth/routes.ts',
  adsPlacement: 'ads/ads-placement.ts',
};
const references = {};
const surfaceCopies = {
  events: ['events/events-pages.tsx', 'copy'],
  finance: ['finance/finance-pages.tsx', 'copy'],
  auctions: ['auctions/auction-shared.ts', 'text'],
  hosting: ['event-hosting/event-hosting-pages.tsx', 'copy'],
  organizations: ['organizations/organizations-pages.tsx', 'copy'],
  premium: ['premium/premium-pages.tsx', 'copy'],
  safety: ['moderation/safety-pages.tsx', 'copy'],
  governance: ['governance/governance-pages.tsx', 'copy'],
  support: ['support/ticket-copy.ts', 'ticketCopy'],
  paths: ['auth/routes.ts', 'AUTH_PATHS'],
  systemMessages: ['messages/system-messages-pages.tsx', 'copy'],
  directMessages: ['messages/dm-thread.tsx', 'copy'],
  groupChat: ['groups/group-chat-room.tsx', 'copy'],
  eventForm: ['events/event-form-fields.tsx', 'memberEventCopy'],
  facilities: ['organizations/business-facilities.ts', 'businessFacilitiesCopy'],
  settings: ['settings/settings-pages.tsx', 'copy'],
  businessHandle: ['operator/business-handle-field.tsx', 'businessHandleCopy'],
  operator: ['operator/operator-frame.tsx', 'operatorSectionLabels'],
  operatorHome: ['operator/operator-home.tsx', 'copy'],
  boost: ['operator/boost-post-dialog.tsx', 'copy'],
  operatorSegments: ['operator/operator-routes.ts', 'SECTION_SEGMENT'],
  operatorSettingsSegments: ['operator/operator-routes.ts', 'SETTINGS_SEGMENT'],
  operatorNestedSegments: ['operator/operator-routes.ts', 'NESTED_SEGMENT'],
  supportContact: ['support/support-copy.ts', 'supportCopy'],
  adReport: ['ads/ad-report.tsx', 'translations'],
  neighborhoodLabels: ['neighborhoods/shared.ts', 'labels'],
};
function literal(node) {
  if (ts.isArrowFunction(node) && ts.isTemplateExpression(node.body)) {
    return (
      node.body.head.text +
      node.body.templateSpans
        .map((span) => `{${span.expression.getText()}}${span.literal.text}`)
        .join('')
    );
  }
  if (
    ts.isAsExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isSatisfiesExpression(node)
  )
    return literal(node.expression);
  if (ts.isObjectLiteralExpression(node))
    return Object.fromEntries(
      node.properties.map((p) => {
        if (!ts.isPropertyAssignment(p)) throw new Error('Non-static reference copy');
        return [p.name.text, literal(p.initializer)];
      }),
    );
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  throw new Error(`Non-static copy value: ${node.getText().slice(0, 60)}`);
}
const featureCopy = {};
for (const [key, [relative, variable]] of Object.entries(surfaceCopies)) {
  const name = `apps/web/src/features/${relative}`;
  const input = readFileSync(resolve(root, name), 'utf8');
  const file = ts.createSourceFile(name, input, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found;
  for (const statement of file.statements)
    if (ts.isVariableStatement(statement))
      for (const decl of statement.declarationList.declarations)
        if (decl.name.getText() === variable && decl.initializer) found = literal(decl.initializer);
  if (!found) throw new Error(`Missing copy: ${name}/${variable}`);
  featureCopy[key] =
    key === 'neighborhoodLabels'
      ? Object.fromEntries(
          ['tr', 'en', 'de'].map((language, index) => [
            language,
            Object.fromEntries(
              Object.entries(found).map(([label, values]) => [label, values[index]]),
            ),
          ]),
        )
      : found;
  references[name] = createHash('sha256').update(input).digest('hex');
}
emit(
  resolve(root, 'mobile/src/feature-copy.ts'),
  `// Generated from the actual web feature copy.\nexport const featureCopy = ${JSON.stringify(featureCopy, null, 2)} as const;\n`,
);
for (const [name, relative] of Object.entries(sources)) {
  const source = `apps/web/src/features/${relative}`;
  const text = readFileSync(resolve(root, source), 'utf8');
  references[source] = createHash('sha256').update(text).digest('hex');
  const output = resolve(root, `mobile/src/reference-api/${name}.ts`);
  if (!check) mkdirSync(dirname(output), { recursive: true });
  emit(
    output,
    `// Generated from ${source}; edit the sync adapter, not the web UI.\n` +
      (name === 'paths'
        ? ''
        : `import { nativeFetch as fetch } from '../native-fetch';\nimport { API_ORIGIN } from '../runtime';\n`) +
      text
        .replace(/^['"]use client['"];\s*/, '')
        .replaceAll('window.location.origin', 'API_ORIGIN')
        .replace(
          "import { isLocale, type Locale } from '../locale';",
          "import { isLocale, type Locale } from '../route-locale';",
        ),
  );
}
const catalog = 'apps/web/src/features/locale/messages.ts';
const { getMessages } = await import(pathToFileURL(resolve(root, catalog)).href);
references[catalog] = createHash('sha256')
  .update(readFileSync(resolve(root, catalog)))
  .digest('hex');
const catalogs = Object.fromEntries(
  ['tr', 'en', 'de'].map((locale) => [locale, getMessages(locale)]),
);
emit(
  resolve(root, 'mobile/src/catalog.ts'),
  `// Generated from the published web locale catalogs.\nexport const catalogs = ${JSON.stringify(catalogs, null, 2)} as const;\nexport type Locale = keyof typeof catalogs;\n`,
);
emit(
  resolve(root, 'mobile/web-reference-inputs.json'),
  JSON.stringify({ schemaVersion: 1, sources: references }, null, 2) + '\n',
);
console.log(
  `${check ? 'WEB_REFERENCE_CHECKED' : 'WEB_REFERENCE_SYNCED'} (${Object.keys(references).length} sources)`,
);
