import { describe, expect, it, vi } from 'vitest';
import { compressVideoForUpload } from './compress-video';

function makeFile(name = 'clip.mp4', type = 'video/mp4', size = 1024): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe('compressVideoForUpload', () => {
  it('orijinal dosyayı döndürür (MediaRecorder yoksa)', async () => {
    const file = makeFile();
    const result = await compressVideoForUpload(file, 15);
    expect(result.file).toBe(file);
    expect(result.compressed).toBe(false);
  });

  it('MediaRecorder desteklenmeyen tür bildirirse orijinali korur', async () => {
    const file = makeFile();
    vi.stubGlobal(
      'MediaRecorder',
      class {
        static isTypeSupported(): boolean {
          return false;
        }
      },
    );
    try {
      const result = await compressVideoForUpload(file, 15);
      expect(result.file).toBe(file);
      expect(result.compressed).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
