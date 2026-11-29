'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { VmStore } = require('../src/vm-store');

function mk() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rv-cop-'));
  const s = new VmStore(root, () => null, () => ({}));
  const id = 'vm1'; fs.mkdirSync(s.dirOf(id), { recursive: true });
  fs.writeFileSync(path.join(s.dirOf(id), 'vm.json'), JSON.stringify({ id, name: 'Deneme', os: 'linux', disks: [] }));
  fs.writeFileSync(path.join(s.dirOf(id), 'disk.qcow2'), 'x');
  return { s, id, root };
}

test('çöp kutusuna taşı, listele, geri al', () => {
  const { s, id } = mk();
  s.trash(id);
  assert.strictEqual(s.get(id), null);
  assert.deepStrictEqual(s.trashList().map((x) => [x.id, x.name]), [[id, 'Deneme']]);
  s.restore(id);
  assert.strictEqual(s.get(id).name, 'Deneme');
  assert.ok(fs.existsSync(path.join(s.dirOf(id), 'disk.qcow2')));
  assert.ok(!fs.existsSync(path.join(s.dirOf(id), 'silindi.json')));
  assert.strictEqual(s.trashList().length, 0);
});

test('süresi dolanlar kalıcı silinir, 0 gün = hiç', () => {
  const { s, id } = mk();
  s.trash(id);
  assert.strictEqual(s.purgeOld(0, Date.now() + 400 * 86400000), 0);
  assert.strictEqual(s.purgeOld(30, Date.now() + 10 * 86400000), 0);
  assert.strictEqual(s.purgeOld(30, Date.now() + 31 * 86400000), 1);
  assert.strictEqual(s.trashList().length, 0);
});
