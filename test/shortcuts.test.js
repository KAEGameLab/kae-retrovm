'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function load() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'shortcuts.js'), 'utf8'), ctx);
  return ctx.window.RVKeys;
}
const ev = (key, o = {}) => ({ key, code: o.code || '', ctrlKey: !!o.ctrl, altKey: !!o.alt, shiftKey: !!o.shift, metaKey: false });

test('varsayılan kısayollar eşleşir', () => {
  const K = load();
  assert.strictEqual(K.match(ev('n', { ctrl: true })), 'yeni');
  assert.strictEqual(K.match(ev('F1')), 'yardim');
  assert.strictEqual(K.match(ev('Delete')), 'sil');
  assert.strictEqual(K.match(ev('ı', { ctrl: true })), null);
  assert.strictEqual(K.fromEvent(ev('Control', { ctrl: true })), null);
});

test('kullanıcı ataması ve çakışma', () => {
  const K = load();
  K.set({ yeni: 'Ctrl+Shift+N' });
  assert.strictEqual(K.match(ev('n', { ctrl: true })), null);
  assert.strictEqual(K.match(ev('N', { ctrl: true, shift: true })), 'yeni');
  assert.ok(K.conflict('ostore', 'Ctrl+B'));
  assert.strictEqual(K.conflict('ostore', 'Ctrl+K'), null);
});

test('ana tuş değiştirilebilir', () => {
  const K = load();
  assert.ok(K.isHostKey(ev('Control', { code: 'ControlRight' })));
  K.set({ birak: 'AltRight' });
  assert.ok(!K.isHostKey(ev('Control', { code: 'ControlRight' })));
  assert.ok(K.isHostKey(ev('Alt', { code: 'AltRight' })));
  assert.strictEqual(K.label('birak'), 'Sağ Alt');
});

test('VM işlemci önceliği uygulanır', () => {
  const { QemuRunner } = require('../src/qemu-runner');
  const r = new QemuRunner({ store: {} });
  const { spawn } = require('child_process');
  const p = spawn(process.execPath, ['-e', 'setTimeout(()=>{},3000)']);
  r.running.set('x', { proc: p, notes: [] });
  const os = require('os');
  assert.ok(r.setPriority('x', 'dusuk'));
  assert.strictEqual(os.getPriority(p.pid), os.constants.priority.PRIORITY_BELOW_NORMAL);
  r.setPriority('x', 'normal');
  p.kill();
  assert.strictEqual(r.setPriority('yok', 'dusuk'), false);
});
