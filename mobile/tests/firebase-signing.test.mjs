import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { firebaseConfigSummary } from '../scripts/firebase-config.mjs';
const { addUploadSigning } = createRequire(import.meta.url)('../plugins/upload-signing.cjs');

const config = () => ({
  project_info: { project_id: 'sosyospark', project_number: '942408798884' },
  client: [
    {
      client_info: {
        mobilesdk_app_id: '1:942408798884:android:965d815231cad09fa94c31',
        android_client_info: { package_name: 'com.sosyospark.app' },
      },
      api_key: [{ current_key: 'client-key-should-not-be-printed' }],
    },
  ],
});

test('binds Android application, project and sender number without returning the API key', () => {
  const result = firebaseConfigSummary(config());
  assert.equal(result.projectId, 'sosyospark');
  assert.equal(result.packageName, 'com.sosyospark.app');
  assert.ok(!JSON.stringify(result).includes('client-key'));
});
test('rejects mismatched sender numbers', () => {
  const data = config();
  data.project_info.project_number = '1234';
  assert.throws(() => firebaseConfigSummary(data), /sender/);
});
test('rejects another Android app and ambiguous duplicate clients', () => {
  const data = config();
  data.client[0].client_info.android_client_info.package_name = 'com.another.app';
  assert.throws(() => firebaseConfigSummary(data), /matching Android/);
  const duplicate = config();
  duplicate.client.push(duplicate.client[0]);
  assert.throws(() => firebaseConfigSummary(duplicate), /exactly one/);
});
test('rejects server credentials and missing client API keys', () => {
  assert.throws(
    () => firebaseConfigSummary({ type: 'service_account', private_key: 'DO_NOT_SHIP' }),
    /server credentials/,
  );
  const data = config();
  data.client[0].api_key = [];
  assert.throws(() => firebaseConfigSummary(data), /API key/);
});

const template = `android {
 signingConfigs { debug { storeFile file('debug.keystore') } }
 buildTypes {
  debug { signingConfig signingConfigs.debug }
  release {
   // A generated template may include a comment here.
   // Keep this explanatory comment.
   signingConfig signingConfigs.debug
   minifyEnabled true
  }
 }
}`;
test('uses the upload key in release while preserving debug signing and template comments', () => {
  const result = addUploadSigning(template);
  assert.equal((result.match(/signingConfig signingConfigs.debug/g) ?? []).length, 1);
  assert.equal((result.match(/signingConfig signingConfigs.release/g) ?? []).length, 1);
  assert.ok(result.includes('// Keep this explanatory comment.'));
  assert.ok(result.includes('minifyEnabled true'));
  assert.ok(result.includes("System.getenv('SOSYO_UPLOAD_STORE_PASSWORD')"));
});
test('upload signing configuration is idempotent', () => {
  const result = addUploadSigning(template);
  assert.equal(addUploadSigning(result), result);
});
test('refuses unknown templates and an altered release signing block', () => {
  assert.throws(() => addUploadSigning('android { buildTypes {} }'), /Review/);
  assert.throws(
    () =>
      addUploadSigning(
        addUploadSigning(template).replace(
          'signingConfig signingConfigs.release',
          'signingConfig signingConfigs.debug',
        ),
      ),
    /changed/,
  );
});
test('supports block comments between a release block and signing statement', () => {
  const source = template.replace(
    '// A generated template may include a comment here.',
    '/* template comment */',
  );
  assert.ok(addUploadSigning(source).includes('signingConfig signingConfigs.release'));
});
