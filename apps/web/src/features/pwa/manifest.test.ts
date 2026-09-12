import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('web app manifest', () => {
  it('declares SosyoSpark standalone PWA essentials', () => {
    const manifestPath = path.resolve(__dirname, '../../../public/manifest.webmanifest');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      name: string;
      short_name: string;
      display: string;
      orientation: string;
      icons: Array<{ src: string; purpose?: string }>;
    };

    expect(manifest.name).toBe('SosyoSpark');
    expect(manifest.short_name).toBe('SosyoSpark');
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('portrait-primary');
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
    expect(manifest.icons.some((icon) => icon.src.includes('icon-192'))).toBe(true);
  });
});
