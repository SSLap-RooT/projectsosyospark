import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectBundle } from '../scripts/verify-bundle.mjs';

function fixture({ alignment = 16384n, signed = true, arm64 = true } = {}) {
  const elf = Buffer.alloc(120);
  elf.writeUInt32LE(0x464c457f);
  elf[4] = 2;
  elf[5] = 1;
  elf.writeBigUInt64LE(64n, 32);
  elf.writeUInt16LE(56, 54);
  elf.writeUInt16LE(1, 56);
  elf.writeUInt32LE(1, 64);
  elf.writeBigUInt64LE(alignment, 112);
  const entries = [
    ['base/manifest/AndroidManifest.xml', Buffer.from('manifest')],
    ['BundleConfig.pb', Buffer.from('config')],
    [`base/lib/${arm64 ? 'arm64-v8a' : 'armeabi-v7a'}/libexample.so`, elf],
  ];
  if (signed)
    entries.push(
      ['META-INF/UPLOAD.SF', Buffer.from('signature-presence fixture')],
      ['META-INF/UPLOAD.RSA', Buffer.from('not a real certificate')],
    );
  const locals = [],
    directory = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const fileName = Buffer.from(name),
      local = Buffer.alloc(30),
      central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(fileName.length, 26);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(fileName.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, fileName, data);
    directory.push(central, fileName);
    offset += local.length + fileName.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...directory, end]);
}
test('reports ELF alignment separately from APK/device verification', () => {
  const result = inspectBundle(fixture());
  assert.equal(result.elf64LibrariesChecked, 1);
  assert.equal(result.deviceTests, 'not performed');
  // Signature presence fixtures deliberately do not substitute for jarsigner verification.
  assert.match(result.apkZipAlignment, /requires/);
});
test('rejects a library linked for 4 KB pages', () =>
  assert.throws(() => inspectBundle(fixture({ alignment: 4096n })), /16 KB/));
test('rejects a missing signature and a 32-bit-only bundle', () => {
  assert.throws(() => inspectBundle(fixture({ signed: false })), /signature/);
  assert.throws(() => inspectBundle(fixture({ arm64: false })), /arm64/);
});
test('rejects a file renamed to .aab without an Android bundle', () =>
  assert.throws(() => inspectBundle(Buffer.from('not an AAB')), /ZIP/));
