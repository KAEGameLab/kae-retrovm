#!/usr/bin/env node
// Hazır eklentileri paketler: plugins/* → dist/hazir-eklentiler/*.rvplugin + index.json
// Kurulum paketi bunları uygulamayla birlikte getirir (extraResources → hazir-eklentiler).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const src = path.join(__dirname, '..', 'plugins');
const out = path.join(__dirname, '..', 'dist', 'hazir-eklentiler');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const index = [];
for (const dir of fs.readdirSync(src, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  const raw = JSON.parse(fs.readFileSync(path.join(src, dir, 'eklenti.json'), 'utf8'));
  execFileSync(process.execPath, [path.join(__dirname, 'pack-plugin.js'), path.join(src, dir), out], { stdio: 'inherit' });
  index.push({ file: `${raw.id}-${raw.surum}.rvplugin`, id: raw.id, surum: raw.surum, kurulu: !!raw.kurulu });
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`${index.length} hazır eklenti paketlendi (${index.filter((x) => x.kurulu).length} tanesi kurulu gelir).`);
