import { cpSync, existsSync, lstatSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// pnpm's hoisted file dependency can retain its old file list after an incremental
// source-package update. Refresh compiled contracts before checking/building it.
const source = resolve(import.meta.dirname, '../../packages/contracts');
const target = resolve(import.meta.dirname, '../node_modules/@sosyospark/contracts');
for (const directory of [source, target]) {
  if (
    !existsSync(directory) ||
    lstatSync(directory).isSymbolicLink() ||
    JSON.parse(readFileSync(resolve(directory, 'package.json'), 'utf8')).name !==
      '@sosyospark/contracts'
  )
    throw new Error('Expected local shared contracts package');
}
if (!existsSync(resolve(source, 'dist/mobile-store.js')))
  throw new Error('Build the shared contracts from this source package first');
cpSync(resolve(source, 'dist'), resolve(target, 'dist'), {
  recursive: true,
  dereference: false,
  filter: (src, dest) => {
    const stat = lstatSync(src);
    if (stat.isSymbolicLink()) throw new Error('Contract build links are refused');
    return stat.isDirectory() || !existsSync(dest) || !readFileSync(src).equals(readFileSync(dest));
  },
});
