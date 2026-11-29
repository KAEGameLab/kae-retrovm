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

test('Eklenti: kurulum, katkılar ve izinler', () => {
  const AdmZip = require('adm-zip');
  const { PluginManager } = require('../src/plugins');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eklenti-'));
  const mgr = new PluginManager(root);
  const pkg = path.join(root, 'ornek.rvplugin');
  const z = new AdmZip();
  z.addFile('eklenti.json', Buffer.from(JSON.stringify({ id: 'test.ornek', ad: 'Örnek', izinler: ['vm-oku', 'ag', 'uydurma'], tema: 't.css', temaAdi: 'Deneme', diller: { en: 'en.json' }, profiller: 'p.json' })));
  z.addFile('t.css', Buffer.from('body{}'));
  z.addFile('en.json', Buffer.from('{"Merhaba":"Hello"}'));
  z.addFile('p.json', Buffer.from(JSON.stringify({ 'Deneme OS': { arch: 'x86_64', os: 'linux', ram: 999999, machine: 'q35;rm -rf' }, 'Kötü': { arch: 'sparc' } })));
  z.writeZip(pkg);
  const info = mgr.inspect(pkg);
  assert.deepStrictEqual(info.manifest.izinler, ['vm-oku', 'ag']); // bilinmeyen izin atılır
  const p = mgr.install(pkg, ['vm-oku']); // kullanıcı yalnızca vm-oku'ya izin verdi
  assert.ok(mgr.has(p.id, 'vm-oku'));
  assert.ok(!mgr.has(p.id, 'ag'));
  const c = mgr.contributions();
  assert.strictEqual(c.css.length, 1);
  assert.deepStrictEqual(c.langs[0].dict, { Merhaba: 'Hello' });
  assert.strictEqual(c.themes[0].name, 'Deneme');
  const prof = mgr.profiles();
  assert.ok(prof['Deneme OS']);
  assert.strictEqual(prof['Deneme OS'].ram, 65536); // sınırlandı
  assert.notStrictEqual(prof['Deneme OS'].machine, 'q35;rm -rf'); // tehlikeli değer temizlendi
  assert.ok(!prof['Kötü']); // desteklenmeyen mimari reddedildi
  mgr.setEnabled(p.id, false);
  assert.ok(!mgr.has(p.id, 'vm-oku'));
  mgr.uninstall(p.id);
  assert.strictEqual(mgr.list().length, 0);
  fs.rmSync(root, { recursive: true, force: true });
});

test('Eklenti: zip ile dizin dışına yazma ve geçersiz kimlik reddedilir', () => {
  const AdmZip = require('adm-zip');
  const { PluginManager, validateManifest } = require('../src/plugins');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eklenti-'));
  const mgr = new PluginManager(root);
  const pkg = path.join(root, 'kotu.rvplugin');
  const z = new AdmZip();
  z.addFile('eklenti.json', Buffer.from(JSON.stringify({ id: 'kotu.eklenti', ad: 'Kötü' })));
  z.addFile('x.txt', Buffer.from('x'));
  z.getEntries()[1].entryName = '../../kacak.txt';
  z.writeZip(pkg);
  assert.throws(() => mgr.install(pkg, []), /Güvensiz dosya yolu/);
  assert.ok(!fs.existsSync(path.join(root, '..', 'kacak.txt')));
  assert.throws(() => validateManifest({ id: '../etc', ad: 'x' }), /kimliği geçersiz/);
  assert.throws(() => validateManifest({ id: 'iyi.kimlik' }), /adı/);
  fs.rmSync(root, { recursive: true, force: true });
});

test('Q192 otomatik yedek zamanı', () => {
  const { backupDue } = require('../src/schedule');
  const ab = { enabled: true, folder: '/x', day: 7, time: '12:00' }; // Pazar 12:00
  const sun13 = new Date(2026, 10, 29, 13, 0); // 29 Kasım 2026 Pazar
  assert.strictEqual(backupDue({ ...ab, last: 0 }, sun13), true);
  assert.strictEqual(backupDue({ ...ab, last: new Date(2026, 10, 29, 12, 5).getTime() }, sun13), false);
  assert.strictEqual(backupDue({ ...ab, last: new Date(2026, 10, 25).getTime() }, new Date(2026, 10, 28, 9)), false, 'Cumartesi: geçen pazardan sonra yedek alınmış');
  assert.strictEqual(backupDue({ ...ab, enabled: false }, sun13), false);
});

test('Q173 USB: yeni takılan cihazlar', () => {
  const { newDevices, linuxList } = require('../src/usb-list');
  const a = { vendorId: '046d', productId: 'c52b', name: 'Logitech' }; const b = { vendorId: '0781', productId: '5567', name: 'SanDisk' };
  assert.deepStrictEqual(newDevices([a], [a, b]), [b]);
  assert.deepStrictEqual(newDevices([a, b], [a]), []);
  assert.ok(Array.isArray(linuxList()));
});
