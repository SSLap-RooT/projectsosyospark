import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { passportShareMetadata } from './share-metadata';

describe('public passport share preview', () => {
  it('advertises a crawler-readable branded PNG without account-specific images or names', () => {
    const metadata = passportShareMetadata;
    expect(metadata.title).toBe('Sosyal Pasaport');
    const graph = metadata.openGraph as {
      images: { url: string; width: number; height: number }[];
    };
    expect(graph.images).toHaveLength(1);
    const image = graph.images[0]!;
    expect(image.url).toBe('/share/sosyospark-logo-v1.png');
    expect(image.width).toBe(512);
    expect(image.height).toBe(512);
    const png = readFileSync(resolve('public', image.url.slice(1)));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(512);
    expect(png.readUInt32BE(20)).toBe(512);
    expect(JSON.stringify(graph)).not.toContain('/avatar');
  });
});
