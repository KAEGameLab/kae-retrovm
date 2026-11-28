'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { buildQemuCommand, splitArgs, formatFor } = require('../src/qemu-args');
const { defaultsFor } = require('../src/profiles');

const ctx = (over = {}) => ({
  platform: 'win32', hostArch: 'x64', qemuDir: 'C:\\RetroVM\\qemu', accel: 'whpx',
  firmware: { x86_64: { code: 'code.fd', secureCode: 'secure.fd', vars: 'vars.fd' }, aarch64: { code: 'aa.fd', vars: 'aav.fd' } },
  vmDir: 'C:\\VM\\x', ports: { vnc: 10, ws: 5710, qmp: 4444 }, ...over,
});
const vmFor = (version, extra = {}) => ({ id: 'abc', name: 'Test', ...defaultsFor(version), disks: [{ path: 'disk0.qcow2', format: 'qcow2', bus: defaultsFor(version).diskDefaults.bus }], iso: 'kur.iso', ...extra });
const argStr = (c) => c.args.join(' ');

test('Windows 11: q35 + SMM + Secure Boot + WHPX + TPM uyarısı', () => {
  const c = buildQemuCommand(vmFor('Windows 11'), ctx());
  assert.match(c.bin, /qemu-system-x86_64\.exe$/);
  const s = argStr(c);
  assert.match(s, /-machine q35,smm=on/);
  assert.match(s, /-accel whpx,kernel-irqchip=off/);
  assert.match(s, /file=secure\.fd/);
  assert.match(s, /efivars\.qcow2/);
  assert.ok(c.notes.some((n) => /swtpm/.test(n)), 'swtpm yoksa not düşülmeli');
  assert.match(s, /-rtc base=localtime/);
});

test('TPM soketi verilince tpm-tis eklenir', () => {
  const s = argStr(buildQemuCommand(vmFor('Windows 11'), ctx({ tpmSocket: '/tmp/tpm.sock' })));
  assert.match(s, /-tpmdev emulator,id=tpm0,chardev=chrtpm/);
});

test('Windows 98: i386, Cirrus, SB16, Pentium, BIOS önyükleme sırası', () => {
  const s = argStr(buildQemuCommand(vmFor('Windows 98'), ctx({ audioBackend: 'none' })));
  assert.match(s, /-cpu pentium/);
  assert.match(s, /cirrus-vga/);
  assert.match(s, /sb16,audiodev=snd0/);
  assert.match(s, /-boot order=dc,menu=on/);
});

test('ARM64 misafir x86 ana makinede TCG kullanır', () => {
  const c = buildQemuCommand(vmFor('Linux ARM64'), ctx());
  assert.match(c.bin, /qemu-system-aarch64/);
  assert.match(argStr(c), /-accel tcg/);
  assert.match(argStr(c), /ramfb/);
  assert.match(argStr(c), /usb-kbd/);
});

test('macOS: Penryn CPU, OSK ve lisans notu', () => {
  const c = buildQemuCommand(vmFor('macOS 14 Sonoma', { macos: { opencore: 'OpenCore.qcow2', osk: 'ANAHTAR' } }), ctx());
  const s = argStr(c);
  assert.match(s, /-cpu Penryn/);
  assert.match(s, /isa-applesmc,osk=ANAHTAR/);
  assert.match(s, /id=oc,.*OpenCore\.qcow2/);
  assert.ok(c.notes.some((n) => /Apple/.test(n)));
});

test('PowerPC Mac OS 9: mac99 + OpenBIOS ayarları', () => {
  const c = buildQemuCommand(vmFor('Mac OS 9 (PowerPC)'), ctx());
  assert.match(c.bin, /qemu-system-ppc/);
  assert.match(argStr(c), /-machine mac99,via=pmu/);
  assert.match(argStr(c), /-boot d/);
});

test('Port yönlendirme ve ek argümanlar', () => {
  const vm = vmFor('Ubuntu', { net: { mode: 'nat', model: 'virtio', forwards: [{ proto: 'tcp', host: '2222', guest: '22' }] }, extraArgs: `-device "foo,bar=a b"` });
  const c = buildQemuCommand(vm, ctx());
  assert.match(argStr(c), /hostfwd=tcp:127\.0\.0\.1:2222-:22/);
  assert.deepStrictEqual(c.args.slice(-2), ['-device', 'foo,bar=a b']);
});

test('Kendi OS: çekirdek, seri konsol ve GDB', () => {
  const vm = vmFor('Diğer / Bilinmeyen', { kernel: 'kernel.bin', append: 'console=ttyS0', gdb: true, gdbWait: true });
  const s = argStr(buildQemuCommand(vm, ctx({ ports: { vnc: 1, ws: 2, qmp: 3, serial: 4555, gdb: 1234 } })));
  assert.match(s, /-kernel kernel\.bin/);
  assert.match(s, /-serial tcp:127\.0\.0\.1:4555/);
  assert.match(s, /-gdb tcp:127\.0\.0\.1:1234 -S/);
});

test('Disk biçimleri ve argüman ayrıştırma', () => {
  assert.strictEqual(formatFor('a.vhd'), 'vpc');
  assert.strictEqual(formatFor('a.VDI'), 'vdi');
  assert.strictEqual(formatFor('a.img'), 'raw');
  assert.deepStrictEqual(splitArgs(`-a 'b c' d`), ['-a', 'b c', 'd']);
});
