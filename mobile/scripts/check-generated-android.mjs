import { checkGeneratedIcons } from './check-generated-icons.mjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readFirebaseConfig } from './firebase-config.mjs';

const root = resolve(import.meta.dirname, '..');
try {
  const source = readFirebaseConfig(
    resolve(process.env.SOSYO_GOOGLE_SERVICES_FILE ?? resolve(root, 'google-services.json')),
  );
  const generated = readFirebaseConfig(resolve(root, 'android/app/google-services.json'));
  if (source.applicationId !== generated.applicationId || source.projectId !== generated.projectId)
    throw new Error('Generated Android Firebase config differs from the selected project');
  const gradle = readFileSync(resolve(root, 'android/app/build.gradle'), 'utf8');
  if (!gradle.includes('com.google.gms.google-services'))
    throw new Error('Google Services Gradle plugin is missing');
  if (!/signingConfig\s+signingConfigs\.release\b/.test(gradle))
    throw new Error('Upload signing configuration is missing');
  if (!/applicationId\s+["']com\.sosyospark\.app["']/.test(gradle))
    throw new Error('Android applicationId does not match Firebase');
  checkGeneratedIcons(resolve(root, 'android/app/src/main'));
  const manifest = readFileSync(resolve(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  if (!manifest.includes('android.permission.POST_NOTIFICATIONS'))
    throw new Error('Android notification permission is missing');
  console.log(
    JSON.stringify(
      {
        status: 'ANDROID_PROJECT_GENERATED',
        projectId: source.projectId,
        packageName: source.packageName,
        androidBuildPerformed: false,
        notificationDeliveryTested: false,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Generated Android validation failed');
  process.exitCode = 1;
}
