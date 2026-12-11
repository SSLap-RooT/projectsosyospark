import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  lstatSync,
  renameSync,
  rmSync,
  existsSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { allowedPackagePath, verifySourcePackage } from './check-source-package.mjs';

export function packageSource({ repositoryRoot, outputRoot, sourceCI }) {
  if (
    sourceCI?.conclusion !== 'success' ||
    !/^https:\/\/github\.com\/SSLap-RooT\/projectsosyospark\/actions\/runs\/\d+$/.test(sourceCI.url)
  )
    throw new Error('Successful exact-source CI evidence required');
  if (existsSync(outputRoot)) throw new Error('Package output already exists');
  const git = (...args) => execFileSync('git', args, { cwd: repositoryRoot });
  const sourceCommit = git('rev-parse', 'HEAD').toString().trim();
  if (sourceCI.headSha !== sourceCommit) throw new Error('CI and source commit identities differ');
  const files = new Map();
  const records = git('ls-tree', '-rz', sourceCommit, '--', 'mobile', 'packages/contracts')
    .toString()
    .split('\0');
  for (const record of records.filter(Boolean)) {
    const [header, name] = record.split('\t');
    if (!allowedPackagePath(name)) continue;
    const [mode, kind, object] = header.split(' ');
    if (kind !== 'blob' || !['100644', '100755'].includes(mode))
      throw new Error('Source links and special files are refused');
    files.set(name, git('cat-file', 'blob', object));
  }
  const dist = join(repositoryRoot, 'packages/contracts/dist');
  function addDist(folder) {
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, item.name);
      if (item.isDirectory()) addDist(path);
      else if (item.isFile() && !lstatSync(path).isSymbolicLink()) {
        const relative = path.slice(dist.length).replaceAll('\\', '/');
        files.set('packages/contracts/dist' + relative, readFileSync(path));
      } else throw new Error('Contract build links and special files are refused');
    }
  }
  addDist(dist);
  if (files.has('mobile/RELEASE_WINDOWS.md'))
    files.set('BUILD_MOBILE_README.txt', files.get('mobile/RELEASE_WINDOWS.md'));
  mkdirSync(dirname(outputRoot), { recursive: true });
  const temporary = mkdtempSync(join(dirname(outputRoot), '.mobile-package-'));
  try {
    const hashes = {};
    for (const [name, bytes] of files) {
      if (
        !allowedPackagePath(name) ||
        /^-----BEGIN (?:RSA |EC )?PRIVATE KEY-----\r?$/m.test(bytes.toString())
      )
        throw new Error('Unsafe source package content');
      if (name.endsWith('.json')) {
        const data = JSON.parse(bytes.toString());
        if (data?.type === 'service_account' || Object.hasOwn(data ?? {}, 'private_key'))
          throw new Error('Server credentials are refused');
      }
      const target = join(temporary, name);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes, { flag: 'wx' });
      hashes[name] = createHash('sha256').update(bytes).digest('hex');
    }
    const manifest = {
      schemaVersion: 1,
      repository: 'SSLap-RooT/projectsosyospark',
      sourceCommit,
      sourceCI,
      files: hashes,
      androidBuildPerformed: false,
      googlePlayApproved: false,
      serverDeploymentPerformed: false,
      firebaseClientConfigIncluded: false,
    };
    writeFileSync(
      join(temporary, 'mobile-source-manifest.json'),
      JSON.stringify(manifest, null, 2) + '\n',
    );
    verifySourcePackage(join(temporary, 'mobile-source-manifest.json'));
    renameSync(temporary, outputRoot);
    return manifest;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [destination, ciUrl, headSha] = process.argv.slice(2);
    const manifest = packageSource({
      repositoryRoot: resolve(import.meta.dirname, '../..'),
      outputRoot: resolve(destination),
      sourceCI: { conclusion: 'success', url: ciUrl, headSha },
    });
    console.log(`MOBILE_SOURCE_PACKAGE_READY: ${manifest.sourceCommit}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Source packaging failed');
    process.exitCode = 1;
  }
}
