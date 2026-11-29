// ISO tanıma (Q190): ISO 9660 birim adından ve dosya adından işletim sistemini tahmin eder.
// Yalnızca ilk 64 KB okunur; ISO içeriği çalıştırılmaz.
'use strict';
const fs = require('fs');
const path = require('path');

/** ISO 9660 birincil birim tanımlayıcısındaki birim adı (yoksa '') */
function volumeId(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(2048);
    for (let sector = 16; sector < 32; sector++) {
      if (fs.readSync(fd, buf, 0, 2048, sector * 2048) < 2048) break;
      if (buf.toString('ascii', 1, 6) !== 'CD001') break;
      if (buf[0] === 1) return buf.toString('ascii', 40, 72).replace(/\0/g, '').trim();
      if (buf[0] === 255) break;
    }
  } catch { /* okunamadı */ } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* yoksay */ } }
  return '';
}

// Sıra önemli: daha özel kalıplar önce
const RULES = [
  [/win(dows)?[ _.-]?11|win11|22h2|23h2|24h2/i, 'Windows 11'],
  [/win(dows)?[ _.-]?10|win10/i, 'Windows 10'],
  [/win(dows)?[ _.-]?7|win7|grmc(hpr|ulx|sta)|7601/i, 'Windows 7'],
  [/win(dows)?[ _.-]?xp|winxp|^(wx|gr)?xp|vrmpfpp|x1[0-9]-|wxpfpp/i, 'Windows XP'],
  [/win(dows)?[ _.-]?9[58]|win9[58]|w98|win98/i, 'Windows 98'],
  [/cccoma|esd-iso|ccsa_x64|cpba_x64/i, 'Windows 10'],
  [/linux ?mint|^mint/i, 'Linux Mint'],
  [/ubuntu|kubuntu|xubuntu|lubuntu/i, 'Ubuntu'],
  [/debian/i, 'Debian'],
  [/fedora/i, 'Fedora'],
  [/opensuse|suse/i, 'openSUSE'],
  [/^arch|archlinux|arch_\d/i, 'Arch'],
  [/alpine/i, 'Alpine'],
  [/puppy|fossapup|bookwormpup/i, 'Puppy Linux'],
  [/antix/i, 'antiX'],
  [/slitaz/i, 'SliTaz'],
  [/freebsd/i, 'FreeBSD'],
  [/openbsd|^cd\d{2}\.iso$|^install\d{2}\.iso$/i, 'OpenBSD'],
  [/netbsd/i, 'NetBSD'],
  [/reactos/i, 'ReactOS'],
  [/haiku/i, 'Haiku'],
  [/kolibri/i, 'KolibriOS'],
  [/freedos|fd1[34]/i, 'FreeDOS'],
  [/msdos|ms-dos|dos ?6/i, 'MS-DOS 6.22'],
  [/tinycore|^core$|corepure64/i, 'Diğer Linux'],
];

/** { version, label, volume } — tanınmazsa version null */
function detect(file) {
  const vol = volumeId(file);
  const name = path.basename(file);
  for (const src of [vol, name]) {
    if (!src) continue;
    for (const [re, version] of RULES) if (re.test(src)) return { version, label: vol || name, volume: vol, from: src === vol ? 'birim' : 'dosya' };
  }
  if (/linux|live|desktop/i.test(vol + ' ' + name)) return { version: 'Diğer Linux', label: vol || name, volume: vol, from: 'tahmin' };
  return { version: null, label: vol || name, volume: vol };
}

module.exports = { detect, volumeId };
