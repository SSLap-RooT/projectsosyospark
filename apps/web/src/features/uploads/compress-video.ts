/**
 * Sıkıştırma sunucuda güvenilir biçimde H.264/AAC MP4 olarak yapılır. Tarayıcı,
 * izin listesinde olmayan geçici bir WebM üretmeden kaynak dosyayı gönderir.
 */
export async function compressVideoForUpload(
  file: File,
  _maxSeconds: number,
): Promise<{ file: File; compressed: boolean }> {
  return { file, compressed: false };
}
