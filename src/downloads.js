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
  { id: 'ubuntu', site: 'https://ubuntu.com', kat: 'linux', renk: '#e95420', rozet: 'UBU', name: 'Ubuntu 24.04 LTS', desc: 'Masaüstü, en popüler Linux', profile: 'Ubuntu', sizeGB: 6.2,
    steps: [{ dir: 'https://releases.ubuntu.com/24.04/', file: /ubuntu-24\.04(?:\.\d+)?-desktop-amd64\.iso/g }] },
  { id: 'mint', site: 'https://linuxmint.com', kat: 'linux', renk: '#87cf3e', rozet: 'MINT', name: 'Linux Mint', desc: 'Windows’tan geçenler için kolay masaüstü', profile: 'Linux Mint', sizeGB: 2.9,
    steps: [{ dir: 'https://mirrors.edge.kernel.org/linuxmint/stable/', sub: /(\d+(?:\.\d+)?)\//g, file: /linuxmint-[\d.]+-cinnamon-64bit\.iso/g },
      { dir: 'https://mirror.csclub.uwaterloo.ca/linuxmint/stable/', sub: /(\d+(?:\.\d+)?)\//g, file: /linuxmint-[\d.]+-cinnamon-64bit\.iso/g },
      { dir: 'https://mirror.rackspace.com/linuxmint/iso/stable/', sub: /(\d+(?:\.\d+)?)\//g, file: /linuxmint-[\d.]+-cinnamon-64bit\.iso/g }] },
  { id: 'debian', site: 'https://www.debian.org', kat: 'linux', renk: '#d70a53', rozet: 'DEB', name: 'Debian (güncel)', desc: 'Kararlı, ağ üzerinden kurulum', profile: 'Debian', sizeGB: 0.8,
    steps: [{ dir: 'https://cdimage.debian.org/debian-cd/current/amd64/iso-cd/', file: /debian-[\d.]+-amd64-netinst\.iso/g }] },
  { id: 'fedora', site: 'https://fedoraproject.org', kat: 'linux', renk: '#51a2da', rozet: 'FED', name: 'Fedora Workstation', desc: 'Yeni teknolojiler, GNOME', profile: 'Fedora', sizeGB: 2.6,
    steps: [{ dir: 'https://download.fedoraproject.org/pub/fedora/linux/releases/', sub: /(\d{2})\//g, then: 'Workstation/x86_64/iso/', file: /Fedora-Workstation-Live-[\w.-]+\.x86_64\.iso/g }] },
  { id: 'opensuse', site: 'https://www.opensuse.org', kat: 'linux', renk: '#73ba25', rozet: 'SUSE', name: 'openSUSE Tumbleweed', desc: 'Sürekli güncel, ağ üzerinden kurulum', profile: 'openSUSE', sizeGB: 0.4,
    url: 'https://download.opensuse.org/tumbleweed/iso/openSUSE-Tumbleweed-NET-x86_64-Current.iso' },
  { id: 'arch', site: 'https://archlinux.org', kat: 'linux', renk: '#1793d1', rozet: 'ARCH', name: 'Arch Linux', desc: 'Kendin kur, en güncel paketler', profile: 'Arch', sizeGB: 1.3,
    steps: [{ dir: 'https://geo.mirror.pkgbuild.com/iso/latest/', file: /archlinux-\d{4}\.\d{2}\.\d{2}-x86_64\.iso(?!\.)/g }] },
  { id: 'alpine', site: 'https://alpinelinux.org', kat: 'linux', renk: '#0d597f', rozet: 'ALP', name: 'Alpine Linux', desc: 'Çok hafif (300 MB), sunucu', profile: 'Alpine', sizeGB: 0.3,
    steps: [{ dir: 'https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/x86_64/', file: /alpine-standard-[\d.]+-x86_64\.iso/g }] },
  // ---- BSD ----
  { id: 'freebsd', site: 'https://www.freebsd.org', kat: 'bsd', renk: '#ab2b28', rozet: 'FBSD', name: 'FreeBSD', desc: 'Klasik UNIX', profile: 'FreeBSD', sizeGB: 1.3,
    steps: [{ dir: 'https://download.freebsd.org/releases/amd64/amd64/ISO-IMAGES/', sub: /(\d+\.\d+)\//g, file: /FreeBSD-[\d.]+-RELEASE-amd64-disc1\.iso(?!\.)/g }] },
  { id: 'openbsd', site: 'https://www.openbsd.org', kat: 'bsd', renk: '#f2ca30', rozet: 'OBSD', name: 'OpenBSD', desc: 'Güvenlik odaklı UNIX', profile: 'OpenBSD', sizeGB: 0.8,
    steps: [{ dir: 'https://cdn.openbsd.org/pub/OpenBSD/', sub: /(\d\.\d)\//g, then: 'amd64/', file: /install\d+\.iso/g }] },
  { id: 'netbsd', site: 'https://www.netbsd.org', kat: 'bsd', renk: '#f26711', rozet: 'NBSD', name: 'NetBSD', desc: '“Her yerde çalışır” UNIX', profile: 'NetBSD', sizeGB: 0.7,
    steps: [{ dir: 'https://cdn.netbsd.org/pub/NetBSD/iso/', sub: /(\d+\.\d+)\//g, file: /NetBSD-[\d.]+-amd64\.iso(?!\.)/g }] },
  // ---- Alternatif ----
  { id: 'reactos', site: 'https://reactos.org', kat: 'alternatif', renk: '#3c8ad8', rozet: 'ROS', name: 'ReactOS', desc: 'Windows uyumlu, açık kaynak', profile: 'ReactOS', sizeGB: 0.12,
    url: 'https://sourceforge.net/projects/reactos/files/ReactOS/0.4.15/ReactOS-0.4.15-release-1-gdbb43bbaeb2-x86-iso.zip/download', arsiv: 'zip', icerik: /\.iso$/i },
  { id: 'haiku', site: 'https://www.haiku-os.org', kat: 'alternatif', renk: '#f7c840', rozet: 'HAIKU', name: 'Haiku', desc: 'BeOS’tan esinlenen masaüstü', profile: 'Haiku', sizeGB: 1.4,
    steps: [{ dir: 'https://ftp.osuosl.org/pub/haiku/', sub: /(r1beta\d+)\//g, file: /haiku-r1beta\d+-x86_64-anyboot\.iso(?!\.)/g }] },
  { id: 'kolibrios', site: 'https://kolibrios.org', kat: 'alternatif', renk: '#2f9e6e', rozet: 'KOS', name: 'KolibriOS', desc: 'Minik, assembly ile yazılmış sistem', profile: 'KolibriOS', sizeGB: 0.1,
    url: 'https://builds.kolibrios.org/en_US/latest-iso.7z', arsiv: '7z', icerik: /\.iso$/i },
  { id: 'freedos', site: 'https://www.freedos.org', kat: 'alternatif', renk: '#4b8b3b', rozet: 'DOS', name: 'FreeDOS 1.3', desc: 'DOS oyunları ve eski programlar', profile: 'FreeDOS', sizeGB: 0.4,
    steps: [{ dir: 'https://www.ibiblio.org/pub/micro/pc-stuff/freedos/files/distributions/1.3/official/', file: /FD13-LiveCD\.zip/g }], zipIso: /\.iso$/i },
  // ---- Hafif / eski bilgisayar ----
  { id: 'puppy', site: 'https://puppylinux-woof-ce.github.io', kat: 'hafif', renk: '#8a5a2b', rozet: 'PUP', name: 'Puppy Linux', desc: 'Tamamen bellekte çalışan hafif masaüstü', profile: 'Puppy Linux', sizeGB: 0.8,
    steps: [{ dir: 'https://distro.ibiblio.org/puppylinux/puppy-bookwormpup/BookwormPup64/', sub: /(\d+(?:\.\d+)+)\//g, file: /BookwormPup64_[\d.]+\.iso(?!\.)/g }] },
  { id: 'antix', site: 'https://antixlinux.com', kat: 'hafif', renk: '#5a5a5a', rozet: 'ANTI', name: 'antiX', desc: 'systemd’siz, eski bilgisayarlar için', profile: 'antiX', sizeGB: 2.3,
    steps: [{ dir: 'https://sourceforge.net/projects/antix-linux/files/Final/', sub: /(antiX-[\d.]+)\//g, file: /antiX-[\d.]+_x64-full\.iso(?!\.)/g, suffix: '/download' }] },
  { id: 'tinycore', site: 'http://tinycorelinux.net', kat: 'hafif', renk: '#3b6aa0', rozet: 'TC', name: 'Tiny Core Linux', desc: 'Minicik masaüstü (250 MB)', profile: 'Diğer Linux', sizeGB: 0.25,
    steps: [{ dir: 'http://tinycorelinux.net/16.x/x86/release/', file: /CorePlus-current\.iso/g }] },
  { id: 'slitaz', site: 'https://www.slitaz.org', kat: 'hafif', renk: '#d6a13b', rozet: 'SLI', name: 'SliTaz', desc: '60 MB’lık tam masaüstü', profile: 'SliTaz', sizeGB: 0.06,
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
const resolved = new Map(); // id → { url, at }
async function resolve(entry) {
  if (entry.url) return entry.url; // eklentilerden gelen doğrudan adresler
  const c = entry.id && resolved.get(entry.id); if (c && Date.now() - c.at < 30 * 60 * 1000) return c.url;
  const u = await resolveFresh(entry); if (entry.id) resolved.set(entry.id, { url: u, at: Date.now() }); return u;
}
async function resolveFresh(entry) {
  for (const st of entry.steps) {
    let html; let base;
    try { ({ html, base } = await listing(st.dir)); } catch { continue; } // sunucu yanıt vermezse sonraki yansı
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

/** Dosya adından sürüm etiketi (Q138): "ubuntu-24.04.3-…" → "24.04.3", "install80.iso" → "8.0" */
function versionOf(url) {
  let n = ''; try { n = decodeURIComponent(new URL(url).pathname).split('/').filter((x) => x && x !== 'download').pop() || ''; } catch { return null; }
  if (/tumbleweed/i.test(n)) return 'Tumbleweed';
  if (/^Fedora-/i.test(n)) { const f = /-(\d{2})-[\d.]+\.x86_64/.exec(n); if (f) return f[1]; }
  if (/rolling/i.test(n)) return 'rolling';
  let m = /install(\d)(\d)\.iso/i.exec(n); if (m) return `${m[1]}.${m[2]}`;
  m = /r1beta\d+/i.exec(n); if (m) return m[0].toUpperCase().replace('R1BETA', 'R1/beta');
  m = /\d{4}\.\d{2}\.\d{2}/.exec(n); if (m) return m[0];
  m = /\d+(?:\.\d+)+/.exec(n); if (m) return m[0];
  m = /-(\d{2})-/.exec(n); return m ? m[1] : null;
}

/** Resmî özet listesini bul (Q139). Dönüş: { algo, hash, from } ya da null */
async function findChecksum(fileUrl, fileName, signal) {
  if (/sourceforge\.net/i.test(fileUrl)) return null; // SourceForge yansılarında özet listesi yok
  const dir = fileUrl.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const cands = [`${fileUrl}.sha256`, `${dir}SHA256SUMS`, `${dir}sha256sums.txt`, `${dir}sha256sum.txt`, `${dir}SHA256`, `${dir}SHA512`];
  try { // klasör listesinde CHECKSUM / sha256 içeren dosyalar (Fedora, FreeBSD…)
    const { html, base } = await listing(dir);
    for (const f of uniq([...html.matchAll(/href="(?:\.\/)?([^"?#/]*(?:CHECKSUM|sha256|SHA512)[^"?#/]*)"/gi)].map((m) => m[1]))) cands.push(new URL(f, base).href);
  } catch { /* liste yok */ }
  const esc = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const u of uniq(cands)) {
    try {
      const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.any ? AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]) : AbortSignal.timeout(15000) });
      if (!r.ok) continue;
      const txt = (await r.text()).slice(0, 2000000);
      let m = new RegExp(`^\\s*([a-f0-9]{64}|[a-f0-9]{128})\\s+\\*?(?:\\S*/)?${esc}\\s*$`, 'im').exec(txt);
      if (m) return { algo: m[1].length === 128 ? 'sha512' : 'sha256', hash: m[1].toLowerCase(), from: u };
      m = new RegExp(`(SHA256|SHA512)\\s*\\((?:\\S*/)?${esc}\\)\\s*=\\s*([a-f0-9]+)`, 'i').exec(txt);
      if (m) return { algo: m[1].toLowerCase(), hash: m[2].toLowerCase(), from: u };
      if (u === `${fileUrl}.sha256`) { const one = /^\s*([a-f0-9]{64})\b/im.exec(txt); if (one) return { algo: 'sha256', hash: one[1].toLowerCase(), from: u }; } // dosyanın kendi özeti
    } catch { /* sonraki aday */ }
  }
  return null;
}
function hashFile(file, algo) {
  return new Promise((res, rej) => {
    const h = require('crypto').createHash(algo);
    fs.createReadStream(file).on('data', (c) => h.update(c)).on('end', () => res(h.digest('hex'))).on('error', rej);
  });
}

/** İndir: yarım kalan .part dosyasından devam eder (Q140), varsa resmî özetle doğrular (Q139) */
async function download(entry, isoDir, onProgress, signal) {
  fs.mkdirSync(isoDir, { recursive: true });
  const url = await resolve(entry);
  const guessName = (u) => decodeURIComponent(new URL(u).pathname.split('/').filter((x) => x && x !== 'download').pop() || 'indirilen');
  const arsiv = entry.arsiv || (entry.zipIso ? 'zip' : null); // zip | 7z | null
  const icerik = entry.icerik || entry.zipIso || /\.iso$/i;
  const outExt = String(icerik).includes('img') ? '.img' : '.iso';
  const cachedName = entry.id ? `${String(entry.id).replace(/[^\w.-]+/g, '_')}${arsiv ? outExt : ''}` : null;
  if (cachedName && arsiv && fs.existsSync(path.join(isoDir, cachedName))) return { file: path.join(isoDir, cachedName), url, cached: true };
  let r = await fetch(url, { redirect: 'follow', signal });
  if (!r.ok || !r.body) throw new Error(`İndirme başarısız: HTTP ${r.status}`);
  const finalUrl = r.url || url;
  const cd = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(r.headers.get('content-disposition') || '');
  const fileName = path.basename((cd && decodeURIComponent(cd[1])) || guessName(finalUrl)).replace(/[<>:"|?*]/g, '_');
  const target = path.join(isoDir, fileName);
  const finalIso = arsiv ? path.join(isoDir, cachedName || fileName.replace(/\.(zip|7z)$/i, '') + outExt) : target;
  if (fs.existsSync(finalIso)) { try { await r.body.cancel(); } catch { /* yoksay */ } return { file: finalIso, url, cached: true }; }
  const part = target + '.part';
  const fullLen = Number(r.headers.get('content-length')) || 0;
  let start = 0;
  if (fs.existsSync(part)) { // Q140: kaldığı yerden devam
    const have = fs.statSync(part).size;
    if (have > 0 && (!fullLen || have < fullLen)) {
      try { await r.body.cancel(); } catch { /* yoksay */ }
      const r2 = await fetch(finalUrl, { headers: { Range: `bytes=${have}-` }, redirect: 'follow', signal });
      if (r2.status === 206 && r2.body) { r = r2; start = have; } else if (r2.ok && r2.body) { r = r2; fs.rmSync(part, { force: true }); } else throw new Error(`İndirme başarısız: HTTP ${r2.status}`);
    } else if (fullLen && have >= fullLen) { try { await r.body.cancel(); } catch { /* yoksay */ } start = -1; }
  }
  const total = fullLen || entry.sizeGB * 1073741824;
  if (start !== -1) {
    let got = start; let last = 0;
    const body = Readable.fromWeb(r.body);
    body.on('data', (c) => {
      got += c.length;
      const now = Date.now();
      if (now - last > 250) { last = now; onProgress && onProgress({ got, total, url, resumed: start > 0 }); }
    });
    await pipeline(body, fs.createWriteStream(part, { flags: start > 0 ? 'a' : 'w' })); // hata olursa .part kalır, sonra devam edilir
  }
  fs.renameSync(part, target);
  onProgress && onProgress({ got: total, total, url, done: true });
  // Q139: resmî özetle doğrula
  let verified = null;
  try {
    const sum = await findChecksum(finalUrl, fileName, signal);
    if (sum) {
      onProgress && onProgress({ got: total, total, url, verifying: true });
      const h = await hashFile(target, sum.algo);
      if (h !== sum.hash) { fs.rmSync(target, { force: true }); throw new Error('Doğrulama başarısız: dosya bozuk indi (özet eşleşmedi). Lütfen yeniden indirin.'); }
      verified = sum.algo.toUpperCase();
    }
  } catch (e) { if (/Doğrulama başarısız/.test(e.message)) throw e; /* özet bulunamadı: doğrulanmadan devam */ }
  if (arsiv) {
    const ok = await extractFirst(target, arsiv, icerik, finalIso);
    fs.rmSync(target, { force: true });
    if (!ok) throw new Error(arsiv === 'zip' ? 'Zip içinde ISO bulunamadı' : 'Arşivde disk görüntüsü bulunamadı');
  }
  return { file: finalIso, url, cached: false, verified, version: versionOf(finalUrl) };
}

module.exports = { CATALOG, resolve, download, extractFirst, versionOf, findChecksum };
