import { File, Paths, FileMode } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import * as Sharing from 'expo-sharing';
import { nativeFetch } from './native-fetch';
import { getSession } from './runtime';

/** A document is downloaded only after an explicit tap, then removed after the share dialog. */
export async function sharePrivateDocument(path: string, expectedMime: string) {
  const types: Readonly<Record<string, string>> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const extension = types[expectedMime];
  if (!extension || !(await Sharing.isAvailableAsync())) throw new Error('DOCUMENT_UNAVAILABLE');
  const session = await getSession();
  if (!session) throw new Error('SESSION_REQUIRED');
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 120_000);
  const file = new File(Paths.cache, `sosyospark-document-${Crypto.randomUUID()}.${extension}`);
  let handle: ReturnType<File['open']> | undefined;
  try {
    const response = await nativeFetch(path, { signal: controller.signal });
    const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (
      !response.ok ||
      response.redirected ||
      mime !== expectedMime ||
      !response.body ||
      Number(response.headers.get('content-length')) > 20 * 1024 * 1024
    ) {
      await response.body?.cancel();
      throw new Error('DOCUMENT_UNAVAILABLE');
    }
    await file.create();
    handle = file.open(FileMode.ReadWrite);
    const reader = response.body.getReader();
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        controller.signal.throwIfAborted();
        size += value.byteLength;
        if (size > 20 * 1024 * 1024) throw new Error('DOCUMENT_TOO_LARGE');
        await handle.writeBytes(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    await handle.close();
    handle = undefined;
    const current = await getSession();
    if (!size || current?.token !== session.token) throw new Error('DOCUMENT_UNAVAILABLE');
    await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: 'Belgeyi aç veya paylaş' });
  } finally {
    clearTimeout(timeout);
    await handle?.close();
    if (file.exists) await file.delete();
  }
}
