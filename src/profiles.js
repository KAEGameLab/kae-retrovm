// Misafir OS profilleri: sihirbazda seçilen sisteme göre akıllı varsayılanlar.
'use strict';

const OS_FAMILIES = [
  { id: 'windows', name: 'Windows' },
  { id: 'linux', name: 'Linux' },
  { id: 'macos', name: 'macOS' },
  { id: 'classicmac', name: 'Klasik Mac' },
  { id: 'dos', name: 'DOS / Retro' },
  { id: 'bsd', name: 'BSD' },
  { id: 'other', name: "Kendi OS'um" },
];

// Her profil: arch, ram (MB), cpus, disk (GB), firmware, machine, vga, audio, nic, extra bayraklar.
const PROFILES = {
  // ---- Windows ----
  'Windows 11': { os: 'windows', arch: 'x86_64', machine: 'q35', ram: 4096, cpus: 2, disk: 64, firmware: 'uefi', secureBoot: true, tpm: true, vga: 'std', audio: 'hda', nic: 'e1000e', diskBus: 'sata' },
  'Windows 10': { os: 'windows', arch: 'x86_64', machine: 'q35', ram: 4096, cpus: 2, disk: 50, firmware: 'uefi', vga: 'std', audio: 'hda', nic: 'e1000e', diskBus: 'sata' },
  'Windows 7': { os: 'windows', arch: 'x86_64', machine: 'pc', ram: 2048, cpus: 2, disk: 32, firmware: 'bios', vga: 'std', audio: 'hda', nic: 'e1000', diskBus: 'ide' },
  'Windows XP': { os: 'windows', arch: 'i386', machine: 'pc', ram: 512, cpus: 1, disk: 10, firmware: 'bios', vga: 'cirrus', audio: 'ac97', nic: 'rtl8139', diskBus: 'ide' },
  'Windows 98': { os: 'windows', arch: 'i386', machine: 'pc', ram: 128, cpus: 1, disk: 2, firmware: 'bios', vga: 'cirrus', audio: 'sb16', nic: 'ne2k_pci', diskBus: 'ide', cpuModel: 'pentium' },
  'Windows 3.11': { os: 'dos', arch: 'i386', machine: 'isapc', ram: 16, cpus: 1, disk: 0.5, firmware: 'bios', vga: 'cirrus', audio: 'sb16', nic: 'none', diskBus: 'ide', cpuModel: '486', floppy: true },

  // ---- Linux ----
  'Ubuntu': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 4096, cpus: 2, disk: 32, firmware: 'uefi', vga: 'virtio', audio: 'hda', nic: 'virtio', diskBus: 'virtio' },
  'Debian': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 2048, cpus: 2, disk: 20, firmware: 'uefi', vga: 'virtio', audio: 'hda', nic: 'virtio', diskBus: 'virtio' },
  'Fedora': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 4096, cpus: 2, disk: 32, firmware: 'uefi', vga: 'virtio', audio: 'hda', nic: 'virtio', diskBus: 'virtio' },
  'Arch': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 2048, cpus: 2, disk: 20, firmware: 'uefi', vga: 'virtio', audio: 'hda', nic: 'virtio', diskBus: 'virtio' },
  'Linux Mint': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 4096, cpus: 2, disk: 32, firmware: 'uefi', vga: 'virtio', audio: 'hda', nic: 'virtio', diskBus: 'virtio' },
  'openSUSE': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 4096, cpus: 2, disk: 40, firmware: 'uefi', vga: 'virtio', audio: 'hda', nic: 'virtio', diskBus: 'virtio' },
  'Puppy Linux': { os: 'linux', arch: 'x86_64', machine: 'pc', ram: 2048, cpus: 2, disk: 8, firmware: 'bios', vga: 'std', audio: 'hda', nic: 'e1000', diskBus: 'sata' },
  'antiX': { os: 'linux', arch: 'x86_64', machine: 'pc', ram: 1024, cpus: 1, disk: 8, firmware: 'bios', vga: 'std', audio: 'hda', nic: 'e1000', diskBus: 'sata' },
  'SliTaz': { os: 'linux', arch: 'i386', machine: 'pc', ram: 256, cpus: 1, disk: 2, firmware: 'bios', vga: 'std', audio: 'ac97', nic: 'rtl8139', diskBus: 'ide' },
  'Alpine': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 512, cpus: 1, disk: 4, firmware: 'bios', vga: 'std', audio: 'none', nic: 'virtio', diskBus: 'virtio' },
  'Diğer Linux': { os: 'linux', arch: 'x86_64', machine: 'q35', ram: 2048, cpus: 2, disk: 20, firmware: 'bios', vga: 'std', audio: 'hda', nic: 'e1000', diskBus: 'sata' },
  'Linux ARM64': { os: 'linux', arch: 'aarch64', machine: 'virt', ram: 2048, cpus: 2, disk: 20, firmware: 'uefi', vga: 'ramfb', audio: 'none', nic: 'virtio', diskBus: 'virtio' },
  'Linux RISC-V': { os: 'linux', arch: 'riscv64', machine: 'virt', ram: 2048, cpus: 2, disk: 20, firmware: 'uefi', vga: 'ramfb', audio: 'none', nic: 'virtio', diskBus: 'virtio' },

  // ---- macOS (Intel, OpenCore ile) ----
  'macOS 14 Sonoma': { os: 'macos', arch: 'x86_64', machine: 'q35', ram: 8192, cpus: 4, disk: 80, firmware: 'uefi', vga: 'vmware', audio: 'hda', nic: 'vmxnet3', diskBus: 'sata', macos: true },
  'macOS 13 Ventura': { os: 'macos', arch: 'x86_64', machine: 'q35', ram: 8192, cpus: 4, disk: 64, firmware: 'uefi', vga: 'vmware', audio: 'hda', nic: 'vmxnet3', diskBus: 'sata', macos: true },
  'macOS 12 Monterey': { os: 'macos', arch: 'x86_64', machine: 'q35', ram: 4096, cpus: 2, disk: 64, firmware: 'uefi', vga: 'vmware', audio: 'hda', nic: 'vmxnet3', diskBus: 'sata', macos: true },
  'Mac OS X (Intel)': { os: 'macos', arch: 'x86_64', machine: 'q35', ram: 2048, cpus: 2, disk: 32, firmware: 'uefi', vga: 'vmware', audio: 'hda', nic: 'e1000', diskBus: 'sata', macos: true },

  // ---- Klasik Mac ----
  'Mac OS 9 (PowerPC)': { os: 'classicmac', arch: 'ppc', machine: 'mac99,via=pmu', ram: 512, cpus: 1, disk: 4, firmware: 'openbios', vga: 'std', audio: 'none', nic: 'sungem', diskBus: 'ide', resolution: '1024x768x32' },
  'Mac OS X 10.4 (PowerPC)': { os: 'classicmac', arch: 'ppc', machine: 'mac99,via=pmu', ram: 1024, cpus: 1, disk: 10, firmware: 'openbios', vga: 'std', audio: 'none', nic: 'sungem', diskBus: 'ide', resolution: '1024x768x32' },
  'System 7 / Mac OS 8 (68k)': { os: 'classicmac', arch: 'm68k', machine: 'q800', ram: 128, cpus: 1, disk: 1, firmware: 'rom', vga: 'nubus', audio: 'none', nic: 'none', diskBus: 'scsi' },

  // ---- DOS ----
  'FreeDOS': { os: 'dos', arch: 'i386', machine: 'pc', ram: 32, cpus: 1, disk: 0.5, firmware: 'bios', vga: 'std', audio: 'sb16', nic: 'none', diskBus: 'ide', cpuModel: 'pentium' },
  'MS-DOS 6.22': { os: 'dos', arch: 'i386', machine: 'isapc', ram: 16, cpus: 1, disk: 0.5, firmware: 'bios', vga: 'std', audio: 'sb16', nic: 'none', diskBus: 'ide', cpuModel: '486', floppy: true },

  // ---- BSD ----
  'FreeBSD': { os: 'bsd', arch: 'x86_64', machine: 'q35', ram: 2048, cpus: 2, disk: 20, firmware: 'uefi', vga: 'std', audio: 'hda', nic: 'e1000', diskBus: 'virtio' },
  'OpenBSD': { os: 'bsd', arch: 'x86_64', machine: 'pc', ram: 1024, cpus: 1, disk: 16, firmware: 'bios', vga: 'std', audio: 'none', nic: 'e1000', diskBus: 'virtio' },
  'NetBSD': { os: 'bsd', arch: 'x86_64', machine: 'pc', ram: 1024, cpus: 1, disk: 16, firmware: 'bios', vga: 'std', audio: 'none', nic: 'e1000', diskBus: 'virtio' },

  // ---- Kendi OS ----
  'ReactOS': { os: 'other', arch: 'i386', machine: 'pc', ram: 1024, cpus: 1, disk: 8, firmware: 'bios', vga: 'std', audio: 'ac97', nic: 'rtl8139', diskBus: 'ide' },
  'Haiku': { os: 'other', arch: 'x86_64', machine: 'pc', ram: 2048, cpus: 2, disk: 16, firmware: 'bios', vga: 'std', audio: 'hda', nic: 'e1000', diskBus: 'ide' },
  'KolibriOS': { os: 'other', arch: 'i386', machine: 'pc', ram: 256, cpus: 1, disk: 1, firmware: 'bios', vga: 'std', audio: 'none', nic: 'rtl8139', diskBus: 'ide' },
  'Diğer / Bilinmeyen': { os: 'other', arch: 'x86_64', machine: 'pc', ram: 256, cpus: 1, disk: 1, firmware: 'bios', vga: 'std', audio: 'none', nic: 'e1000', diskBus: 'ide', serial: true },
};

// Eklentilerden gelen ek profiller (eklenti kaldırılınca temizlenir)
let extraKeys = [];
function setExtraProfiles(extra) {
  for (const k of extraKeys) delete PROFILES[k];
  extraKeys = Object.keys(extra).filter((k) => !(k in PROFILES));
  for (const k of extraKeys) PROFILES[k] = extra[k];
}

function versionsFor(os) {
  return Object.entries(PROFILES).filter(([, p]) => p.os === os).map(([name]) => name);
}

function defaultsFor(version) {
  const p = PROFILES[version] || PROFILES['Diğer / Bilinmeyen'];
  return {
    version, os: p.os, arch: p.arch, machine: p.machine, ram: p.ram, cpus: p.cpus,
    firmware: p.firmware, secureBoot: !!p.secureBoot, tpm: !!p.tpm, cpuModel: p.cpuModel || null,
    display: { vga: p.vga, scale: 'fit', crt: false, resolution: p.resolution || null },
    audio: p.audio, floppy: p.floppy ? '' : null,
    net: { mode: p.nic === 'none' ? 'none' : 'nat', model: p.nic === 'none' ? 'e1000' : p.nic, forwards: [] },
    diskDefaults: { size: p.disk, bus: p.diskBus },
    macos: p.macos ? { opencore: '', smbiosModel: 'iMacPro1,1', osk: '' } : null,
    serial: !!p.serial,
  };
}

module.exports = { OS_FAMILIES, PROFILES, versionsFor, defaultsFor, setExtraProfiles };
