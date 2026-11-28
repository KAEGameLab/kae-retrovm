// Ücretsiz işletim sistemi kataloğu + indirici. Sürüm numaraları sabit yazılmaz:
// resmi indirme klasörleri okunup en güncel dosya seçilir, böylece katalog eskimez.
'use strict';
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

// OStore kataloğu (Q133–Q136). kat: linux | bsd | alternatif | hafif · renk/rozet: kutu görünümü
const CATALOG = [
  // ---- Linux ----
  { id: 'ubuntu', kat: 'linux', renk: '#e95420', rozet: 'UBU', name: 'Ubuntu 24.04 LTS', desc: 'Masaüstü, en popüler Linux', profile: 'Ubuntu', sizeGB: 6.2,
    steps: [{ dir: 'https://releases.ubuntu.com/24.04/', file: /ubuntu-24\.04(?:\.\d+)?-desktop-amd64\.iso/g }] },
  { id: 'mint', kat: 'linux', renk: '#87cf3e', rozet: 'MINT', name: 'Linux Mint', desc: 'Windows’tan geçenler için kolay masaüstü', profile: 'Linux Mint', sizeGB: 2.9,
    steps: [{ dir: 'https://mirrors.edge.kernel.org/linuxmint/stable/', sub: /(\d+(?:\.\d+)?)\//g, file: /linuxmint-[\d.]+-cinnamon-64bit\.iso/g }] },
  { id: 'debian', kat: 'linux', renk: '#d70a53', rozet: 'DEB', name: 'Debian (güncel)', desc: 'Kararlı, ağ üzerinden kurulum', profile: 'Debian', sizeGB: 0.8,
    steps: [{ dir: 'https://cdimage.debian.org/debian-cd/current/amd64/iso-cd/', file: /debian-[\d.]+-amd64-netinst\.iso/g }] },
  { id: 'fedora', kat: 'linux', renk: '#51a2da', rozet: 'FED', name: 'Fedora Workstation', desc: 'Yeni teknolojiler, GNOME', profile: 'Fedora', sizeGB: 2.6,
    steps: [{ dir: 'https://download.fedoraproject.org/pub/fedora/linux/releases/', sub: /(\d{2})\//g, then: 'Workstation/x86_64/iso/', file: /Fedora-Workstation-Live-[\w.-]+\.x86_64\.iso/g }] },
  { id: 'opensuse', kat: 'linux', renk: '#73ba25', rozet: 'SUSE', name: 'openSUSE Tumbleweed', desc: 'Sürekli güncel, ağ üzerinden kurulum', profile: 'openSUSE', sizeGB: 0.4,
    url: 'https://download.opensuse.org/tumbleweed/iso/openSUSE-Tumbleweed-NET-x86_64-Current.iso' },
  { id: 'arch', kat: 'linux', renk: '#1793d1', rozet: 'ARCH', name: 'Arch Linux', desc: 'Kendin kur, en güncel paketler', profile: 'Arch', sizeGB: 1.3,
    steps: [{ dir: 'https://geo.mirror.pkgbuild.com/iso/latest/', file: /archlinux-\d{4}\.\d{2}\.\d{2}-x86_64\.iso(?!\.)/g }] },
  { id: 'alpine', kat: 'linux', renk: '#0d597f', rozet: 'ALP', name: 'Alpine Linux', desc: 'Çok hafif (300 MB), sunucu', profile: 'Alpine', sizeGB: 0.3,
    steps: [{ dir: 'https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/x86_64/', file: /alpine-standard-[\d.]+-x86_64\.iso/g }] },
  // ---- BSD ----
  { id: 'freebsd', kat: 'bsd', renk: '#ab2b28', rozet: 'FBSD', name: 'FreeBSD', desc: 'Klasik UNIX', profile: 'FreeBSD', sizeGB: 1.3,
    steps: [{ dir: 'https://download.freebsd.org/releases/amd64/amd64/ISO-IMAGES/', sub: /(\d+\.\d+)\//g, file: /FreeBSD-[\d.]+-RELEASE-amd64-disc1\.iso(?!\.)/g }] },
  { id: 'openbsd', kat: 'bsd', renk: '#f2ca30', rozet: 'OBSD', name: 'OpenBSD', desc: 'Güvenlik odaklı UNIX', profile: 'OpenBSD', sizeGB: 0.8,
    steps: [{ dir: 'https://cdn.openbsd.org/pub/OpenBSD/', sub: /(\d\.\d)\//g, then: 'amd64/', file: /install\d+\.iso/g }] },
  { id: 'netbsd', kat: 'bsd', renk: '#f26711', rozet: 'NBSD', name: 'NetBSD', desc: '“Her yerde çalışır” UNIX', profile: 'NetBSD', sizeGB: 0.7,
    steps: [{ dir: 'https://cdn.netbsd.org/pub/NetBSD/iso/', sub: /(\d+\.\d+)\//g, file: /NetBSD-[\d.]+-amd64\.iso(?!\.)/g }] },
  // ---- Alternatif ----
  { id: 'reactos', kat: 'alternatif', renk: '#3c8ad8', rozet: 'ROS', name: 'ReactOS', desc: 'Windows uyumlu, açık kaynak', profile: 'ReactOS', sizeGB: 0.12,
    url: 'https://sourceforge.net/projects/reactos/files/ReactOS/0.4.15/ReactOS-0.4.15-release-1-gdbb43bbaeb2-x86-iso.zip/download', arsiv: 'zip', icerik: /\.iso$/i },
  { id: 'haiku', kat: 'alternatif', renk: '#f7c840', rozet: 'HAIKU', name: 'Haiku', desc: 'BeOS’tan esinlenen masaüstü', profile: 'Haiku', sizeGB: 1.4,
    steps: [{ dir: 'https://ftp.osuosl.org/pub/haiku/', sub: /(r1beta\d+)\//g, file: /haiku-r1beta\d+-x86_64-anyboot\.iso(?!\.)/g }] },
  { id: 'kolibrios', kat: 'alternatif', renk: '#2f9e6e', rozet: 'KOS', name: 'KolibriOS', desc: 'Minik, assembly ile yazılmış sistem', profile: 'KolibriOS', sizeGB: 0.1,
    url: 'https://builds.kolibrios.org/en_US/latest-iso.7z', arsiv: '7z', icerik: /\.iso$/i },
  { id: 'freedos', kat: 'alternatif', renk: '#4b8b3b', rozet: 'DOS', name: 'FreeDOS 1.3', desc: 'DOS oyunları ve eski programlar', profile: 'FreeDOS', sizeGB: 0.4,
    steps: [{ dir: 'https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/distributions/1.3/official/', file: /FD13-LiveCD\.zip/g }], zipIso: /\.iso$/i },
  // ---- Hafif / eski bilgisayar ----
  { id: 'puppy', kat: 'hafif', renk: '#8a5a2b', rozet: 'PUP', name: 'Puppy Linux', desc: 'Tamamen bellekte çalışan hafif masaüstü', profile: 'Puppy Linux', sizeGB: 0.8,
    steps: [{ dir: 'https://distro.ibiblio.org/puppylinux/puppy-bookwormpup/BookwormPup64/', sub: /(\d+(?:\.\d+)+)\//g, file: /BookwormPup64_[\d.]+\.iso(?!\.)/g }] },
  { id: 'antix', kat: 'hafif', renk: '#5a5a5a', rozet: 'ANTI', name: 'antiX', desc: 'systemd’siz, eski bilgisayarlar için', profile: 'antiX', sizeGB: 2.3,
    steps: [{ dir: 'https://sourceforge.net/projects/antix-linux/files/Final/', sub: /(antiX-[\d.]+)\//g, file: /antiX-[\d.]+_x64-full\.iso(?!\.)/g, suffix: '/download' }] },
  { id: 'tinycore', kat: 'hafif', renk: '#3b6aa0', rozet: 'TC', name: 'Tiny Core Linux', desc: 'Minicik masaüstü (250 MB)', profile: 'Diğer Linux', sizeGB: 0.25,
    steps: [{ dir: 'http://tinycorelinux.net/16.x/x86/release/', file: /CorePlus-current\.iso/g }] },
  { id: 'slitaz', kat: 'hafif', renk: '#d6a13b', rozet: 'SLI', name: 'SliTaz', desc: '60 MB’lık tam masaüstü', profile: 'SliTaz', sizeGB: 0.06,
    url: 'https://mirror.slitaz.org/iso/rolling/slitaz-rolling.iso' },
];

// Sürüm sıralaması: "24.04.10" > "24.04.9"
const verCmp = (a, b) => a.localeCompare(b, 'en', { numeric: true });
const uniq = (arr) => [...new Set(arr)];

async function listing(url) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return { html: await r.text(), base: r.url };
}
const matches = (html, re) => uniq([...html.matchAll(new RegExp(re.source, 'g'))].map((m) => m[1] || m[0])).sort(verCmp);

/** Katalog öğesi için gerçek indirme adresini bul */
async function resolve(entry) {
  if (entry.url) return entry.url; // eklentilerden gelen doğrudan adresler
  for (const st of entry.steps) {
    const { html, base } = await listing(st.dir);
    if (!st.sub) {
      const files = matches(html, st.file);
      if (files.length) return new URL(files[files.length - 1], base).href;
      continue;
    }
    // Sürüm klasörlerini yeniden eskiye dene (ör. FreeBSD'de RC olan klasörü atla)
    for (const v of matches(html, st.sub).reverse()) {
      const dirUrl = new URL(`${v}/${st.then || ''}`, base).href;
      try {
        const sub = await listing(dirUrl);
        const files = matches(sub.html, st.file);
        if (files.length) return new URL(files[files.length - 1], sub.base).href + (st.suffix || '');
      } catch { /* sonraki sürüm */ }
    }
  }
  throw new Error(`${entry.name} için indirme adresi bulunamadı`);
}

/**
 * İndir (devam ettirilebilir değil; yarım kalan .part dosyası silinir).
 * @returns yerel ISO yolu
 */
/** 7-Zip yürütülebilir dosyası (paketlenmiş uygulamada asar dışında) */
function sevenZip() {
  const p = require('7zip-bin').path7za;
  return p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
}
/** Arşivden kalıba uyan ilk dosyayı çıkar (zip: adm-zip, 7z: 7za) */
async function extractFirst(archive, kind, re, outFile) {
  if (kind === 'zip') {
    const AdmZip = require('adm-zip');
    const e = new AdmZip(archive).getEntries().find((x) => !x.isDirectory && re.test(x.entryName));
    if (!e) return false;
    fs.writeFileSync(outFile, e.getData()); return true;
  }
  const { execFile } = require('child_process');
  const tmp = fs.mkdtempSync(path.join(path.dirname(outFile), '.cikar-'));
  try {
    try { fs.chmodSync(sevenZip(), 0o755); } catch { /* Windows */ }
    await new Promise((res, rej) => execFile(sevenZip(), ['x', '-y', `-o${tmp}`, archive], { windowsHide: true, maxBuffer: 1 << 20 }, (err) => (err ? rej(new Error('Arşiv açılamadı: ' + err.message)) : res())));
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : [path.join(d, x.name)]));
    const hit = walk(tmp).find((f) => re.test(path.basename(f)));
    if (!hit) return false;
    fs.renameSync(hit, outFile); return true;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

async function download(entry, isoDir, onProgress, signal) {
  fs.mkdirSync(isoDir, { recursive: true });
  const url = await resolve(entry);
  const guessName = (u) => decodeURIComponent(new URL(u).pathname.split('/').filter((x) => x && x !== 'download').pop() || 'indirilen');
  const arsiv = entry.arsiv || (entry.zipIso ? 'zip' : null); // zip | 7z | null
  const icerik = entry.icerik || entry.zipIso || /\.iso$/i;
  const outExt = String(icerik).includes('img') ? '.img' : '.iso';
  // Önbellek: aynı adresten önceden çıkarılmış dosya
  const cachedName = entry.id ? `${String(entry.id).replace(/[^\w.-]+/g, '_')}${arsiv ? outExt : ''}` : null;
  if (cachedName && arsiv && fs.existsSync(path.join(isoDir, cachedName))) return { file: path.join(isoDir, cachedName), url, cached: true };
  const r = await fetch(url, { redirect: 'follow', signal });
  if (!r.ok || !r.body) throw new Error(`İndirme başarısız: HTTP ${r.status}`);
  const cd = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(r.headers.get('content-disposition') || '');
  const fileName = path.basename((cd && decodeURIComponent(cd[1])) || guessName(r.url || url)).replace(/[<>:"|?*]/g, '_');
  const target = path.join(isoDir, fileName);
  const finalIso = arsiv ? path.join(isoDir, cachedName || fileName.replace(/\.(zip|7z)$/i, '') + outExt) : target;
  if (fs.existsSync(finalIso)) { try { r.body.cancel(); } catch { /* yoksay */ } return { file: finalIso, url, cached: true }; }
  const part = target + '.part';
  const total = Number(r.headers.get('content-length')) || entry.sizeGB * 1073741824;
  let got = 0; let last = 0;
  const body = Readable.fromWeb(r.body);
  body.on('data', (c) => {
    got += c.length;
    const now = Date.now();
    if (now - last > 250) { last = now; onProgress && onProgress({ got, total, url }); }
  });
  try { await pipeline(body, fs.createWriteStream(part)); } catch (e) { fs.rmSync(part, { force: true }); throw e; }
  fs.renameSync(part, target);
  onProgress && onProgress({ got: total, total, url, done: true });
  if (arsiv) {
    const ok = await extractFirst(target, arsiv, icerik, finalIso);
    fs.rmSync(target, { force: true });
    if (!ok) throw new Error(arsiv === 'zip' ? 'Zip içinde ISO bulunamadı' : 'Arşivde disk görüntüsü bulunamadı');
  }
  return { file: finalIso, url, cached: false };
}

module.exports = { CATALOG, resolve, download, extractFirst };
