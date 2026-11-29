// VM yapılandırmasından QEMU komut satırı üretir. Saf fonksiyon: test edilebilir, yan etkisi yok.
'use strict';
const path = require('path');

const DISK_FORMATS = { qcow2: 'qcow2', raw: 'raw', img: 'raw', iso: 'raw', vdi: 'vdi', vmdk: 'vmdk', vhd: 'vpc', vpc: 'vpc', vhdx: 'vhdx' };
const NIC_DEVICES = { virtio: 'virtio-net-pci', e1000: 'e1000', e1000e: 'e1000e', rtl8139: 'rtl8139', ne2k_pci: 'ne2k_pci', ne2k_isa: 'ne2k_isa', pcnet: 'pcnet', vmxnet3: 'vmxnet3', sungem: 'sungem' };
const VGA_DEVICES = { std: 'VGA', cirrus: 'cirrus-vga', virtio: 'virtio-vga', vmware: 'vmware-svga', qxl: 'qxl-vga', ramfb: 'ramfb', 'virtio-gpu': 'virtio-gpu-pci' };
const AUDIO_BACKENDS = { win32: 'dsound', darwin: 'coreaudio', linux: 'pa' };
const MODERN_OS = ['windows', 'linux', 'bsd', 'macos'];

function formatFor(file, explicit) {
  if (explicit) return DISK_FORMATS[explicit] || explicit;
  const ext = path.extname(file || '').slice(1).toLowerCase();
  return DISK_FORMATS[ext] || 'raw';
}

/** Basit kabuk benzeri ayrıştırıcı: "-device foo,bar='a b'" → ['-device', "foo,bar=a b"] */
function splitArgs(str) {
  const out = []; let cur = ''; let q = null; let has = false;
  for (const ch of String(str || '')) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
    if (/\s/.test(ch)) { if (has || cur) out.push(cur); cur = ''; has = false; continue; }
    cur += ch;
  }
  if (has || cur) out.push(cur);
  return out;
}

const isX86 = (arch) => arch === 'x86_64' || arch === 'i386';

/**
 * @param vm   Kaydedilmiş VM yapılandırması (vm-store şeması)
 * @param ctx  Çalışma ortamı: { platform, hostArch, qemuDir, accel, firmware, vmDir, ports:{vnc,ws,qmp,serial,gdb}, tpmSocket, audioBackend, loadState }
 * @returns {{ bin: string, args: string[], notes: string[] }}
 */
function buildQemuCommand(vm, ctx) {
  const a = [];
  const notes = [];
  const arch = vm.arch || 'x86_64';
  const exe = ctx.platform === 'win32' ? '.exe' : '';
  const binName = `qemu-system-${arch}${exe}`;
  const bin = ctx.qemuDir ? path.join(ctx.qemuDir, binName) : binName;
  const machine = vm.machine || (isX86(arch) ? 'q35' : 'virt');
  const q35 = machine.startsWith('q35');
  const legacyPc = machine === 'pc' || machine === 'isapc';
  const pci = machine !== 'isapc' && arch !== 'm68k';

  a.push('-name', `${vm.name},process=retrovm-${vm.id}`);

  // --- Makine + hızlandırma ---
  const accelOk = ctx.accel && ctx.accel !== 'tcg' && isX86(arch) && (ctx.hostArch === 'x64' || ctx.hostArch === 'x86_64');
  const accel = accelOk ? ctx.accel : 'tcg';
  let machineOpts = machine;
  if (vm.secureBoot && vm.firmware === 'uefi' && q35) machineOpts += ',smm=on';
  a.push('-machine', machineOpts);
  if (accel === 'whpx') a.push('-accel', 'whpx,kernel-irqchip=off');
  else if (accel === 'tcg') a.push('-accel', ['x86_64', 'i386', 'aarch64', 'riscv64'].includes(arch) ? 'tcg,thread=multi' : 'tcg');
  else a.push('-accel', accel);
  if (!accelOk && isX86(arch) && ctx.accel && ctx.accel !== 'tcg') notes.push('Bu mimari donanım hızlandırma kullanamıyor; yazılım emülasyonu (TCG) ile çalışacak.');
  if (accel === 'tcg' && isX86(arch)) notes.push('Donanım hızlandırma yok: VM yavaş çalışabilir.');

  // --- İşlemci ---
  let cpu = null;
  if (vm.macos) {
    cpu = 'Penryn,vendor=GenuineIntel,+invtsc,vmware-cpuid-freq=on,+ssse3,+sse4.2,+popcnt,+avx,+aes,+xsave,+xsaveopt,check';
    if (accel === 'kvm') cpu = cpu.replace('Penryn,', 'Penryn,kvm=on,');
  } else if (vm.cpuModel) cpu = vm.cpuModel;
  else if (isX86(arch)) cpu = accel === 'kvm' || accel === 'hvf' ? 'host' : 'max';
  else if (arch === 'aarch64') cpu = 'max';
  else if (arch === 'riscv64') cpu = 'rv64';
  if (cpu) a.push('-cpu', cpu);
  a.push('-m', String(vm.ram));
  if (arch !== 'm68k' && arch !== 'ppc') a.push('-smp', String(vm.cpus || 1));

  // --- Ürün yazılımı ---
  const fw = ctx.firmware || {};
  if (vm.firmware === 'uefi') {
    const set = fw[arch] || fw[isX86(arch) ? 'x86_64' : arch];
    if (!set || !set.code) notes.push(`UEFI ürün yazılımı bulunamadı (${arch}); BIOS ile denenecek.`);
    else {
      const code = vm.secureBoot && set.secureCode ? set.secureCode : set.code;
      a.push('-drive', `if=pflash,format=raw,unit=0,readonly=on,file=${code}`);
      a.push('-drive', `if=pflash,format=qcow2,unit=1,file=${path.join(ctx.vmDir, 'efivars.qcow2')}`);
      if (vm.secureBoot && q35) a.push('-global', 'driver=cfi.pflash01,property=secure,value=on', '-global', 'ICH9-LPC.disable_s3=1');
    }
  } else if (vm.firmware === 'rom') {
    if (!vm.rom) notes.push('Bu Macintosh modeli için ROM dosyası gerekli (Ayarlar → Sistem → ROM).');
    else a.push('-bios', vm.rom);
  }
  if (arch === 'ppc') {
    a.push('-prom-env', 'auto-boot?=true', '-prom-env', 'vga-ndrv?=true');
  }

  // --- Ekran ---
  const vga = (vm.display && vm.display.vga) || 'std';
  if (arch === 'm68k') {
    a.push('-g', (vm.display && vm.display.resolution) || '800x600x8');
  } else if (arch === 'ppc') {
    a.push('-g', (vm.display && vm.display.resolution) || '1024x768x32');
  } else if (vga === 'ramfb') {
    a.push('-device', 'ramfb');
  } else if (!pci) {
    // ISA bilgisayar (isapc): PCI yok, QEMU ISA ekran kartını -vga ile seçer
    a.push('-vga', vga === 'cirrus' ? 'cirrus' : 'std');
  } else {
    const vram = vm.display && vm.display.vram && ['std', 'cirrus', 'vmware'].includes(vga) ? `,vgamem_mb=${vm.display.vram}` : '';
    const d = vm.display || {}; const edid = d.xres && d.yres && ['std', 'virtio', 'virtio-gpu'].includes(vga) ? `,xres=${+d.xres},yres=${+d.yres}` : ''; // Q186
    a.push('-vga', 'none', '-device', (VGA_DEVICES[vga] || 'VGA') + vram + edid);
  }
  a.push('-display', 'none');
  a.push('-vnc', `127.0.0.1:${ctx.ports.vnc},websocket=127.0.0.1:${ctx.ports.ws},lossy=off`);

  // --- Ses ---
  const backend = ctx.audioBackend || AUDIO_BACKENDS[ctx.platform] || 'none';
  if (arch === 'm68k') {
    // Quadra 800'ün dahili Apple Sound Chip'i her zaman bir ses arka ucu ister
    a.push('-audiodev', `${vm.audio === 'none' ? 'none' : backend},id=snd0`, '-machine', 'audiodev=snd0');
  } else if (vm.audio && vm.audio !== 'none') {
    a.push('-audiodev', `${backend},id=snd0`);
    if (vm.audio === 'hda') a.push('-device', q35 ? 'ich9-intel-hda' : 'intel-hda', '-device', `${vm.mic ? 'hda-duplex' : 'hda-output'},audiodev=snd0`);
    else if (vm.audio === 'ac97') a.push('-device', 'AC97,audiodev=snd0');
    else if (vm.audio === 'sb16') {
      a.push('-device', 'sb16,audiodev=snd0', '-device', 'adlib,audiodev=snd0');
      if (isX86(arch)) a.push('-machine', 'pcspk-audiodev=snd0');
    }
  }

  // --- Diskler ---
  let ahciAdded = false; let sataPort = 0; let ideIndex = 0; let scsiAdded = false; let scsiId = 0;
  const ensureAhci = () => { if (!q35 && !ahciAdded) { a.push('-device', 'ahci,id=ahci'); ahciAdded = true; } };
  const sataBus = () => (q35 ? `ide.${sataPort++}` : `ahci.${sataPort++}`);
  const ensureScsi = () => { if (arch !== 'm68k' && !scsiAdded) { a.push('-device', 'virtio-scsi-pci,id=scsi0'); scsiAdded = true; } };
  let bootIdx = 1;
  const hasIso = !!vm.iso;
  const diskBootStart = hasIso ? 2 : 1;
  if ((vm.disks || []).some((d) => d.encrypted)) {
    if (ctx.secretFile) a.push('-object', `secret,id=sec0,file=${ctx.secretFile}`);
    else notes.push('Bu sanal makinenin diski şifreli; başlatmak için parola gerekir.');
  }
  (vm.disks || []).forEach((d, i) => {
    const id = `hd${i}`;
    const fmt = formatFor(d.path, d.format);
    const bus = d.bus || 'ide';
    const bi = i === 0 && !vm.kernel ? `,bootindex=${diskBootStart}` : '';
    const src = `file=${d.path},format=${fmt}${d.encrypted ? ',encrypt.key-secret=sec0' : ''}`; // şifreli qcow2 (LUKS)
    if (bus === 'virtio') a.push('-drive', `id=${id},if=none,${src},cache=writeback,discard=unmap`, '-device', `virtio-blk-pci,drive=${id}${bi}`);
    else if (bus === 'sata' && isX86(arch)) { ensureAhci(); a.push('-drive', `id=${id},if=none,${src}`, '-device', `ide-hd,drive=${id},bus=${sataBus()}${bi}`); }
    else if (bus === 'nvme') a.push('-drive', `id=${id},if=none,${src}`, '-device', `nvme,drive=${id},serial=RVM${i}${bi}`);
    else if (bus === 'scsi') { ensureScsi(); a.push('-drive', `id=${id},if=none,${src}`, '-device', `scsi-hd,drive=${id},scsi-id=${scsiId++}${arch === 'm68k' ? '' : bi}`); }
    else if (!isX86(arch) && arch !== 'ppc') a.push('-drive', `id=${id},if=none,${src}`, '-device', `virtio-blk-pci,drive=${id}${bi}`);
    else { a.push('-drive', `id=${id},if=ide,index=${ideIndex++},media=disk,${src}`); }
    if (fmt !== 'qcow2') vm._nonQcow = true;
  });
  if (vm.macos && vm.macos.opencore) {
    ensureAhci();
    a.push('-drive', `id=oc,if=none,snapshot=on,format=${formatFor(vm.macos.opencore)},file=${vm.macos.opencore}`, '-device', `ide-hd,drive=oc,bus=${sataBus()},bootindex=0`);
  }

  // --- CD/ISO (boş sürücü de eklenir; çalışırken ISO takılabilsin) ---
  const isoFile = vm.iso ? `,file=${vm.iso}` : '';
  const cdBoot = hasIso && !vm.kernel ? `,bootindex=${bootIdx}` : '';
  if (arch === 'ppc') {
    a.push('-drive', `if=ide,index=2,media=cdrom,readonly=on${isoFile}`);
  } else if (arch === 'm68k') {
    a.push('-drive', `id=cd0,if=none,media=cdrom,readonly=on,format=raw${isoFile}`, '-device', 'scsi-cd,drive=cd0,scsi-id=3');
  } else if (!isX86(arch)) {
    ensureScsi();
    a.push('-drive', `id=cd0,if=none,media=cdrom,readonly=on${isoFile}`, '-device', `scsi-cd,drive=cd0${cdBoot}`);
  } else if (q35 || (vm.disks || []).some((d) => d.bus === 'sata')) {
    ensureAhci();
    a.push('-drive', `id=cd0,if=none,media=cdrom,readonly=on${isoFile}`, '-device', `ide-cd,drive=cd0,bus=${sataBus()}${cdBoot}`);
  } else {
    a.push('-drive', `id=cd0,if=ide,index=2,media=cdrom,readonly=on${isoFile}`);
  }
  if (vm.floppy) a.push('-drive', `if=floppy,index=0,format=raw,file=${vm.floppy}`);
  if (isX86(arch) && vm.firmware !== 'uefi') {
    const order = (vm.floppy && vm.bootFloppy ? 'a' : '') + (hasIso ? 'dc' : 'cd');
    const splash = ctx.splash && !(vm.display && vm.display.splash === false) ? `,splash=${ctx.splash},splash-time=2500` : ''; // Q180: RetroVM açılış logosu
    a.push('-boot', `order=${order},menu=on${splash}`);
  } else if (arch === 'ppc') {
    a.push('-boot', hasIso ? 'd' : 'c');
  }

  // --- Doğrudan çekirdek / kendi OS ---
  if (vm.kernel) {
    a.push('-kernel', vm.kernel);
    if (vm.initrd) a.push('-initrd', vm.initrd);
    if (vm.append) a.push('-append', vm.append);
  }

  // --- Ağ ---
  const net = vm.net || { mode: 'nat', model: 'e1000' };
  if (net.mode === 'none') a.push('-nic', 'none');
  else {
    let model = NIC_DEVICES[net.model] || net.model || 'e1000';
    if (machine === 'isapc' && model !== 'ne2k_isa') model = 'ne2k_isa';
    if (arch === 'm68k') { /* q800 dahili sonic NIC kullanır */ }
    if (net.mode === 'bridge') {
      a.push('-netdev', `tap,id=n0,ifname=${net.tap || 'RetroVM-TAP'}${ctx.platform === 'win32' ? '' : ',script=no,downscript=no'}`);
      if (ctx.platform === 'win32') notes.push('Köprü modu için TAP-Windows bağdaştırıcısı gerekir.');
    } else if (net.mode === 'internal') {
      // Aynı ağ adı → aynı çok noktaya yayın grubu (ana makine dışına çıkmaz)
      const name = String(net.internal || 'retrovm');
      let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      a.push('-netdev', `socket,id=n0,mcast=230.0.${(h >> 8) & 255}.${(h & 255) || 1}:${20000 + (h % 20000)},localaddr=127.0.0.1`);
    } else {
      const fwd = (net.forwards || [])
        .filter((f) => f.host && f.guest)
        .map((f) => `,hostfwd=${f.proto || 'tcp'}:127.0.0.1:${f.host}-:${f.guest}`).join('');
      // Paylaşılan klasörler: misafirdeki http://10.0.2.100/ → RetroVM'in bu VM'e ait WebDAV sunucusu
      const dav = ctx.davPort ? `,guestfwd=tcp:10.0.2.100:80-tcp:127.0.0.1:${ctx.davPort}` : '';
      a.push('-netdev', `user,id=n0${fwd}${dav}`);
    }
    if (arch === 'm68k') a.push('-nic', 'user,model=dp83932');
    else a.push('-device', `${model},netdev=n0`);
    // Q175: yavaş ağ benzetimi — paketler aralıklarla bırakılır (gecikme ekler)
    const DELAY = { isdn: 40000, modem: 150000, uydu: 600000 };
    if (arch !== 'm68k' && DELAY[net.slow]) a.push('-object', `filter-buffer,id=yavas0,netdev=n0,queue=all,interval=${DELAY[net.slow]}`);
  }

  // --- USB + giriş aygıtları ---
  const wantsUsb = pci && arch !== 'ppc' && !(vm.os === 'dos' || machine === 'isapc');
  if (wantsUsb) {
    a.push('-device', 'qemu-xhci,id=xhci');
    a.push('-device', 'usb-tablet,bus=xhci.0');
    if (!isX86(arch) || vm.macos) a.push('-device', 'usb-kbd,bus=xhci.0');
    (vm.usb && vm.usb.devices || []).forEach((u) => a.push('-device', `usb-host,bus=xhci.0,vendorid=0x${u.vendorId},productid=0x${u.productId}`));
  } else if (arch === 'ppc') {
    a.push('-device', 'usb-kbd', '-device', 'usb-mouse');
  }

  // --- Ortak pano + sürükle-bırak (QEMU vdagent) ---
  if (pci && MODERN_OS.includes(vm.os) && (!vm.sharing || vm.sharing.clipboard !== false) && !vm.macos) {
    a.push('-chardev', 'qemu-vdagent,id=vdagent,name=vdagent,clipboard=on');
    a.push('-device', 'virtio-serial-pci', '-device', 'virtserialport,chardev=vdagent,name=com.redhat.spice.0');
  }
  // Paylaşılan klasörler tüm platformlarda RetroVM'in WebDAV sunucusundan sunulur (yukarıdaki guestfwd).
  if ((vm.sharing && vm.sharing.folders || []).length && !ctx.davPort) notes.push('Paylaşılan klasörler yalnızca NAT ağ modunda kullanılabilir.');

  // --- TPM (Windows 11) ---
  if (vm.tpm) {
    if (ctx.tpmSocket) a.push('-chardev', `socket,id=chrtpm,path=${ctx.tpmSocket}`, '-tpmdev', 'emulator,id=tpm0,chardev=chrtpm', '-device', 'tpm-tis,tpmdev=tpm0');
    else notes.push('swtpm bulunamadı: TPM olmadan başlatılıyor. Windows 11 kurulumunda RetroVM TPM denetimini atlama yöntemini önerir.');
  }

  // --- macOS ---
  if (vm.macos) {
    if (vm.macos.osk) a.push('-device', `isa-applesmc,osk=${vm.macos.osk}`);
    else notes.push('macOS için SMC anahtarı (OSK) girilmedi; Ayarlar → Sistem → macOS bölümünden ekleyin.');
    a.push('-smbios', 'type=2');
    if (!vm.macos.opencore) notes.push('macOS için OpenCore önyükleyici imajı seçilmedi.');
    notes.push('Apple lisansı macOS sanal makinelerine yalnızca Apple donanımında izin verir.');
  }

  // --- Saat ---
  // Q157: otomatik (Windows/DOS yerel saat, diğerleri UTC), elle yerel/UTC ya da sabit başlangıç tarihi
  const clock = vm.clock || 'auto';
  const local = clock === 'local' || (clock === 'auto' && ['windows', 'dos'].includes(vm.os));
  if (vm.clockDate && /^\d{4}-\d{2}-\d{2}$/.test(vm.clockDate)) a.push('-rtc', `base=${vm.clockDate}T${/^\d{2}:\d{2}$/.test(vm.clockTime || '') ? vm.clockTime : '09:00'}:00,clock=vm`);
  else if (local) a.push('-rtc', 'base=localtime');

  // --- Kontrol kanalları ---
  a.push('-qmp', `tcp:127.0.0.1:${ctx.ports.qmp},server=on,wait=off`);
  if (ctx.ports.ctl) a.push('-qmp', `tcp:127.0.0.1:${ctx.ports.ctl},server=on,wait=off`); // komut satırı / diğer pencereler için kontrol kanalı
  if (vm.serial && ctx.ports.serial) a.push('-serial', `tcp:127.0.0.1:${ctx.ports.serial},server=on,wait=off`);
  if (vm.gdb && ctx.ports.gdb) { a.push('-gdb', `tcp:127.0.0.1:${ctx.ports.gdb}`); if (vm.gdbWait) a.push('-S'); }
  if (ctx.loadState) a.push('-loadvm', ctx.loadState);

  // --- Uzman: ek argümanlar ---
  if (vm.extraArgs) a.push(...splitArgs(vm.extraArgs));

  return { bin, args: a, notes };
}

/** Kullanıcıya gösterilecek tek satırlık komut (Gelişmiş sekmesi) */
function toShellString(cmd) {
  const q = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `"${String(s).replace(/(["\\$`])/g, '\\$1')}"`);
  return [cmd.bin, ...cmd.args].map(q).join(' ');
}

module.exports = { buildQemuCommand, toShellString, splitArgs, formatFor, DISK_FORMATS };
