// RetroVM eklenti sistemi.
// Paket: .rvplugin (zip) → eklenti.json + dosyalar.
//   {
//     "id": "kullanici.eklenti-adi", "ad": "…", "surum": "1.0.0", "yazar": "…", "aciklama": "…",
//     "turler": ["tema", "profil", "arac", "dil", "duzeltme"],
//     "izinler": ["vm-oku", "vm-kontrol", "ag", "indirme", "bildirim"],
//     "tema": "tema.css",                       // tüm pencerelere eklenen CSS (tema / erişilebilirlik düzeltmesi)
//     "profiller": "profiller.json",           // yeni işletim sistemi profilleri
//     "indirmeler": "indirmeler.json",         // ücretsiz OS kataloğuna yeni girişler (izin: indirme)
//     "diller": { "en": "diller/en.json" },    // dil paketleri / çeviri düzeltmeleri
//     "kod": "main.js"                          // korumalı alanda çalışan JavaScript (menü komutları, paneller)
//   }
// Mağaza: GitHub'da "retrovm-eklenti" konusu (topic) eklenmiş herkese açık repolar; son sürümdeki .rvplugin indirilir.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const PERMS = {
  'vm-oku': 'Sanal makinelerin adını, durumunu ve ayarlarını görebilir',
  'vm-kontrol': 'Sanal makineleri başlatabilir, duraklatabilir ve kapatabilir',
  ag: 'İnternete bağlanabilir',
  indirme: 'İşletim sistemi indirme kataloğuna yeni adresler ekleyebilir',
  bildirim: 'Bildirim penceresi gösterebilir',
  yedek: 'Sanal makineleri seçtiğiniz klasöre yedekleyebilir (dışa aktarma)',
};
const TYPES = ['tema', 'profil', 'arac', 'dil', 'duzeltme', 'arkaplan', 'ses'];
const ARCHES = ['x86_64', 'i386', 'aarch64', 'riscv64', 'ppc', 'm68k'];
const MAX_PKG = 50 * 1024 * 1024;

class PluginManager {
  constructor(root) {
    this.root = path.join(root, 'Eklentiler');
    this.stateFile = path.join(root, 'eklentiler.json');
    fs.mkdirSync(this.root, { recursive: true });
    this.state = this._readState();
  }
  _readState() { try { return JSON.parse(fs.readFileSync(this.stateFile, 'utf8')); } catch { return {}; } }
  _saveState() { fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2)); }
  dirOf(id) { return path.join(this.root, id); }

  /** .rvplugin dosyasını aç ve bildirgeyi doğrula (henüz kurmaz) */
  inspect(file) {
    const st = fs.statSync(file);
    if (st.size > MAX_PKG) throw new Error('Eklenti paketi çok büyük (en fazla 50 MB).');
    const AdmZip = require('adm-zip');
    const zip = new AdmZip(file);
    const entry = zip.getEntry('eklenti.json');
    if (!entry) throw new Error('Paket içinde eklenti.json yok.');
    let m; try { m = JSON.parse(entry.getData().toString('utf8')); } catch { throw new Error('eklenti.json okunamadı.'); }
    return { manifest: validateManifest(m), zip };
  }

  /** Doğrulanmış paketi kur. approved: kullanıcının onayladığı izinler */
  install(file, approved, source = 'dosya') {
    const { manifest, zip } = this.inspect(file);
    const dest = this.dirOf(manifest.id);
    const tmp = path.join(this.root, `.kurulum-${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(tmp, { recursive: true });
    try {
      for (const e of zip.getEntries()) {
        const name = e.entryName.replace(/\\/g, '/');
        if (e.isDirectory) continue;
        if (name.startsWith('/') || name.split('/').includes('..') || /^[a-zA-Z]:/.test(name)) throw new Error(`Güvensiz dosya yolu: ${name}`);
        const out = path.join(tmp, name);
        if (!out.startsWith(tmp + path.sep)) throw new Error(`Güvensiz dosya yolu: ${name}`);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, e.getData());
      }
      fs.rmSync(dest, { recursive: true, force: true });
      fs.renameSync(tmp, dest);
    } catch (err) { fs.rmSync(tmp, { recursive: true, force: true }); throw err; }
    const perms = (manifest.izinler || []).filter((p) => (approved || []).includes(p));
    this.state[manifest.id] = { enabled: true, perms, version: manifest.surum, source, installed: new Date().toISOString() };
    this._saveState();
    return this.get(manifest.id);
  }
  uninstall(id) {
    if (!ID_RE.test(id)) throw new Error('Geçersiz eklenti kimliği');
    fs.rmSync(this.dirOf(id), { recursive: true, force: true });
    delete this.state[id]; this._saveState();
  }
  setEnabled(id, on) { if (this.state[id]) { this.state[id].enabled = !!on; this._saveState(); } }
  has(id, perm) { const s = this.state[id]; return !!(s && s.enabled && (s.perms || []).includes(perm)); }

  get(id) {
    try {
      const m = validateManifest(JSON.parse(fs.readFileSync(path.join(this.dirOf(id), 'eklenti.json'), 'utf8')));
      return { ...m, ...this.state[id], dir: this.dirOf(id) };
    } catch { return null; }
  }
  list() { return Object.keys(this.state).map((id) => this.get(id)).filter(Boolean); }
  enabled() { return this.list().filter((p) => p.enabled); }

  /** Eklenti içindeki bir dosyayı güvenle oku (dizin dışına çıkamaz) */
  read(p, rel) {
    const base = p.dir; const f = path.resolve(base, rel || '');
    if (!f.startsWith(base + path.sep)) throw new Error('Geçersiz dosya yolu');
    return fs.readFileSync(f, 'utf8');
  }

  /** Arayüze verilen katkılar: CSS, dil paketleri */
  contributions() {
    const out = { css: [], langs: [], themes: [], backgrounds: [], soundPacks: [] };
    for (const p of this.enabled()) {
      try { if (p.tema) out.css.push({ id: p.id, css: this.read(p, p.tema) }); } catch { /* bozuk dosya: yoksay */ }
      if (p.arkaplanlar) { try { (JSON.parse(this.read(p, p.arkaplanlar)) || []).slice(0, 40).forEach((b, i) => { const v = sanitizeBackground(b); if (v) out.backgrounds.push({ key: `${p.id}#${i}`, ...v }); }); } catch { /* yoksay */ } }
      if (p.sesler) { try { const sp = sanitizeSoundPack(JSON.parse(this.read(p, p.sesler))); if (sp) out.soundPacks.push({ id: p.id, ...sp }); } catch { /* yoksay */ } }
      if (p.temaAdi) out.themes.push({ id: `eklenti-${p.id.replace(/[^a-z0-9-]/g, '-')}`, name: p.temaAdi, koyu: !!p.temaKoyu });
      for (const [code, rel] of Object.entries(p.diller || {})) {
        try { const d = JSON.parse(this.read(p, rel)); if (d && typeof d === 'object') out.langs.push({ id: p.id, code, dict: sanitizeDict(d) }); } catch { /* yoksay */ }
      }
    }
    return out;
  }
  /** Eklentilerden gelen ek OS profilleri */
  profiles() {
    const out = {};
    for (const p of this.enabled()) {
      if (!p.profiller) continue;
      try {
        const d = JSON.parse(this.read(p, p.profiller));
        for (const [name, prof] of Object.entries(d || {})) { const v = sanitizeProfile(prof); if (v) out[String(name).slice(0, 60)] = { ...v, eklenti: p.id }; }
      } catch { /* yoksay */ }
    }
    return out;
  }
  /** Eklentilerden gelen ek indirme kataloğu girişleri (yalnızca "indirme" izni olanlar, yalnızca https) */
  downloads() {
    const out = [];
    for (const p of this.enabled()) {
      if (!p.indirmeler || !this.has(p.id, 'indirme')) continue;
      try {
        for (const e of JSON.parse(this.read(p, p.indirmeler)) || []) {
          if (!e || typeof e.url !== 'string' || !/^https:\/\//.test(e.url)) continue;
          out.push({ id: `${p.id}:${String(e.id || e.name).slice(0, 40)}`, name: String(e.name || '').slice(0, 60), desc: `${String(e.desc || '').slice(0, 80)} · ${p.ad}`, profile: String(e.profile || 'Diğer / Bilinmeyen'), sizeGB: +e.sizeGB || 1, steps: [], url: e.url, zipIso: e.zipIso ? /\.iso$/i : undefined, arsiv: ['zip', '7z'].includes(e.arsiv) ? e.arsiv : (e.zipIso ? 'zip' : null), icerik: e.icerik === 'img' ? /\.img$/i : /\.iso$/i, eklenti: p.id });
        }
      } catch { /* yoksay */ }
    }
    return out;
  }
}

function validateManifest(m) {
  if (!m || typeof m !== 'object') throw new Error('Geçersiz eklenti.json');
  if (!ID_RE.test(m.id || '')) throw new Error('Eklenti kimliği geçersiz (küçük harf, rakam, nokta, tire; 3–64 karakter).');
  if (!m.ad || typeof m.ad !== 'string') throw new Error('Eklenti adı (ad) eksik.');
  const clean = {
    id: m.id, ad: m.ad.slice(0, 60), surum: String(m.surum || '1.0.0').slice(0, 20), yazar: String(m.yazar || 'Bilinmeyen').slice(0, 60),
    aciklama: String(m.aciklama || '').slice(0, 300), turler: (Array.isArray(m.turler) ? m.turler : []).filter((t) => TYPES.includes(t)),
    izinler: (Array.isArray(m.izinler) ? m.izinler : []).filter((p) => PERMS[p]), site: typeof m.site === 'string' && /^https:\/\//.test(m.site) ? m.site : null,
  };
  for (const k of ['tema', 'profiller', 'indirmeler', 'kod', 'arkaplanlar', 'sesler']) if (typeof m[k] === 'string') clean[k] = m[k];
  if (Array.isArray(m.ayarlar)) clean.ayarlar = m.ayarlar.slice(0, 20).map(sanitizeSetting).filter(Boolean);
  if (typeof m.temaAdi === 'string') { clean.temaAdi = m.temaAdi.slice(0, 40); clean.temaKoyu = !!m.temaKoyu; }
  if (m.diller && typeof m.diller === 'object') clean.diller = Object.fromEntries(Object.entries(m.diller).filter(([c, f]) => /^[a-z]{2}(-[A-Z]{2})?$/.test(c) && typeof f === 'string'));
  return clean;
}
/** Q194: ses paketi — yalnızca sentez notaları (dosya yok): { ad, sesler: { olay: [[frekans, süre, dalga, ses, gecikme, kayma], …] } } */
const SOUND_EVENTS = ['startup', 'open', 'close', 'click', 'boot', 'error', 'trash', 'snapshot'];
function sanitizeSoundPack(j) {
  if (!j || typeof j !== 'object' || !j.sesler) return null;
  const num = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const sesler = {};
  for (const ev of SOUND_EVENTS) {
    if (!Array.isArray(j.sesler[ev])) continue;
    sesler[ev] = j.sesler[ev].slice(0, 12).map((n) => (Array.isArray(n) ? [num(n[0], 20, 8000, 440), num(n[1], 0.01, 3, 0.1), ['sine', 'square', 'triangle', 'sawtooth', 'noise'].includes(n[2]) ? n[2] : 'square', num(n[3], 0, 0.15, 0.05), num(n[4], 0, 3, 0), num(n[5], 0, 4, 0)] : null)).filter(Boolean);
  }
  return Object.keys(sesler).length ? { ad: String(j.ad || '').slice(0, 40), sesler } : null;
}
/** Arka plan: yalnızca renk + CSS gradyan deseni (url() yok; dışarıdan resim yüklenemez) */
function sanitizeBackground(b) {
  if (!b || typeof b !== 'object' || typeof b.ad !== 'string') return null;
  const renk = /^#[0-9a-f]{6}$/i.test(b.renk || '') ? b.renk : '#5f6b9c';
  const desen = typeof b.desen === 'string' && b.desen.length < 1500 && !/url\s*\(|expression|[;{}<>@\\]/i.test(b.desen)
    && /^\s*(repeating-)?(linear|radial|conic)-gradient\(/.test(b.desen) ? b.desen : '';
  const boyut = typeof b.boyut === 'string' && /^(\d{1,3}px\s+\d{1,3}px|auto|cover)(\s*,\s*(\d{1,3}px\s+\d{1,3}px|auto|cover)){0,5}$/.test(b.boyut.trim()) ? b.boyut.trim() : 'auto';
  return { ad: b.ad.slice(0, 40), renk, desen, boyut };
}
/** Eklenti ayar alanı (Q132): onay | secim | sayi | metin */
function sanitizeSetting(a) {
  if (!a || typeof a !== 'object' || !/^[a-zA-Z][\w-]{0,30}$/.test(a.anahtar || '') || typeof a.etiket !== 'string') return null;
  const tur = ['onay', 'secim', 'sayi', 'metin'].includes(a.tur) ? a.tur : 'metin';
  const out = { anahtar: a.anahtar, etiket: a.etiket.slice(0, 80), tur };
  if (tur === 'secim') { out.secenekler = (Array.isArray(a.secenekler) ? a.secenekler : []).filter((x) => Array.isArray(x) && x.length === 2).slice(0, 20).map(([v, e]) => [String(v).slice(0, 40), String(e).slice(0, 60)]); if (!out.secenekler.length) return null; }
  if (tur === 'sayi') { out.min = Number.isFinite(+a.min) ? +a.min : 0; out.max = Number.isFinite(+a.max) ? +a.max : 9999; }
  out.varsayilan = tur === 'onay' ? !!a.varsayilan : tur === 'sayi' ? (Number.isFinite(+a.varsayilan) ? +a.varsayilan : out.min) : String(a.varsayilan ?? (out.secenekler ? out.secenekler[0][0] : '')).slice(0, 200);
  if (typeof a.aciklama === 'string') out.aciklama = a.aciklama.slice(0, 200);
  return out;
}
function sanitizeDict(d) { return Object.fromEntries(Object.entries(d).filter(([k, v]) => typeof k === 'string' && typeof v === 'string' && k.length < 2000 && v.length < 4000)); }
function sanitizeProfile(p) {
  if (!p || typeof p !== 'object' || !ARCHES.includes(p.arch)) return null;
  const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  return {
    os: ['windows', 'linux', 'macos', 'classicmac', 'dos', 'bsd', 'other'].includes(p.os) ? p.os : 'other', arch: p.arch,
    machine: typeof p.machine === 'string' && /^[\w,=.-]{1,40}$/.test(p.machine) ? p.machine : (p.arch.startsWith('x86') || p.arch === 'i386' ? 'q35' : 'virt'),
    ram: num(p.ram, 16, 65536, 1024), cpus: num(p.cpus, 1, 64, 1), disk: num(p.disk, 0.1, 4096, 16),
    firmware: ['bios', 'uefi', 'openbios', 'rom'].includes(p.firmware) ? p.firmware : 'bios',
    vga: ['std', 'cirrus', 'virtio', 'vmware', 'qxl', 'ramfb'].includes(p.vga) ? p.vga : 'std',
    audio: ['none', 'hda', 'ac97', 'sb16'].includes(p.audio) ? p.audio : 'none',
    nic: ['virtio', 'e1000', 'e1000e', 'rtl8139', 'ne2k_pci', 'pcnet', 'vmxnet3', 'none'].includes(p.nic) ? p.nic : 'e1000',
    diskBus: ['ide', 'sata', 'virtio', 'nvme', 'scsi'].includes(p.diskBus) ? p.diskBus : 'sata',
    ...(['486', 'pentium', 'pentium2', 'pentium3', 'qemu32', 'qemu64', 'max', 'Penryn', 'cortex-a72'].includes(p.cpuModel) ? { cpuModel: p.cpuModel } : {}),
    ...(p.floppy === true ? { floppy: true } : {}),
    ...(typeof p.not === 'string' ? { not: p.not.slice(0, 300) } : {}),
  };
}

// ---------------- Mağaza (GitHub) ----------------
let storeCache = null;
async function storeList(force = false) {
  if (!force && storeCache && Date.now() - storeCache.at < 10 * 60 * 1000) return storeCache.items;
  const r = await fetch('https://api.github.com/search/repositories?q=topic:retrovm-eklenti&sort=stars&order=desc&per_page=60', { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RetroVM' } });
  if (!r.ok) throw new Error(r.status === 403 ? 'GitHub istek sınırına ulaşıldı; birkaç dakika sonra tekrar deneyin.' : `Mağaza yüklenemedi (HTTP ${r.status}).`);
  const data = await r.json();
  const typeOf = (topics) => { const t = topics.find((x) => /^retrovm-(tema|profil|arac|dil|duzeltme|arkaplan|ses)$/.test(x)); return t ? t.slice(8) : 'arac'; };
  const items = (data.items || []).map((it) => ({
    repo: it.full_name, ad: it.name, yazar: it.owner && it.owner.login, aciklama: it.description || '', yildiz: it.stargazers_count || 0,
    tur: typeOf(it.topics || []), site: it.html_url, guncelleme: it.pushed_at,
  }));
  storeCache = { at: Date.now(), items };
  return items;
}
/** Mağazadaki eklentinin son sürümündeki .rvplugin dosyasını indir */
async function storeDownload(repo, destDir) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Geçersiz depo adı');
  const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RetroVM' } });
  if (!r.ok) throw new Error('Bu eklentinin yayınlanmış bir sürümü yok.');
  const rel = await r.json();
  const asset = (rel.assets || []).find((a) => /\.rvplugin$/i.test(a.name));
  if (!asset) throw new Error('Sürümde .rvplugin dosyası bulunamadı.');
  if (asset.size > MAX_PKG) throw new Error('Eklenti paketi çok büyük.');
  const d = await fetch(asset.browser_download_url, { redirect: 'follow' });
  if (!d.ok) throw new Error('İndirme başarısız.');
  fs.mkdirSync(destDir, { recursive: true });
  const file = path.join(destDir, `${repo.replace('/', '_')}.rvplugin`);
  fs.writeFileSync(file, Buffer.from(await d.arrayBuffer()));
  return file;
}

/** Q193: mağazadaki eklentinin ayrıntısı — son sürüm, indirme sayısı, ekran görüntüleri (en fazla 3, veri URL'si olarak) */
async function storeDetail(repo) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Geçersiz depo adı');
  const H = { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RetroVM' } };
  const [rr, rl] = await Promise.all([fetch(`https://api.github.com/repos/${repo}`, H), fetch(`https://api.github.com/repos/${repo}/releases`, H)]);
  if (!rr.ok) throw new Error(`Depo okunamadı (HTTP ${rr.status}).`);
  const r = await rr.json(); const rels = rl.ok ? await rl.json() : [];
  const latest = rels.find((x) => !x.draft && !x.prerelease) || null;
  const downloads = rels.reduce((s, x) => s + (x.assets || []).filter((a) => /\.rvplugin$/i.test(a.name)).reduce((t, a) => t + (a.download_count || 0), 0), 0);
  const shots = [];
  for (const a of ((latest && latest.assets) || []).filter((x) => /\.(png|jpe?g)$/i.test(x.name) && x.size < 1.5e6).slice(0, 3)) {
    try { const d = await fetch(a.browser_download_url, { redirect: 'follow' }); if (d.ok) shots.push(`data:${/png$/i.test(a.name) ? 'image/png' : 'image/jpeg'};base64,${Buffer.from(await d.arrayBuffer()).toString('base64')}`); } catch { /* yoksay */ }
  }
  return { repo, sahip: r.owner && r.owner.login, sahipSayfa: r.owner && r.owner.html_url, sahipTur: r.owner && r.owner.type, yildiz: r.stargazers_count || 0, izleyen: r.subscribers_count || 0,
    surum: latest ? String(latest.tag_name || '').replace(/^v/, '') : null, notlar: latest ? String(latest.body || '').slice(0, 2000) : '', tarih: latest ? latest.published_at : null, indirme: downloads, ekranlar: shots, lisans: r.license && r.license.spdx_id };
}
/** Q193: mağazadan kurulu eklentilerin güncellemesi var mı */
async function storeUpdates(installed) {
  const out = [];
  for (const p of installed.filter((x) => String(x.source || '').startsWith('magaza:')).slice(0, 20)) {
    const repo = p.source.slice(7);
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RetroVM' } });
      if (!r.ok) continue; const rel = await r.json(); const v = String(rel.tag_name || '').replace(/^v/, '');
      const newer = (a, b) => { const x = a.split('.').map(Number); const y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
      if (v && newer(v, p.surum || '0')) out.push({ id: p.id, ad: p.ad, repo, eski: p.surum, yeni: v });
    } catch { /* çevrimdışı */ }
  }
  return out;
}

module.exports = { PluginManager, PERMS, TYPES, validateManifest, sanitizeProfile, sanitizeBackground, sanitizeSoundPack, storeList, storeDownload, storeDetail, storeUpdates };
