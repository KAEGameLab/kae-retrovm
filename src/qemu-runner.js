// Çalışan QEMU süreçlerini yönetir: başlat, QMP ile kontrol et (duraklat, kapat, kaydet, ISO değiştir, anlık görüntü).
'use strict';
const os = require('os');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { buildQemuCommand } = require('./qemu-args');
const { WebDavServer } = require('./webdav');
const crypto = require('crypto');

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
      s.on('close', () => { this.sock = null; this.pending.splice(0).forEach((p) => p.reject(new Error('QMP bağlantısı kapandı'))); this.emit('close'); });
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

// QEMU'nun ses arka ucunu açamadığını gösteren iletiler (PulseAudio/PipeWire/ALSA/DirectSound yok)
const AUDIO_FAIL = /XDG_RUNTIME_DIR|Could not init `?(pa|pipewire|alsa|dsound|sdl|coreaudio)|audio: Could not|pulseaudio|Failed to (create|initialize) .*audio|audiodev/i;

class QemuRunner extends EventEmitter {
  /** env: { qemuDir, firmware, accel, platform, hostArch, swtpm, store, audioBackend } */
  constructor(env) { super(); this.env = env; this.running = new Map(); }

  /** Q175: ağ kablosunu çek / tak */
  async setLink(id, up) { await this._withQmp(id, (q) => q.exec('set_link', { name: 'n0', up: !!up })); const r = this.running.get(id); if (r) r.linkDown = !up; return !!up; }
  pidOf(id) { const r = this.running.get(id); if (r && r.proc) return r.proc.pid; const x = this.external(id); return x ? x.pid : null; }
  /** Q152: QEMU sürecinin işlemci önceliği (dusuk / normal / yuksek). Yetki yoksa not düşer. */
  setPriority(id, p = 'normal') {
    const r = this.running.get(id); if (!r || !r.proc || !r.proc.pid) return false;
    const P = os.constants.priority;
    const val = p === 'dusuk' ? P.PRIORITY_BELOW_NORMAL : p === 'yuksek' ? P.PRIORITY_ABOVE_NORMAL : P.PRIORITY_NORMAL;
    try { os.setPriority(r.proc.pid, val); r.priority = p; return true; } catch {
      if (p === 'yuksek') r.notes = [...(r.notes || []).filter((n) => !/öncelik/.test(n)), 'Yüksek öncelik için yetki yok; normal öncelikle çalışıyor.'];
      return false;
    }
  }

  isRunning(id) { return this.running.has(id) || !!this.external(id); }
  info(id) {
    const r = this.running.get(id);
    if (r) return { wsPort: r.ports.ws, serialPort: r.ports.serial, gdbPort: r.ports.gdb, state: r.state, notes: r.notes, startedAt: r.startedAt, linkDown: !!r.linkDown };
    const x = this.external(id);
    return x ? { wsPort: x.ports.ws, serialPort: x.ports.serial, gdbPort: x.ports.gdb, state: 'running', notes: x.notes || [], external: true, startedAt: x.at ? Date.parse(x.at) : null } : null;
  }

  // ---- Çalışma kaydı: başka bir RetroVM süreci (ör. komut satırı) tarafından başlatılan VM'ler ----
  runtimeFile(id) { return path.join(this.env.store.dirOf(id), 'calisiyor.json'); }
  /** Bu süreçte değil ama başka bir süreçte çalışan VM'in kaydı (yoksa null) */
  external(id) {
    if (this.running.has(id)) return null;
    let x; try { x = JSON.parse(fs.readFileSync(this.runtimeFile(id), 'utf8')); } catch { return null; }
    try { process.kill(x.pid, 0); return x; } catch { try { fs.unlinkSync(this.runtimeFile(id)); } catch { /* yoksay */ } return null; }
  }
  /** QMP komutu çalıştır: yerel VM'de kalıcı bağlantı, dış VM'de kısa süreli kontrol bağlantısı */
  async _withQmp(id, fn) {
    const r = this.running.get(id);
    if (r && r.qmp) return fn(r.qmp, r);
    const x = this.external(id); if (!x) throw new Error('VM çalışmıyor');
    const q = new QmpClient(x.ports.ctl); await q.connect(20);
    try { return await fn(q, null); } finally { q.close(); }
  }

  /** opts.password: şifreli diskler için parola */
  async start(vm, opts = {}) {
    if (this.running.has(vm.id)) return this.info(vm.id);
    if (this.env.accelReady) await this.env.accelReady; // hızlandırma denetimi bitmiş olsun
    if (vm.encrypted && !opts.password) { const e = new Error('Bu sanal makinenin diski şifreli; parola gerekli.'); e.code = 'PAROLA_GEREKLI'; throw e; }
    // Başlatmadan önce eksik zorunlu dosyaları anlaşılır şekilde bildir
    if (vm.arch === 'm68k' && !vm.rom) throw new Error('Bu Macintosh (68k) modeli için kendi Quadra 800 ROM dosyanız gerekli.\nAyarlar → Sistem → Macintosh ROM bölümünden seçin.');
    const exe = this.env.platform === 'win32' ? '.exe' : '';
    if (this.env.qemuDir && !fs.existsSync(path.join(this.env.qemuDir, `qemu-system-${vm.arch}${exe}`))) throw new Error(`Bu mimari için QEMU bulunamadı: qemu-system-${vm.arch}${exe}`);
    for (const d of vm.disks || []) if (!fs.existsSync(d.path)) throw new Error(`Disk dosyası bulunamadı:\n${d.path}`);
    if (vm.iso && !fs.existsSync(vm.iso)) throw new Error(`ISO dosyası bulunamadı:\n${vm.iso}\nAyarlar → Depolama'dan yeni ISO seçin.`);
    const vmDir = this.env.store.dirOf(vm.id);
    if (this.external(vm.id)) throw new Error('Bu sanal makine zaten başka bir RetroVM penceresinde veya komut satırında çalışıyor.');
    const ports = { vnc: await freeVncDisplay(), ws: await freePort(), qmp: await freePort(), ctl: await freePort(), serial: vm.serial ? await freePort() : null, gdb: vm.gdb ? await freePort() : null };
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
    // Parola: QEMU açılana kadar 0600 izinli geçici dosyada durur, sonra silinir
    let secretFile = null;
    if (vm.encrypted) { secretFile = path.join(vmDir, `.parola-${crypto.randomBytes(6).toString('hex')}`); fs.writeFileSync(secretFile, opts.password, { mode: 0o600 }); }
    const dropSecret = () => { if (secretFile) { try { fs.rmSync(secretFile, { force: true }); } catch { /* yoksay */ } secretFile = null; } };
    const cmd = buildQemuCommand(vm, {
      platform: this.env.platform, hostArch: this.env.hostArch, qemuDir: this.env.qemuDir, accel: this.env.accel,
      firmware: this.env.firmware, vmDir, ports, tpmSocket, audioBackend: opts.sessiz ? 'none' : this.env.audioBackend,
      loadState: vm.savedState || vm.restoreTag || null, davPort: ports.dav || null, secretFile, splash: this.env.splash || null,
    });
    const log = fs.createWriteStream(path.join(vmDir, 'qemu.log'), { flags: 'w' });
    log.write(`# ${cmd.bin} ${cmd.args.join(' ')}\n`);
    const proc = spawn(cmd.bin, cmd.args, { cwd: vmDir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stdout.pipe(log, { end: false });
    proc.stderr.on('data', (d) => { stderr += d; log.write(d); });
    if (opts.sessiz) cmd.notes = [...(cmd.notes || []), 'Ses aygıtı açılamadı; makine sessiz başlatıldı.'];
    const rec = { proc, ports, state: 'running', notes: cmd.notes, qmp: null, tpmProc, cmd, vcpus: vm.cpus || 1, startedAt: Date.now() };
    this.running.set(vm.id, rec);
    this.setPriority(vm.id, vm.priority); // Q152
    try { fs.writeFileSync(this.runtimeFile(vm.id), JSON.stringify({ pid: proc.pid, owner: process.pid, ports, notes: cmd.notes, vcpus: vm.cpus || 1, at: new Date().toISOString() })); } catch { /* yoksay */ }

    const exited = new Promise((resolve) => proc.once('exit', (code) => resolve(code)));
    proc.once('exit', (code) => {
      this.running.delete(vm.id);
      try { fs.unlinkSync(this.runtimeFile(vm.id)); } catch { /* yoksay */ }
      if (tpmProc) tpmProc.kill();
      if (dav) dav.stop();
      if (rec.qmp) rec.qmp.close();
      log.end();
      // Ses arka ucu açılamadıysa (ör. PulseAudio yok) hata gösterme; start() sessiz olarak yeniden dener
      if (!opts.sessiz && code && !rec.qmp && AUDIO_FAIL.test(stderr)) { rec.audioFail = true; return; }
      this.emit('state', { id: vm.id, state: rec.finalState || 'off', code, error: code ? stderr.trim().split('\n').slice(-3).join('\n') : null });
    });
    proc.once('error', (e) => { stderr += e.message; });

    try {
      const qmp = new QmpClient(ports.qmp);
      await Promise.race([qmp.connect(), exited.then((code) => { throw new Error(`QEMU başlatılamadı (çıkış ${code}):\n${stderr.trim().split('\n').slice(-4).join('\n')}`); })]);
      rec.qmp = qmp;
      dropSecret();
      qmp.on('event', (ev) => {
        if (ev.event === 'STOP') this._set(vm.id, 'paused');
        if (ev.event === 'RESET') this.emit('reset', { id: vm.id, guest: !!(ev.data && ev.data.guest) });
        if (ev.event === 'RESUME') this._set(vm.id, 'running');
      });
    } catch (e) {
      dropSecret();
      try { proc.kill(); } catch { /* yoksay */ }
      if (dav) dav.stop();
      this.running.delete(vm.id);
      if (rec.audioFail) return this.start(vm, { ...opts, sessiz: true }); // Q129 kararlılık: sessiz yeniden dene
      if (/Invalid password|cannot unlock any keyslot/i.test(e.message)) { const pe = new Error('Parola yanlış.'); pe.code = 'PAROLA_YANLIS'; throw pe; }
      throw e;
    }
    // Kayıtlı durumdan dönüldüyse o anlık görüntüyü temizle
    if (vm.restoreTag) this.env.store.update(vm.id, { restoreTag: null }); // anlık görüntüden açıldı; görüntü silinmez
    if (vm.savedState) {
      try { await rec.qmp.hmp(`delvm ${vm.savedState}`); } catch { /* yoksay */ }
      this.env.store.update(vm.id, { savedState: null });
    }
    this.emit('state', { id: vm.id, state: 'running' });
    return this.info(vm.id);
  }

  _set(id, state) { const r = this.running.get(id); if (r) { r.state = state; this.emit('state', { id, state }); } }

  pause(id) { return this._withQmp(id, (q) => q.exec('stop')); }
  resume(id) { return this._withQmp(id, (q) => q.exec('cont')); }
  reset(id) { return this._withQmp(id, (q) => q.exec('system_reset')); }
  /** ACPI kapatma sinyali (misafir düzgün kapanır) */
  acpiShutdown(id) { return this._withQmp(id, (q) => q.exec('system_powerdown')); }
  /** Fişi çek */
  async powerOff(id) {
    const r = this.running.get(id);
    if (r) {
      const done = () => r.proc.exitCode !== null || r.proc.signalCode !== null;
      const exited = new Promise((res) => (done() ? res() : r.proc.once("exit", res)));
      try { await Promise.race([r.qmp.exec('quit'), sleep(4000)]); } catch { /* bağlantı kapandıysa da sorun yok */ }
      await Promise.race([exited, sleep(4000)]);
      if (!done()) r.proc.kill();
      return;
    }
    const x = this.external(id); if (!x) return;
    try { await this._withQmp(id, (q) => q.exec('quit')); } catch { try { process.kill(x.pid); } catch { /* yoksay */ } }
  }
  /** Durumu kaydet ve kapat (VirtualBox "Save State" karşılığı) — tüm diskler qcow2 olmalı */
  async saveState(id) {
    const tag = 'retrovm-kayitli';
    await this._withQmp(id, async (q, r) => {
      await q.exec('stop');
      const out = await q.hmp(`savevm ${tag}`);
      if (out && /error|not support/i.test(out)) { await q.exec('cont'); throw new Error('Durum kaydedilemedi: ' + out.trim()); }
      this.env.store.update(id, { savedState: tag });
      if (r) r.finalState = 'saved';
      await q.exec('quit');
    });
  }
  async takeSnapshot(id) {
    const tag = 'snap-' + Date.now().toString(36);
    const out = await this._withQmp(id, (q) => q.hmp(`savevm ${tag}`));
    if (out && /error|not support/i.test(out)) throw new Error(out.trim());
    return tag;
  }
  /** Kapalı VM'in qcow2 disklerinde qemu-img snapshot işlemi (-c oluştur / -d sil) */
  async _offlineSnap(id, op, tag) {
    const vm = this.env.store.get(id);
    if (vm.encrypted) throw new Error('Şifreli VM kapalıyken anlık görüntü işlemi yapılamaz; önce başlatın.');
    const { run } = require('./host');
    for (const d of vm.disks || []) {
      if (d.format !== 'qcow2') continue;
      const r = await run(this.env.store.qemuImg(), ['snapshot', op, tag, d.path], 120000);
      if (r.err && !(op === '-d' && /not found|Can't find/i.test(r.out))) throw new Error(r.out.trim());
    }
  }
  /** Anlık görüntü al: çalışıyorsa canlı (bellek dahil), kapalıysa yalnızca diskler */
  async takeSnapshotAny(id) {
    if (this.isRunning(id)) return this.takeSnapshot(id);
    const vm = this.env.store.get(id);
    if (!(vm.disks || []).length || !(vm.disks || []).every((d) => d.format === 'qcow2')) throw new Error('Anlık görüntüler için tüm diskler qcow2 olmalı.');
    const tag = 'snap-' + Date.now().toString(36);
    await this._offlineSnap(id, '-c', tag);
    return tag;
  }
  async deleteSnapshot(id, tag) {
    if (this.isRunning(id)) { const out = await this._withQmp(id, (q) => q.hmp(`delvm ${tag}`)); if (out && /error/i.test(out)) throw new Error(out.trim()); return; }
    await this._offlineSnap(id, '-d', tag);
  }
  async restoreSnapshot(id, tag) { const out = await this._withQmp(id, (q) => q.hmp(`loadvm ${tag}`)); if (out && /error/i.test(out)) throw new Error(out.trim()); }
  async changeIso(id, file) {
    return this._withQmp(id, (q) => (!file ? q.exec('eject', { id: 'cd0', force: true }).catch(() => q.hmp('eject -f cd0')) : q.hmp(`change cd0 "${file.replace(/"/g, '\\"')}"`)));
  }
  async screenshot(id, file) { return this._withQmp(id, (q) => q.exec('screendump', { filename: file, format: 'png' })); }
  async usbAttach(id, dev) { return this._withQmp(id, (q) => q.exec('device_add', { driver: 'usb-host', bus: 'xhci.0', id: `usb-${dev.vendorId}-${dev.productId}`, vendorid: parseInt(dev.vendorId, 16), productid: parseInt(dev.productId, 16) })); }
  async usbDetach(id, dev) { return this._withQmp(id, (q) => q.exec('device_del', { id: `usb-${dev.vendorId}-${dev.productId}` })); }
  /** QEMU durum sorgusu (running / paused …) */
  async status(id) { return this._withQmp(id, (q) => q.exec('query-status')); }

  async stopAll() { await Promise.all([...this.running.keys()].map((id) => this.powerOff(id))); }

  /** Performans ölçümü için ham veriler: süreç CPU/RAM + QMP disk sayaçları */
  async collect() {
    const { sampleProcesses } = require('./stats');
    const recs = [...this.running.entries()].filter(([, r]) => r.qmp && r.proc && r.proc.pid);
    const procs = await sampleProcesses(recs.map(([, r]) => r.proc.pid));
    return Promise.all(recs.map(async ([id, r]) => {
      let rd = 0; let wr = 0;
      try { for (const b of await r.qmp.exec('query-blockstats')) { rd += b.stats.rd_bytes || 0; wr += b.stats.wr_bytes || 0; } } catch { /* yoksay */ }
      const p = procs.get(r.proc.pid) || { cpuMs: 0, rss: 0 };
      return { id, state: r.state, vcpus: r.vcpus || 1, cpuMs: p.cpuMs, rss: p.rss, rd, wr };
    }));
  }
}

module.exports = { QemuRunner, QmpClient, freePort, sharesFor };
