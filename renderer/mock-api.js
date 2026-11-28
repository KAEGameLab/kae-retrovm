// Tarayıcıda (Electron dışı) önizleme için sahte arka uç. Electron'da preload gerçek API'yi sağlar.
(() => {
  if (window.retrovm) return;
  const P = (os, arch, ram, cpus, disk, firmware, extra = {}) => ({ os, arch, ram, cpus, disk, firmware, vga: 'std', audio: 'hda', nic: 'e1000', ...extra });
  const profiles = {
    'Windows 11': P('windows', 'x86_64', 4096, 2, 64, 'uefi', { tpm: true, secureBoot: true }), 'Windows 10': P('windows', 'x86_64', 4096, 2, 50, 'uefi'),
    'Windows 7': P('windows', 'x86_64', 2048, 2, 32, 'bios'), 'Windows XP': P('windows', 'i386', 512, 1, 10, 'bios'), 'Windows 98': P('windows', 'i386', 128, 1, 2, 'bios'),
    'Ubuntu': P('linux', 'x86_64', 4096, 2, 32, 'uefi'), 'Debian': P('linux', 'x86_64', 2048, 2, 20, 'uefi'), 'Alpine': P('linux', 'x86_64', 512, 1, 4, 'bios'),
    'Linux ARM64': P('linux', 'aarch64', 2048, 2, 20, 'uefi'), 'Linux RISC-V': P('linux', 'riscv64', 2048, 2, 20, 'uefi'),
    'macOS 14 Sonoma': P('macos', 'x86_64', 8192, 4, 80, 'uefi'), 'Mac OS X (Intel)': P('macos', 'x86_64', 2048, 2, 32, 'uefi'),
    'Mac OS 9 (PowerPC)': P('classicmac', 'ppc', 512, 1, 4, 'openbios'), 'System 7 / Mac OS 8 (68k)': P('classicmac', 'm68k', 128, 1, 1, 'rom'),
    'FreeDOS': P('dos', 'i386', 32, 1, 0.5, 'bios'), 'MS-DOS 6.22': P('dos', 'i386', 16, 1, 0.5, 'bios'),
    'FreeBSD': P('bsd', 'x86_64', 2048, 2, 20, 'uefi'), 'Diğer / Bilinmeyen': P('other', 'x86_64', 256, 1, 1, 'bios'),
  };
  const families = [{ id: 'windows', name: 'Windows' }, { id: 'linux', name: 'Linux' }, { id: 'macos', name: 'macOS' }, { id: 'classicmac', name: 'Klasik Mac' }, { id: 'dos', name: 'DOS / Retro' }, { id: 'bsd', name: 'BSD' }, { id: 'other', name: "Kendi OS'um" }];
  const V = (id, name, version, state, extra = {}) => ({ id, name, version, state, ...profiles[version], disks: [{ path: `C:\\RetroVM\\${id}\\disk0.qcow2`, format: 'qcow2', bus: 'sata' }], display: { vga: 'std', scale: 'fit' }, net: { mode: 'nat', model: 'e1000', forwards: [] }, sharing: { folders: [], clipboard: true, dragDrop: true }, usb: { devices: [] }, snapshots: [], ...extra });
  let vms = [
    V('w11', 'Windows 11', 'Windows 11', 'off', { label: 'mavi', group: 'İş', iso: 'Win11_TR_x64.iso' }),
    V('ubu', 'Ubuntu 24.04', 'Ubuntu', 'running', { label: 'turuncu', group: 'İş' }),
    V('mac', 'macOS Sonoma', 'macOS 14 Sonoma', 'saved', { label: 'gri' }),
    V('dos', 'FreeDOS 1.3', 'FreeDOS', 'off', { label: 'yesil', group: 'Oyun' }),
    V('w98', 'Windows 98 SE', 'Windows 98', 'off', { label: 'kirmizi', group: 'Oyun' }),
    V('os9', 'Mac OS 9.2', 'Mac OS 9 (PowerPC)', 'off', { label: 'mor' }),
  ];
  let settings = { desktop: { kind: 'pattern', color: '#5f6b9c', pattern: 'dots' }, sounds: false, font: 'pixel', groups: ['İş', 'Oyun'], view: 'icons' };
  window.retrovm = {
    mock: true,
    async hostInfo() { return { ram: 16384, cpus: 8, freeDisk: 212, accel: 'WHPX', accelHint: null, qemu: true, platform: 'win32' }; },
    async profiles() { return { families, profiles }; },
    async getSettings() { return settings; }, async setSettings(s) { settings = { ...settings, ...s }; return settings; },
    async listVMs() { return vms; }, async getVM(id) { return vms.find((v) => v.id === id); },
    async createVM(cfg) { const vm = { ...V('n' + Date.now(), cfg.name, cfg.version, 'off'), ...cfg }; vms.push(vm); return vm; },
    async updateVM(id, patch) { vms = vms.map((v) => (v.id === id ? { ...v, ...patch } : v)); return vms.find((v) => v.id === id); },
    async deleteVM(id) { vms = vms.filter((v) => v.id !== id); return true; },
    async cloneVM(id, name) { const s = vms.find((v) => v.id === id); const c = { ...s, id: 'c' + Date.now(), name: name || s.name + ' Kopyası', state: 'off' }; vms.push(c); return c; },
    async qemuCommand() { return 'qemu-system-x86_64.exe -name "Windows 11,process=retrovm-w11" -machine q35,smm=on -accel whpx,kernel-irqchip=off -cpu max -m 4096 -smp 2 …'; },
    async openVM() { return true; }, async pickFile() { return 'C:\\Kullanıcılar\\Ben\\İndirilenler\\kurulum.iso'; },
    async osCatalog() { return [{ id: 'ubuntu', name: 'Ubuntu 24.04 LTS', desc: 'Masaüstü, en popüler Linux', profile: 'Ubuntu', sizeGB: 6.2 }, { id: 'debian', name: 'Debian (güncel)', desc: 'Kararlı, ağ üzerinden kurulum', profile: 'Debian', sizeGB: 0.8 }, { id: 'alpine', name: 'Alpine Linux', desc: 'Çok hafif', profile: 'Alpine', sizeGB: 0.3 }, { id: 'freedos', name: 'FreeDOS 1.3', desc: 'DOS oyunları', profile: 'FreeDOS', sizeGB: 0.4 }]; },
    async downloadOS() { return { file: 'C:\\Belgeler\\RetroVM\\ISO\\x.iso' }; }, async cancelDownload() {}, onDownload() { return () => {}; },
    async openHelp() {}, win() {}, onState() {}, onChanged() {}, onThumb() {}, onSettings() {},
  };
})();
