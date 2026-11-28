// Yerel hata günlüğü. Hiçbir şey otomatik gönderilmez; kullanıcı isterse GitHub'da sorun açar.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

let file = null;
const MAX = 1024 * 1024; // 1 MB sonra döndür

function init(dir) {
  fs.mkdirSync(dir, { recursive: true });
  file = path.join(dir, 'retrovm.log');
}
/** Ev klasörü ve kullanıcı adı gibi kişisel bilgileri günlük/rapor metninden çıkar */
function scrub(text) {
  let s = String(text);
  const home = os.homedir();
  if (home) s = s.split(home).join('~');
  try { const u = os.userInfo().username; if (u && u.length > 2) s = s.replace(new RegExp(u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '<kullanıcı>'); } catch { /* yoksay */ }
  return s;
}
function write(level, msg, extra) {
  if (!file) return;
  try {
    if (fs.existsSync(file) && fs.statSync(file).size > MAX) fs.renameSync(file, file + '.1');
    const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${scrub(msg)}${extra ? '\n  ' + scrub(extra).replace(/\n/g, '\n  ') : ''}\n`;
    fs.appendFileSync(file, line);
  } catch { /* günlük yazılamıyorsa sessiz geç */ }
}
function tail(lines = 40) {
  try { return fs.readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n'); } catch { return ''; }
}
/** GitHub'da önceden doldurulmuş sorun bildirme adresi */
function issueUrl({ version, title }) {
  const body = [
    '### Ne oldu?', '(Lütfen kısaca açıklayın)', '',
    '### Sistem', `- RetroVM: ${version}`, `- İşletim sistemi: ${os.type()} ${os.release()} (${os.arch()})`, '',
    '### Günlüğün son satırları', '```', tail(30).slice(-5000), '```',
  ].join('\n');
  return `https://github.com/KAEGameLab/kae-retrovm/issues/new?title=${encodeURIComponent(title || 'Hata raporu')}&body=${encodeURIComponent(body)}`;
}

module.exports = { init, write, tail, issueUrl, scrub, get file() { return file; } };
