// Başlatma öncesi denetim (Q143): eksik dosya, çakışan port, yetersiz bellek gibi sorunları QEMU'yu açmadan bulur.
// Her sorun: { seviye: 'hata' | 'uyari', metin, duzelt?: { tur, ... } }. 'hata' varsa başlatılamaz.
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const os = require('os');

/** Ana makinede bu TCP portu boş mu? */
function portFree(port) {
  return new Promise((res) => {
    const s = net.createServer(); s.unref();
    s.once('error', () => res(false));
    s.listen({ port, host: '127.0.0.1', exclusive: true }, () => s.close(() => res(true)));
  });
}
async function freeNear(port, taken) {
  for (let p = Math.max(1025, port + 1); p < port + 200 && p < 65535; p++) if (!taken.has(p) && await portFree(p)) return p;
  return null;
}

/** Klasör boyutu (bayt) */
function dirSize(d) { let t = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); t += e.isDirectory() ? dirSize(p) : fs.statSync(p).size; } } catch { /* yoksay */ } return t; }
/** Ana diskte boş alan (GB); okunamazsa null */
function freeGB(dir) { try { const s = fs.statfsSync(dir); return (s.bavail * s.bsize) / 1073741824; } catch { return null; } }
/** Q154: disk uyarıları (başlatırken ve düzenli denetimde) */
function diskWarnings(store, limitGB) {
  const out = [];
  const free = freeGB(store.root);
  if (free !== null && free < 5) out.push({ tur: 'az-yer', metin: `Bilgisayarın diskinde ${free.toFixed(1)} GB boş yer kaldı. Sanal makineler yazamaz hâle gelebilir; yer açın ya da eski anlık görüntüleri silin.` });
  if (limitGB > 0) {
    const used = dirSize(store.root) / 1073741824;
    if (used > limitGB) out.push({ tur: 'sinir', metin: `Sanal makineler ${used.toFixed(1)} GB kullanıyor; Tercihler'deki ${limitGB} GB sınırı aşıldı.` });
  }
  return out;
}

async function preflight(vm, { env, store, runner, limitGB = 0 }) {
  const out = [];
  const add = (seviye, metin, duzelt) => out.push({ seviye, metin, ...(duzelt ? { duzelt } : {}) });
  const exists = (p) => { try { return !!p && fs.existsSync(p); } catch { return false; } };
  const exe = env.platform === 'win32' ? '.exe' : '';
  if (env.qemuDir && !exists(path.join(env.qemuDir, `qemu-system-${vm.arch}${exe}`))) add('hata', `Bu mimari için QEMU bulunamadı: qemu-system-${vm.arch}${exe}`);
  if (runner.external && runner.external(vm.id)) add('hata', 'Bu sanal makine zaten başka bir RetroVM penceresinde veya komut satırında çalışıyor.');
  for (const d of vm.disks || []) if (!exists(d.path)) add('hata', `Disk dosyası bulunamadı:\n${d.path}`);
  if (vm.arch === 'm68k' && !exists(vm.rom)) add('hata', 'Bu Macintosh (68k) modeli için kendi Quadra 800 ROM dosyanız gerekli.\nAyarlar → Sistem → Macintosh ROM bölümünden seçin.');
  if (vm.kernel && !exists(vm.kernel)) add('hata', `Çekirdek dosyası bulunamadı:\n${vm.kernel}`, { tur: 'alan-temizle', alan: 'kernel' });
  if (vm.initrd && !exists(vm.initrd)) add('hata', `initrd dosyası bulunamadı:\n${vm.initrd}`, { tur: 'alan-temizle', alan: 'initrd' });
  if (vm.os === 'macos') {
    if (!exists(vm.macos && vm.macos.opencore)) add('hata', 'macOS için OpenCore önyükleyici imajı seçilmemiş.');
    if (!(vm.macos && vm.macos.osk)) add('uyari', 'macOS için SMC anahtarı (OSK) girilmemiş; Ayarlar → Sistem → macOS bölümünden ekleyin.');
  }
  if (vm.iso && !exists(vm.iso)) add('uyari', `ISO dosyası bulunamadı:\n${vm.iso}`, { tur: 'alan-temizle', alan: 'iso' });
  if (vm.floppy && !exists(vm.floppy)) add('uyari', `Disket görüntüsü bulunamadı:\n${vm.floppy}`, { tur: 'alan-temizle', alan: 'floppy' });
  if (vm.bootFloppy && !vm.floppy) add('uyari', 'Disketten önyükleme seçili ama disket görüntüsü yok.', { tur: 'disket-onyukleme-kapat' });
  if (!(vm.disks || []).length && !vm.iso && !vm.kernel && !vm.floppy) add('hata', 'Önyüklenecek bir şey yok: disk, ISO, disket veya çekirdek ekleyin.');
  if (vm.firmware === 'uefi') { const fw = env.firmware && env.firmware[vm.arch === 'i386' ? 'x86_64' : vm.arch]; if (!(fw && fw.code)) add('uyari', 'UEFI ürün yazılımı bulunamadı; BIOS ile denenecek.'); }
  if (vm.tpm && !env.swtpm) add('uyari', 'swtpm bulunamadı: TPM olmadan başlatılacak. Windows 11 kurmak için RetroVM TPM denetimini atlayan yöntemi önerir.');
  for (const f of ((vm.sharing && vm.sharing.folders) || [])) if (!exists(f.path)) add('uyari', `Paylaşılan klasör bulunamadı (atlanacak):\n${f.path}`);
  // Port yönlendirmeleri: başka çalışan VM'lerle ya da ana makinede kullanılan portlarla çakışma
  const fwd = (vm.net && vm.net.mode === 'nat' && vm.net.forwards) || [];
  if (fwd.length) {
    const taken = new Set();
    for (const o of store.list()) if (o.id !== vm.id && runner.isRunning(o.id)) for (const f of ((o.net && o.net.forwards) || [])) taken.add(+f.host);
    for (const [i, f] of fwd.entries()) {
      const p = +f.host; if (!p) continue;
      const clash = taken.has(p) || (f.proto !== 'udp' && !(await portFree(p)));
      if (clash) {
        const alt = await freeNear(p, taken);
        add('uyari', `Ana makine portu ${p} kullanımda; bu yönlendirme çalışmaz.`, alt ? { tur: 'port', index: i, port: alt } : undefined);
      }
      taken.add(p);
    }
  }
  // Bellek: çalışanlar + bu VM, ana makine belleğinin %80'ini aşıyorsa
  const totalMB = Math.round(os.totalmem() / 1048576);
  const usedByVms = store.list().filter((o) => o.id !== vm.id && runner.isRunning(o.id)).reduce((s, o) => s + (o.ram || 0), 0);
  if (usedByVms + (vm.ram || 0) > totalMB * 0.8) add('uyari', `Çalışan sanal makinelerle birlikte ${usedByVms + (vm.ram || 0)} MB bellek gerekecek; bu bilgisayarda ${totalMB} MB var. Bilgisayar yavaşlayabilir.`);
  for (const w of diskWarnings(store, limitGB)) add('uyari', w.metin);
  return out;
}

/** Önerilen düzeltmeyi uygula; güncellenmiş yamayı döner */
function applyFix(vm, fix) {
  if (!fix) return null;
  if (fix.tur === 'alan-temizle' && ['iso', 'floppy', 'kernel', 'initrd'].includes(fix.alan)) return { [fix.alan]: fix.alan === 'iso' ? '' : null, ...(fix.alan === 'floppy' ? { bootFloppy: false } : {}) };
  if (fix.tur === 'disket-onyukleme-kapat') return { bootFloppy: false };
  if (fix.tur === 'port' && vm.net && vm.net.forwards && vm.net.forwards[fix.index]) {
    const forwards = vm.net.forwards.map((f, i) => (i === fix.index ? { ...f, host: String(fix.port) } : f));
    return { net: { ...vm.net, forwards } };
  }
  return null;
}

module.exports = { preflight, applyFix, portFree, diskWarnings, dirSize, freeGB };
