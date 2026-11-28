#!/usr/bin/env node
// Bir eklenti klasörünü .rvplugin paketine çevirir.  Kullanım: npm run eklenti:paketle -- plugins/amber-fosfor [çıktı-klasörü]
'use strict';
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { validateManifest } = require('../src/plugins');

const dir = path.resolve(process.argv[2] || '.');
const outDir = path.resolve(process.argv[3] || path.join(__dirname, '..', 'dist', 'eklentiler'));
const m = validateManifest(JSON.parse(fs.readFileSync(path.join(dir, 'eklenti.json'), 'utf8')));
for (const f of [m.tema, m.profiller, m.indirmeler, m.kod, m.arkaplanlar, ...Object.values(m.diller || {})].filter(Boolean)) {
  if (!fs.existsSync(path.join(dir, f))) { console.error(`Hata: eklenti.json içinde belirtilen dosya yok: ${f}`); process.exit(1); }
}
const zip = new AdmZip();
const add = (d, rel = '') => {
  for (const e of fs.readdirSync(path.join(d, rel), { withFileTypes: true })) {
    const r = path.join(rel, e.name);
    if (e.name.startsWith('.') || e.name === '_retrovm.html') continue;
    if (e.isDirectory()) add(d, r); else zip.addFile(r.split(path.sep).join('/'), fs.readFileSync(path.join(d, r)));
  }
};
add(dir);
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `${m.id}-${m.surum}.rvplugin`);
zip.writeZip(out);
console.log(`Paketlendi: ${out}`);
