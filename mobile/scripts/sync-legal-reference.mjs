import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
const root = resolve(import.meta.dirname, '../..');
const files = ['business-details', 'digital-service-terms'].map(
  (name) => `apps/web/src/features/legal/${name}.tsx`,
);
const parse = (name) =>
  ts.createSourceFile(
    name,
    readFileSync(resolve(root, name), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
const components = new Map();
let business = [];
for (const name of files) {
  const file = parse(name);
  for (const statement of file.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) {
      const returned = statement.body.statements.find(ts.isReturnStatement);
      if (returned?.expression) components.set(statement.name.text, returned.expression);
    }
    if (ts.isVariableStatement(statement))
      for (const declaration of statement.declarationList.declarations) {
        if (declaration.name.getText() === 'businessFields') {
          business = declaration.initializer.elements.map((item) =>
            Object.fromEntries(item.properties.map((p) => [p.name.text, p.initializer.text])),
          );
        }
      }
  }
}
const plain = (node) => {
  if (ts.isJsxText(node)) return node.text.replace(/\s+/g, ' ');
  if (ts.isJsxExpression(node) && node.expression && ts.isStringLiteral(node.expression))
    return node.expression.text;
  if (ts.isJsxElement(node) || ts.isJsxFragment(node)) return node.children.map(plain).join('');
  return '';
};
function blocks(node) {
  if (ts.isParenthesizedExpression(node)) return blocks(node.expression);
  if (ts.isJsxSelfClosingElement(node)) {
    const name = node.tagName.getText();
    if (name === 'BusinessDetails')
      return business.map((field) => ({ type: 'p', text: `${field.label}: ${field.value}` }));
    if (components.has(name)) return blocks(components.get(name));
    // Transaction-specific fields and browser cookie controls have no native equivalent.
    if (name === 'PurchaseSummary' || name === 'CookiePreferencesButton') return [];
    throw new Error(`Unmapped legal component ${name}`);
  }
  if (ts.isJsxElement(node)) {
    const tag = node.openingElement.tagName.getText();
    if (['h2', 'h3', 'p', 'li'].includes(tag)) return [{ type: tag, text: plain(node).trim() }];
    return node.children.flatMap(blocks);
  }
  if (ts.isJsxFragment(node)) return node.children.flatMap(blocks);
  return [];
}
const result = {};
for (const page of [
  'gizlilik',
  'cerez-politikasi',
  'hakkimizda',
  'teslimat-ve-iade',
  'mesafeli-satis-sozlesmesi',
]) {
  const name = `apps/web/src/app/${page}/page.tsx`,
    file = parse(name);
  let surface;
  const walk = (node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'LegalPage')
      surface = node;
    ts.forEachChild(node, walk);
  };
  walk(file);
  if (!surface) throw new Error(`Missing legal surface ${page}`);
  const props = Object.fromEntries(
    surface.openingElement.attributes.properties
      .filter(ts.isJsxAttribute)
      .map((p) => [p.name.text, p.initializer?.text]),
  );
  result[page] = { title: props.title, lead: props.lead, blocks: blocks(surface) };
}
writeFileSync(
  resolve(root, 'mobile/src/legal-reference.ts'),
  `// Generated from web legal pages; legal text must be changed in its source.\nexport const legalReference = ${JSON.stringify(result, null, 2)} as const;\n`,
);
console.log('LEGAL_REFERENCE_SYNCED');
