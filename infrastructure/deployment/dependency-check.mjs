// Parse/traverse static ESM imports without evaluating modules or starting services.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire, isBuiltin } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fs.realpathSync(process.argv[2]);
const modules = new Map();
const context = vm.createContext({});
function inside(file) {
  const real = fs.realpathSync(file);
  if (!real.startsWith(root + path.sep)) throw new Error('external dependency');
  return real;
}
function load(file) {
  file = inside(file);
  if (modules.has(file)) return modules.get(file);
  let module;
  if (file.endsWith('.json') || file.endsWith('.node') || file.endsWith('.cjs')) {
    if (file.endsWith('.json')) JSON.parse(fs.readFileSync(file, 'utf8'));
    module = new vm.SyntheticModule(['default'], function () {}, { context, identifier: file });
  } else {
    module = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context, identifier: file });
  }
  modules.set(file, module);
  return module;
}
// This is NOT full CJS/dynamic-import closure. CJS bytes are bound by the seal;
// see POSTMORTEM-20260911.md for the remaining validation boundary.
const visited = new Set();
async function walk(file) {
  file = inside(file);
  if (visited.has(file)) return;
  visited.add(file);
  if (/\.(json|node|cjs)$/.test(file)) {
    load(file);
    return;
  }
  const mod = load(file);
  for (const specifier of mod.dependencySpecifiers) {
    if (isBuiltin(specifier)) continue;
    let resolved;
    if (specifier.startsWith('.')) {
      resolved = fileURLToPath(new URL(specifier, pathToFileURL(file)));
    } else {
      resolved = createRequire(file).resolve(specifier);
    }
    await walk(resolved);
  }
}
try {
  for (const entry of [
    'apps/api/dist/main.js',
    'apps/worker/dist/main.js',
    'packages/config/dist/index.js',
    'packages/database/dist/index.js',
  ]) {
    await walk(path.join(root, entry));
  }
  // Drizzle's dual ESM/CJS exports must both include the historically lost cache.
  for (const item of fs.readdirSync(path.join(root, 'node_modules/.pnpm'))) {
    if (!item.startsWith('drizzle-orm@')) continue;
    for (const ext of ['js', 'cjs']) {
      inside(
        path.join(
          root,
          'node_modules/.pnpm',
          item,
          'node_modules/drizzle-orm/cache/core/index.' + ext,
        ),
      );
    }
  }
  console.log('DEPENDENCY_CLOSURE_PASS');
} catch {
  console.error('DEPENDENCY_CLOSURE_INVALID');
  process.exitCode = 1;
}
