import { describe, expect, it } from 'vitest';
import { resolveUploadMime } from './upload-mime';

function fileOf(name: string, type: string): File {
  return new File([new Uint8Array(1)], name, { type });
}

function bytes(...values: number[]): Uint8Array {
  const padded = new Uint8Array(Math.max(values.length, 16));
  padded.set(values);
  return padded;
}

function ascii(text: string, at = 0): Uint8Array {
  const out = new Uint8Array(16);
  for (let index = 0; index < text.length; index += 1) {
    out[at + index] = text.charCodeAt(index);
  }
  return out;
}

describe('resolveUploadMime', () => {
  it('sunucunun kabul ettiği tarayıcı türünü korur', () => {
    expect(resolveUploadMime(fileOf('photo.webp', 'image/webp'), bytes())).toBe('image/webp');
  });

  it('image/jpg değerini image/jpeg olarak düzeltir', () => {
    expect(resolveUploadMime(fileOf('IMG_0001.jpg', 'image/jpg'), bytes())).toBe('image/jpeg');
  });

  it('boş türü dosya uzantısından çözer', () => {
    expect(resolveUploadMime(fileOf('IMG_0001.HEIC', ''), bytes())).toBe('image/heic');
    expect(resolveUploadMime(fileOf('clip.MOV', ''), bytes())).toBe('video/quicktime');
  });

  it('uzantı yoksa sihirli baytlara bakar', () => {
    expect(resolveUploadMime(fileOf('blob', ''), ascii('\x89PNG\r\n\x1a\n'))).toBe('image/png');
  });

  it('HEIC kapsayıcısını marka üzerinden tanır', () => {
    const heic = ascii('ftypheic', 4);
    expect(resolveUploadMime(fileOf('blob', ''), heic)).toBe('image/heic');
  });

  it('MP4 kapsayıcısını video olarak ayırır', () => {
    const mp4 = ascii('ftypisom', 4);
    expect(resolveUploadMime(fileOf('blob', ''), mp4)).toBe('video/mp4');
  });

  it('tanınmayan dosyada null döner', () => {
    expect(resolveUploadMime(fileOf('blob', ''), bytes(1, 2, 3))).toBeNull();
  });
});
