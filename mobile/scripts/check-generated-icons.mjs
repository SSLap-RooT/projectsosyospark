import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Check generated resources, since stale prebuilds can keep a template launcher.
export function checkGeneratedIcons(main) {
  const requireText = (file, fragment) => {
    if (!readFileSync(join(main, file), 'utf8').includes(fragment))
      throw new Error(`Missing Android icon reference in ${file}: ${fragment}`);
  };
  for (const [field, name] of [
    ['icon', 'ic_launcher'],
    ['roundIcon', 'ic_launcher_round'],
  ]) {
    requireText('AndroidManifest.xml', `android:${field}="@mipmap/${name}"`);
    const adaptive = 'res/mipmap-anydpi-v26/' + name + '.xml';
    requireText(adaptive, '@mipmap/ic_launcher_foreground');
    requireText(adaptive, '@mipmap/ic_launcher_monochrome');
  }
  for (const [key, name] of [
    ['com.google.firebase.messaging.default_notification_icon', 'notification_icon'],
    ['expo.modules.notifications.default_notification_icon', 'notification_icon'],
    ['expo.modules.notifications.large_notification_icon', 'notification_large_icon'],
  ])
    requireText(
      'AndroidManifest.xml',
      `android:name="${key}" android:resource="@drawable/${name}"`,
    );
  requireText('res/values/styles.xml', '@drawable/sosyospark_launch');
  requireText('res/drawable/sosyospark_launch.xml', '@mipmap/ic_launcher');
  for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
    for (const suffix of ['', '_round', '_foreground', '_monochrome']) {
      const file = join(main, 'res', 'mipmap-' + density, 'ic_launcher' + suffix + '.webp');
      if (!statSync(file).size) throw new Error('Empty launcher icon: ' + file);
    }
    for (const name of ['notification_icon', 'notification_large_icon']) {
      const png = readFileSync(join(main, 'res', 'drawable-' + density, name + '.png'));
      if (png.length < 33 || png.readUInt32BE(16) !== png.readUInt32BE(20))
        throw new Error('Invalid Android notification icon: ' + name);
    }
  }
}
