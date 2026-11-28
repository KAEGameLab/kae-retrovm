// tools/i18n/kaynak.txt + tools/i18n/<dil>.txt (aynı sırada satır satır çeviri) → renderer/i18n/<dil>.json
// Satır sayısı ve {a} yer tutucuları denetlenir; hatalı dil dosyası üretilmez.
'use strict';
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'i18n');
const out = path.join(__dirname, '..', 'renderer', 'i18n');
const unesc = (s) => s.replace(/\\(n|\\)/g, (m, c) => (c === 'n' ? '\n' : '\\'));
const lines = (f) => fs.readFileSync(f, 'utf8').replace(/\r/g, '').split('\n').filter((l, i, a) => !(i === a.length - 1 && l === ''));
const src = lines(path.join(dir, 'kaynak.txt')).map(unesc);
const ph = (s) => (s.match(/\{[a-z]\}/g) || []).sort().join(',');
// Her dilde aynı kalan yardımcı kalıplar (alt parçaları çevirir)
const IDENTITY = ['{a} ({b})', '⚠︎ {a}', '✓ {a}', '{a} · {b}'];
fs.mkdirSync(out, { recursive: true });
let ok = 0; let bad = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt') && x !== 'kaynak.txt')) {
  const code = f.replace(/\.txt$/, '');
  const tr = lines(path.join(dir, f)).map(unesc);
  const errs = [];
  if (tr.length !== src.length) errs.push(`satır sayısı ${tr.length}, beklenen ${src.length}`);
  const dict = { _dil: code };
  src.forEach((s, i) => {
    const v = tr[i];
    if (v === undefined) return;
    if (ph(s) !== ph(v)) errs.push(`satır ${i + 1}: yer tutucular uyuşmuyor (“${s}” → “${v}”)`);
    if (v.trim()) dict[s] = v;
  });
  for (const k of IDENTITY) dict[k] = k;
  if (errs.length) { bad++; console.error(`✗ ${code}:\n  ${errs.slice(0, 8).join('\n  ')}`); continue; }
  fs.writeFileSync(path.join(out, `${code}.json`), JSON.stringify(dict, null, 1) + '\n');
  ok++; console.log(`✓ ${code}: ${Object.keys(dict).length - 1} metin`);
}
console.log(`${ok} dil hazır${bad ? `, ${bad} dilde hata` : ''}.`);
process.exitCode = bad ? 1 : 0;
