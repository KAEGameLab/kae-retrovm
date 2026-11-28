// Ücretsiz işletim sistemi kataloğu + indirici. Sürüm numaraları sabit yazılmaz:
// resmi indirme klasörleri okunup en güncel dosya seçilir, böylece katalog eskimez.
'use strict';
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const CATALOG = [
  { id: 'ubuntu', name: 'Ubuntu 24.04 LTS', desc: 'Masaüstü, en popüler Linux', profile: 'Ubuntu', sizeGB: 6.2,
    steps: [{ dir: 'https://releases.ubuntu.com/24.04/', file: /ubuntu-24\.04(?:\.\d+)?-desktop-amd64\.iso/g }] },
  { id: 'debian', name: 'Debian (güncel)', desc: 'Kararlı, ağ üzerinden kurulum', profile: 'Debian', sizeGB: 0.8,
    steps: [{ dir: 'https://cdimage.debian.org/debian-cd/current/amd64/iso-cd/', file: /debian-[\d.]+-amd64-netinst\.iso/g }] },
  { id: 'fedora', name: 'Fedora Workstation', desc: 'Yeni teknolojiler, GNOME', profile: 'Fedora', sizeGB: 2.6,
    steps: [{ dir: 'https://download.fedoraproject.org/pub/fedora/linux/releases/', sub: /(\d{2})\//g, then: 'Workstation/x86_64/iso/', file: /Fedora-Workstation-Live-[\w.-]+\.x86_64\.iso/g }] },
  { id: 'alpine', name: 'Alpine Linux', desc: 'Çok hafif (300 MB), sunucu', profile: 'Alpine', sizeGB: 0.3,
    steps: [{ dir: 'https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/x86_64/', file: /alpine-standard-[\d.]+-x86_64\.iso/g }] },
  { id: 'freebsd', name: 'FreeBSD', desc: 'Klasik UNIX', profile: 'FreeBSD', sizeGB: 1.3,
    steps: [{ dir: 'https://download.freebsd.org/releases/amd64/amd64/ISO-IMAGES/', sub: /(\d+\.\d+)\//g, file: /FreeBSD-[\d.]+-RELEASE-amd64-disc1\.iso(?!\.)/g }] },
  { id: 'tinycore', name: 'Tiny Core Linux', desc: 'Minicik masaüstü (250 MB)', profile: 'Diğer Linux', sizeGB: 0.25,
    steps: [{ dir: 'http://tinycorelinux.net/16.x/x86/release/', file: /CorePlus-current\.iso/g }] },
  { id: 'freedos', name: 'FreeDOS 1.3', desc: 'DOS oyunları ve eski programlar', profile: 'FreeDOS', sizeGB: 0.4,
    steps: [{ dir: 'https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/distributions/1.3/official/', file: /FD13-LiveCD\.zip/g }], zipIso: /\.iso$/i },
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
        if (files.length) return new URL(files[files.length - 1], sub.base).href;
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
