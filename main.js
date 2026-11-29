// RetroVM — Electron ana süreç
'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const host = require('./src/host');
const { VmStore } = require('./src/vm-store');
const { QemuRunner } = require('./src/qemu-runner');
const { buildQemuCommand, toShellString } = require('./src/qemu-args');
const { OS_FAMILIES, PROFILES, setExtraProfiles } = require('./src/profiles');
const { PluginManager, PERMS, storeList, storeDownload } = require('./src/plugins');
const { PluginHost } = require('./src/plugin-host');
const downloads = require('./src/downloads');
const portability = require('./src/portability');
const logger = require('./src/logger');
const { RetroTray, resolveLang } = require('./src/tray');
const { makeLock, checkLock } = require('./src/applock');
const { preflight, applyFix } = require('./src/preflight');

/** Misafir Eklentileri ISO'su: paketlenmiş uygulamada resources/, geliştirmede vendor/ */
function guestIsoPath() {
  const c = [process.resourcesPath && path.join(process.resourcesPath, 'RetroVM-Eklentileri.iso'), path.join(__dirname, 'vendor', 'RetroVM-Eklentileri.iso')];
  return c.find((p) => p && fs.existsSync(p)) || null;
}

const DEV_SHOTS = process.env.RETROVM_SHOTS; // ekran görüntüsü otomasyonu için (geliştirme)
if (process.env.RETROVM_DATA) app.setPath('userData', process.env.RETROVM_DATA);
// Arkada kalan ana pencere de canlı VM simgelerini güncellemeye devam etsin
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Chromium dili (saat alanları vb.) kullanıcının seçtiği arayüz diliyle aynı olsun
try {
  const st = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'ayarlar.json'), 'utf8'));
  if (st.lang && st.lang !== 'auto' && !/^(he|iw)\b/i.test(st.lang)) app.commandLine.appendSwitch('lang', st.lang);
} catch { /* ilk açılış: sistem dili */ }

let mainWin = null;
const vmWindows = new Map(); // vmId -> BrowserWindow
let env = null; let store = null; let runner = null; let settings = null; let plugins = null; let pluginHost = null;

const settingsFile = () => path.join(app.getPath('userData'), 'ayarlar.json');
const DEFAULT_SETTINGS = { lang: 'auto', desktop: { kind: 'pattern', color: '#5f6b9c', pattern: 'dots', image: '' }, sounds: true, font: 'pixel', groups: [], view: 'icons' };
function loadSettings() { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { return { ...DEFAULT_SETTINGS }; } }
/** Seçilen uygulama simgesi (Q148) varsa onu, yoksa varsayılanı döndürür */
function currentIconPath() { try { const p = path.join(app.getPath('userData'), 'uygulama-simgesi.png'); if (fs.existsSync(p)) return p; } catch { /* yoksay */ } return path.join(__dirname, 'build', 'icon.png'); }
function saveSettings(s) { settings = { ...settings, ...s }; fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); return settings; }

// ---- Hata günlüğü: hiçbir şey otomatik gönderilmez ----
logger.init(path.join(app.getPath('userData'), 'gunluk'));
let crashDialogOpen = false;
function onFatal(kind, err) {
  logger.write('hata', `${kind}: ${err && err.message ? err.message : err}`, err && err.stack);
  if (!app.isReady() || crashDialogOpen || DEV_SHOTS) return;
  crashDialogOpen = true;
  dialog.showMessageBox(mainWin || undefined, {
    type: 'error', title: 'RetroVM', message: 'RetroVM beklenmedik bir hatayla karşılaştı.',
    detail: 'Ayrıntılar günlüğe yazıldı. İsterseniz GitHub’da sorun bildirebilirsiniz; hiçbir bilgi siz onaylamadan gönderilmez.',
    buttons: ['Devam', 'Sorun bildir…'], defaultId: 0, cancelId: 0,
  }).then((r) => { crashDialogOpen = false; if (r.response === 1) shell.openExternal(logger.issueUrl({ version: app.getVersion(), title: `Hata: ${String(err && err.message || err).slice(0, 80)}` })); });
}
process.on('uncaughtException', (e) => onFatal('uncaughtException', e));
process.on('unhandledRejection', (e) => onFatal('unhandledRejection', e));
// Q162: arayüz hataları da yerel günlüğe (pencere çökmesi, yakalanmamış JavaScript hataları)
app.on('web-contents-created', (ev, wc) => {
  wc.on('render-process-gone', (e, d) => logger.write('hata', `Pencere süreci kapandı: ${d && d.reason} (${d && d.exitCode})`));
  wc.on('unresponsive', () => logger.write('uyari', 'Pencere yanıt vermiyor'));
  wc.on('console-message', (e, level, message, line, sourceId) => {
    const lv = typeof level === 'number' ? level : (e && e.level === 'error' ? 3 : 0);
    if (lv >= 3) logger.write('hata', `Arayüz: ${message || (e && e.message)}`, sourceId ? `${String(sourceId).split(/[\\/]/).pop()}:${line}` : '');
  });
});

async function initBackend() {
  const qemuDir = host.findQemuDir(__dirname, process.resourcesPath);
  const firmware = host.findFirmware(qemuDir);
  // Q141: hızlandırma denetimi (Windows'ta QEMU'yu iki kez başlatır, ~3 sn) önbellekten gelir, arka planda tazelenir
  if (!settings) settings = loadSettings();
  const qemuKey = (() => { try { const b = path.join(qemuDir || '', process.platform === 'win32' ? 'qemu-system-x86_64.exe' : 'qemu-system-x86_64'); const st = fs.statSync(b); return `${process.platform}:${st.size}:${st.mtimeMs}`; } catch { return `${process.platform}:yok`; } })();
  const cached = settings.accelCache && settings.accelCache.key === qemuKey ? settings.accelCache.value : null;
  const accel = cached || { accel: 'tcg', label: 'Denetleniyor…' };
  env = { qemuDir, firmware, accel: accel.accel, accelLabel: accel.label, accelHint: accel.hint, platform: process.platform, hostArch: process.arch, swtpm: host.findSwtpm(qemuDir), audioBackend: process.env.RETROVM_AUDIO,
    splash: (() => { const p = app.isPackaged ? path.join(process.resourcesPath, 'acilis-logosu.jpg') : path.join(__dirname, 'build', 'acilis-logosu.jpg'); return fs.existsSync(p) ? p : null; })() };
  env.accelReady = host.detectAccel(qemuDir).then((a) => {
    Object.assign(env, { accel: a.accel, accelLabel: a.label, accelHint: a.hint });
    if (!cached || cached.accel !== a.accel || cached.label !== a.label) { saveSettings({ accelCache: { key: qemuKey, value: a } }); broadcast('host:changed', { accel: a.label, accelHint: a.hint || null }); }
    return a;
  }).catch(() => accel);
  if (!cached) await env.accelReady; // ilk açılışta (önbellek yokken) gerçek sonucu bekle
  // VM dosyaları görünür bir yerde: Belgeler\RetroVM (ayarlar ise uygulama verisinde kalır)
  const vmRoot = process.env.RETROVM_DATA ? app.getPath('userData') : path.join(app.getPath('documents'), 'RetroVM');
  store = new VmStore(vmRoot, () => env.qemuDir, () => env.firmware);
  env.store = store;
  runner = new QemuRunner(env);
  runner.on('state', (s) => broadcast('vm:state', s));
  runner.on('reset', (s) => broadcast('vm:reset', s));
  runner.on('state', (s) => { if (s.state !== 'running') return; const v = store.get(s.id); if (!v || ((v.volume === undefined || +v.volume === 100) && !v.muted)) return; let n = 0; const tick = async () => { if (await applyVolume(s.id).catch(() => false) || ++n > 6) return; setTimeout(tick, 4000); }; setTimeout(tick, 3000); });
  // Eklentiler
  plugins = new PluginManager(app.getPath('userData'));
  if (!settings) settings = loadSettings();
  installBundledPlugins();
  setExtraProfiles(plugins.profiles());
  pluginHost = new PluginHost({ manager: plugins, store, runner, openVmWindow: (id) => openVmWindow(id), broadcast, settingsDir: path.join(app.getPath('userData'), 'eklenti-ayarlari'), log: logger.write });
  // Komut satırı aracı VM klasörünü ve QEMU'yu buradan bulur
  try { fs.writeFileSync(path.join(app.getPath('userData'), 'konum.json'), JSON.stringify({ vmRoot, qemuDir, version: app.getVersion() }, null, 2)); } catch { /* yoksay */ }
  // Komut satırından başlatılan (dış) VM'lerin açılıp kapanmasını izle
  const ext = new Map();
  setInterval(() => {
    for (const vm of store.list()) {
      const now = !runner.running.has(vm.id) && !!runner.external(vm.id);
      if (now !== !!ext.get(vm.id)) { ext.set(vm.id, now); broadcast('vm:state', { id: vm.id, state: now ? 'running' : (store.get(vm.id) || {}).savedState ? 'saved' : 'off' }); }
    }
  }, 3000);
  // Performans: çalışan VM'ler varsa 1,5 sn'de bir ölç ve pencerelere gönder
  const { diff, stopSampler } = require('./src/stats');
  const prev = new Map(); let busy = false;
  setInterval(async () => {
    if (busy || !runner.running.size) return;
    busy = true;
    try {
      const now = Date.now();
      const list = (await runner.collect()).map((r) => {
        const p = prev.get(r.id); prev.set(r.id, { ...r, t: now });
        return { id: r.id, state: r.state, ...diff(p, r, p ? now - p.t : 1, r.vcpus) };
      });
      broadcast('vm:stats', { at: now, list });
    } catch { /* ölçüm hatası önemsiz */ } finally { busy = false; }
  }, 1500);
  app.on('will-quit', stopSampler);
  settings = loadSettings();
}

function broadcast(ch, payload) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, payload);
  if (tray && /^(vm:state|vm:changed|settings)$/.test(ch)) { clearTimeout(broadcast.tt); broadcast.tt = setTimeout(() => tray && tray.refresh(), 300); }
}

function withState(vm) {
  const r = runner.info(vm.id);
  const thumb = path.join(store.dirOf(vm.id), 'son-ekran.png');
  let diskBytes = 0; for (const d of vm.disks || []) { try { diskBytes += fs.statSync(d.path).size; } catch { /* yoksay */ } }
  return { ...vm, diskBytes, state: r ? r.state : vm.savedState ? 'saved' : 'off', thumb: fs.existsSync(thumb) ? 'file://' + thumb.replace(/\\/g, '/') + '?t=' + fs.statSync(thumb).mtimeMs : null };
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1280, height: 820, minWidth: 800, minHeight: 560,
    frame: false, // Windows çerçevesi yerine kendi Platinum başlık çubuğumuz
    backgroundColor: '#5f6b9c', title: 'RetroVM',
    icon: currentIconPath(),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false },
  });
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: DEV_SHOTS ? { demo: process.env.RETROVM_DEMO || 'shots' } : {} });
  // Kapatılırken VM'ler çalışıyorsa önce kullanıcıya sor (renderer Platinum diyaloğu gösterir)
  mainWin.on('close', (e) => {
    if (allowQuit || !runner || runner.running.size === 0) { allowQuit = true; return; }
    e.preventDefault();
    if (tray && tray.tray) { mainWin.hide(); tray.notifyHidden(); return; } // Q98: VM'ler çalışırken tepside devam
    askQuit();
  });
  mainWin.on('closed', () => {
    mainWin = null;
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.destroy(); // VM pencereleri de kapanır
  });
}
let allowQuit = false;
let tray = null;
function showMain() { if (!mainWin) return; if (mainWin.isMinimized()) mainWin.restore(); mainWin.show(); mainWin.focus(); }
/** Çalışan VM'ler varsa ne yapılacağını sor (renderer Platinum diyaloğu) */
function askQuit() {
  const list = [...runner.running.keys()].map((id) => ({ id, name: (store.get(id) || {}).name || id }));
  showMain(); mainWin.webContents.send('app:confirmQuit', list);
}
/** Dosya → Çıkış ve tepsi → Çıkış */
function requestQuit() {
  if (!runner || runner.running.size === 0) { allowQuit = true; app.quit(); return; }
  askQuit();
}
function setupTray() {
  if (DEV_SHOTS && !process.env.RETROVM_TRAY) return;
  tray = new RetroTray({
    iconPath: currentIconPath(),
    getLang: () => resolveLang(settings.lang, app.getLocale()),
    listVMs: () => (unlocked ? store.list().map(withState) : []),
    show: showMain, openVM: (id) => openVmWindow(id),
    acpi: (id) => runner.acpiShutdown(id).catch(() => {}), save: (id) => runner.saveState(id).catch(() => {}),
    recent: () => (unlocked ? (settings.recent || []).map((id) => store.get(id)).filter(Boolean).map(withState) : []),
    pauseAll: () => { for (const id of runner.running.keys()) runner.pause(id).catch(() => {}); },
    resumeAll: () => { for (const id of runner.running.keys()) runner.resume(id).catch(() => {}); },
    memSummary: () => { const used = [...runner.running.keys()].reduce((s, id) => s + ((store.get(id) || {}).ram || 0), 0); return { usedMB: used, totalMB: Math.round(require('os').totalmem() / 1048576) }; },
    quit: requestQuit,
  });
  if (!tray.create()) tray = null;
}

/** Çıkış: mode = save | acpi | off */
async function quitWith(mode) {
  const ids = [...runner.running.keys()];
  await Promise.all(ids.map(async (id) => {
    try {
      if (mode === 'save' && (store.get(id).disks || []).every((d) => d.format === 'qcow2')) return await runner.saveState(id);
      if (mode === 'acpi') {
        await runner.acpiShutdown(id);
        for (let i = 0; i < 120 && runner.isRunning(id); i++) await new Promise((r) => setTimeout(r, 500)); // en fazla 60 sn bekle
      }
    } catch { /* aşağıda zorla kapatılır */ }
    if (runner.isRunning(id)) await runner.powerOff(id);
  }));
  allowQuit = true;
  app.quit();
}

// ---- Uygulama kilidi (Q107) ----
let unlocked = true; const pendingVms = new Set();
function openVmWindow(id) {
  if (!unlocked) { pendingVms.add(id); showMain(); return; } // kilit açılınca açılır
  if (store.get(id)) { const recent = [id, ...(settings.recent || []).filter((x) => x !== id)].slice(0, 5); if (String(recent) !== String(settings.recent || [])) { saveSettings({ recent }); broadcast('settings', settings); } }
  const existing = vmWindows.get(id);
  if (existing && !existing.isDestroyed()) { existing.focus(); return; }
  const vm = store.get(id);
  const w = new BrowserWindow({
    width: 900, height: 700, minWidth: 420, minHeight: 320, frame: false, backgroundColor: '#dddddd',
    title: `${vm ? vm.name : 'VM'} — RetroVM`, icon: currentIconPath(),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  w.loadFile(path.join(__dirname, 'renderer', 'vm.html'), { query: { id } });
  vmWindows.set(id, w);
  panoWatchStart(id); w.on('closed', () => panoWatchStop(id));
  // Q185: arka plandayken sustur; ses oturumu geç oluştuğu için birkaç kez dene
  const bgApply = (bg) => { const v = store.get(id); if (!v || !v.bgMute) return; volState.set(id, { bg }); applyVolume(id, { bgMuted: bg }).catch(() => {}); };
  w.on('blur', () => bgApply(true)); w.on('focus', () => bgApply(false));
  w.on('closed', () => vmWindows.delete(id));
  // Alt+F4 / görev çubuğundan kapatma: VM çalışıyorsa 3 seçenekli diyaloğu göster
  w.on('close', (e) => {
    if (w.forceClose || allowQuit || !runner.isRunning(id)) return;
    e.preventDefault();
    w.webContents.send('vm:requestClose');
  });
}

// ---------------- IPC ----------------
let backendReady; const backendPromise = new Promise((r) => { backendReady = r; });
const handle = (ch, fn) => ipcMain.handle(ch, async (e, ...args) => {
  await backendPromise; // Q141: pencere arka uçla birlikte açılır, istekler hazır olunca yanıtlanır
  try { return { ok: true, data: await fn(e, ...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
});
handle('lock:status', () => ({ enabled: !!(settings && settings.appLock), locked: !unlocked }));
handle('lock:check', async (e, pw) => {
  if (unlocked) return true;
  if (checkLock(settings.appLock, pw)) { unlocked = true; for (const id of pendingVms) openVmWindow(id); pendingVms.clear(); if (tray) tray.refresh(); return true; }
  await new Promise((r) => setTimeout(r, 1200)); // tahmin denemelerini yavaşlat
  return false;
});
handle('lock:set', (e, pw, oldPw) => {
  if (settings.appLock && !checkLock(settings.appLock, oldPw)) throw new Error('Parola yanlış.');
  saveSettings({ appLock: pw ? makeLock(pw) : null });
  return !!pw;
});


handle('host:info', async () => ({
  ...host.hostSummary(), version: app.getVersion(), surumAdi: require('./package.json').surumAdi || null, locale: (app.getPreferredSystemLanguages && app.getPreferredSystemLanguages()[0]) || app.getSystemLocale(), accel: env.accelLabel, accelHint: env.accelHint || null, qemu: !!env.qemuDir,
  freeDisk: await host.freeDiskGB(app.getPath('userData')), swtpm: !!env.swtpm,
}));
handle('profiles', () => ({ families: OS_FAMILIES, profiles: PROFILES }));
handle('settings:get', () => settings);
handle('settings:set', (e, s) => { const r = saveSettings(s); broadcast('settings', r); return r; });

handle('vm:list', () => store.list().map(withState));
handle('vm:get', (e, id) => withState(store.get(id)));
handle('vm:create', async (e, cfg) => { const vm = await store.create(cfg); broadcast('vm:changed', { id: vm.id }); return withState(vm); });
handle('vm:update', (e, id, patch, opts = {}) => { if (opts.history) { const b = store.get(id); if (b) recordHist(b, patch); } const vm = store.update(id, patch); if (patch && 'priority' in patch) runner.setPriority(id, patch.priority); broadcast('vm:changed', { id }); return withState(vm); });
handle('vm:delete', async (e, id, opts = {}) => {
  if (runner.isRunning(id)) await runner.powerOff(id);
  if (opts.trash) store.trash(id); else store.remove(id, opts);
  settings.recent && saveSettings({ recent: settings.recent.filter((x) => x !== id), desktopAliases: (settings.desktopAliases || []).filter((a) => a.id !== id) });
  broadcast('vm:changed', { id }); return true;
});
handle('trash:list', () => store.trashList());
handle('trash:restore', (e, id) => { const vm = store.restore(id); broadcast('vm:changed', { id }); return vm; });
handle('trash:purge', (e, id) => { store.purge(id); return true; });
handle('trash:empty', () => { for (const x of store.trashList()) store.purge(x.id); return true; });
// =============== Q166: VM ayar geçmişi (son 10 değişiklik) ===============
const HIST_SKIP = new Set(['tipsDone', 'isoAskFor', 'savedState', 'restoreTag', 'diskBytes', 'state', 'thumb', 'notes']);
function histFile(id) { return path.join(store.dirOf(id), 'ayar-gecmisi.json'); }
function readHist(id) { try { return JSON.parse(fs.readFileSync(histFile(id), 'utf8')); } catch { return []; } }
function recordHist(before, patch) {
  const old = {}; const nu = {};
  for (const k of Object.keys(patch)) { if (HIST_SKIP.has(k)) continue; if (JSON.stringify(before[k]) !== JSON.stringify(patch[k])) { old[k] = before[k] === undefined ? null : before[k]; nu[k] = patch[k]; } }
  if (!Object.keys(old).length) return;
  const h = [{ at: Date.now(), old, new: nu }, ...readHist(before.id)].slice(0, 10);
  try { fs.writeFileSync(histFile(before.id), JSON.stringify(h, null, 1)); } catch { /* yoksay */ }
}
handle('vm:history', (e, id) => readHist(id));
handle('vm:historyRestore', (e, id, i) => {
  const h = readHist(id)[i]; if (!h) throw new Error('Kayıt bulunamadı');
  const before = store.get(id); recordHist(before, h.old);
  const vm = store.update(id, h.old); broadcast('vm:changed', { id }); return withState(vm);
});
handle('vm:diskinfo', (e, id, i) => { const d = (store.get(id).disks || [])[i]; if (!d) throw new Error('Disk bulunamadı'); return store.diskInfo(d.path, d.format); });
handle('vm:growdisk', async (e, id, i, gb) => {
  if (runner.isRunning(id)) throw new Error('Önce sanal makineyi kapatın');
  const r = await store.growDisk(id, i, gb); broadcast('vm:changed', { id }); return r;
});
handle('vm:clone', async (e, id, name) => { const vm = await store.clone(id, name); broadcast('vm:changed', { id: vm.id }); return withState(vm); });
handle('vm:command', (e, id) => {
  const vm = store.get(id);
  return toShellString(buildQemuCommand(vm, { ...env, vmDir: store.dirOf(id), ports: { vnc: 10, ws: 5710, qmp: 4444, serial: vm.serial ? 4555 : null, gdb: vm.gdb ? 1234 : null } }));
});

handle('vm:open', (e, id) => { openVmWindow(id); return true; });
handle('vm:start', async (e, id, password) => runner.start(store.get(id), { password }));
// Q143: başlatma öncesi denetim ve tek tıkla düzeltme
// VM penceresinden ana pencerede Ayarlar'ı aç (Q147)
handle('app:openSettings', (e, id) => { if (mainWin && !mainWin.isDestroyed()) { mainWin.show(); mainWin.focus(); mainWin.webContents.send('app:openSettings', id); } return true; });
// Uygulama simgesi (Q148): arayüzden gelen PNG tüm pencerelere ve tepsiye uygulanır, sonraki açılış için saklanır
function appIconPath() { return path.join(app.getPath('userData'), 'uygulama-simgesi.png'); }
function applyAppIcon(img) {
  if (!img || img.isEmpty()) return;
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) { try { w.setIcon(img); } catch { /* yoksay */ } }
  if (tray && tray.tray) { try { tray.tray.setImage(img.resize({ width: 16, height: 16 })); } catch { /* yoksay */ } }
}
handle('app:setIcon', (e, variant, dataUrl) => {
  if (!['klasik', 'karanlik', 'fosfor', 'amber'].includes(variant)) throw new Error('Bilinmeyen simge');
  if (variant === 'klasik') { try { fs.rmSync(appIconPath(), { force: true }); } catch { /* yoksay */ } applyAppIcon(nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png'))); saveSettings({ appIcon: 'klasik' }); return true; }
  const img = nativeImage.createFromDataURL(String(dataUrl || ''));
  if (img.isEmpty()) throw new Error('Simge okunamadı');
  fs.writeFileSync(appIconPath(), img.toPNG()); applyAppIcon(img); saveSettings({ appIcon: variant }); return true;
});
// Q175: ağ kablosu
handle('vm:link', async (e, id, up) => { const r = await runner.setLink(id, up); broadcast('vm:changed', { id }); return r; });
// Q185: VM başına ses düzeyi (ana makine karıştırıcısında QEMU sürecinin oturumu)
const mixer = require('./src/mixer');
const volState = new Map(); // id → { bg: arka planda susturuldu mu }
async function applyVolume(id, { bgMuted = false } = {}) {
  const vm = store.get(id); const pid = runner.pidOf(id); if (!vm || !pid) return false;
  const lv = vm.volume === undefined ? 100 : +vm.volume;
  return mixer.setVolume(pid, lv, !!vm.muted || bgMuted);
}
handle('vm:volume', async (e, id, volume, muted) => { store.update(id, { volume: Math.max(0, Math.min(100, Math.round(+volume))), muted: !!muted }); return applyVolume(id, { bgMuted: !!(volState.get(id) || {}).bg }); });
// Q161: video kaydına ses — Windows'ta sistem sesi (loopback) yakalanır
try {
  const { session, desktopCapturer } = require('electron');
  app.whenReady().then(() => session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((src) => cb(process.platform === 'win32' ? { video: src[0], audio: 'loopback' } : { video: src[0] })).catch(() => cb({}));
  }));
} catch { /* eski Electron */ }
// Q190: ISO tanıma
handle('iso:detect', (e, file) => require('./src/iso-detect').detect(String(file || '')));
// Q195: ana makine işlemci / bellek yükü (menü çubuğu göstergesi)
let cpuPrev = null;
function hostLoad() {
  const c = require('os').cpus(); let idle = 0; let total = 0;
  for (const x of c) { for (const v of Object.values(x.times)) total += v; idle += x.times.idle; }
  let cpu = 0; if (cpuPrev) { const dt = total - cpuPrev.total; cpu = dt > 0 ? Math.round(100 * (1 - (idle - cpuPrev.idle) / dt)) : 0; }
  cpuPrev = { idle, total };
  const tot = require('os').totalmem(); return { cpu: Math.max(0, Math.min(100, cpu)), mem: Math.round(100 * (1 - require('os').freemem() / tot)), running: runner ? runner.running.size : 0 };
}
setInterval(() => { try { broadcast('host:load', hostLoad()); } catch { /* yoksay */ } }, 3000);
// ================= Q172: resim ve dosya panosu (Misafir Eklentileri pano ajanıyla) =================
const panoDir = (id) => path.join(store.dirOf(id), 'Gelen Dosyalar', '.pano');
const panoLast = new Map(); // id → son gönderilen içerik özeti (yineleme olmasın)
const panoWatch = new Map();
function hostClipboardFiles() {
  const { clipboard } = require('electron');
  try {
    if (process.platform === 'win32' && clipboard.availableFormats().some((f) => /FileNameW/i.test(f))) {
      const p = clipboard.readBuffer('FileNameW').toString('ucs2').replace(/\0+$/, ''); return p ? [p] : [];
    }
    if (process.platform === 'darwin') { const u = clipboard.read('public.file-url'); return u ? [decodeURIComponent(u.replace(/^file:\/\//, ''))] : []; }
    const uris = clipboard.read('text/uri-list'); if (uris) return uris.split(/\r?\n/).filter((x) => x.startsWith('file://')).map((x) => decodeURIComponent(x.slice(7)));
  } catch { /* yoksay */ }
  return [];
}
/** Ana makine panosundaki resim/dosyaları misafire gönder (VM penceresi odaklanınca çağrılır) */
handle('pano:push', (e, id) => {
  const vm = store.get(id); if (!vm || (vm.sharing && (vm.sharing.clipboard === false || vm.sharing.dragDrop === false))) return null;
  const { clipboard } = require('electron'); const dir = panoDir(id); const crypto = require('crypto');
  const files = hostClipboardFiles().filter((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }).slice(0, 20);
  if (files.length) {
    const sig = 'dosya:' + files.join('|'); if (panoLast.get(id) === sig) return null;
    fs.rmSync(path.join(dir, 'gelen'), { recursive: true, force: true }); fs.mkdirSync(path.join(dir, 'gelen'), { recursive: true });
    for (const f of files) fs.copyFileSync(f, path.join(dir, 'gelen', path.basename(f)));
    fs.writeFileSync(path.join(dir, 'gelen.json'), JSON.stringify({ type: 'dosya', files: files.map((f) => path.basename(f)), at: Date.now() }));
    panoLast.set(id, sig); return { type: 'dosya', count: files.length };
  }
  const img = clipboard.readImage(); if (img.isEmpty()) return null;
  const png = img.toPNG(); const sig = crypto.createHash('md5').update(png).digest('hex'); if (panoLast.get(id) === sig) return null;
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'gelen.png'), png);
  fs.writeFileSync(path.join(dir, 'gelen.json'), JSON.stringify({ type: 'resim', at: Date.now() }));
  panoLast.set(id, sig); return { type: 'resim' };
});
handle('pano:openOut', (e, id) => shell.openPath(path.join(panoDir(id), 'giden')));
/** Misafirden gelen resim/dosyaları izle */
function panoWatchStart(id) {
  if (panoWatch.has(id)) return;
  const dir = panoDir(id); try { fs.mkdirSync(dir, { recursive: true }); } catch { return; }
  let lastAt = 0; let t = null;
  const check = () => {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, 'giden.json'), 'utf8')); } catch { return; }
    if (!j || !j.at || j.at === lastAt) return; lastAt = j.at;
    const { clipboard, nativeImage } = require('electron');
    if (j.type === 'resim') { const im = nativeImage.createFromPath(path.join(dir, 'giden.png')); if (!im.isEmpty()) { clipboard.writeImage(im); panoLast.set(id, require('crypto').createHash('md5').update(im.toPNG()).digest('hex')); } }
    const w = vmWindows.get(id); if (w && !w.isDestroyed()) w.webContents.send('pano:in', { type: j.type, files: j.files || [] });
  };
  try { lastAt = JSON.parse(fs.readFileSync(path.join(dir, 'giden.json'), 'utf8')).at || 0; } catch { /* yoksay */ }
  try { const w = fs.watch(dir, () => { clearTimeout(t); t = setTimeout(check, 300); }); panoWatch.set(id, w); } catch { const iv = setInterval(check, 2000); panoWatch.set(id, { close: () => clearInterval(iv) }); }
}
function panoWatchStop(id) { const w = panoWatch.get(id); if (w) { try { w.close(); } catch { /* yoksay */ } panoWatch.delete(id); } }

// ================= Q173: yeni USB cihazı takılınca sor =================
const usbList = require('./src/usb-list');
let usbPrev = null; let usbBusy = false;
async function usbPoll() {
  if (usbBusy || !runner || runner.running.size === 0) { if (runner && runner.running.size === 0) usbPrev = null; return; }
  usbBusy = true;
  try {
    const cur = await usbList.listUsb();
    if (usbPrev) {
      const fresh = usbList.newDevices(usbPrev, cur).filter((d) => !(settings.usbIgnore || []).includes(usbList.keyOf(d)));
      if (fresh.length) {
        // Odaktaki VM penceresi; yoksa en son açılan çalışan VM
        let target = BrowserWindow.getFocusedWindow(); let id = [...vmWindows.entries()].find(([, w]) => w === target);
        if (!id) id = [...vmWindows.entries()].reverse().find(([vid]) => runner.isRunning(vid));
        if (id) {
          const [vid, w] = id; const vm = store.get(vid);
          for (const d of fresh) {
            const rule = ((vm && vm.usb && vm.usb.devices) || []).find((x) => x.vendorId === d.vendorId && x.productId === d.productId);
            if (rule && rule.auto) runner.usbAttach(vid, d).catch(() => {});
            else if (!w.isDestroyed()) w.webContents.send('usb:new', d);
          }
        }
      }
    }
    usbPrev = cur;
  } catch { /* yoksay */ } finally { usbBusy = false; }
}
setInterval(usbPoll, process.platform === 'win32' ? 4000 : 2500);
handle('usb:list', () => usbList.listUsb());
handle('usb:ignore', (e, key) => { saveSettings({ usbIgnore: [...new Set([...(settings.usbIgnore || []), key])] }); return true; });

// ================= Q192: zamanlı otomatik yedek =================
// settings.autoBackup = { enabled, folder, vms: 'all' | [id], day: 1..7, time: 'HH:MM', keep: 3, last: ms }
let backupRunning = false;
async function runAutoBackup(force = false) {
  const ab = settings.autoBackup; if (backupRunning || !ab || (!ab.enabled && !force) || !ab.folder) return null;
  backupRunning = true; const done = []; const skipped = [];
  try {
    fs.mkdirSync(ab.folder, { recursive: true });
    const list = store.list().filter((v) => ab.vms === 'all' || !Array.isArray(ab.vms) || ab.vms.includes(v.id));
    for (const v of list) {
      if (runner.isRunning(v.id) || v.encrypted) { skipped.push(v.name); continue; }
      const safe = v.name.replace(/[\\/:*?"<>|]/g, '_'); const stamp = new Date().toISOString().slice(0, 10);
      const out = path.join(ab.folder, `${safe} ${stamp}.retrovm`);
      try { await portability.exportRetroVM(store, v.id, out, () => {}); done.push(v.name); } catch (err) { logger.write('hata', `Otomatik yedek başarısız (${v.name}): ${err.message}`); skipped.push(v.name); continue; }
      // en eski yedekleri sil (keep)
      const mine = fs.readdirSync(ab.folder).filter((f) => f.startsWith(safe + ' ') && /^\d{4}-\d{2}-\d{2}\.retrovm$/.test(f.slice(safe.length + 1))).sort();
      for (const f of mine.slice(0, Math.max(0, mine.length - (+ab.keep || 3)))) fs.rmSync(path.join(ab.folder, f), { force: true });
    }
    saveSettings({ autoBackup: { ...settings.autoBackup, last: Date.now() } }); broadcast('settings', settings);
    broadcast('app:notice', { title: 'Otomatik yedek', text: `${done.length} sanal makine yedeklendi.${skipped.length ? ` Atlananlar (çalışıyor ya da şifreli): ${skipped.join(', ')}` : ''}` });
    return { done, skipped };
  } finally { backupRunning = false; }
}
const { backupDue } = require('./src/schedule');
setInterval(() => { if (backupDue(settings.autoBackup)) runAutoBackup().catch(() => {}); }, 60000);
setTimeout(() => { if (backupDue(settings.autoBackup)) runAutoBackup().catch(() => {}); }, 90000);
handle('backup:run', () => runAutoBackup(true));

// Q188: nota ekran görüntüsü / resim ekle → VM klasöründeki notlar/ altına kopyalanır
handle('note:attach', async (e, id, kind) => {
  const dir = path.join(store.dirOf(id), 'notlar'); fs.mkdirSync(dir, { recursive: true });
  const name = `not-${Date.now()}.png`; const out = path.join(dir, name);
  if (kind === 'shot') { const src = path.join(store.dirOf(id), 'son-ekran.png'); if (!fs.existsSync(src)) return null; fs.copyFileSync(src, out); }
  else {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'], filters: [{ name: 'Resim', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const img = nativeImage.createFromPath(r.filePaths[0]); if (img.isEmpty()) throw new Error('Resim okunamadı');
    const sz = img.getSize(); fs.writeFileSync(out, (sz.width > 1600 ? img.resize({ width: 1600 }) : img).toPNG());
  }
  return 'file://' + out.replace(/\\/g, '/');
});
handle('vm:preflight', (e, id) => { const vm = store.get(id); if (!vm) throw new Error('Sanal makine bulunamadı'); return preflight(vm, { env, store, runner, limitGB: +settings.diskLimitGB || 0 }); });
// Q154: VM'lerin kapladığı alan ve boş yer (Tercihler'de gösterilir)
handle('disk:usage', () => { const { dirSize, freeGB } = require('./src/preflight'); return { usedGB: dirSize(store.root) / 1073741824, freeGB: freeGB(store.root) }; });
// Q154: düzenli denetim — aynı uyarı oturumda bir kez
const diskWarned = new Set();
function diskCheck() {
  try {
    const { diskWarnings } = require('./src/preflight');
    for (const w of diskWarnings(store, +settings.diskLimitGB || 0)) if (!diskWarned.has(w.tur)) { diskWarned.add(w.tur); broadcast('app:notice', { title: 'Disk alanı', text: w.metin }); }
  } catch { /* yoksay */ }
}
handle('vm:fix', (e, id, fixes) => {
  let vm = store.get(id); if (!vm) throw new Error('Sanal makine bulunamadı');
  for (const f of fixes || []) { const patch = applyFix(vm, f); if (patch) vm = store.update(id, patch); }
  broadcast('vm:changed', { id }); return withState(vm);
});
handle('vm:runinfo', (e, id) => runner.info(id));
handle('vm:pause', (e, id) => runner.pause(id));
handle('vm:resume', (e, id) => runner.resume(id));
handle('vm:reset', (e, id) => runner.reset(id));
handle('vm:acpi', (e, id) => runner.acpiShutdown(id));
handle('vm:poweroff', (e, id) => runner.powerOff(id));
handle('vm:savestate', (e, id) => runner.saveState(id));
handle('vm:usb', (e, id, dev, attach) => (attach ? runner.usbAttach(id, dev) : runner.usbDetach(id, dev)));
handle('vm:iso', async (e, id, file) => { await runner.changeIso(id, file); store.update(id, { iso: file || '' }); return true; });
handle('vm:snapshot', async (e, id, name, parent) => {
  const tag = await runner.takeSnapshotAny(id);
  const vm = store.get(id);
  const snaps = [...(vm.snapshots || []), { tag, name: name || 'Anlık görüntü', parent: parent || vm.currentSnapshot || null, date: new Date().toISOString() }];
  store.update(id, { snapshots: snaps, currentSnapshot: tag });
  return tag;
});
/** Anlık görüntü kaydını listeden çıkar; çocukları bir üst düğüme bağlanır */
function dropSnapRecord(id, tag) {
  const vm = store.get(id); const snaps = vm.snapshots || []; const s = snaps.find((x) => x.tag === tag); if (!s) return;
  const rest = snaps.filter((x) => x.tag !== tag).map((x) => (x.parent === tag ? { ...x, parent: s.parent || null } : x));
  store.update(id, { snapshots: rest, currentSnapshot: vm.currentSnapshot === tag ? s.parent || null : vm.currentSnapshot, ...(vm.restoreTag === tag ? { restoreTag: null } : {}) });
}
handle('vm:snapdelete', async (e, id, tag) => { await runner.deleteSnapshot(id, tag); dropSnapRecord(id, tag); broadcast('vm:changed', { id }); return true; });
handle('vm:snaprestore', async (e, id, tag) => {
  if (runner.isRunning(id)) await runner.restoreSnapshot(id, tag);
  else {
    const vm = store.get(id);
    if (vm.savedState) { try { await runner.deleteSnapshot(id, vm.savedState); } catch { /* yoksay */ } } // kayıtlı durum geçersiz olur
    store.update(id, { savedState: null, restoreTag: tag }); // bir sonraki açılışta bu anlık görüntüden başlar
  }
  store.update(id, { currentSnapshot: tag }); broadcast('vm:changed', { id }); return true;
});
/** Zamanlanmış otomatik anlık görüntü (Q108): son "keep" tanesi tutulur */
async function autoSnapshot(vm, keep = 5) {
  const tag = await runner.takeSnapshotAny(vm.id);
  const cur = store.get(vm.id);
  const name = `Otomatik · ${new Date().toLocaleString()}`;
  store.update(vm.id, { snapshots: [...(cur.snapshots || []), { tag, name, auto: true, parent: cur.currentSnapshot || null, date: new Date().toISOString() }], currentSnapshot: tag });
  const autos = (store.get(vm.id).snapshots || []).filter((s) => s.auto).sort((a, b) => a.date.localeCompare(b.date));
  for (const old of autos.slice(0, Math.max(0, autos.length - Math.max(1, keep)))) {
    try { await runner.deleteSnapshot(vm.id, old.tag); dropSnapRecord(vm.id, old.tag); } catch (err) { logger.write('uyari', `Eski otomatik anlık görüntü silinemedi: ${err.message}`); }
  }
  broadcast('vm:changed', { id: vm.id });
}
handle('vm:thumb', (e, id, dataUrl) => {
  // Çalışan VM penceresinden gelen küçük resim: ana pencereye canlı gönder, diske de son ekran olarak yaz
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('vm:thumb', { id, dataUrl });
  const png = nativeImage.createFromDataURL(dataUrl).toPNG();
  if (!(store.get(id) || {}).encrypted) fs.writeFile(path.join(store.dirOf(id), 'son-ekran.png'), png, () => {}); // şifreli VM'in ekranı diske yazılmaz
  return true;
});

// --- Ücretsiz OS kataloğu ve indirme ---
const activeDownloads = new Map();
const fullCatalog = () => [...downloads.CATALOG, ...plugins.downloads()];
handle('os:catalog', () => fullCatalog().map(({ id, name, desc, profile, sizeGB, eklenti, kat, renk, rozet, site }) => ({ id, name, desc, profile, sizeGB, eklenti, site: site || null, kat: kat || (eklenti ? 'alternatif' : 'linux'), renk: renk || '#6a6a8a', rozet: rozet || String(name).slice(0, 4).toUpperCase() })));
// Q138: kutulardaki sürüm etiketi — resmî klasörler taranır (aynı anda en fazla 6, her biri 20 sn)
handle('os:versions', async () => {
  const list = fullCatalog(); const out = {}; let i = 0;
  const work = async () => { while (i < list.length) { const c = list[i++]; try { out[c.id] = downloads.versionOf(await Promise.race([downloads.resolve(c), new Promise((_, j) => setTimeout(() => j(new Error('zaman aşımı')), 20000))])); } catch { out[c.id] = null; } } };
  await Promise.all(Array.from({ length: 6 }, work));
  return out;
});
handle('os:download', async (e, id) => {
  const entry = fullCatalog().find((c) => c.id === id); if (!entry) throw new Error('Bilinmeyen işletim sistemi');
  const ctrl = new AbortController(); activeDownloads.set(id, ctrl);
  const isoDir = path.join(path.dirname(store.root), 'ISO');
  try {
    return await downloads.download(entry, isoDir, (p) => { if (!e.sender.isDestroyed()) e.sender.send('os:progress', { id, ...p }); }, ctrl.signal);
  } finally { activeDownloads.delete(id); }
});
handle('os:cancel', (e, id) => { const c = activeDownloads.get(id); if (c) c.abort(); return true; });

// --- Sürükle-bırak: dosyaları VM'in "Gelen Dosyalar" paylaşımına kopyala ---
handle('vm:drop', async (e, id, files) => {
  const vm = store.get(id);
  if (vm.sharing && vm.sharing.dragDrop === false) throw new Error('Bu VM için sürükle-bırak kapalı (Ayarlar → Paylaşım).');
  const dir = path.join(store.dirOf(id), 'Gelen Dosyalar'); fs.mkdirSync(dir, { recursive: true });
  for (const f of files) await fs.promises.cp(f, path.join(dir, path.basename(f)), { recursive: true });
  return vm.os === 'windows' ? 'Z:\\Gelen Dosyalar' : '/mnt/retrovm/Gelen Dosyalar';
});
handle('vm:guestAdditions', async (e, id) => {
  const iso = guestIsoPath(); if (!iso) throw new Error('Misafir Eklentileri ISO dosyası bu kurulumda bulunamadı.');
  await runner.changeIso(id, iso); return iso;
});

// --- Taşınabilirlik: VirtualBox'tan aktarma, .retrovm ve OVA ---
handle('vbox:scan', () => {
  const imported = new Set(store.list().map((v) => v.importedFrom).filter(Boolean));
  return portability.findVBoxMachines().filter((p) => !imported.has(p)).map((p) => { try { return portability.parseVBox(p); } catch (err) { return { source: p, name: path.basename(p, '.vbox'), error: err.message }; } });
});
handle('vbox:import', async (e, p) => {
  const vm = await store.create({ name: p.name, version: p.profile, ram: p.ram, cpus: p.cpus, firmware: p.firmware, iso: p.iso, disk: null });
  const next = store.update(vm.id, {
    disks: p.disks.map((d) => ({ ...d, bus: 'sata' })), // VirtualBox'ta kurulu Windows VirtIO sürücüsü olmadan açılsın diye SATA
    audio: p.audio, net: { mode: 'nat', model: 'e1000', forwards: p.forwards || [] }, importedFrom: p.source,
    display: { ...vm.display, vram: p.vram || vm.display.vram },
  });
  broadcast('vm:changed', { id: vm.id });
  return withState(next);
});
async function runJob(e, fn) {
  const send = (p) => { if (!e.sender.isDestroyed()) e.sender.send('job:progress', p); };
  return fn(send);
}
handle('vm:export', async (e, id, kind) => {
  const vm = store.get(id);
  const ext = kind === 'ova' ? 'ova' : 'retrovm';
  const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), {
    defaultPath: path.join(app.getPath('documents'), `${vm.name}.${ext}`),
    filters: [{ name: kind === 'ova' ? 'OVA (VirtualBox / VMware)' : 'RetroVM paketi', extensions: [ext] }],
  });
  if (r.canceled || !r.filePath) return null;
  if (runner.isRunning(id)) throw new Error('Dışa aktarmadan önce sanal makineyi kapatın.');
  return runJob(e, (send) => (kind === 'ova' ? portability.exportOVA(store, id, r.filePath, send) : portability.exportRetroVM(store, id, r.filePath, send)));
});
async function importFile(file, send) {
  const vm = /\.retrovm$/i.test(file) ? await portability.importRetroVM(store, file) : await portability.importOVA(store, file, send);
  broadcast('vm:changed', { id: vm.id });
  return withState(vm);
}
handle('vm:import', async (e, file) => {
  if (!file) {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openFile'], filters: [{ name: 'Sanal makine paketleri', extensions: ['retrovm', 'ova', 'ovf'] }] });
    if (r.canceled) return null; file = r.filePaths[0];
  }
  return runJob(e, (send) => importFile(file, send));
});

// --- Ekran görüntüsü / video / GIF kaydetme ---
handle('media:save', async (e, id, ext, buf) => {
  const vm = store.get(id) || { name: 'VM' };
  const base = ext === 'webm' ? app.getPath('videos') : app.getPath('pictures');
  const dir = path.join(base, 'RetroVM'); fs.mkdirSync(dir, { recursive: true });
  const d = new Date(); const p2 = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}.${p2(d.getSeconds())}`;
  const file = path.join(dir, `${vm.name.replace(/[\\/:*?"<>|]+/g, '_')} ${stamp}.${ext}`);
  await fs.promises.writeFile(file, Buffer.from(buf));
  return file;
});
handle('media:show', (e, file) => { shell.showItemInFolder(file); return true; });

// --- Eklentiler ve mağaza ---
// ---- Hazır eklentiler (Q122–Q125): uygulamayla gelir; 5 tanesi ilk açılışta kurulur, hepsi mağazanın "Hazır" bölümünde ----
function bundledDir() { return app.isPackaged ? path.join(process.resourcesPath, 'hazir-eklentiler') : path.join(__dirname, 'dist', 'hazir-eklentiler'); }
function bundledList() {
  try { return JSON.parse(fs.readFileSync(path.join(bundledDir(), 'index.json'), 'utf8')).map((x) => ({ ...x, path: path.join(bundledDir(), path.basename(x.file)) })).filter((x) => fs.existsSync(x.path)); } catch { return []; }
}
const newer = (a, b) => { const p = (v) => String(v || '0').split('.').map((n) => parseInt(n, 10) || 0); const x = p(a); const y = p(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
function installBundledPlugins() {
  const list = bundledList(); if (!list.length) return;
  const first = !settings.hazirKuruldu;
  for (const b of list) {
    try {
      const cur = plugins.get(b.id);
      if (first && b.kurulu && !cur) { const { manifest } = plugins.inspect(b.path); plugins.install(b.path, manifest.izinler || [], 'hazir'); }
      else if (cur && plugins.state[b.id] && plugins.state[b.id].source === 'hazir' && newer(b.surum, cur.surum)) { // hazır eklenti güncellemesi: izinler korunur
        const keep = plugins.state[b.id].perms || []; const on = plugins.state[b.id].enabled;
        plugins.install(b.path, keep, 'hazir'); plugins.setEnabled(b.id, on);
      }
    } catch (e) { logger.write('uyari', `Hazır eklenti kurulamadı (${b.id}): ${e.message}`); }
  }
  if (first) saveSettings({ hazirKuruldu: true });
}
handle('plugins:bundled', () => bundledList().map((b) => {
  try { const { manifest } = plugins.inspect(b.path); return { path: b.path, kurulu: b.kurulu, manifest, installed: !!plugins.get(b.id) }; } catch { return null; }
}).filter(Boolean));

function pluginsChanged(id) {
  setExtraProfiles(plugins.profiles());
  if (id) pluginHost.restart(id);
  broadcast('plugins:changed', {});
}
handle('plugins:list', () => plugins.list().map(({ dir, ...p }) => p));
// Q193: mağaza ayrıntısı ve kurulu eklentilerin güncellemeleri (günde bir kez kendiliğinden denetlenir)
handle('plugins:storeDetail', (e, repo) => require('./src/plugins').storeDetail(repo));
let pluginUpdates = [];
async function checkPluginUpdates(force) {
  if (!force && settings.pluginCheckAt && Date.now() - settings.pluginCheckAt < 86400000) return pluginUpdates;
  try { pluginUpdates = await require('./src/plugins').storeUpdates(plugins.list()); saveSettings({ pluginCheckAt: Date.now() }); } catch { return pluginUpdates; }
  if (pluginUpdates.length) broadcast('app:notice', { title: 'Eklenti güncellemesi', text: pluginUpdates.map((u) => `${u.ad}: ${u.eski} → ${u.yeni}`).join('\n') + '\nEklenti Mağazası → Yüklü bölümünden güncelleyebilirsiniz.' });
  return pluginUpdates;
}
handle('plugins:updates', (e, force) => checkPluginUpdates(!!force));
setTimeout(() => checkPluginUpdates(false).catch(() => {}), 60000);
handle('plugins:contrib', () => plugins.contributions());
handle('plugins:menus', () => pluginHost.menus.map(({ pluginId, cmdId, label }) => ({ pluginId, cmdId, label })));
handle('plugins:inspect', (e, file) => { const { manifest } = plugins.inspect(file); return { manifest, perms: Object.fromEntries((manifest.izinler || []).map((p) => [p, PERMS[p]])), installed: plugins.get(manifest.id) }; });
handle('plugins:install', (e, file, approved, source) => { const p = plugins.install(file, approved, source); pluginsChanged(p.id); const { dir, ...rest } = p; return rest; });
handle('plugins:uninstall', (e, id) => { pluginHost.stop(id); plugins.uninstall(id); pluginsChanged(); return true; });
handle('plugins:settingsGet', (e, id) => { const p = plugins.get(id); if (!p) throw new Error('Eklenti bulunamadı'); return { ayarlar: p.ayarlar || [], degerler: pluginHost.readSettings(id), ad: p.ad }; });
handle('plugins:settingsSet', (e, id, values) => pluginHost.writeSettingsFromUi(id, values));
handle('plugins:toggle', (e, id, on) => { plugins.setEnabled(id, on); pluginsChanged(id); return true; });
handle('plugins:command', (e, pluginId, cmdId) => { pluginHost.command(pluginId, cmdId); return true; });
handle('plugins:panelEvent', (e, panelId, data) => { pluginHost.panelEvent(panelId, data); return true; });
handle('store:list', (e, force) => storeList(force));
handle('store:download', (e, repo) => storeDownload(repo, path.join(app.getPath('temp'), 'retrovm-eklenti')));

handle('dialog:open', async (e, kind) => {
  const filters = {
    iso: [{ name: 'Disk görüntüleri', extensions: ['iso', 'img', 'dmg', 'cdr'] }],
    disk: [{ name: 'Sanal diskler', extensions: ['qcow2', 'vdi', 'vmdk', 'vhd', 'vhdx', 'img', 'raw'] }],
    floppy: [{ name: 'Disket', extensions: ['img', 'ima', 'flp', 'vfd'] }],
    vmpkg: [{ name: 'Sanal makine paketleri', extensions: ['retrovm', 'ova', 'ovf'] }],
    plugin: [{ name: 'RetroVM eklentisi', extensions: ['rvplugin'] }],
    any: [{ name: 'Tüm dosyalar', extensions: ['*'] }],
  }[kind] || [{ name: 'Tüm dosyalar', extensions: ['*'] }];
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: kind === 'folder' ? ['openDirectory'] : ['openFile'], filters: kind === 'folder' ? undefined : filters });
  return r.canceled ? null : r.filePaths[0];
});
handle('shell:open', (e, url) => { if (!/^https:\/\/github\.com\//.test(String(url))) throw new Error('Yalnızca GitHub sayfaları açılabilir'); return shell.openExternal(url); });
handle('shell:help', (e, topic) => {
  const urls = { whpx: 'https://learn.microsoft.com/virtualization/hyper-v-on-windows/quick-start/enable-hyper-v' };
  return shell.openExternal(urls[topic] || 'https://www.qemu.org/docs/master/');
});

handle('app:quit', (e, mode) => { quitWith(mode || 'off'); return true; });
handle('app:requestQuit', () => { requestQuit(); return true; });

// ---- Masaüstü kısayolu (Q99): kısayol RetroVM'i --vm=<id> ile açar, VM doğrudan başlar ----
/** PNG verisini tek görüntülü ICO dosyasına sarar (Windows Vista+ PNG'li ICO'yu destekler) */
function pngToIco(png) {
  const h = Buffer.alloc(22);
  h.writeUInt16LE(0, 0); h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4); // ICONDIR
  h.writeUInt8(0, 6); h.writeUInt8(0, 7); h.writeUInt8(0, 8); h.writeUInt8(0, 9); // 256x256
  h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12); h.writeUInt32LE(png.length, 14); h.writeUInt32LE(22, 18);
  return Buffer.concat([h, png]);
}
handle('vm:shortcut', (e, id, pngDataUrl) => {
  const vm = store.get(id); if (!vm) throw new Error('Sanal makine bulunamadı');
  const safe = vm.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'RetroVM';
  const desk = app.getPath('desktop');
  const iconDir = path.join(app.getPath('userData'), 'kisayol-simgeleri'); fs.mkdirSync(iconDir, { recursive: true });
  const png = pngDataUrl && /^data:image\/png;base64,/.test(pngDataUrl) ? Buffer.from(pngDataUrl.split(',')[1], 'base64') : null;
  const appArgs = app.isPackaged ? [] : [app.getAppPath()];
  if (process.platform === 'win32') {
    const ico = path.join(iconDir, `${id}.ico`); if (png) fs.writeFileSync(ico, pngToIco(png));
    const file = path.join(desk, `${safe}.lnk`);
    const ok = shell.writeShortcutLink(file, { target: process.execPath, args: [...appArgs.map((a) => `"${a}"`), `--vm=${id}`].join(' '), icon: png ? ico : process.execPath, iconIndex: 0, description: `${vm.name} — RetroVM` });
    if (!ok) throw new Error('Kısayol oluşturulamadı');
    return file;
  }
  if (process.platform === 'linux') {
    const icon = path.join(iconDir, `${id}.png`); if (png) fs.writeFileSync(icon, png);
    const q = (a) => '"' + String(a).replace(/(["\\$`])/g, '\\$1') + '"'; // .desktop Exec alıntısı
    const file = path.join(desk, `retrovm-${id}.desktop`);
    fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=${vm.name.replace(/\n/g, ' ')}\nComment=RetroVM\nExec=${[process.execPath, ...appArgs, `--vm=${id}`].map(q).join(' ')}\nIcon=${png ? icon : path.join(__dirname, 'build', 'icon.png')}\nTerminal=false\n`, { mode: 0o755 });
    return file;
  }
  throw new Error('Kısayol oluşturma bu sistemde desteklenmiyor');
});

// --- Günlük ve sorun bildirme ---
ipcMain.on('log:renderer', (e, msg, stack) => logger.write('arayüz', msg, stack));
handle('log:info', () => ({ file: logger.file, tail: logger.tail(25), version: app.getVersion() }));
handle('log:report', (e, title) => shell.openExternal(logger.issueUrl({ version: app.getVersion(), title })));
handle('log:show', () => { shell.showItemInFolder(logger.file); return true; });

// Komut satırı aracını kullanıcı PATH'ine ekle (Windows). Diğer sistemlerde nasıl yapılacağını döndürür.
handle('cli:install', async () => {
  const dir = path.dirname(process.execPath);
  if (process.platform !== 'win32' || !app.isPackaged) return { done: false, how: `Geliştirme sürümünde: npm run cli -- liste\nKurulu sürümde: ${path.join(dir, 'retrovm')}` };
  const ps = `$p=[Environment]::GetEnvironmentVariable('Path','User'); if(-not $p){$p=''}; if(($p -split ';') -notcontains '${dir.replace(/'/g, "''")}'){ [Environment]::SetEnvironmentVariable('Path', ($p.TrimEnd(';') + ';${dir.replace(/'/g, "''")}').TrimStart(';'), 'User') }`;
  const r = await host.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], 15000);
  if (r.err) throw new Error(r.out || r.err.message);
  return { done: true, how: 'Yeni bir Komut İstemi / PowerShell penceresi açın ve “retrovm yardim” yazın.' };
});

// Pencere kontrolleri (çerçevesiz pencereler için Platinum düğmeleri)
ipcMain.on('win', (e, action, arg) => {
  const w = BrowserWindow.fromWebContents(e.sender); if (!w) return;
  if (action === 'fit' && arg && +arg.w > 0) { const { screen } = require('electron'); const wa = screen.getDisplayMatching(w.getBounds()).workArea; w.setContentSize(Math.min(+arg.w, wa.width), Math.min(+arg.h, wa.height)); } // Q186
  if (action === 'close') { w.forceClose = true; w.close(); }
  if (action === 'minimize') w.minimize();
  if (action === 'zoom') (w.isMaximized() ? w.unmaximize() : w.maximize());
  if (action === 'pip') { // Q102: küçük, her zaman üstte pencere
    const { screen } = require('electron');
    if (!w.pipBounds) {
      w.pipBounds = w.getBounds(); w.pipMin = w.getMinimumSize();
      const wa = screen.getDisplayMatching(w.pipBounds).workArea;
      w.setMinimumSize(200, 150); w.setAlwaysOnTop(true, 'floating');
      w.setBounds({ width: 400, height: 300, x: wa.x + wa.width - 416, y: wa.y + wa.height - 316 });
      w.webContents.send('vm:pip', true);
    } else {
      w.setAlwaysOnTop(false); w.setMinimumSize(...w.pipMin); w.setBounds(w.pipBounds); w.pipBounds = null;
      w.webContents.send('vm:pip', false);
    }
  }
});

// ---------------- Zamanlama ----------------
// vm.schedule = { autostart: bool, rules: [{ days: [1..7] (1=Pzt), time: 'HH:MM', action: 'start'|'acpi'|'save'|'off' }] }
function scheduleNotice(vm, text) { broadcast('app:notice', { title: vm.name, text }); }
const afterTimers = new Map();
async function runScheduled(vm, action, keep, rule = {}) {
  const running = runner.isRunning(vm.id);
  try {
    if (action === 'snapshot') return await autoSnapshot(vm, keep);
    if (action === 'start') {
      if (running) return;
      if (vm.encrypted) return scheduleNotice(vm, 'Şifreli olduğu için zamanlanmış başlatma atlandı (parola gerekir).');
      openVmWindow(vm.id); // pencere açılınca makine kendiliğinden başlar
      // Q153: "bitince" — belirtilen süre sonra kapat ya da durumu kaydet
      if (rule.then && +rule.after > 0) {
        clearTimeout(afterTimers.get(vm.id));
        afterTimers.set(vm.id, setTimeout(() => { afterTimers.delete(vm.id); if (runner.isRunning(vm.id)) runScheduled(store.get(vm.id) || vm, rule.then); }, +rule.after * 60000));
      }
    } else if (running) {
      if (action === 'acpi') await runner.acpiShutdown(vm.id);
      if (action === 'save') await runner.saveState(vm.id);
      if (action === 'off') await runner.powerOff(vm.id);
    }
  } catch (err) { scheduleNotice(vm, `Zamanlanmış işlem başarısız: ${err.message}`); }
}
function startScheduler() {
  try { store.purgeOld(settings.trashDays === undefined ? 30 : +settings.trashDays); } catch { /* yoksay */ } // Q177
  setTimeout(diskCheck, 20000); setInterval(diskCheck, 30 * 60 * 1000);
  // RetroVM açılınca otomatik başlayacak VM'ler
  setTimeout(() => { for (const vm of store.list()) if (vm.schedule && vm.schedule.autostart && !vm.encrypted) openVmWindow(vm.id); }, 2500);
  const fired = new Set();
  const { dueRules } = require('./src/schedule');
  setInterval(() => {
    for (const job of dueRules(store.list())) if (!fired.has(job.key)) { fired.add(job.key); runScheduled(job.vm, job.action, job.keep, job.rule); }
    if (fired.size > 500) fired.clear();
  }, 15000);
}
handle('app:loginItem', (e, enable) => {
  app.setLoginItemSettings({ openAtLogin: !!enable, args: ['--gizli'] });
  return app.getLoginItemSettings().openAtLogin;
});

// ---------------- Uygulama yaşam döngüsü ----------------
// Tek örnek: .retrovm / .ova dosyasına çift tıklanınca açık olan RetroVM'e iletilir
const pkgArg = (argv) => argv.find((a) => /\.(retrovm|ova|rvplugin)$/i.test(a));
const vmArg = (argv) => { const a = argv.find((x) => x.startsWith('--vm=')); return a ? a.slice(5) : null; };
if (!DEV_SHOTS && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (e, argv) => {
  if (!mainWin) return;
  if (!vmArg(argv)) showMain();
  const f = pkgArg(argv); if (f) mainWin.webContents.send('app:openFile', f);
  const v = vmArg(argv); if (v && store.get(v)) openVmWindow(v);
});
app.whenReady().then(async () => {
  if (!settings) settings = loadSettings();
  createMainWindow(); // Q141: pencere hemen açılır
  await initBackend();
  backendReady();
  unlocked = !settings.appLock;
  const first = pkgArg(process.argv);
  if (first) mainWin.webContents.once('did-finish-load', () => setTimeout(() => mainWin && mainWin.webContents.send('app:openFile', first), 1500));
  if (!DEV_SHOTS) require('./src/updater').init(mainWin, broadcast);
  if (!DEV_SHOTS) startScheduler();
  mainWin.webContents.once('did-finish-load', () => pluginHost.startAll());
  setupTray();
  if (process.argv.includes('--gizli')) mainWin.once('ready-to-show', () => (tray ? mainWin.hide() : mainWin.minimize())); // oturum açılışında tepside / simge durumunda
  const firstVm = vmArg(process.argv);
  if (firstVm && store.get(firstVm)) { mainWin.once('ready-to-show', () => mainWin.minimize()); mainWin.webContents.once('did-finish-load', () => openVmWindow(firstVm)); }
  if (DEV_SHOTS) require('./tools/shots')(app, { mainWin: () => mainWin, openVmWindow, vmWindows, store, runner });
});
app.on('window-all-closed', async () => {
  if (tray && runner && runner.running.size && !allowQuit) return; // tepside çalışmaya devam
  if (runner) await runner.stopAll();
  app.quit();
});
app.on('before-quit', () => { if (runner) runner.stopAll(); });
