import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

export function inspectBundle(buffer) {
  let end = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('ZIP end record missing');
  const count = buffer.readUInt16LE(end + 10);
  let cursor = buffer.readUInt32LE(end + 16);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50)
      throw new Error('Invalid ZIP central directory');
    const method = buffer.readUInt16LE(cursor + 10),
      size = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28),
      extraLength = buffer.readUInt16LE(cursor + 30),
      commentLength = buffer.readUInt16LE(cursor + 32);
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    const offset = buffer.readUInt32LE(cursor + 42);
    files.set(name, { method, size, offset });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  if (!files.has('base/manifest/AndroidManifest.xml') || !files.has('BundleConfig.pb'))
    throw new Error('Not an Android App Bundle');
  if (
    ![...files.keys()].some((name) => /^META-INF\/[^/]+\.SF$/i.test(name)) ||
    ![...files.keys()].some((name) => /^META-INF\/[^/]+\.(RSA|DSA|EC)$/i.test(name))
  )
    throw new Error('Missing upload signature');
  let checked = 0;
  for (const [name, entry] of files) {
    if (!/^base\/lib\/(arm64-v8a|x86_64)\/[^/]+\.so$/.test(name)) continue;
    if (buffer.readUInt32LE(entry.offset) !== 0x04034b50)
      throw new Error('Invalid ZIP local header');
    const start =
      entry.offset +
      30 +
      buffer.readUInt16LE(entry.offset + 26) +
      buffer.readUInt16LE(entry.offset + 28);
    const raw = buffer.subarray(start, start + entry.size);
    const elf =
      entry.method === 0
        ? raw
        : entry.method === 8
          ? inflateRawSync(raw, { maxOutputLength: 256 * 1024 ** 2 })
          : null;
    if (
      !elf ||
      elf.length < 64 ||
      elf.readUInt32LE(0) !== 0x464c457f ||
      elf[4] !== 2 ||
      elf[5] !== 1
    )
      throw new Error(`Invalid ELF64 library: ${name}`);
    const headers = Number(elf.readBigUInt64LE(32)),
      length = elf.readUInt16LE(54),
      number = elf.readUInt16LE(56);
    let loads = 0;
    for (let i = 0; i < number; i++) {
      const h = headers + i * length;
      if (length < 56 || h + 56 > elf.length)
        throw new Error(`Invalid ELF program headers: ${name}`);
      if (elf.readUInt32LE(h) !== 1) continue;
      loads++;
      if (
        elf.readBigUInt64LE(h + 48) < 16384n ||
        (elf.readBigUInt64LE(h + 8) - elf.readBigUInt64LE(h + 16)) % 16384n !== 0n
      )
        throw new Error(`ELF requires rebuilding for 16 KB pages: ${name}`);
    }
    if (!loads) throw new Error(`ELF has no loadable segments: ${name}`);
    checked++;
  }
  if (![...files.keys()].some((name) => /^base\/lib\/arm64-v8a\/.+\.so$/.test(name)))
    throw new Error('Missing arm64-v8a libraries');
  return {
    signedArchiveEntries: true,
    elf64LibrariesChecked: checked,
    apkZipAlignment: 'requires bundletool/APK verification',
    deviceTests: 'not performed',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(inspectBundle(readFileSync(process.argv[2])), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Bundle inspection failed');
    process.exitCode = 1;
  }
}
