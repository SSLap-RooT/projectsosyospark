import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';

const execFileAsync = promisify(execFile);
const ffmpegPath = ffmpegStatic as unknown as string | null;

export type OptimizedVideo = {
  buffer: Buffer;
  mimeType: 'video/mp4';
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
};

export const VIDEO_UPLOAD_MIME_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/x-flv',
  'application/x-flv',
] as const;

type ProbeResult = {
  format?: { duration?: string };
  streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
};

/** Validates the real container, enforces duration, and normalizes to compact H.264/AAC MP4. */
export async function optimizeVideo(
  input: Buffer,
  limits: { maxSeconds: number; maxBytes: number },
  declaredMimeType: string,
): Promise<OptimizedVideo> {
  if (!input.length) throw new Error('MEDIA_INVALID_SIGNATURE');
  if (input.length > limits.maxBytes) throw new Error('MEDIA_TOO_LARGE');
  if (!VIDEO_UPLOAD_MIME_TYPES.some((mime) => mime === declaredMimeType)) {
    throw new Error('MEDIA_UNSUPPORTED_TYPE');
  }
  assertContainerSignature(input, declaredMimeType);
  if (!ffmpegPath || !ffprobeStatic.path) throw new Error('MEDIA_PROCESSOR_UNAVAILABLE');

  const directory = await mkdtemp(join(tmpdir(), 'sosyospark-video-'));
  const inputPath = join(directory, `source.${extensionForMime(declaredMimeType)}`);
  const outputPath = join(directory, 'optimized.mp4');
  try {
    await writeFile(inputPath, input, { flag: 'wx' });
    const source = await probe(inputPath);
    if (!Number.isFinite(source.durationSeconds) || source.durationSeconds <= 0) {
      throw new Error('MEDIA_DURATION_INVALID');
    }
    if (source.durationSeconds > limits.maxSeconds) throw new Error('MEDIA_DURATION_EXCEEDED');
    if (!source.width || !source.height) throw new Error('MEDIA_VIDEO_STREAM_MISSING');

    await execFileAsync(
      ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        inputPath,
        '-map',
        '0:v:0',
        '-map',
        '0:a:0?',
        '-vf',
        "scale=w='min(1920,iw)':h='min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '27',
        // 180 s at 2000k ≈ 45 MiB, which stays under the 50 MiB output cap.
        '-maxrate',
        '2000k',
        '-bufsize',
        '4000k',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-ac',
        '2',
        '-movflags',
        '+faststart',
        '-map_metadata',
        '-1',
        '-y',
        outputPath,
      ],
      { timeout: 120_000, maxBuffer: 2 * 1024 * 1024 },
    );

    const output = await readFile(outputPath);
    if (!output.length || output.length > limits.maxBytes) throw new Error('MEDIA_TOO_LARGE');
    const result = await probe(outputPath);
    if (!result.width || !result.height || result.durationSeconds > limits.maxSeconds + 0.1) {
      throw new Error('MEDIA_TRANSCODE_INVALID');
    }
    return {
      buffer: output,
      mimeType: 'video/mp4',
      durationSeconds: result.durationSeconds,
      width: result.width,
      height: result.height,
      hasAudio: result.hasAudio,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('MEDIA_')) throw error;
    throw new Error('MEDIA_TRANSCODE_FAILED');
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function probe(
  path: string,
): Promise<{ durationSeconds: number; width: number; height: number; hasAudio: boolean }> {
  const { stdout } = await execFileAsync(
    ffprobeStatic.path,
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration:stream=codec_type,width,height',
      '-of',
      'json',
      path,
    ],
    { timeout: 30_000, maxBuffer: 1024 * 1024 },
  );
  const parsed = JSON.parse(stdout) as ProbeResult;
  const video = parsed.streams?.find((stream) => stream.codec_type === 'video');
  return {
    durationSeconds: Number(parsed.format?.duration ?? 0),
    width: Number(video?.width ?? 0),
    height: Number(video?.height ?? 0),
    hasAudio: parsed.streams?.some((stream) => stream.codec_type === 'audio') ?? false,
  };
}

function assertContainerSignature(input: Buffer, mimeType: string): void {
  const isoBmff = input.length >= 12 && input.subarray(4, 8).toString('ascii') === 'ftyp';
  const flv = input.length >= 3 && input.subarray(0, 3).toString('ascii') === 'FLV';
  if (mimeType.includes('flv') ? !flv : !isoBmff) throw new Error('MEDIA_MIME_MISMATCH');
}

function extensionForMime(mimeType: string): 'mp4' | 'mov' | 'flv' {
  if (mimeType === 'video/quicktime') return 'mov';
  if (mimeType.includes('flv')) return 'flv';
  return 'mp4';
}
