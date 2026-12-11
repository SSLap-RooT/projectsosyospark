import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function firebaseConfigSummary(config, expectedPackage = 'com.sosyospark.app') {
  if (
    !config ||
    typeof config !== 'object' ||
    config.private_key ||
    config.type === 'service_account'
  ) {
    throw new Error('Expected Android google-services.json, not server credentials');
  }
  const info = config.project_info;
  if (
    !info ||
    typeof info.project_id !== 'string' ||
    !/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(info.project_id) ||
    typeof info.project_number !== 'string' ||
    !/^\d+$/.test(info.project_number)
  )
    throw new Error('Invalid Firebase project identifiers');
  const matches = Array.isArray(config.client)
    ? config.client.filter(
        (client) => client?.client_info?.android_client_info?.package_name === expectedPackage,
      )
    : [];
  if (matches.length !== 1)
    throw new Error('Expected exactly one matching Android package configuration');
  const client = matches[0];
  const appId = client.client_info.mobilesdk_app_id;
  if (
    typeof appId !== 'string' ||
    !new RegExp(`^1:${info.project_number}:android:[a-f0-9]+$`, 'i').test(appId)
  )
    throw new Error('Firebase app ID does not match the sender/project number');
  if (
    !Array.isArray(client.api_key) ||
    !client.api_key.some((key) => typeof key?.current_key === 'string' && key.current_key.trim())
  )
    throw new Error('Firebase client API key is missing');
  return {
    projectId: info.project_id,
    projectNumber: info.project_number,
    packageName: expectedPackage,
    applicationId: appId,
  };
}

export function readFirebaseConfig(file) {
  return firebaseConfigSummary(JSON.parse(readFileSync(file, 'utf8')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file =
      process.argv[2] ??
      process.env.SOSYO_GOOGLE_SERVICES_FILE ??
      resolve(import.meta.dirname, '../google-services.json');
    console.log(JSON.stringify(readFirebaseConfig(file), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Firebase config check failed');
    process.exitCode = 1;
  }
}
