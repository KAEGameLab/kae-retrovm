'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { detect, volumeId } = require('../src/iso-detect');

function fakeIso(vol) {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rv-iso-')), 'x.iso');
  const b = Buffer.alloc(18 * 2048);
  const pvd = 16 * 2048; b[pvd] = 1; b.write('CD001', pvd + 1, 'ascii'); b.write(vol.padEnd(32, ' '), pvd + 40, 'ascii');
  b[17 * 2048] = 255; b.write('CD001', 17 * 2048 + 1, 'ascii');
  fs.writeFileSync(f, b); return f;
}

test('ISO 9660 birim adından tanıma', () => {
  assert.strictEqual(volumeId(fakeIso('Ubuntu 24.04.1 LTS amd64')), 'Ubuntu 24.04.1 LTS amd64');
  assert.strictEqual(detect(fakeIso('Ubuntu 24.04.1 LTS amd64')).version, 'Ubuntu');
  assert.strictEqual(detect(fakeIso('Linux Mint 22 Cinnamon 64-bit')).version, 'Linux Mint');
  assert.strictEqual(detect(fakeIso('CCCOMA_X64FRE_TR-TR_DV9')).version, 'Windows 10');
  assert.strictEqual(detect(fakeIso('FreeDOS_1.3')).version, 'FreeDOS');
});

test('dosya adından tanıma ve bilinmeyen', () => {
  assert.strictEqual(detect('/yok/Win11_24H2_Turkish_x64.iso').version, 'Windows 11');
  assert.strictEqual(detect('/yok/FreeBSD-14.1-RELEASE-amd64-disc1.iso').version, 'FreeBSD');
  assert.strictEqual(detect('/yok/rastgele.iso').version, null);
});
