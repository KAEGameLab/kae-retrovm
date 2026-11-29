// Kod içeren eklentileri korumalı alanda çalıştırır.
// Her eklenti: görünmez, sandbox'lı, Node erişimsiz bir BrowserWindow + kendi oturumu (çerez/depolama paylaşmaz).
// Ağ erişimi yalnızca "ag" izni varsa açılır; dosya erişimi yalnızca eklentinin kendi klasörüyle sınırlıdır.
'use strict';
const { BrowserWindow, session, ipcMain, app } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL, fileURLToPath } = require('url');

class PluginHost {
  /** ctx: { manager, store, runner, openVmWindow, broadcast, settingsDir } */
  constructor(ctx) {
    this.ctx = ctx;
    this.wins = new Map(); // pluginId → BrowserWindow
    this.byWc = new Map(); // webContents.id → pluginId
    this.menus = []; // { pluginId, cmdId, label }
    this.panels = new Map(); // panelId → pluginId
    this._ipc();
  }

  startAll() { for (const p of this.ctx.manager.enabled()) if (p.kod) this.start(p); }
  restart(id) { this.stop(id); const p = this.ctx.manager.get(id); if (p && p.enabled && p.kod) this.start(p); this._menusChanged(); }
  stopAll() { for (const id of [...this.wins.keys()]) this.stop(id); }
  stop(id) {
    const w = this.wins.get(id);
    if (w && !w.isDestroyed()) { this.byWc.delete(w.webContents.id); w.destroy(); }
    this.wins.delete(id);
    this.menus = this.menus.filter((m) => m.pluginId !== id);
    for (const [pid, owner] of this.panels) if (owner === id) this.panels.delete(pid);
  }

  start(p) {
    const { manager } = this.ctx;
    const ses = session.fromPartition(`eklenti:${p.id}`); // bellek içi, diğer eklentilerden ve uygulamadan ayrı
    const dir = p.dir + path.sep;
    ses.setPermissionRequestHandler((wc, perm, cb) => cb(false)); // kamera, mikrofon, konum… hepsi kapalı
    ses.webRequest.onBeforeRequest((d, cb) => {
      const u = d.url;
      if (u.startsWith('file:')) { try { return cb({ cancel: !fileURLToPath(u).startsWith(dir) }); } catch { return cb({ cancel: true }); } }
      if (/^https?:/.test(u)) return cb({ cancel: !manager.has(p.id, 'ag') });
      if (u.startsWith('data:') || u.startsWith('devtools:')) return cb({});
      cb({ cancel: true });
    });
    // Eklentinin kodunu yükleyen küçük sayfa (eklenti klasörüne yazılır)
    const html = path.join(p.dir, '_retrovm.html');
    const connect = manager.has(p.id, 'ag') ? 'https:' : "'none'";
    fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src file:; connect-src ${connect}; img-src data:"><script src="${encodeURI(p.kod)}"></script>`);
    const w = new BrowserWindow({
      show: false, width: 200, height: 100,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, session: ses, preload: path.join(__dirname, 'plugin-preload.js'), devTools: !app.isPackaged, spellcheck: false },
    });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    this.byWc.set(w.webContents.id, p.id);
    this.wins.set(p.id, w);
    w.webContents.on('console-message', (e, level, msg) => { if (level >= 2 && this.ctx.log) this.ctx.log('eklenti', `${p.id}: ${msg}`); });
    w.loadURL(pathToFileURL(html).href);
  }

  /** Arayüzden: menü komutuna tıklandı */
  command(pluginId, cmdId) { this._send(pluginId, 'komut', { id: cmdId }); }
  /** Arayüzden: panelde [data-komut] öğesine tıklandı */
  panelEvent(panelId, data) { const id = this.panels.get(panelId); if (id) this._send(id, 'panel', { panel: panelId, ...data }); }
  _send(pluginId, type, payload) { const w = this.wins.get(pluginId); if (w && !w.isDestroyed()) w.webContents.send('eklenti:olay', type, payload); }
  _menusChanged() { this.ctx.broadcast('plugins:menus', this.menus.map(({ pluginId, cmdId, label }) => ({ pluginId, cmdId, label }))); }

  _ipc() {
    const { manager } = this.ctx;
    // Eklentiden gelen her çağrı: gönderen pencereden eklenti kimliği bulunur, izin kontrol edilir
    const h = (ch, perm, fn) => ipcMain.handle(ch, async (e, ...args) => {
      const id = this.byWc.get(e.sender.id);
      if (!id) throw new Error('Bilinmeyen eklenti');
      if (perm && !manager.has(id, perm)) throw new Error(`Bu işlem için “${perm}” izni gerekli.`);
      return fn(id, ...args);
    });
    const vmView = (v) => ({ id: v.id, ad: v.name, sistem: v.version, os: v.os, mimari: v.arch, ram: v.ram, cpu: v.cpus, durum: this.ctx.runner.isRunning(v.id) ? 'running' : v.savedState ? 'saved' : 'off', baslangic: ((this.ctx.runner.info(v.id) || {}).startedAt) || null,
      sifreli: !!v.encrypted, ag: { mod: (v.net && v.net.mode) || 'nat', portlar: ((v.net && v.net.forwards) || []).map((f) => ({ protokol: f.proto, ana: +f.host, misafir: +f.guest })) } });
    // Yedekleme için kullanıcının seçtiği klasör (eklenti başına; eklenti yolu kendisi veremez)
    this.backupDirs = this.backupDirs || new Map();

    h('eklenti:menu', null, (id, label) => {
      const cmdId = `${id}#${this.menus.filter((m) => m.pluginId === id).length + 1}`;
      this.menus.push({ pluginId: id, cmdId, label: String(label).slice(0, 60) });
      this._menusChanged();
      return cmdId;
    });
    h('eklenti:bildirim', 'bildirim', (id, title, text) => { this.ctx.broadcast('app:notice', { title: String(title).slice(0, 80), text: String(text || '').slice(0, 600) }); return true; });
    h('eklenti:vmListe', 'vm-oku', () => this.ctx.store.list().map(vmView));
    // Q194: VM'in son ekran görüntüsü (veri URL'si; dosya yolu eklentiye verilmez)
    h('eklenti:vmEkran', 'vm-oku', (id, vmId) => {
      const v = this.ctx.store.get(String(vmId)); if (!v) return null;
      const f = path.join(this.ctx.store.dirOf(v.id), 'son-ekran.png');
      try { const st = fs.statSync(f); return { veri: 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'), tarih: st.mtimeMs }; } catch { return null; }
    });
    h('eklenti:vmDiskler', 'vm-oku', async () => {
      const fs = require('fs'); const path = require('path');
      const dirSize = (d) => { let t = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); t += e.isDirectory() ? dirSize(p) : fs.statSync(p).size; } } catch { /* yoksay */ } return t; };
      const out = [];
      for (const v of this.ctx.store.list()) {
        const diskler = [];
        for (const d of v.disks || []) {
          let sanal = 0; let gercek = 0;
          try { const i = await this.ctx.store.diskInfo(d.path, d.format); sanal = i.virtual; gercek = i.actual; } catch { try { gercek = fs.statSync(d.path).size; } catch { /* yok */ } }
          diskler.push({ ad: path.basename(d.path), bicim: d.format, sanal, gercek });
        }
        out.push({ id: v.id, ad: v.name, diskler, klasor: dirSize(this.ctx.store.dirOf(v.id)) });
      }
      return out;
    });
    h('eklenti:klasorSec', 'yedek', async (id) => {
      const { dialog } = require('electron');
      const r = await dialog.showOpenDialog({ title: 'Yedek klasörü', properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return null;
      this.backupDirs.set(id, r.filePaths[0]); return r.filePaths[0];
    });
    h('eklenti:vmYedekle', 'yedek', async (id, vmId) => {
      const dir = this.backupDirs.get(id); if (!dir) throw new Error('Önce bir yedek klasörü seçin.');
      const vm = this.ctx.store.get(vmId); if (!vm) throw new Error('Sanal makine bulunamadı');
      if (this.ctx.runner.isRunning(vmId)) throw new Error(`“${vm.name}” çalışıyor; yedeklemeden önce kapatın.`);
      const path = require('path');
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      const file = path.join(dir, `${vm.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')}-${stamp}.retrovm`);
      await require('./portability').exportRetroVM(this.ctx.store, vmId, file, () => {});
      return path.basename(file);
    });
    h('eklenti:vm', 'vm-kontrol', async (id, action, vmId) => {
      const vm = this.ctx.store.get(vmId); if (!vm) throw new Error('Sanal makine bulunamadı');
      const r = this.ctx.runner;
      if (action === 'baslat') return this.ctx.openVmWindow(vmId);
      if (action === 'kapat') return r.acpiShutdown(vmId);
      if (action === 'duraklat') return r.pause(vmId);
      if (action === 'devam') return r.resume(vmId);
      throw new Error('Bilinmeyen işlem');
    });
    h('eklenti:panel', null, (id, panelId, html, opts) => {
      const pid = `${id}:${String(panelId).slice(0, 40)}`;
      this.panels.set(pid, id);
      const p = manager.get(id);
      this.ctx.broadcast('plugins:panel', { panelId: pid, pluginId: id, pluginName: p ? p.ad : id, html: String(html).slice(0, 200000), baslik: String((opts && opts.baslik) || (p && p.ad) || id).slice(0, 60), genislik: +(opts && opts.genislik) || 380, yukseklik: +(opts && opts.yukseklik) || 0 });
      return pid;
    });
    const settingsFile = (id) => path.join(this.ctx.settingsDir, `${id}.json`);
    this.readSettings = (id) => { try { return JSON.parse(fs.readFileSync(settingsFile(id), 'utf8')); } catch { return {}; } };
    /** Arayüzden (Ayarlar penceresi): şemaya göre doğrulanmış değerleri yaz, eklentiye 'ayarlar' olayı gönder */
    this.writeSettingsFromUi = (id, values) => {
      const p = manager.get(id); if (!p || !p.ayarlar) throw new Error('Bu eklentinin ayarı yok');
      const cur = this.readSettings(id);
      for (const a of p.ayarlar) {
        if (!(a.anahtar in (values || {}))) continue;
        let v = values[a.anahtar];
        if (a.tur === 'onay') v = !!v;
        else if (a.tur === 'sayi') v = Math.min(a.max, Math.max(a.min, Number(v) || a.min));
        else if (a.tur === 'secim') v = a.secenekler.some(([x]) => x === String(v)) ? String(v) : a.varsayilan;
        else v = String(v).slice(0, 200);
        cur[a.anahtar] = v;
      }
      fs.mkdirSync(this.ctx.settingsDir, { recursive: true }); fs.writeFileSync(settingsFile(id), JSON.stringify(cur));
      this._send(id, 'ayarlar', cur); return cur;
    };
    h('eklenti:ayarOku', null, (id) => { try { return JSON.parse(fs.readFileSync(settingsFile(id), 'utf8')); } catch { return {}; } });
    h('eklenti:ayarYaz', null, (id, obj) => {
      const s = JSON.stringify(obj || {}); if (s.length > 256 * 1024) throw new Error('Ayarlar çok büyük (en fazla 256 KB).');
      fs.mkdirSync(this.ctx.settingsDir, { recursive: true }); fs.writeFileSync(settingsFile(id), s); return true;
    });
  }
}

module.exports = { PluginHost };
