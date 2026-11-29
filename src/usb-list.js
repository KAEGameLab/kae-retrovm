// Ana makinedeki USB cihazlarını listeler (Q173): takılan yeni cihaz için "Bu VM'e bağlansın mı?" sorusu.
//   Linux  : /sys/bus/usb/devices (ucuz, doğrudan okunur)
//   Windows: PnP cihazları (PowerShell, yalnızca VM çalışırken birkaç saniyede bir)
//   macOS  : ioreg
// Göbekler (hub) ve kök denetleyiciler listelenmez.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const run = (cmd, args, timeout = 10000) => new Promise((res) => execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 4 << 20 }, (err, out) => res(err ? '' : String(out))));
const hex4 = (s) => String(s || '').trim().toLowerCase().replace(/^0x/, '').padStart(4, '0').slice(-4);

function linuxList() {
  const base = '/sys/bus/usb/devices'; const out = [];
  let names = []; try { names = fs.readdirSync(base); } catch { return out; }
  for (const n of names) {
    const d = path.join(base, n);
    const rd = (f) => { try { return fs.readFileSync(path.join(d, f), 'utf8').trim(); } catch { return ''; } };
    const vid = rd('idVendor'); const pid = rd('idProduct'); if (!vid || !pid) continue;
    if (rd('bDeviceClass') === '09' || vid === '1d6b') continue; // göbek / kök denetleyici
    out.push({ vendorId: hex4(vid), productId: hex4(pid), name: [rd('manufacturer'), rd('product')].filter(Boolean).join(' ') || `USB ${hex4(vid)}:${hex4(pid)}` });
  }
  return out;
}

async function windowsList() {
  const ps = "Get-PnpDevice -PresentOnly -Class USB,HIDClass,Image,Media,DiskDrive,WPD,Bluetooth,Net,Camera,Ports,Printer,SmartCardReader,USBDevice -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^USB\\\\VID_' } | ForEach-Object { $_.InstanceId + '|' + $_.FriendlyName }";
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]);
  const seen = new Map();
  for (const line of out.split(/\r?\n/)) {
    const m = /^USB\\VID_([0-9A-F]{4})&PID_([0-9A-F]{4})[^|]*\|(.*)$/i.exec(line.trim()); if (!m) continue;
    const name = m[3].trim();
    if (/hub|root|kök|göbek/i.test(name)) continue;
    const key = `${hex4(m[1])}:${hex4(m[2])}`;
    if (!seen.has(key) || /composite|bileşik/i.test(seen.get(key).name)) seen.set(key, { vendorId: hex4(m[1]), productId: hex4(m[2]), name: name || `USB ${key}` });
  }
  return [...seen.values()];
}

async function macList() {
  const out = await run('ioreg', ['-p', 'IOUSB', '-l', '-w0']); const list = [];
  for (const block of out.split(/\+-o /).slice(1)) {
    const v = /"idVendor" = (\d+)/.exec(block); const p = /"idProduct" = (\d+)/.exec(block); if (!v || !p) continue;
    const name = (/"USB Product Name" = "([^"]*)"/.exec(block) || [])[1] || block.split('  ')[0].split('@')[0].trim();
    if (/hub|root/i.test(name)) continue;
    list.push({ vendorId: hex4((+v[1]).toString(16)), productId: hex4((+p[1]).toString(16)), name });
  }
  return list;
}

/** Şu an takılı USB cihazları: [{ vendorId, productId, name }] */
async function listUsb() {
  try {
    if (process.platform === 'linux') return linuxList();
    if (process.platform === 'win32') return await windowsList();
    if (process.platform === 'darwin') return await macList();
  } catch { /* yoksay */ }
  return [];
}
const keyOf = (d) => `${d.vendorId}:${d.productId}`;
/** Önceki ve şimdiki listeye göre yeni takılanlar */
function newDevices(prev, cur) { const p = new Set(prev.map(keyOf)); return cur.filter((d) => !p.has(keyOf(d))); }

module.exports = { listUsb, newDevices, keyOf, linuxList };
