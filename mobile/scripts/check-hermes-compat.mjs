import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

// TypeScript and Node can accept methods absent from the Android Hermes runtime.
// Keep owned runtime code on the portable array baseline instead of adding global polyfills.
const unsupported = new Set([
  'toSorted',
  'toReversed',
  'toSpliced',
  'with',
  'at',
  'findLast',
  'findLastIndex',
]);
export function unsupportedCalls(source, fileName = 'runtime.tsx') {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const failures = [];
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : ts.isElementAccessExpression(callee) &&
            callee.argumentExpression &&
            ts.isStringLiteral(callee.argumentExpression)
          ? callee.argumentExpression.text
          : null;
      if (unsupported.has(name))
        failures.push({
          method: name,
          line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
        });
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return failures;
}

export function checkRuntime(root) {
  const files = [resolve(root, 'App.tsx'), resolve(root, 'index.ts')];
  function walk(folder) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = resolve(folder, entry.name);
      if (entry.isDirectory() && !['node_modules', 'android', 'ios', 'build'].includes(entry.name))
        walk(path);
      else if (entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name) && !/\.d\.ts$/.test(entry.name))
        files.push(path);
    }
  }
  walk(resolve(root, 'src'));
  walk(resolve(root, 'modules'));
  return files.flatMap((path) =>
    unsupportedCalls(readFileSync(path, 'utf8'), path).map((failure) => ({
      file: relative(root, path),
      ...failure,
    })),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const failures = checkRuntime(resolve(import.meta.dirname, '..'));
  for (const failure of failures)
    console.error(
      `${failure.file}:${failure.line}: ${failure.method}() is outside the native array baseline; use copied arrays and portable indexing.`,
    );
  if (failures.length) process.exitCode = 1;
  else console.log('HERMES_ARRAY_COMPATIBILITY_PASSED');
}
