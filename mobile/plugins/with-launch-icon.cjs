const { withAndroidStyles } = require('expo/config-plugins');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

// Center the actual launcher resource on older Android starting windows too.
module.exports = (config) =>
  withAndroidStyles(config, async (mod) => {
    const theme = mod.modResults.resources.style.find((s) => s.$.name === 'Theme.App.SplashScreen');
    const background = theme?.item?.find((item) => item.$.name === 'android:windowBackground');
    if (!background) throw new Error('Android launch theme is missing');
    background._ = '@drawable/sosyospark_launch';
    const dir = join(mod.modRequest.platformProjectRoot, 'app/src/main/res/drawable');
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, 'sosyospark_launch.xml'),
      `<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background" />
  <item android:gravity="center" android:width="96dp" android:height="96dp" android:drawable="@mipmap/ic_launcher" />
</layer-list>
`,
    );
    return mod;
  });
