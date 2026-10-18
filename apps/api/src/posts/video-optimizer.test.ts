import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { optimizeVideo } from './video-optimizer.js';

const execFileAsync = promisify(execFile);
const ffmpegPath = ffmpegStatic as unknown as string | null;
let directory = '';
let source = Buffer.alloc(0);

beforeAll(async () => {
  if (!ffmpegPath) throw new Error('ffmpeg-static is unavailable');
  directory = await mkdtemp(join(tmpdir(), 'sosyospark-video-test-'));
  const sourcePath = join(directory, 'source.mp4');
  await execFileAsync(ffmpegPath, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=640x360:rate=24',
    '-t',
    '1',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-y',
    sourcePath,
  ]);
  source = await readFile(sourcePath);
}, 30_000);

afterAll(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

describe('video optimizer', () => {
  it('normalizes an uploaded video to browser-friendly MP4', async () => {
    const result = await optimizeVideo(
      source,
      { maxSeconds: 10, maxBytes: 10 * 1024 * 1024 },
      'video/mp4',
    );

    expect(result.mimeType).toBe('video/mp4');
    expect(result.hasAudio).toBe(false);
    expect(result.durationSeconds).toBeGreaterThan(0.9);
    expect(result.durationSeconds).toBeLessThan(1.1);
    expect(result.width).toBe(640);
    expect(result.height).toBe(360);
    expect(result.buffer.subarray(4, 8).toString('ascii')).toBe('ftyp');
  }, 30_000);

  it('rejects a forged container before invoking the transcoder', async () => {
    await expect(
      optimizeVideo(Buffer.from('<svg/>'), { maxSeconds: 10, maxBytes: 1024 }, 'video/mp4'),
    ).rejects.toThrow('MEDIA_MIME_MISMATCH');
  });

  it('verifies that the normalized output preserves a real audio stream', async () => {
    if (!ffmpegPath) throw new Error('ffmpeg-static is unavailable');
    const path = join(directory, 'audio.mp4');
    await execFileAsync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=320x240:rate=24',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=44100',
      '-t',
      '1',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      '-y',
      path,
    ]);
    const result = await optimizeVideo(
      await readFile(path),
      { maxSeconds: 10, maxBytes: 10 * 1024 * 1024 },
      'video/mp4',
    );
    expect(result.hasAudio).toBe(true);
    expect(result.mimeType).toBe('video/mp4');
  }, 30_000);
});
