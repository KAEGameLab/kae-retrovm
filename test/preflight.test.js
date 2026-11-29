// Başlatma öncesi denetim: sorunları bulur, düzeltmeleri uygular
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { preflight, applyFix } = require('../src/preflight');

const env = { platform: process.platform, qemuDir: null, firmware: {}, swtpm: null };
const store = { list: () => [] };
const runner = { isRunning: () => false, external: () => null };

test('eksik ISO, dolu port, disketsiz önyükleme bulunur ve düzeltilir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rvpf-'));
  const disk = path.join(dir, 'disk0.qcow2'); fs.writeFileSync(disk, 'x');
  const busy = net.createServer(); await new Promise((r) => busy.listen(0, '127.0.0.1', r));
  const port = busy.address().port;
  try {
    const vm = { id: 'a', name: 'Test', arch: 'x86_64', disks: [{ path: disk, format: 'qcow2' }], iso: path.join(dir, 'yok.iso'), bootFloppy: true, ram: 64,
      net: { mode: 'nat', forwards: [{ proto: 'tcp', host: String(port), guest: '22' }] } };
    const issues = await preflight(vm, { env, store, runner });
    const texts = issues.map((x) => x.metin).join('\n');
    assert.match(texts, /ISO dosyası bulunamadı/);
    assert.match(texts, new RegExp(`Ana makine portu ${port} kullanımda`));
    assert.match(texts, /Disketten önyükleme seçili/);
    assert.ok(!issues.some((x) => x.seviye === 'hata'), 'bunlar yalnızca uyarı');
    let v = vm;
    for (const f of issues.filter((x) => x.duzelt).map((x) => x.duzelt)) v = { ...v, ...applyFix(v, f) };
    assert.equal(v.iso, '');
    assert.equal(v.bootFloppy, false);
    assert.notEqual(v.net.forwards[0].host, String(port));
    assert.equal(v.net.forwards[0].guest, '22');
  } finally { busy.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('eksik disk ve önyüklenecek bir şeyin olmaması engelleyici hatadır', async () => {
  const a = await preflight({ id: 'b', arch: 'x86_64', disks: [{ path: '/yok/disk.qcow2', format: 'qcow2' }], ram: 64 }, { env, store, runner });
  assert.ok(a.some((x) => x.seviye === 'hata' && /Disk dosyası bulunamadı/.test(x.metin)));
  const b = await preflight({ id: 'c', arch: 'x86_64', disks: [], ram: 64 }, { env, store, runner });
  assert.ok(b.some((x) => x.seviye === 'hata' && /Önyüklenecek bir şey yok/.test(x.metin)));
});

test('sorunsuz makinede liste boştur', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rvpf-'));
  const disk = path.join(dir, 'd.qcow2'); fs.writeFileSync(disk, 'x');
  try { assert.deepEqual(await preflight({ id: 'd', arch: 'x86_64', disks: [{ path: disk, format: 'qcow2' }], ram: 64 }, { env, store, runner }), []); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
