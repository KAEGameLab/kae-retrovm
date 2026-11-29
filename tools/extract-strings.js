// Kaynak koddaki Türkçe arayüz metinlerini çıkarır → tools/i18n-kaynak.json
// Şablon dizelerindeki ${...} ifadeleri {a}, {b}… yer tutucularına, HTML etiketleri ayrı parçalara dönüşür
// (çeviri katmanı da DOM'daki metin düğümlerini böyle görür).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILES = ['renderer/app.js', 'renderer/vm.js', 'renderer/ui.js', 'renderer/a11y.js', 'renderer/help.js', 'renderer/plugins-ui.js', 'renderer/install-tips.js', 'renderer/shortcuts.js', 'src/updater.js', 'renderer/ostore.js', 'main.js',
  'cli/retrovm.js', 'src/qemu-args.js', 'src/qemu-runner.js', 'src/vm-store.js', 'src/portability.js', 'src/downloads.js', 'src/plugins.js', 'src/plugin-host.js', 'src/updater.js', 'src/profiles.js'];
const TR_CHARS = /[çğıöşüÇĞİÖŞÜ]/;
const TR_WORDS = /\b(ve|bir|için|ile|yok|var|Ayarlar|Sanal|makine|Kapat|Başlat|Dosya|Disk|Bellek|Seç|Tamam|Vazgeç|Yeni|Klasör|Etiket|Yardım|Tema|Renk|Desen|Kur|Sil|Ağ|Ses|Ekran|Genel|Sistem|Kayıt|Tuşlar|Diller|Araçlar|Temalar)\b/;

function literals(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1; let s = '';
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1] === 'n' ? '\n' : src[j + 1]; j += 2; } else s += src[j++]; }
      out.push(s); i = j + 1; continue;
    }
    if (c === '`') {
      let j = i + 1; let s = ''; let k = 0;
      while (j < src.length && src[j] !== '`') {
        if (src[j] === '\\') { s += src[j + 1] === 'n' ? '\n' : src[j + 1]; j += 2; continue; }
        if (src[j] === '$' && src[j + 1] === '{') {
          let depth = 1; let e = j + 2;
          while (e < src.length && depth) { if (src[e] === '{') depth++; else if (src[e] === '}') depth--; else if (src[e] === '`') { /* iç şablon */ let q = e + 1; while (q < src.length && src[q] !== '`') q++; e = q; } e++; }
          s += `{${String.fromCharCode(97 + (k++ % 26))}}`; j = e; continue;
        }
        s += src[j++];
      }
      out.push(s); i = j + 1; continue;
    }
    i++;
  }
  return out;
}
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
function segments(s) {
  return s.split(/<[^>]*>/).map((x) => decode(x).trim()).filter(Boolean);
}
const looksCode = (s) => /^[\w.-]+$/.test(s) && !TR_CHARS.test(s) || /^[#.][\w-]/.test(s) || /=>|\bfunction\b|;\s*$|^\{[a-z]\}$|^[\w-]+:\s|^(https?:|file:|ws:)/.test(s) || /^[-\w]+=/.test(s);

const found = new Map();
for (const f of FILES) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const lit of literals(src)) {
    for (const seg of segments(lit)) {
      if (seg.length < 2 || looksCode(seg)) continue;
      if (!(TR_CHARS.test(seg) || TR_WORDS.test(seg))) continue;
      if (/console\.|require\(|\$\$\(|querySelector/.test(seg)) continue;
      found.set(seg, (found.get(seg) || new Set()).add(f));
    }
  }
}
const runtime = fs.existsSync(path.join(__dirname, 'strings-runtime.json')) ? require('./strings-runtime.json') : [];
const out = { kaynak: [...found.keys()].sort(), calisma: runtime };
fs.writeFileSync(path.join(__dirname, 'strings-static.json'), JSON.stringify(out.kaynak, null, 1));
console.log('kaynak:', out.kaynak.length, 'çalışma:', runtime.length);
