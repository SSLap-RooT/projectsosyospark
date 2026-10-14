/**
 * İstemci tarafı video sıkıştırma (MediaRecorder tabanlı).
 *
 * Kullanıcı "videolar sıkıştırılsın" istedi; sunucuda ffmpeg yok, bu yüzden
 * sıkıştırma yüklemeden önce tarayıcıda yapılır. Desteklenmeyen tarayıcılarda
 * orijinal dosya aynen döndürülür; sunucu süre/boyut doğrulaması her durumda
 * geçerlidir.
 */

/** Sıkıştırılmış çıktının hedef üst sınırı (bit/saniye). */
const TARGET_VIDEO_BITRATE = 1_200_000;
const TARGET_AUDIO_BITRATE = 96_000;

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const candidate of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      continue;
    }
  }
  return '';
}

/**
 * Videoyu en fazla `maxSeconds` süreyle ve hedef bit hızında WebM'e çevirir.
 * Sıkıştırma mümkün değilse veya başarısız olursa orijinal dosyayı döndürür.
 */
export async function compressVideoForUpload(
  file: File,
  maxSeconds: number,
): Promise<{ file: File; compressed: boolean }> {
  const mimeType = pickMimeType();
  if (!mimeType || typeof document === 'undefined') return { file, compressed: false };
  try {
    return await new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.muted = true;
      (video as HTMLVideoElement & { playsInline?: boolean }).playsInline = true;
      video.preload = 'auto';
      video.src = url;
      const fail = () => {
        URL.revokeObjectURL(url);
        resolve({ file, compressed: false });
      };
      video.onerror = fail;
      video.onloadedmetadata = () => {
        try {
          const duration = Number.isFinite(video.duration) ? video.duration : maxSeconds;
          const captureDuration = Math.min(Math.max(duration, 0.1), maxSeconds);
          const stream =
            (
              video as HTMLVideoElement & {
                captureStream?: () => MediaStream;
                mozCaptureStream?: () => MediaStream;
              }
            ).captureStream?.() ??
            (
              video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }
            ).mozCaptureStream?.();
          if (!stream) {
            fail();
            return;
          }
          const recorder = new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: TARGET_VIDEO_BITRATE,
            audioBitsPerSecond: TARGET_AUDIO_BITRATE,
          });
          const chunks: Blob[] = [];
          recorder.ondataavailable = (event: BlobEvent) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
          };
          recorder.onerror = fail;
          recorder.onstop = () => {
            URL.revokeObjectURL(url);
            if (chunks.length === 0) {
              resolve({ file, compressed: false });
              return;
            }
            const blob = new Blob(chunks, { type: 'video/webm' });
            // Sıkıştırılmış çıktı orijinalden büyükse orijinali koru.
            if (blob.size >= file.size) {
              resolve({ file, compressed: false });
              return;
            }
            const base = file.name.replace(/\.[a-z0-9]+$/i, '') || 'video';
            resolve({
              file: new File([blob], `${base}.webm`, { type: 'video/webm' }),
              compressed: true,
            });
          };
          const stopAt = window.setTimeout(
            () => {
              try {
                if (recorder.state !== 'inactive') recorder.stop();
              } catch {
                /* yoksay */
              }
              try {
                video.pause();
              } catch {
                /* yoksay */
              }
            },
            captureDuration * 1000 + 500,
          );
          video.onended = () => {
            window.clearTimeout(stopAt);
            try {
              if (recorder.state !== 'inactive') recorder.stop();
            } catch {
              /* yoksay */
            }
          };
          video.currentTime = 0;
          let started = false;
          const startRecorder = () => {
            if (started) return;
            started = true;
            try {
              if (recorder.state === 'inactive') recorder.start(250);
            } catch {
              /* yoksay */
            }
          };
          const onPlaying = () => {
            video.removeEventListener('playing', onPlaying);
            startRecorder();
          };
          video.addEventListener('playing', onPlaying);
          const play = video.play();
          if (play && typeof play.catch === 'function') {
            play.then(startRecorder).catch(fail);
            return;
          }
          startRecorder();
        } catch {
          fail();
        }
      };
    });
  } catch {
    return { file, compressed: false };
  }
}
