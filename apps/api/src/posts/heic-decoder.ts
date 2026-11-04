import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';

const execFileAsync = promisify(execFile);
const ffmpegPath = ffmpegStatic as unknown as string | null;

/**
 * The bundled sharp build carries libheif without an HEVC decoder, so it can
 * parse a HEIC container but cannot decode its pixels. The bundled ffmpeg does
 * decode HEVC, so phone photos are converted to JPEG here and handed to sharp,
 * which then does the usual strip/resize/WebP work.
 */
export async function decodeHeicToJpeg(input: Buffer): Promise<Buffer> {
  if (!ffmpegPath) throw new Error('MEDIA_PROCESSOR_UNAVAILABLE');
  const directory = await mkdtemp(join(tmpdir(), 'sosyospark-heic-'));
  try {
    const inputPath = join(directory, 'source.heic');
    const outputPath = join(directory, 'decoded.jpg');
    await writeFile(inputPath, input, { flag: 'wx' });
    await execFileAsync(
      ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        // HEIC may hold a grid of tiles; ffmpeg stitches them for us.
        '-i',
        inputPath,
        '-frames:v',
        '1',
        '-update',
        '1',
        '-q:v',
        '2',
        '-y',
        outputPath,
      ],
      { timeout: 30_000, maxBuffer: 1024 * 1024 },
    );
    const decoded = await readFile(outputPath);
    if (!decoded.length) throw new Error('MEDIA_IMAGE_DECODE_FAILED');
    return decoded;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('MEDIA_')) throw error;
    throw new Error('MEDIA_IMAGE_DECODE_FAILED');
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}
