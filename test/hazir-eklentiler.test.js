// Hazır eklentiler: tanımlar geçerli, dosyalar mevcut, arka planlar ve profiller süzgeçten geçiyor, dil paketleri tam
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { validateManifest, sanitizeProfile, sanitizeBackground } = require('../src/plugins');

const ROOT = path.join(__dirname, '..', 'plugins');
const dirs = fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const LANGS = ['en', 'de', 'fr', 'es', 'pt-BR', 'it', 'nl', 'az', 'ar'];

test('14 hazır eklenti, 5 tanesi kurulu gelir', () => {
  assert.equal(dirs.length, 14);
  const kurulu = dirs.filter((d) => JSON.parse(fs.readFileSync(path.join(ROOT, d, 'eklenti.json'), 'utf8')).kurulu);
  assert.equal(kurulu.length, 5);
});

for (const d of dirs) {
  test(`eklenti: ${d}`, () => {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, d, 'eklenti.json'), 'utf8'));
    const m = validateManifest(raw);
    assert.match(m.id, /^kaelabs\./);
    for (const f of [m.tema, m.profiller, m.indirmeler, m.kod, m.arkaplanlar].filter(Boolean)) assert.ok(fs.existsSync(path.join(ROOT, d, f)), f);
    // dil paketleri: 9 dil, aynı anahtarlar, boş çeviri yok
    const keys = Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, d, 'diller', 'en.json'), 'utf8'))).sort();
    for (const c of LANGS) {
      const dict = JSON.parse(fs.readFileSync(path.join(ROOT, d, 'diller', `${c}.json`), 'utf8'));
      assert.deepEqual(Object.keys(dict).sort(), keys, c);
      for (const v of Object.values(dict)) assert.ok(v && v.trim(), `${c}: boş çeviri`);
    }
    assert.ok(keys.includes(m.ad), 'eklenti adı çevrilmeli');
    if (m.profiller) for (const [n, p] of Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, d, m.profiller), 'utf8')))) assert.ok(sanitizeProfile(p), n);
    if (m.arkaplanlar) for (const b of JSON.parse(fs.readFileSync(path.join(ROOT, d, m.arkaplanlar), 'utf8'))) { const v = sanitizeBackground(b); assert.ok(v && v.desen, b.ad); }
    if (m.indirmeler) for (const e of JSON.parse(fs.readFileSync(path.join(ROOT, d, m.indirmeler), 'utf8'))) assert.match(e.url, /^https:\/\//);
    if (m.indirmeler) assert.ok(m.izinler.includes('indirme'));
  });
}

test('Q194 ses paketi temizlenir', () => {
  const { sanitizeSoundPack } = require('../src/plugins');
  const sp = sanitizeSoundPack({ ad: 'X', sesler: { open: [[880, 0.05, 'square', 9, 0]], hack: [[1, 1]], click: 'yok' } });
  assert.deepStrictEqual(Object.keys(sp.sesler), ['open']);
  assert.strictEqual(sp.sesler.open[0][3], 0.15, 'ses düzeyi sınırlanır');
  assert.strictEqual(sanitizeSoundPack({ ad: 'boş' }), null);
});
