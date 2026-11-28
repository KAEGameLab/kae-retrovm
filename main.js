// RetroVM — Electron ana süreç
'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const host = require('./src/host');
const { VmStore } = require('./src/vm-store');
const { QemuRunner } = require('./src/qemu-runner');
const { buildQemuCommand, toShellString } = require('./src/qemu-args');
const { OS_FAMILIES, PROFILES } = require('./src/profiles');
const downloads = require('./src/downloads');

/** Misafir Eklentileri ISO'su: paketlenmiş uygulamada resources/, geliştirmede vendor/ */
function guestIsoPath() {
  const c = [process.resourcesPath && path.join(process.resourcesPath, 'RetroVM-Eklentileri.iso'), path.join(__dirname, 'vendor', 'RetroVM-Eklentileri.iso')];
  return c.find((p) => p && fs.existsSync(p)) || null;
}

const DEV_SHOTS = process.env.RETROVM_SHOTS; // ekran görüntüsü otomasyonu için (geliştirme)
if (process.env.RETROVM_DATA) app.setPath('userData', process.env.RETROVM_DATA);
// Arkada kalan ana pencere de canlı VM simgelerini güncellemeye devam etsin
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

let mainWin = null;
const vmWindows = new Map(); // vmId -> BrowserWindow
let env = null; let store = null; let runner = null; let settings = null;

const settingsFile = () => path.join(app.getPath('userData'), 'ayarlar.json');
const DEFAULT_SETTINGS = { desktop: { kind: 'pattern', color: '#5f6b9c', pattern: 'dots', image: '' }, sounds: true, font: 'pixel', groups: [], view: 'icons' };
function loadSettings() { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { return { ...DEFAULT_SETTINGS }; } }
function saveSettings(s) { settings = { ...settings, ...s }; fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); return settings; }

async function initBackend() {
  const qemuDir = host.findQemuDir(__dirname, process.resourcesPath);
  const firmware = host.findFirmware(qemuDir);
  const accel = await host.detectAccel(qemuDir);
  env = { qemuDir, firmware, accel: accel.accel, accelLabel: accel.label, accelHint: accel.hint, platform: process.platform, hostArch: process.arch, swtpm: host.findSwtpm(qemuDir), audioBackend: process.env.RETROVM_AUDIO };
  // VM dosyaları görünür bir yerde: Belgeler\RetroVM (ayarlar ise uygulama verisinde kalır)
  const vmRoot = process.env.RETROVM_DATA ? app.getPath('userData') : path.join(app.getPath('documents'), 'RetroVM');
  store = new VmStore(vmRoot, () => env.qemuDir, () => env.firmware);
  env.store = store;
  runner = new QemuRunner(env);
  runner.on('state', (s) => broadcast('vm:state', s));
  settings = loadSettings();
}

function broadcast(ch, payload) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, payload);
}

function withState(vm) {
  const r = runner.info(vm.id);
  const thumb = path.join(store.dirOf(vm.id), 'son-ekran.png');
  return { ...vm, state: r ? r.state : vm.savedState ? 'saved' : 'off', thumb: fs.existsSync(thumb) ? 'file://' + thumb.replace(/\\/g, '/') + '?t=' + fs.statSync(thumb).mtimeMs : null };
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1280, height: 820, minWidth: 800, minHeight: 560,
    frame: false, // Windows çerçevesi yerine kendi Platinum başlık çubuğumuz
    backgroundColor: '#5f6b9c', title: 'RetroVM',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false },
  });
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: DEV_SHOTS ? { demo: process.env.RETROVM_DEMO || '' } : {} });
  mainWin.on('closed', () => { mainWin = null; });
}

function openVmWindow(id) {
  const existing = vmWindows.get(id);
  if (existing && !existing.isDestroyed()) { existing.focus(); return; }
  const vm = store.get(id);
  const w = new BrowserWindow({
    width: 900, height: 700, minWidth: 420, minHeight: 320, frame: false, backgroundColor: '#dddddd',
    title: `${vm ? vm.name : 'VM'} — RetroVM`,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  w.loadFile(path.join(__dirname, 'renderer', 'vm.html'), { query: { id } });
  vmWindows.set(id, w);
  w.on('closed', () => vmWindows.delete(id));
}

// ---------------- IPC ----------------
const handle = (ch, fn) => ipcMain.handle(ch, async (e, ...args) => {
  try { return { ok: true, data: await fn(e, ...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
});

handle('host:info', async () => ({
  ...host.hostSummary(), accel: env.accelLabel, accelHint: env.accelHint || null, qemu: !!env.qemuDir,
  freeDisk: await host.freeDiskGB(app.getPath('userData')), swtpm: !!env.swtpm,
}));
handle('profiles', () => ({ families: OS_FAMILIES, profiles: PROFILES }));
handle('settings:get', () => settings);
handle('settings:set', (e, s) => { const r = saveSettings(s); broadcast('settings', r); return r; });

handle('vm:list', () => store.list().map(withState));
handle('vm:get', (e, id) => withState(store.get(id)));
handle('vm:create', async (e, cfg) => { const vm = await store.create(cfg); broadcast('vm:changed', { id: vm.id }); return withState(vm); });
handle('vm:update', (e, id, patch) => { const vm = store.update(id, patch); broadcast('vm:changed', { id }); return withState(vm); });
handle('vm:delete', async (e, id, opts) => { if (runner.isRunning(id)) await runner.powerOff(id); store.remove(id, opts); broadcast('vm:changed', { id }); return true; });
handle('vm:clone', async (e, id, name) => { const vm = await store.clone(id, name); broadcast('vm:changed', { id: vm.id }); return withState(vm); });
handle('vm:command', (e, id) => {
  const vm = store.get(id);
  return toShellString(buildQemuCommand(vm, { ...env, vmDir: store.dirOf(id), ports: { vnc: 10, ws: 5710, qmp: 4444, serial: vm.serial ? 4555 : null, gdb: vm.gdb ? 1234 : null } }));
});

handle('vm:open', (e, id) => { openVmWindow(id); return true; });
handle('vm:start', async (e, id) => runner.start(store.get(id)));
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
  const tag = await runner.takeSnapshot(id, name);
  const vm = store.get(id);
  const snaps = [...(vm.snapshots || []), { tag, name: name || 'Anlık görüntü', parent: parent || vm.currentSnapshot || null, date: new Date().toISOString() }];
  store.update(id, { snapshots: snaps, currentSnapshot: tag });
  return tag;
});
handle('vm:thumb', (e, id, dataUrl) => {
  // Çalışan VM penceresinden gelen küçük resim: ana pencereye canlı gönder, diske de son ekran olarak yaz
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('vm:thumb', { id, dataUrl });
  const png = nativeImage.createFromDataURL(dataUrl).toPNG();
  fs.writeFile(path.join(store.dirOf(id), 'son-ekran.png'), png, () => {});
  return true;
});

// --- Ücretsiz OS kataloğu ve indirme ---
const activeDownloads = new Map();
handle('os:catalog', () => downloads.CATALOG.map(({ id, name, desc, profile, sizeGB }) => ({ id, name, desc, profile, sizeGB })));
handle('os:download', async (e, id) => {
  const entry = downloads.CATALOG.find((c) => c.id === id); if (!entry) throw new Error('Bilinmeyen işletim sistemi');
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

handle('dialog:open', async (e, kind) => {
  const filters = {
    iso: [{ name: 'Disk görüntüleri', extensions: ['iso', 'img', 'dmg', 'cdr'] }],
    disk: [{ name: 'Sanal diskler', extensions: ['qcow2', 'vdi', 'vmdk', 'vhd', 'vhdx', 'img', 'raw'] }],
    floppy: [{ name: 'Disket', extensions: ['img', 'ima', 'flp', 'vfd'] }],
    any: [{ name: 'Tüm dosyalar', extensions: ['*'] }],
  }[kind] || [{ name: 'Tüm dosyalar', extensions: ['*'] }];
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: kind === 'folder' ? ['openDirectory'] : ['openFile'], filters: kind === 'folder' ? undefined : filters });
  return r.canceled ? null : r.filePaths[0];
});
handle('shell:help', (e, topic) => {
  const urls = { whpx: 'https://learn.microsoft.com/virtualization/hyper-v-on-windows/quick-start/enable-hyper-v' };
  return shell.openExternal(urls[topic] || 'https://www.qemu.org/docs/master/');
});

// Pencere kontrolleri (çerçevesiz pencereler için Platinum düğmeleri)
ipcMain.on('win', (e, action) => {
  const w = BrowserWindow.fromWebContents(e.sender); if (!w) return;
  if (action === 'close') w.close();
  if (action === 'minimize') w.minimize();
  if (action === 'zoom') (w.isMaximized() ? w.unmaximize() : w.maximize());
});

// ---------------- Uygulama yaşam döngüsü ----------------
app.whenReady().then(async () => {
  await initBackend();
  createMainWindow();
  if (DEV_SHOTS) require('./tools/shots')(app, { mainWin: () => mainWin, openVmWindow, vmWindows, store, runner });
});
app.on('window-all-closed', async () => { if (runner) await runner.stopAll(); app.quit(); });
app.on('before-quit', () => { if (runner) runner.stopAll(); });
