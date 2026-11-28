'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { parseVBox, profileForOsType, buildOvf } = require('../src/portability');
const { WebDavServer } = require('../src/webdav');
const { newer } = require('../src/updater');

test('VirtualBox .vbox ayrıştırma', () => {
  const v = parseVBox(path.join(__dirname, 'fixtures', 'ornek.vbox'));
  assert.strictEqual(v.name, 'Win10 Oyun');
  assert.strictEqual(v.profile, 'Windows 10');
  assert.strictEqual(v.ram, 6144);
  assert.strictEqual(v.cpus, 4);
  assert.strictEqual(v.firmware, 'uefi');
  assert.strictEqual(v.audio, 'hda');
  assert.deepStrictEqual(v.forwards, [{ proto: 'tcp', host: '2222', guest: '22' }]);
  assert.match(v.disks[0].path, /Win10 Oyun\.vdi$/); // anlık görüntü yerine ana disk
  assert.strictEqual(v.disks[0].format, 'vdi');
  assert.ok(v.warnings.some((w) => /anlık görüntü/.test(w)));
});

test('OSType eşlemesi', () => {
  assert.strictEqual(profileForOsType('Windows11_64'), 'Windows 11');
  assert.strictEqual(profileForOsType('Ubuntu_64'), 'Ubuntu');
  assert.strictEqual(profileForOsType('Windows98'), 'Windows 98');
  assert.strictEqual(profileForOsType('Bilinmez'), 'Diğer / Bilinmeyen');
});

test('OVF üretimi geçerli bölümler içerir', () => {
  const x = buildOvf({ name: 'A & B', os: 'linux', cpus: 2, ram: 1024, version: 'Ubuntu' }, [{ name: 'a.vmdk', capacity: 1073741824 }]);
  assert.match(x, /<VirtualSystem ovf:id="A &amp; B">/);
  assert.match(x, /<rasd:ResourceType>4<\/rasd:ResourceType><rasd:VirtualQuantity>1024</);
  assert.match(x, /<Product>Ubuntu<\/Product>/);
  assert.doesNotMatch(x, /VirtualSystemCollection/);
});

test('WebDAV: listeleme, salt okunur ve dizin dışına çıkma engeli', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dav-'));
  fs.writeFileSync(path.join(dir, 'a.txt'), 'merhaba');
  const s = new WebDavServer(() => [{ tag: 'P', path: dir }, { tag: 'RO', path: dir, readonly: true }]);
  const port = await s.start();
  const req = (method, p, body) => new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { Depth: '1' } }, (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve({ code: res.statusCode, body: d })); });
    if (body) r.write(body); r.end();
  });
  try {
    assert.match((await req('PROPFIND', '/')).body, /<D:href>\/P\/<\/D:href>/);
    assert.strictEqual((await req('GET', '/P/a.txt')).body, 'merhaba');
    assert.strictEqual((await req('PUT', '/P/yeni.txt', 'x')).code, 201);
    assert.strictEqual((await req('PUT', '/RO/x.txt', 'x')).code, 403);
    assert.strictEqual((await req('GET', '/P/%2e%2e/%2e%2e/etc/passwd')).code, 403);
    assert.strictEqual((await req('GET', '/YOK/a.txt')).code, 404);
  } finally { s.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Sürüm karşılaştırma', () => {
  assert.ok(newer('v0.3.0', '0.2.9'));
  assert.ok(newer('1.0.0', '0.9.9'));
  assert.ok(!newer('v0.2.0', '0.2.0'));
});

test('Zamanlama kuralları doğru anda tetiklenir', () => {
  const { dueRules } = require('../src/schedule');
  const vms = [{ id: 'a', schedule: { rules: [{ time: '09:00', days: [1, 2, 3, 4, 5], action: 'start' }, { time: '18:00', days: [1, 2, 3, 4, 5], action: 'acpi' }] } }, { id: 'b' }];
  const mon9 = new Date(2026, 10, 30, 9, 0, 10); // 30 Kasım 2026 Pazartesi
  const sat9 = new Date(2026, 11, 5, 9, 0, 0); // Cumartesi
  const mon18 = new Date(2026, 10, 30, 18, 0, 0);
  assert.deepStrictEqual(dueRules(vms, mon9).map((j) => j.action), ['start']);
  assert.strictEqual(dueRules(vms, sat9).length, 0);
  assert.deepStrictEqual(dueRules(vms, mon18).map((j) => j.action), ['acpi']);
  assert.strictEqual(dueRules(vms, new Date(2026, 10, 30, 9, 1)).length, 0);
});
