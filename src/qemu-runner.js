// Çalışan QEMU süreçlerini yönetir: başlat, QMP ile kontrol et (duraklat, kapat, kaydet, ISO değiştir, anlık görüntü).
'use strict';
const net = require('net');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { buildQemuCommand } = require('./qemu-args');
const { WebDavServer } = require('./webdav');

/** VM'in misafire açılan paylaşımları: kullanıcı klasörleri + sürükle-bırak için "Gelen Dosyalar" */
function sharesFor(vm, vmDir) {
  const list = ((vm.sharing && vm.sharing.folders) || [])
    .map((f, i) => ({ tag: String(f.tag || `Paylasim${i + 1}`).replace(/[\\/]/g, '-'), path: f.path, readonly: !!f.readonly }))
    .filter((s) => { try { return fs.statSync(s.path).isDirectory(); } catch { return false; } }); // silinmiş klasörler atlanır
  if (!vm.sharing || vm.sharing.dragDrop !== false) list.push({ tag: 'Gelen Dosyalar', path: path.join(vmDir, 'Gelen Dosyalar'), readonly: false });
  return list;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref(); s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}
/** VNC ekran numarası (5900+N) için boş N bul */
async function freeVncDisplay() {
  for (let n = 10; n < 200; n++) {
    const ok = await new Promise((r) => { const s = net.createServer(); s.once('error', () => r(false)); s.listen(5900 + n, '127.0.0.1', () => s.close(() => r(true))); });
    if (ok) return n;
  }
  throw new Error('Boş VNC portu yok');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class QmpClient extends EventEmitter {
  constructor(port) { super(); this.port = port; this.buf = ''; this.pending = []; this.sock = null; }
  async connect(tries = 50) {
    for (let i = 0; i < tries; i++) {
      try { await this._open(); return; } catch { await sleep(100); }
    }
    throw new Error('QMP bağlantısı kurulamadı');
  }
  _open() {
    return new Promise((resolve, reject) => {
      const s = net.connect(this.port, '127.0.0.1');
      let greeted = false;
      s.on('error', (e) => { if (!greeted) reject(e); /* kapanırken ECONNRESET normaldir */ });
      s.on('close', () => this.emit('close'));
      s.on('data', (d) => {
        this.buf += d.toString('utf8');
        let i;
        while ((i = this.buf.indexOf('\n')) >= 0) {
          const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
          if (!line) continue;
          let msg; try { msg = JSON.parse(line); } catch { continue; }
          if (msg.QMP) { greeted = true; this.sock = s; this.exec('qmp_capabilities').then(() => resolve(), reject); continue; }
          if (msg.event) { this.emit('event', msg); continue; }
          const p = this.pending.shift();
          if (p) msg.error ? p.reject(new Error(msg.error.desc)) : p.resolve(msg.return);
        }
      });
    });
  }
  exec(cmd, args) {
    return new Promise((resolve, reject) => {
      if (!this.sock) return reject(new Error('QMP bağlı değil'));
      this.pending.push({ resolve, reject });
      this.sock.write(JSON.stringify(args ? { execute: cmd, arguments: args } : { execute: cmd }) + '\n');
    });
  }
  hmp(line) { return this.exec('human-monitor-command', { 'command-line': line }); }
  close() { try { this.sock && this.sock.destroy(); } catch { /* yoksay */ } }
}

class QemuRunner extends EventEmitter {
  /** env: { qemuDir, firmware, accel, platform, hostArch, swtpm, store, audioBackend } */
  constructor(env) { super(); this.env = env; this.running = new Map(); }

  isRunning(id) { return this.running.has(id); }
  info(id) { const r = this.running.get(id); return r ? { wsPort: r.ports.ws, serialPort: r.ports.serial, gdbPort: r.ports.gdb, state: r.state, notes: r.notes } : null; }

  async start(vm) {
    if (this.running.has(vm.id)) return this.info(vm.id);
    // Başlatmadan önce eksik zorunlu dosyaları anlaşılır şekilde bildir
    if (vm.arch === 'm68k' && !vm.rom) throw new Error('Bu Macintosh (68k) modeli için kendi Quadra 800 ROM dosyanız gerekli.\nAyarlar → Sistem → Macintosh ROM bölümünden seçin.');
    const exe = this.env.platform === 'win32' ? '.exe' : '';
    if (this.env.qemuDir && !fs.existsSync(path.join(this.env.qemuDir, `qemu-system-${vm.arch}${exe}`))) throw new Error(`Bu mimari için QEMU bulunamadı: qemu-system-${vm.arch}${exe}`);
    for (const d of vm.disks || []) if (!fs.existsSync(d.path)) throw new Error(`Disk dosyası bulunamadı:\n${d.path}`);
    if (vm.iso && !fs.existsSync(vm.iso)) throw new Error(`ISO dosyası bulunamadı:\n${vm.iso}\nAyarlar → Depolama'dan yeni ISO seçin.`);
    const vmDir = this.env.store.dirOf(vm.id);
    const ports = { vnc: await freeVncDisplay(), ws: await freePort(), qmp: await freePort(), serial: vm.serial ? await freePort() : null, gdb: vm.gdb ? await freePort() : null };
    let tpmProc = null; let tpmSocket = null;
    if (vm.tpm && this.env.swtpm) {
      const tpmDir = path.join(vmDir, 'tpm'); fs.mkdirSync(tpmDir, { recursive: true });
      tpmSocket = path.join(tpmDir, 'swtpm.sock');
      tpmProc = spawn(this.env.swtpm, ['socket', '--tpm2', '--tpmstate', `dir=${tpmDir}`, '--ctrl', `type=unixio,path=${tpmSocket}`], { windowsHide: true, stdio: 'ignore' });
      await sleep(300);
    }
    // Paylaşılan klasör sunucusu (NAT açıksa)
    let dav = null;
    if (!vm.net || vm.net.mode === 'nat') {
      const shares = sharesFor(vm, vmDir);
      shares.filter((s) => s.tag === 'Gelen Dosyalar').forEach((s) => fs.mkdirSync(s.path, { recursive: true }));
      if (shares.length) { dav = new WebDavServer(() => sharesFor(this.env.store.get(vm.id) || vm, vmDir)); ports.dav = await dav.start(); }
    }
    const cmd = buildQemuCommand(vm, {
      platform: this.env.platform, hostArch: this.env.hostArch, qemuDir: this.env.qemuDir, accel: this.env.accel,
      firmware: this.env.firmware, vmDir, ports, tpmSocket, audioBackend: this.env.audioBackend,
      loadState: vm.savedState || null, davPort: ports.dav || null,
    });
    const log = fs.createWriteStream(path.join(vmDir, 'qemu.log'), { flags: 'w' });
    log.write(`# ${cmd.bin} ${cmd.args.join(' ')}\n`);
    const proc = spawn(cmd.bin, cmd.args, { cwd: vmDir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stdout.pipe(log, { end: false });
    proc.stderr.on('data', (d) => { stderr += d; log.write(d); });
    const rec = { proc, ports, state: 'running', notes: cmd.notes, qmp: null, tpmProc, cmd };
    this.running.set(vm.id, rec);

    const exited = new Promise((resolve) => proc.once('exit', (code) => resolve(code)));
    proc.once('exit', (code) => {
      this.running.delete(vm.id);
      if (tpmProc) tpmProc.kill();
      if (dav) dav.stop();
      if (rec.qmp) rec.qmp.close();
      log.end();
      this.emit('state', { id: vm.id, state: rec.finalState || 'off', code, error: code ? stderr.trim().split('\n').slice(-3).join('\n') : null });
    });
    proc.once('error', (e) => { stderr += e.message; });

    try {
      const qmp = new QmpClient(ports.qmp);
      await Promise.race([qmp.connect(), exited.then((code) => { throw new Error(`QEMU başlatılamadı (çıkış ${code}):\n${stderr.trim().split('\n').slice(-4).join('\n')}`); })]);
      rec.qmp = qmp;
      qmp.on('event', (ev) => {
        if (ev.event === 'STOP') this._set(vm.id, 'paused');
        if (ev.event === 'RESUME') this._set(vm.id, 'running');
      });
    } catch (e) {
      try { proc.kill(); } catch { /* yoksay */ }
      if (dav) dav.stop();
      this.running.delete(vm.id);
      throw e;
    }
    // Kayıtlı durumdan dönüldüyse o anlık görüntüyü temizle
    if (vm.savedState) {
      try { await rec.qmp.hmp(`delvm ${vm.savedState}`); } catch { /* yoksay */ }
      this.env.store.update(vm.id, { savedState: null });
    }
    this.emit('state', { id: vm.id, state: 'running' });
    return this.info(vm.id);
  }

  _set(id, state) { const r = this.running.get(id); if (r) { r.state = state; this.emit('state', { id, state }); } }
  _rec(id) { const r = this.running.get(id); if (!r || !r.qmp) throw new Error('VM çalışmıyor'); return r; }

  pause(id) { return this._rec(id).qmp.exec('stop'); }
  resume(id) { return this._rec(id).qmp.exec('cont'); }
  reset(id) { return this._rec(id).qmp.exec('system_reset'); }
  /** ACPI kapatma sinyali (misafir düzgün kapanır) */
  acpiShutdown(id) { return this._rec(id).qmp.exec('system_powerdown'); }
  /** Fişi çek */
  async powerOff(id) {
    const r = this.running.get(id); if (!r) return;
    try { await r.qmp.exec('quit'); } catch { r.proc.kill(); }
  }
  /** Durumu kaydet ve kapat (VirtualBox "Save State" karşılığı) — tüm diskler qcow2 olmalı */
  async saveState(id) {
    const r = this._rec(id);
    const tag = 'retrovm-kayitli';
    await r.qmp.exec('stop');
    const out = await r.qmp.hmp(`savevm ${tag}`);
    if (out && /error|not support/i.test(out)) { await r.qmp.exec('cont'); throw new Error('Durum kaydedilemedi: ' + out.trim()); }
    this.env.store.update(id, { savedState: tag });
    r.finalState = 'saved';
    await r.qmp.exec('quit');
  }
  async takeSnapshot(id, name) {
    const r = this._rec(id);
    const tag = 'snap-' + Date.now().toString(36);
    const out = await r.qmp.hmp(`savevm ${tag}`);
    if (out && /error|not support/i.test(out)) throw new Error(out.trim());
    return tag;
  }
  async restoreSnapshot(id, tag) { const out = await this._rec(id).qmp.hmp(`loadvm ${tag}`); if (out && /error/i.test(out)) throw new Error(out.trim()); }
  async changeIso(id, file) {
    const r = this._rec(id);
    if (!file) return r.qmp.exec('eject', { id: 'cd0', force: true }).catch(() => r.qmp.hmp('eject -f cd0'));
    return r.qmp.hmp(`change cd0 "${file.replace(/"/g, '\\"')}"`);
  }
  async screenshot(id, file) { return this._rec(id).qmp.exec('screendump', { filename: file, format: 'png' }); }
  async usbAttach(id, dev) { return this._rec(id).qmp.exec('device_add', { driver: 'usb-host', bus: 'xhci.0', id: `usb-${dev.vendorId}-${dev.productId}`, vendorid: parseInt(dev.vendorId, 16), productid: parseInt(dev.productId, 16) }); }
  async usbDetach(id, dev) { return this._rec(id).qmp.exec('device_del', { id: `usb-${dev.vendorId}-${dev.productId}` }); }

  async stopAll() { await Promise.all([...this.running.keys()].map((id) => this.powerOff(id))); }
}

module.exports = { QemuRunner, QmpClient, freePort, sharesFor };
