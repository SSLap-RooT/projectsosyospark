import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { packageSource } from '../scripts/package-source.mjs';
import { allowedPackagePath, verifySourcePackage } from '../scripts/check-source-package.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'ss-mobile-package-'));
  const repo = join(root, 'source');
  mkdirSync(repo);
  const git = (...args) =>
    execFileSync('git', ['-c', 'core.hooksPath=', ...args], { cwd: repo, stdio: 'pipe' });
  git('init');
  for (const name of [
    'mobile/App.tsx',
    'mobile/Publish-Mobile.ps1',
    'mobile/pnpm-lock.yaml',
    'mobile/modules/sosyospark-updates/android/build.gradle',
    'mobile/modules/sosyospark-updates/android/src/main/AndroidManifest.xml',
    'mobile/modules/sosyospark-updates/android/src/main/java/expo/modules/sosyosparkupdates/SosyoSparkUpdatesModule.kt',
    'mobile/modules/sosyospark-updates/expo-module.config.json',
    'mobile/modules/sosyospark-billing/android/build.gradle',
    'mobile/modules/sosyospark-billing/android/src/main/java/expo/modules/sosyosparkbilling/SosyoSparkBillingModule.kt',
    'packages/contracts/package.json',
    'apps/web/src/page.tsx',
    'mobile/google-services.json',
  ]) {
    mkdirSync(join(repo, name, '..'), { recursive: true });
    writeFileSync(join(repo, name), name.endsWith('.json') ? '{}' : 'fixture');
  }
  git('add', '.');
  git(
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'user.name=Fixture',
    'commit',
    '-qm',
    'fixture',
  );
  for (const name of ['index.js', 'index.d.ts']) {
    mkdirSync(join(repo, 'packages/contracts/dist'), { recursive: true });
    writeFileSync(join(repo, 'packages/contracts/dist', name), 'export {};');
  }
  return {
    root,
    repo,
    output: join(root, 'package'),
    git,
    build: () =>
      packageSource({
        repositoryRoot: repo,
        outputRoot: join(root, 'package'),
        sourceCI: {
          conclusion: 'success',
          url: 'https://github.com/SSLap-RooT/projectsosyospark/actions/runs/1',
          headSha: git('rev-parse', 'HEAD').toString().trim(),
        },
      }),
  };
}

test('portable package contains contracts and exact source while excluding web and local Firebase files', () => {
  const f = fixture();
  try {
    const manifest = f.build();
    assert.equal(manifest.sourceCommit, f.git('rev-parse', 'HEAD').toString().trim());
    assert.equal(
      verifySourcePackage(join(f.output, 'mobile-source-manifest.json')).sourceCommit,
      manifest.sourceCommit,
    );
    assert.ok(!existsSync(join(f.output, 'apps')));
    assert.ok(!existsSync(join(f.output, 'mobile/google-services.json')));
    assert.ok(existsSync(join(f.output, 'mobile/modules/sosyospark-billing/android/build.gradle')));
    assert.ok(
      existsSync(
        join(
          f.output,
          'mobile/modules/sosyospark-billing/android/src/main/java/expo/modules/sosyosparkbilling/SosyoSparkBillingModule.kt',
        ),
      ),
    );
    assert.equal(manifest.androidBuildPerformed, false);
    assert.equal(manifest.serverDeploymentPerformed, false);
    writeFileSync(join(f.output, 'mobile/App.tsx'), 'mixed old source');
    assert.throws(
      () => verifySourcePackage(join(f.output, 'mobile-source-manifest.json')),
      /differs/,
    );
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('path traversal, private files and generated build directories are refused', () => {
  for (const name of [
    '../secret',
    'mobile/../../secret',
    'mobile/C:/secret',
    'mobile\\secret',
    'mobile/.env',
    'mobile/google-services.json',
    'mobile/upload.jks',
    'mobile/android/build/file',
    'mobile/modules/sosyospark-updates/android/build/compiled.class',
    'mobile/modules/sosyospark-updates/android/src/main/java/expo/modules/sosyosparkbilling/Mismatch.kt',
    'mobile/modules/sosyospark-billing/android/build/compiled.class',
    'mobile/modules/sosyospark-billing/android/.cxx/compiled.o',
    'packages/contracts/node_modules/file',
  ])
    assert.equal(allowedPackagePath(name), false, name);
});

test('server credentials in tracked files abort packaging without leaving an output archive', () => {
  const f = fixture();
  try {
    writeFileSync(
      join(f.repo, 'mobile/credential.json'),
      JSON.stringify({ type: 'service_account', private_key: 'fixture' }),
    );
    f.git('add', '.');
    f.git(
      '-c',
      'user.email=fixture@example.invalid',
      '-c',
      'user.name=Fixture',
      'commit',
      '-qm',
      'credential fixture',
    );
    assert.throws(f.build, /credentials/);
    assert.equal(existsSync(f.output), false);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});
