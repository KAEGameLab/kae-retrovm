// VM'lerin diskte saklanması: <veriKlasörü>/Sanal Makineler/<id>/vm.json (+ diskler, efivars, anlık görüntü ağacı)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { run } = require('./host');
const { defaultsFor } = require('./profiles');
const { formatFor } = require('./qemu-args');

/** Parolayı kısa süreliğine 0600 izinli bir dosyaya yazar, işi bitince siler */
async function withSecretFile(dir, password, fn) {
  const file = path.join(dir, `.parola-${crypto.randomBytes(6).toString('hex')}`);
  fs.writeFileSync(file, password, { mode: 0o600 });
  try { return await fn(file); } finally { try { fs.rmSync(file, { force: true }); } catch { /* yoksay */ } }
}

class VmStore {
  constructor(rootDir, getQemuDir, getFirmware) {
    this.root = path.join(rootDir, 'Sanal Makineler');
    this.getQemuDir = getQemuDir;
    this.getFirmware = getFirmware;
    fs.mkdirSync(this.root, { recursive: true });
  }

  qemuImg() {
    const exe = process.platform === 'win32' ? '.exe' : '';
    const d = this.getQemuDir();
    return d ? path.join(d, `qemu-img${exe}`) : `qemu-img${exe}`;
  }

  dirOf(id) { return path.join(this.root, id); }

  list() {
    return fs.readdirSync(this.root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(this.root, d.name, 'vm.json')))
      .map((d) => this.get(d.name))
      .filter(Boolean)
      .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, 'tr'));
  }

  get(id) {
    try { return JSON.parse(fs.readFileSync(path.join(this.dirOf(id), 'vm.json'), 'utf8')); } catch { return null; }
  }

  save(vm) {
    const { state, _nonQcow, ...persist } = vm; // çalışma anı durumu kaydedilmez (kayıtlı durum hariç)
    persist.savedState = vm.savedState || null;
    fs.writeFileSync(path.join(this.dirOf(vm.id), 'vm.json'), JSON.stringify(persist, null, 2));
    return vm;
  }

  /** Sihirbazdan gelen seçimlerle yeni VM oluştur. */
  async create(input) {
    const id = crypto.randomBytes(4).toString('hex');
    const dir = this.dirOf(id);
    fs.mkdirSync(dir, { recursive: true });
    const base = defaultsFor(input.version);
    const vm = {
      ...base,
      id, name: input.name || 'Yeni Sanal Makine', notes: '',
      ram: input.ram || base.ram, cpus: input.cpus || base.cpus,
      firmware: input.firmware || base.firmware,
      iso: input.iso || '', disks: [], snapshots: [], created: new Date().toISOString(),
      sharing: { folders: [], clipboard: true, dragDrop: true }, usb: { devices: [] },
      extraArgs: '', order: Date.now(),
    };
    try {
      // Disk: yeni oluştur ya da mevcut diski bağla (VDI/VMDK/VHD... doğrudan kullanılabilir)
      if (input.disk && input.disk.mode === 'exist' && input.disk.path) {
        vm.disks.push({ path: input.disk.path, format: formatFor(input.disk.path), bus: base.diskDefaults.bus });
      } else if (input.disk && input.disk.size > 0) {
        const fmt = input.disk.format || 'qcow2';
        const ext = { raw: 'img', vhd: 'vhd', vpc: 'vhd' }[fmt] || fmt;
        const file = path.join(dir, `disk0.${ext}`);
        const qfmt = formatFor(file, fmt);
        const size = `${Math.round(input.disk.size * 1024)}M`;
        const encrypt = !!input.disk.password && qfmt === 'qcow2';
        if (input.disk.password && !encrypt) throw new Error('Şifreleme yalnızca qcow2 disklerde kullanılabilir.');
        let r;
        if (encrypt) {
          // Parola komut satırında görünmesin diye geçici, yalnızca kullanıcının okuyabildiği bir dosyadan verilir
          r = await withSecretFile(dir, input.disk.password, (sec) => run(this.qemuImg(), ['create', '-f', 'qcow2', '--object', `secret,id=sec0,file=${sec}`, '-o', 'encrypt.format=luks,encrypt.key-secret=sec0', file, size], 120000));
        } else r = await run(this.qemuImg(), ['create', '-f', qfmt, file, size], 60000);
        if (r.err) throw new Error('Disk oluşturulamadı: ' + r.out.trim());
        vm.disks.push({ path: file, format: qfmt, bus: base.diskDefaults.bus, ...(encrypt ? { encrypted: true } : {}) });
        if (encrypt) vm.encrypted = true;
      }
      if (vm.firmware === 'uefi') await this.makeEfiVars(vm);
      this.save(vm);
      return vm;
    } catch (e) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw e;
    }
  }

  /** UEFI değişkenleri qcow2 olarak tutulur ki anlık görüntü (savevm) çalışsın. */
  async makeEfiVars(vm) {
    const fw = this.getFirmware()[vm.arch] || this.getFirmware().x86_64;
    const tpl = vm.secureBoot && fw.secureVars ? fw.secureVars : fw.vars;
    if (!tpl) return;
    const out = path.join(this.dirOf(vm.id), 'efivars.qcow2');
    const r = await run(this.qemuImg(), ['convert', '-f', 'raw', '-O', 'qcow2', tpl, out], 30000);
    if (r.err) throw new Error('UEFI değişkenleri hazırlanamadı: ' + r.out.trim());
  }

  update(id, patch) {
    const vm = this.get(id); if (!vm) throw new Error('VM bulunamadı');
    const next = { ...vm, ...patch, id };
    this.save(next);
    return next;
  }

  /** Q177: Çöp kutusu — VM klasörü buraya taşınır, süre dolunca kalıcı silinir */
  trashDir() { const d = path.join(path.dirname(this.root), 'Çöp Kutusu'); fs.mkdirSync(d, { recursive: true }); return d; }
  trash(id) {
    const vm = this.get(id); if (!vm) throw new Error('VM bulunamadı');
    fs.writeFileSync(path.join(this.dirOf(id), 'silindi.json'), JSON.stringify({ at: Date.now(), name: vm.name, os: vm.os, version: vm.version || '' }));
    const dest = path.join(this.trashDir(), id);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(this.dirOf(id), dest);
  }
  trashList() {
    const d = this.trashDir(); const out = [];
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      try { const info = JSON.parse(fs.readFileSync(path.join(d, e.name, 'silindi.json'), 'utf8')); out.push({ id: e.name, ...info }); } catch { /* yoksay */ }
    }
    return out.sort((a, b) => b.at - a.at);
  }
  restore(id) {
    const src = path.join(this.trashDir(), id);
    if (!fs.existsSync(src)) throw new Error('Çöp kutusunda bulunamadı');
    if (fs.existsSync(this.dirOf(id))) throw new Error('Aynı kimlikte bir sanal makine zaten var');
    fs.renameSync(src, this.dirOf(id)); fs.rmSync(path.join(this.dirOf(id), 'silindi.json'), { force: true });
    return this.get(id);
  }
  purge(id) { fs.rmSync(path.join(this.trashDir(), id), { recursive: true, force: true }); }
  /** Süresi dolanları sil (days 0 = hiç silme) */
  purgeOld(days, now = Date.now()) { if (!(days > 0)) return 0; let n = 0; for (const x of this.trashList()) if (now - x.at > days * 86400000) { this.purge(x.id); n++; } return n; }

  remove(id, { deleteFiles = true } = {}) {
    if (deleteFiles) fs.rmSync(this.dirOf(id), { recursive: true, force: true });
    else fs.renameSync(path.join(this.dirOf(id), 'vm.json'), path.join(this.dirOf(id), 'vm.json.silindi'));
  }

  async clone(id, newName) {
    const src = this.get(id); if (!src) throw new Error('VM bulunamadı');
    if (src.encrypted) throw new Error('Şifreli sanal makineler klonlanamaz.');
    const nid = crypto.randomBytes(4).toString('hex');
    const dir = this.dirOf(nid); fs.mkdirSync(dir, { recursive: true });
    const disks = [];
    for (const [i, d] of src.disks.entries()) {
      const out = path.join(dir, `disk${i}.qcow2`);
      const r = await run(this.qemuImg(), ['convert', '-O', 'qcow2', '-f', d.format, d.path, out], 3600000);
      if (r.err) throw new Error('Klonlama başarısız: ' + r.out.trim());
      disks.push({ ...d, path: out, format: 'qcow2' });
    }
    const efi = path.join(this.dirOf(id), 'efivars.qcow2');
    if (fs.existsSync(efi)) fs.copyFileSync(efi, path.join(dir, 'efivars.qcow2'));
    const vm = { ...src, id: nid, name: newName || `${src.name} Kopyası`, disks, snapshots: [], savedState: null, created: new Date().toISOString(), order: Date.now() };
    this.save(vm);
    return vm;
  }

  /** Diskin sanal boyutu ve dosyada kapladığı yer (bayt) */
  async diskInfo(file, format) {
    const r = await run(this.qemuImg(), ['info', '--output=json', '-U', '-f', format, file], 30000);
    if (r.err) throw new Error(r.out.trim());
    const j = JSON.parse(r.out); return { virtual: j['virtual-size'], actual: j['actual-size'] };
  }

  /** Diski büyüt (Q104). Küçültme yok: veri kaybına yol açabilir. */
  async growDisk(id, index, newGB) {
    const vm = this.get(id); if (!vm) throw new Error('VM bulunamadı');
    if (vm.encrypted) throw new Error('Şifreli diskler büyütülemez.');
    const d = (vm.disks || [])[index]; if (!d) throw new Error('Disk bulunamadı');
    if ((vm.snapshots || []).length && d.format === 'qcow2') throw new Error('Anlık görüntüsü olan disk büyütülemez. Önce anlık görüntüleri silin.');
    const cur = await this.diskInfo(d.path, d.format);
    const bytes = Math.round(Number(newGB) * 1024 ** 3);
    if (!(bytes > cur.virtual)) throw new Error('Yeni boyut şu anki boyuttan büyük olmalı.');
    const r = await run(this.qemuImg(), ['resize', '-f', d.format, d.path, String(bytes)], 600000);
    if (r.err) throw new Error('Disk büyütülemedi: ' + r.out.trim());
    return this.diskInfo(d.path, d.format);
  }

  /** Harici disk içe aktarma: VDI/VMDK/VHD/VHDX → isteğe bağlı qcow2'ye dönüştür. */
  async importDisk(file, { convert = false } = {}) {
    if (!convert) return { path: file, format: formatFor(file) };
    const out = file.replace(/\.[^.]+$/, '') + '.qcow2';
    const r = await run(this.qemuImg(), ['convert', '-p', '-f', formatFor(file), '-O', 'qcow2', file, out], 3600000);
    if (r.err) throw new Error('Dönüştürme başarısız: ' + r.out.trim());
    return { path: out, format: 'qcow2' };
  }
}

module.exports = { VmStore, withSecretFile };
