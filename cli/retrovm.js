#!/usr/bin/env node
// RetroVM komut satırı aracı (by KAE Labs)
// Windows'ta kurulum klasöründeki retrovm.cmd ile çalışır (RetroVM.exe'yi Node kipinde başlatır).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const host = require('../src/host');
const { VmStore } = require('../src/vm-store');
const { QemuRunner } = require('../src/qemu-runner');
const { PROFILES } = require('../src/profiles');
const portability = require('../src/portability');

const VERSION = (() => { try { return require('../package.json').version; } catch { return '?'; } })();

// ---- Çeviri: arayüzle aynı dil dosyaları (renderer/i18n/<dil>.json), kaynak dil Türkçe ----
let DICT = new Map(); let PATTERNS = [];
const HEBREW = /^(he|iw)\b/i;
function loadLang() {
  let code = process.env.RETROVM_DIL;
  if (!code) { try { const st = JSON.parse(fs.readFileSync(path.join(userDataDir(), 'ayarlar.json'), 'utf8')); if (st.lang && st.lang !== 'auto') code = st.lang; } catch { /* yok */ } }
  if (code && HEBREW.test(code)) { // dil olarak İbranice seçildi (Q89): başka dil seçilene kadar çalışmaz
    console.log('\n  FREE PALESTINE\n\n  Choose a language other than Hebrew to use RetroVM:\n  Preferences → Language in the app, or set RETROVM_DIL (e.g. RETROVM_DIL=en).\n');
    process.exit(1);
  }
  if (!code) {
    const loc = (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || 'tr').replace('_', '-').split('.')[0];
    code = HEBREW.test(loc) ? 'en' : /^pt/i.test(loc) ? 'pt-BR' : loc.split('-')[0]; // çevirisi olmayan dil → İngilizce
  }
  if (code === 'tr') return;
  let dict = {};
  try { dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'i18n', `${code}.json`), 'utf8')); }
  catch { try { dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'i18n', 'en.json'), 'utf8')); } catch { return; } }
  for (const [k, v] of Object.entries(dict)) {
    if (k.startsWith('_') || typeof v !== 'string') continue;
    if (/\{\w+\}/.test(k)) { const keys = []; const re = new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\w+)\\\}/g, (m, x) => { keys.push(x); return '([\\s\\S]+?)'; }) + '$'); PATTERNS.push({ re, keys, v }); }
    else DICT.set(k, v);
  }
}
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
/** t('“{a}” çalışmıyor.', { a: ad }) */
function t(src, vars) { const d = DICT.get(src); return fill(d !== undefined ? d : src, vars); }
/** Arka uçtan gelen (Türkçe) mesajları çevir */
function tm(msg) {
  const s = String(msg); if (DICT.has(s)) return DICT.get(s);
  for (const p of PATTERNS) { const m = s.match(p.re); if (m) { const v = {}; p.keys.forEach((k, i) => { v[k] = m[i + 1]; }); return fill(p.v, v); } }
  return s;
}

const out = (s = '') => process.stdout.write(s + '\n');
const fail = (msg, code = 1) => { process.stderr.write(`${t('Hata:')} ${tm(msg)}\n`); process.exit(code); };
const STATE = () => ({ off: t('Kapalı'), running: t('Çalışıyor'), saved: t('Kaydedildi'), paused: t('Duraklatıldı') });

function userDataDir() {
  if (process.env.RETROVM_DATA) return process.env.RETROVM_DATA; // uygulamayla aynı: RETROVM_DATA userData olarak kullanılır
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'RetroVM');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'RetroVM');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'RetroVM');
}
function location() {
  if (process.env.RETROVM_DATA) return { vmRoot: process.env.RETROVM_DATA };
  try { return JSON.parse(fs.readFileSync(path.join(userDataDir(), 'konum.json'), 'utf8')); } catch { /* arayüz hiç açılmamış */ }
  const docs = process.platform === 'win32' ? path.join(process.env.USERPROFILE || os.homedir(), 'Documents') : path.join(os.homedir(), 'Documents');
  return { vmRoot: path.join(fs.existsSync(docs) ? docs : os.homedir(), 'RetroVM') };
}

async function setup() {
  const loc = location();
  const qemuDir = (loc.qemuDir && fs.existsSync(loc.qemuDir) && loc.qemuDir) || host.findQemuDir(path.join(__dirname, '..'), process.resourcesPath);
  const firmware = host.findFirmware(qemuDir);
  const store = new VmStore(loc.vmRoot, () => qemuDir, () => firmware);
  const lazyRunner = async () => {
    const accel = await host.detectAccel(qemuDir);
    return new QemuRunner({ qemuDir, firmware, accel: accel.accel, accelLabel: accel.label, platform: process.platform, hostArch: process.arch, swtpm: host.findSwtpm(qemuDir), store, audioBackend: process.env.RETROVM_AUDIO });
  };
  // Durum sorguları için hızlandırıcı tespitine gerek yok
  const quick = new QemuRunner({ qemuDir, firmware, platform: process.platform, hostArch: process.arch, store });
  return { store, quick, lazyRunner, qemuDir };
}

function findVM(store, key) {
  if (!key) fail(t('Sanal makine adı gerekli. Liste için: retrovm liste'));
  const all = store.list();
  // Türkçe I/ı ve İ/i farkı yüzünden "CLI" ile "cli" eşleşsin diye normalleştir
  const norm = (s) => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFC');
  const k = norm(key);
  const hit = all.find((v) => v.id === key) || all.find((v) => norm(v.name) === k) || all.filter((v) => v.id.startsWith(key) || norm(v.name).startsWith(k));
  if (Array.isArray(hit)) {
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) fail(t('“{a}” birden fazla makineyle eşleşiyor: {b}', { a: key, b: hit.map((v) => v.name).join(', ') }));
    fail(t('“{a}” adında sanal makine yok.', { a: key }));
  }
  return hit;
}
const stateOf = (r, vm) => (r.isRunning(vm.id) ? 'running' : vm.savedState ? 'saved' : 'off');
/** Terminalde parolayı ekrana yazmadan sor */
function askHidden(question) {
  return new Promise((resolve) => {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (str) => { if (str.includes(question)) process.stdout.write(str); };
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}
const pad = (s, n) => { s = String(s); return s.length >= n ? s.slice(0, n - 1) + '…' : s + ' '.repeat(n - s.length); };
const parseFlags = (args) => {
  const flags = {}; const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) { const k = args[i].slice(2); const nxt = args[i + 1]; if (nxt !== undefined && !nxt.startsWith('--')) { flags[k] = nxt; i++; } else flags[k] = true; } else pos.push(args[i]);
  }
  return { flags, pos };
};

function help() {
  const rows = [
    ['liste', t('Tüm sanal makineleri ve durumlarını gösterir')],
    ['bilgi <ad>', t('Bir makinenin ayrıntıları')],
    ['baslat <ad> [--parola-dosyasi f]', t('Ekransız (görüntüsüz) başlatır; Ctrl+C kapatma sinyali gönderir')],
    ['', t('(şifreli makinede parola sorulur ya da RETROVM_PAROLA kullanılır)')],
    ['kapat <ad> [--bekle]', t('Kapatma sinyali gönderir (işletim sistemi düzgün kapanır)')],
    ['durdur <ad>', t('Fişi çeker (anında kapatır)')],
    ['kaydet <ad>', t('Durumu kaydedip kapatır')],
    ['duraklat <ad> | devam <ad>', t('Duraklatır / devam ettirir')],
    ['olustur <ad> --sistem <profil>', t('[--ram MB] [--cpu N] [--disk GB] [--iso dosya]')],
    ['disa-aktar <ad> <dosya> [--ova]', t('.retrovm paketi ya da OVA olarak dışa aktarır')],
    ['ice-aktar <dosya>', t('.retrovm / .ova / .ovf içe aktarır')],
    ['anlik <ad> liste|al|geri|sil [etiket]', t('Anlık görüntüleri listeler, alır, geri yükler (sonraki açılışta) ya da siler')],
    ['ostore liste', t('İndirilebilir işletim sistemlerini listeler')],
    ['ostore indir <kimlik> [--vm "Ad"]', t('Resmî sunucudan indirir, doğrular; --vm ile sanal makine de oluşturur')],
    ['profiller', t('Kullanılabilir sistem profillerini listeler')],
    ['--json', t('liste, bilgi, anlik liste, ostore liste ve profiller için makinece okunur çıktı')],
    ['surum', t('Sürümü gösterir')],
  ];
  return [`RetroVM ${VERSION} — ${t('komut satırı')} (by KAE Labs)`, '', `${t('Kullanım:')} retrovm <komut> [seçenekler]`, '',
    ...rows.map(([c, d]) => `  ${pad(c, 34)} ${d}`), '', `${t('Örnek:')}  retrovm baslat "Windows 11"`,
    t('Arayüzden açık bir makineyi kontrol etmek de mümkündür (kapat, kaydet, duraklat…).'),
    t('İngilizce komut adları da çalışır: list, info, start, shutdown, poweroff, save, pause, resume, create, export, import.')].join('\n');
}
const ALIASES = { snapshot: 'anlik', snap: 'anlik', 'anlık': 'anlik', list: 'liste', ls: 'liste', info: 'bilgi', start: 'baslat', shutdown: 'kapat', poweroff: 'durdur', stop: 'durdur', save: 'kaydet', pause: 'duraklat', resume: 'devam', create: 'olustur', export: 'disa-aktar', import: 'ice-aktar', profiles: 'profiller', version: 'surum' };

async function main(argv) {
  loadLang();
  let [cmd, ...rest] = argv;
  cmd = ALIASES[cmd] || cmd;
  const { flags, pos } = parseFlags(rest);
  if (!cmd || ['yardim', 'yardım', 'help', '--help', '-h'].includes(cmd)) return out(help());
  if (['surum', 'sürüm', '--version', '-v'].includes(cmd)) return out(`RetroVM ${VERSION}`);
  const JSONOUT = !!flags.json; const jout = (x) => out(JSON.stringify(x, null, 2)); // Q182
  if (cmd === 'profiller') { if (JSONOUT) return jout(Object.entries(PROFILES).map(([n, p]) => ({ ad: n, os: p.os, arch: p.arch, ram: p.ram, cpus: p.cpus, disk: p.disk }))); for (const [n, p] of Object.entries(PROFILES)) out(`${pad(n, 30)} ${p.arch}`); return; }
  if (cmd === 'ostore' && (pos[0] || 'liste') === 'liste') { // Q182: internet gerektirmeyen liste
    const { CATALOG } = require('../src/downloads');
    if (JSONOUT) return jout(CATALOG.map((c) => ({ kimlik: c.id, ad: c.name, kategori: c.kat, profil: c.profile, boyut: c.sizeGB ? c.sizeGB + ' GB' : null, site: c.site || null })));
    out(`${pad(t('KİMLİK'), 14)}${pad(t('AD'), 26)}${pad(t('PROFİL'), 18)}${t('BOYUT')}`);
    for (const c of CATALOG) out(`${pad(c.id, 14)}${pad(c.name, 26)}${pad(c.profile || '', 18)}${c.sizeGB ? c.sizeGB + ' GB' : ''}`);
    return;
  }
  // Uygulama kilidi (Q107): makinelere dokunan komutlardan önce parola sorulur (RETROVM_UYGULAMA_PAROLA ile de verilebilir)
  let lock = null; try { lock = JSON.parse(fs.readFileSync(path.join(userDataDir(), 'ayarlar.json'), 'utf8')).appLock; } catch { /* yok */ }
  if (lock) {
    const { checkLock } = require('../src/applock');
    const pw = process.env.RETROVM_UYGULAMA_PAROLA !== undefined ? process.env.RETROVM_UYGULAMA_PAROLA : await askHidden(t('RetroVM parolası: '));
    if (!checkLock(lock, pw)) { await new Promise((r) => setTimeout(r, 1200)); fail(t('Parola yanlış.')); }
  }

  const { store, quick, lazyRunner } = await setup();

  switch (cmd) {
    case 'liste': case 'ls': {
      const vms = store.list();
      if (JSONOUT) return jout(vms.map((v) => ({ kimlik: v.id, ad: v.name, sistem: v.version || null, arch: v.arch, durum: stateOf(quick, v), ram: v.ram, cpus: v.cpus, klasor: v.group || null, etiket: v.label || null })));
      if (!vms.length) return out(t('Henüz sanal makine yok. Oluşturmak için: retrovm olustur "Adı" --sistem Ubuntu'));
      out(`${pad(t('AD'), 26)}${pad(t('SİSTEM'), 22)}${pad(t('DURUM'), 14)}${pad(t('BELLEK'), 10)}CPU`);
      for (const v of vms) out(`${pad(v.name, 26)}${pad(v.version || '', 22)}${pad(STATE()[stateOf(quick, v)], 14)}${pad(v.ram + ' MB', 10)}${v.cpus}`);
      return;
    }
    case 'bilgi': {
      const v = findVM(store, pos[0]);
      if (JSONOUT) return jout({ kimlik: v.id, ad: v.name, sistem: v.version, arch: v.arch, durum: stateOf(quick, v), ram: v.ram, cpus: v.cpus, firmware: v.firmware, secureBoot: !!v.secureBoot, tpm: !!v.tpm, diskler: (v.disks || []).map((d) => ({ yol: d.path, bicim: d.format })), iso: v.iso || null, sifreli: !!v.encrypted, anlikGoruntuler: (v.snapshots || []).length, klasor: store.dirOf(v.id) });
      const L = (k, val) => out(`${pad(t(k), 16)}: ${val}`);
      L('Ad', v.name); L('Kimlik', v.id); L('Sistem', `${v.version} (${v.arch})`); L('Durum', STATE()[stateOf(quick, v)]);
      L('Bellek', `${v.ram} MB`); L('İşlemci', v.cpus); L('Ürün yazılımı', `${v.firmware}${v.secureBoot ? ' + Secure Boot' : ''}${v.tpm ? ' + TPM' : ''}`);
      (v.disks || []).forEach((d, i) => out(`${pad(`Disk ${i}`, 16)}: ${d.path} (${d.format})`));
      L('ISO', v.iso || '—'); L('Şifreli', v.encrypted ? t('evet') : t('hayır')); L('Klasör', store.dirOf(v.id));
      return;
    }
    case 'baslat': case 'başlat': {
      const v = findVM(store, pos[0]);
      const runner = await lazyRunner();
      let password;
      if (v.encrypted) {
        password = process.env.RETROVM_PAROLA || (flags['parola-dosyasi'] ? fs.readFileSync(flags['parola-dosyasi'], 'utf8').trim() : await askHidden(t('“{a}” parolası: ', { a: v.name })));
      }
      const info = await runner.start(v, { password });
      out(t('“{a}” çalışıyor (ekransız).', { a: v.name }));
      (info.notes || []).forEach((n) => out(`  ⚠ ${tm(n)}`));
      out(t('Ekranı görmek için RetroVM arayüzünde simgesine çift tıklayın.'));
      out(t('Ctrl+C: kapatma sinyali gönder · iki kez Ctrl+C: fişi çek'));
      let presses = 0;
      process.on('SIGINT', async () => {
        presses++;
        if (presses === 1) { out('\n' + t('Kapatma sinyali gönderildi, bekleniyor…')); try { await runner.acpiShutdown(v.id); } catch { /* yoksay */ } }
        else { out(t('Fiş çekiliyor…')); await runner.powerOff(v.id); }
      });
      await new Promise((resolve) => runner.on('state', (s) => { if (s.id === v.id && (s.state === 'off' || s.state === 'saved')) { if (s.error) process.stderr.write(s.error + '\n'); resolve(); } }));
      out(t('“{a}” kapandı.', { a: v.name }));
      return;
    }
    case 'kapat': {
      const v = findVM(store, pos[0]);
      if (!quick.isRunning(v.id)) fail(t('“{a}” çalışmıyor.', { a: v.name }));
      await quick.acpiShutdown(v.id);
      out(t('“{a}” makinesine kapatma sinyali gönderildi.', { a: v.name }));
      if (flags.bekle) {
        for (let i = 0; i < 240 && quick.isRunning(v.id); i++) await new Promise((r) => setTimeout(r, 500));
        out(quick.isRunning(v.id) ? t('Makine 2 dakikada kapanmadı.') : t('Kapandı.'));
      }
      return;
    }
    case 'durdur': { const v = findVM(store, pos[0]); if (!quick.isRunning(v.id)) fail(t('“{a}” çalışmıyor.', { a: v.name })); await quick.powerOff(v.id); return out(t('“{a}” kapatıldı.', { a: v.name })); }
    case 'kaydet': { const v = findVM(store, pos[0]); if (!quick.isRunning(v.id)) fail(t('“{a}” çalışmıyor.', { a: v.name })); await quick.saveState(v.id); return out(t('“{a}” durumu kaydedildi.', { a: v.name })); }
    case 'duraklat': { const v = findVM(store, pos[0]); await quick.pause(v.id); return out(t('“{a}” duraklatıldı.', { a: v.name })); }
    case 'devam': { const v = findVM(store, pos[0]); await quick.resume(v.id); return out(t('“{a}” devam ediyor.', { a: v.name })); }
    case 'olustur': case 'oluştur': {
      const name = pos[0] || fail(t('Ad gerekli.'));
      const n = (x) => String(x).toLocaleLowerCase('tr').replace(/ı/g, 'i');
      const version = flags.sistem && Object.keys(PROFILES).find((p) => n(p) === n(flags.sistem));
      if (!version) fail(t('Geçerli bir --sistem verin. Liste için: retrovm profiller'));
      const vm = await store.create({ name, version, ram: flags.ram ? +flags.ram : undefined, cpus: flags.cpu ? +flags.cpu : undefined, iso: flags.iso ? path.resolve(flags.iso) : '', disk: { size: flags.disk ? +flags.disk : PROFILES[version].disk, format: 'qcow2' } });
      return out(t('“{a}” oluşturuldu ({b}).', { a: vm.name, b: vm.id }));
    }
    case 'disa-aktar': case 'dışa-aktar': {
      const v = findVM(store, pos[0]); const file = pos[1] || fail(t('Hedef dosya gerekli.'));
      if (quick.isRunning(v.id)) fail(t('Önce makineyi kapatın.'));
      const progress = (p) => out(`  ${tm(p.step)}…`);
      await (flags.ova ? portability.exportOVA(store, v.id, path.resolve(file), progress) : portability.exportRetroVM(store, v.id, path.resolve(file), progress));
      return out(t('Dışa aktarıldı: {a}', { a: path.resolve(file) }));
    }
    case 'ice-aktar': case 'içe-aktar': {
      const file = path.resolve(pos[0] || fail(t('Dosya gerekli.')));
      const vm = /\.retrovm$/i.test(file) ? await portability.importRetroVM(store, file) : await portability.importOVA(store, file, (p) => out(`  ${tm(p.step)}…`));
      return out(t('İçe aktarıldı: “{a}” ({b})', { a: vm.name, b: vm.id }));
    }
    case 'anlik': { // Q182: anlık görüntüler
      const v = findVM(store, pos[0]); const op = pos[1] || 'liste'; const snaps = v.snapshots || [];
      const runner = quick.isRunning(v.id) ? quick : await lazyRunner();
      if (op === 'liste' || op === 'list') {
        if (JSONOUT) return jout(snaps.map((s) => ({ etiket: s.tag, ad: s.name, tarih: s.date, ust: s.parent || null, gecerli: v.currentSnapshot === s.tag })));
        if (!snaps.length) return out(t('“{a}” için anlık görüntü yok.', { a: v.name }));
        for (const s of snaps) out(`${v.currentSnapshot === s.tag ? '▶' : ' '} ${pad(s.tag, 22)}${pad(s.name, 28)}${new Date(s.date).toLocaleString()}`);
        return;
      }
      if (op === 'al' || op === 'take') {
        const tag = await runner.takeSnapshotAny(v.id);
        store.update(v.id, { snapshots: [...snaps, { tag, name: flags.ad || pos[2] || t('Komut satırından'), parent: v.currentSnapshot || null, date: new Date().toISOString() }], currentSnapshot: tag });
        return JSONOUT ? jout({ etiket: tag }) : out(t('Anlık görüntü alındı: {a}', { a: tag }));
      }
      const tag = pos[2] || fail(t('Etiket gerekli. Liste için: retrovm anlik "{a}" liste', { a: v.name }));
      const s = snaps.find((x) => x.tag === tag || x.name === tag) || fail(t('Anlık görüntü bulunamadı: {a}', { a: tag }));
      if (op === 'sil' || op === 'delete') {
        await runner.deleteSnapshot(v.id, s.tag);
        const rest = snaps.filter((x) => x.tag !== s.tag).map((x) => (x.parent === s.tag ? { ...x, parent: s.parent || null } : x));
        store.update(v.id, { snapshots: rest, currentSnapshot: v.currentSnapshot === s.tag ? s.parent || null : v.currentSnapshot, ...(v.restoreTag === s.tag ? { restoreTag: null } : {}) });
        return out(t('Silindi: {a}', { a: s.name }));
      }
      if (op === 'geri' || op === 'restore') {
        if (quick.isRunning(v.id)) { await quick.restoreSnapshot(v.id, s.tag); return out(t('“{a}” anlık görüntüsüne dönüldü.', { a: s.name })); }
        if (v.savedState) { try { await runner.deleteSnapshot(v.id, v.savedState); } catch { /* yoksay */ } }
        store.update(v.id, { savedState: null, restoreTag: s.tag, currentSnapshot: s.tag });
        return out(t('Makine bir sonraki açılışta “{a}” anlık görüntüsünden başlayacak.', { a: s.name }));
      }
      return fail(t('Bilinmeyen işlem: {a} (liste, al, geri, sil)', { a: op }));
    }
    case 'ostore': { // Q182: indir
      const { CATALOG, download } = require('../src/downloads');
      if (pos[0] !== 'indir' && pos[0] !== 'download') fail(t('Kullanım: retrovm ostore liste | retrovm ostore indir <kimlik> [--vm "Ad"]'));
      const entry = CATALOG.find((c) => c.id === pos[1]) || fail(t('Bilinmeyen kimlik: {a}. Liste için: retrovm ostore liste', { a: pos[1] || '' }));
      const isoDir = path.join(path.dirname(store.root), 'ISO'); let lastPct = -10;
      const r = await download(entry, isoDir, (p) => { const pct = p.total ? Math.floor((100 * p.got) / p.total) : null; if (pct !== null && pct >= lastPct + 10) { lastPct = pct; out(`  %${pct}`); } });
      out(t('İndirildi: {a}', { a: r.file }) + (r.verified ? ` (${t('doğrulandı')})` : ''));
      if (flags.vm) {
        const prof = PROFILES[entry.profile] ? entry.profile : 'Diğer Linux';
        const vm = await store.create({ name: flags.vm === true ? entry.name : flags.vm, version: prof, iso: r.file, disk: { size: PROFILES[prof].disk, format: 'qcow2' } });
        out(t('“{a}” oluşturuldu ({b}).', { a: vm.name, b: vm.id }));
      }
      return JSONOUT ? jout({ dosya: r.file, dogrulandi: !!r.verified, surum: r.version || null }) : undefined;
    }
    default: fail(`${t('Bilinmeyen komut: {a}', { a: cmd })}\n\n${help()}`);
  }
}

process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); });
main(process.argv.slice(2)).then(() => process.exit(0)).catch((e) => fail(e.message));
