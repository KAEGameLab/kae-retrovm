// Taşınabilirlik: VirtualBox'tan içe aktarma, .retrovm paketleri ve OVA (VirtualBox/VMware uyumlu) içe/dışa aktarma.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { run } = require('./host');
const { formatFor } = require('./qemu-args');
const { PROFILES } = require('./profiles');

// ---------------------------------------------------------------------------
// Basit XML yardımcıları (VirtualBox / OVF dosyaları düzenli yapıdadır; tam bir XML ayrıştırıcıya gerek yok)
// ---------------------------------------------------------------------------
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')]));
const firstTag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(\\s[^>]*)?/?>`)); return m ? attrs(m[0]) : null; };
const allTags = (xml, name) => [...xml.matchAll(new RegExp(`<${name}(\\s[^>]*)?/?>`, 'g'))].map((m) => attrs(m[0]));
const xmlEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

// VirtualBox OSType → RetroVM profili
function profileForOsType(t = '') {
  const s = t.toLowerCase();
  const map = [
    [/windows11/, 'Windows 11'], [/windows10|windows2016|windows2019|windows2022/, 'Windows 10'], [/windows7|windows8|windows2008|windows2012|windowsvista/, 'Windows 7'],
    [/windowsxp|windows2003|windows2000/, 'Windows XP'], [/windows98|windows95|windowsme/, 'Windows 98'], [/windows31|dos/, 'MS-DOS 6.22'],
    [/ubuntu/, 'Ubuntu'], [/debian/, 'Debian'], [/fedora|redhat|oracle|centos|rocky/, 'Fedora'], [/archlinux/, 'Arch'],
    [/macos|macosx|darwin/, 'macOS 13 Ventura'], [/freebsd/, 'FreeBSD'], [/openbsd/, 'OpenBSD'], [/netbsd/, 'NetBSD'],
    [/linux|gentoo|mandriva|opensuse|suse|turbolinux|xandros|linux26/, 'Diğer Linux'],
  ];
  const hit = map.find(([re]) => re.test(s));
  return hit ? hit[1] : 'Diğer / Bilinmeyen';
}

// ---------------------------------------------------------------------------
// VirtualBox
// ---------------------------------------------------------------------------
function vboxRegistryCandidates() {
  const home = os.homedir();
  return [
    process.env.VBOX_USER_HOME && path.join(process.env.VBOX_USER_HOME, 'VirtualBox.xml'),
    path.join(home, '.VirtualBox', 'VirtualBox.xml'),
    path.join(home, '.config', 'VirtualBox', 'VirtualBox.xml'),
    path.join(home, 'Library', 'VirtualBox', 'VirtualBox.xml'),
  ].filter(Boolean);
}

/** Bilgisayardaki VirtualBox VM'lerini bul (.vbox yolları) */
function findVBoxMachines(extraDirs = []) {
  const found = new Set();
  for (const reg of vboxRegistryCandidates()) {
    try {
      const xml = fs.readFileSync(reg, 'utf8');
      for (const e of allTags(xml, 'MachineEntry')) if (e.src) found.add(path.resolve(path.dirname(reg), e.src));
    } catch { /* kayıt dosyası yok */ }
  }
  for (const dir of [path.join(os.homedir(), 'VirtualBox VMs'), ...extraDirs]) {
    try {
      for (const sub of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        for (const f of fs.readdirSync(path.join(dir, sub.name))) if (f.endsWith('.vbox')) found.add(path.join(dir, sub.name, f));
      }
    } catch { /* klasör yok */ }
  }
  return [...found].filter((p) => fs.existsSync(p));
}

/** .vbox dosyasını RetroVM içe aktarma önerisine çevir */
function parseVBox(vboxPath) {
  const xml = fs.readFileSync(vboxPath, 'utf8');
  const dir = path.dirname(vboxPath);
  const machine = firstTag(xml, 'Machine') || {};
  const warnings = [];
  const mem = firstTag(xml, 'Memory');
  const cpu = firstTag(xml, 'CPU');
  const fw = firstTag(xml, 'Firmware');
  const audio = firstTag(xml, 'AudioAdapter');
  const gfx = firstTag(xml, 'Display') || firstTag(xml, 'Graphics') || {};

  // Medya kaydı: uuid → konum. İç içe (fark) diskler için üst disk zinciri de tutulur.
  const media = {};
  const hdBlock = (xml.match(/<HardDisks>([\s\S]*?)<\/HardDisks>/) || [])[1] || '';
  const stack = [];
  for (const m of hdBlock.matchAll(/<(\/?)HardDisk(\s[^>]*?)?(\/?)>/g)) {
    if (m[1]) { stack.pop(); continue; }
    const a = attrs(m[0]);
    media[a.uuid] = { location: path.resolve(dir, a.location || ''), format: (a.format || '').toLowerCase(), parent: stack[stack.length - 1] || null };
    if (!m[3]) stack.push(a.uuid);
  }
  for (const a of allTags((xml.match(/<DVDImages>([\s\S]*?)<\/DVDImages>/) || [])[1] || '', 'Image')) media[a.uuid] = { location: path.resolve(dir, a.location || ''), format: 'raw', parent: null };

  // Takılı aygıtlar
  const disks = []; let iso = '';
  for (const m of xml.matchAll(/<AttachedDevice([^>]*)>([\s\S]*?)<\/AttachedDevice>/g)) {
    const dev = attrs(m[1]); const img = firstTag(m[2], 'Image'); if (!img) continue;
    const med = media[img.uuid]; if (!med) continue;
    if (dev.type === 'HardDisk') {
      let base = med;
      if (med.parent) { warnings.push('Bu VM’de VirtualBox anlık görüntüleri var; ana disk kullanılacak (anlık görüntüler aktarılmaz).'); while (base.parent && media[base.parent]) base = media[base.parent]; }
      disks.push({ path: base.location, format: formatFor(base.location, base.format === 'vhd' ? 'vpc' : base.format || undefined), exists: fs.existsSync(base.location) });
    } else if (dev.type === 'DVD') iso = med.location;
  }
  disks.filter((d) => !d.exists).forEach((d) => warnings.push(`Disk bulunamadı: ${d.path}`));

  const forwards = allTags(xml, 'Forwarding').map((f) => ({ proto: f.proto === '0' ? 'udp' : 'tcp', host: f.hostport, guest: f.guestport })).filter((f) => f.host && f.guest);
  const profile = profileForOsType(machine.OSType);
  if (/macos/i.test(machine.OSType || '')) warnings.push('macOS misafiri için OpenCore ve SMC anahtarı ayarlanmalıdır.');
  return {
    source: vboxPath, name: machine.name || path.basename(vboxPath, '.vbox'), osType: machine.OSType || '', profile,
    ram: mem && +mem.RAMSize ? +mem.RAMSize : null, cpus: cpu && +cpu.count ? +cpu.count : 1,
    firmware: fw && /efi/i.test(fw.type || '') ? 'uefi' : 'bios',
    audio: audio && audio.enabled !== 'false' ? ({ HDA: 'hda', AC97: 'ac97', SB16: 'sb16' }[audio.controller] || 'hda') : 'none',
    vram: +gfx.VRAMSize || null, disks: disks.map(({ exists, ...d }) => d), iso: iso && fs.existsSync(iso) ? iso : '', forwards, warnings: [...new Set(warnings)],
  };
}

// ---------------------------------------------------------------------------
// .retrovm paketleri (tar: vm.json + diskler + UEFI değişkenleri + son ekran)
// ---------------------------------------------------------------------------
async function exportRetroVM(store, id, outFile, onProgress) {
  const tar = require('tar');
  const vm = store.get(id); const dir = store.dirOf(id);
  if (vm.encrypted) throw new Error('Şifreli sanal makineler dışa aktarılamaz.');
  // Hazırlık klasörü VM klasörüyle aynı diskte: diskler kopyalanmaz, sabit bağlantı (hard link) yapılır
  const stage = fs.mkdtempSync(path.join(store.root, '.paket-'));
  try {
    const entries = [];
    const disks = vm.disks.map((d, i) => {
      const name = `disk${i}${path.extname(d.path) || '.img'}`;
      safeLinkOrCopy(d.path, path.join(stage, name));
      entries.push(name);
      return { ...d, path: name };
    });
    for (const extra of ['efivars.qcow2', 'son-ekran.png']) if (fs.existsSync(path.join(dir, extra))) { safeLinkOrCopy(path.join(dir, extra), path.join(stage, extra)); entries.push(extra); }
    const { state, thumb, ...clean } = vm;
    fs.writeFileSync(path.join(stage, 'vm.json'), JSON.stringify({ ...clean, disks, iso: '', savedState: null, retrovmPackage: 1 }, null, 2));
    onProgress && onProgress({ step: 'paketleniyor' });
    await tar.c({ file: outFile, cwd: stage, portable: true }, ['vm.json', ...entries]);
    return outFile;
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}
function safeLinkOrCopy(src, dst) { try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); } }

async function importRetroVM(store, file) {
  const tar = require('tar');
  const id = crypto.randomBytes(4).toString('hex');
  const dir = store.dirOf(id); fs.mkdirSync(dir, { recursive: true });
  try {
    await tar.x({ file, cwd: dir, strict: true, filter: (p) => !p.includes('..') && !path.isAbsolute(p) });
    const vm = JSON.parse(fs.readFileSync(path.join(dir, 'vm.json'), 'utf8'));
    if (!vm.retrovmPackage) throw new Error('Bu dosya bir RetroVM paketi değil.');
    delete vm.retrovmPackage;
    const imported = { ...vm, id, disks: vm.disks.map((d) => ({ ...d, path: path.join(dir, path.basename(d.path)) })), snapshots: [], currentSnapshot: null, order: Date.now(), created: new Date().toISOString() };
    store.save(imported);
    return imported;
  } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; }
}

// ---------------------------------------------------------------------------
// OVA (OVF 1.0 + streamOptimized VMDK) — VirtualBox ve VMware ile açılabilir
// ---------------------------------------------------------------------------
const OVF_OS = { windows: [107, 'Windows10_64'], linux: [101, 'Linux_64'], macos: [84, 'MacOS_64'], dos: [14, 'DOS'], bsd: [78, 'FreeBSD_64'], classicmac: [1, 'Other'], other: [1, 'Other'] };

function buildOvf(vm, disks) {
  const [osId, vboxType] = OVF_OS[vm.os] || OVF_OS.other;
  const file = (d, i) => `<File ovf:href="${xmlEsc(d.name)}" ovf:id="file${i + 1}"/>`;
  const disk = (d, i) => `<Disk ovf:capacity="${d.capacity}" ovf:diskId="vmdisk${i + 1}" ovf:fileRef="file${i + 1}" ovf:format="http://www.vmware.com/interfaces/specifications/vmdk.html#streamOptimized"/>`;
  let inst = 10;
  const items = [
    `<Item><rasd:Caption>${vm.cpus} sanal işlemci</rasd:Caption><rasd:Description>Number of virtual CPUs</rasd:Description><rasd:ElementName>${vm.cpus} virtual CPU</rasd:ElementName><rasd:InstanceID>1</rasd:InstanceID><rasd:ResourceType>3</rasd:ResourceType><rasd:VirtualQuantity>${vm.cpus}</rasd:VirtualQuantity></Item>`,
    `<Item><rasd:AllocationUnits>MegaBytes</rasd:AllocationUnits><rasd:Caption>${vm.ram} MB bellek</rasd:Caption><rasd:Description>Memory Size</rasd:Description><rasd:ElementName>${vm.ram} MB of memory</rasd:ElementName><rasd:InstanceID>2</rasd:InstanceID><rasd:ResourceType>4</rasd:ResourceType><rasd:VirtualQuantity>${vm.ram}</rasd:VirtualQuantity></Item>`,
    `<Item><rasd:Address>0</rasd:Address><rasd:Caption>sataController0</rasd:Caption><rasd:Description>SATA Controller</rasd:Description><rasd:ElementName>sataController0</rasd:ElementName><rasd:InstanceID>3</rasd:InstanceID><rasd:ResourceSubType>AHCI</rasd:ResourceSubType><rasd:ResourceType>20</rasd:ResourceType></Item>`,
    `<Item><rasd:AutomaticAllocation>true</rasd:AutomaticAllocation><rasd:Caption>Ethernet adapter on 'NAT'</rasd:Caption><rasd:Connection>NAT</rasd:Connection><rasd:ElementName>Ethernet adapter on 'NAT'</rasd:ElementName><rasd:InstanceID>4</rasd:InstanceID><rasd:ResourceSubType>E1000</rasd:ResourceSubType><rasd:ResourceType>10</rasd:ResourceType></Item>`,
    ...disks.map((d, i) => `<Item><rasd:AddressOnParent>${i}</rasd:AddressOnParent><rasd:Caption>disk${i + 1}</rasd:Caption><rasd:Description>Disk Image</rasd:Description><rasd:ElementName>disk${i + 1}</rasd:ElementName><rasd:HostResource>/disk/vmdisk${i + 1}</rasd:HostResource><rasd:InstanceID>${inst++}</rasd:InstanceID><rasd:Parent>3</rasd:Parent><rasd:ResourceType>17</rasd:ResourceType></Item>`),
  ];
  return `<?xml version="1.0"?>
<Envelope ovf:version="1.0" xml:lang="tr-TR" xmlns="http://schemas.dmtf.org/ovf/envelope/1" xmlns:ovf="http://schemas.dmtf.org/ovf/envelope/1" xmlns:rasd="http://schemas.dmtf.org/wbem/wscim/1/cim-schema/2/CIM_ResourceAllocationSettingData" xmlns:vssd="http://schemas.dmtf.org/wbem/wscim/1/cim-schema/2/CIM_VirtualSystemSettingData" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:vbox="http://www.virtualbox.org/ovf/machine">
  <References>${disks.map(file).join('')}</References>
  <DiskSection><Info>Sanal diskler</Info>${disks.map(disk).join('')}</DiskSection>
  <NetworkSection><Info>Mantıksal ağlar</Info><Network ovf:name="NAT"><Description>NAT ağı</Description></Network></NetworkSection>
  <VirtualSystem ovf:id="${xmlEsc(vm.name)}">
    <Info>${xmlEsc(vm.name)} — RetroVM (by KAE Labs) ile dışa aktarıldı</Info>
    <ProductSection><Info>Meta veriler</Info><Product>${xmlEsc(vm.version || vm.name)}</Product><Vendor>RetroVM</Vendor></ProductSection>
    <OperatingSystemSection ovf:id="${osId}"><Info>İşletim sistemi</Info><Description>${xmlEsc(vm.version || '')}</Description><vbox:OSType ovf:required="false">${vboxType}</vbox:OSType></OperatingSystemSection>
    <VirtualHardwareSection><Info>Sanal donanım</Info>
      <System><vssd:ElementName>Virtual Hardware Family</vssd:ElementName><vssd:InstanceID>0</vssd:InstanceID><vssd:VirtualSystemIdentifier>${xmlEsc(vm.name)}</vssd:VirtualSystemIdentifier><vssd:VirtualSystemType>virtualbox-2.2</vssd:VirtualSystemType></System>
      ${items.join('\n      ')}
    </VirtualHardwareSection>
  </VirtualSystem>
</Envelope>
`;
}

const sha256 = (file) => new Promise((resolve, reject) => {
  const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
});

async function exportOVA(store, id, outFile, onProgress) {
  const tar = require('tar');
  const vm = store.get(id);
  if (vm.encrypted) throw new Error('Şifreli sanal makineler dışa aktarılamaz.');
  const stage = fs.mkdtempSync(path.join(store.root, '.ova-'));
  const base = vm.name.replace(/[^\w.-]+/g, '_') || 'vm';
  try {
    const disks = [];
    for (const [i, d] of vm.disks.entries()) {
      onProgress && onProgress({ step: `Disk ${i + 1}/${vm.disks.length} dönüştürülüyor` });
      const name = `${base}-disk${i + 1}.vmdk`;
      const r = await run(store.qemuImg(), ['convert', '-f', d.format, '-O', 'vmdk', '-o', 'subformat=streamOptimized', d.path, path.join(stage, name)], 6 * 3600000);
      if (r.err) throw new Error('Disk dönüştürülemedi: ' + r.out.trim());
      const info = await run(store.qemuImg(), ['info', '--output=json', '-f', d.format, d.path]);
      disks.push({ name, capacity: JSON.parse(info.out.slice(info.out.indexOf('{')))['virtual-size'] });
    }
    const ovfName = `${base}.ovf`;
    fs.writeFileSync(path.join(stage, ovfName), buildOvf(vm, disks));
    const mf = [];
    for (const f of [ovfName, ...disks.map((d) => d.name)]) mf.push(`SHA256(${f})= ${await sha256(path.join(stage, f))}`);
    fs.writeFileSync(path.join(stage, `${base}.mf`), mf.join('\n') + '\n');
    onProgress && onProgress({ step: 'OVA paketleniyor' });
    // OVF standardı: .ovf dosyası arşivde ilk sırada olmalı
    await tar.c({ file: outFile, cwd: stage, portable: true, format: 'ustar' }, [ovfName, `${base}.mf`, ...disks.map((d) => d.name)]);
    return outFile;
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}

/** OVA/OVF içe aktarma önerisi: diskler qcow2'ye dönüştürülür */
async function importOVA(store, file, onProgress) {
  const tar = require('tar');
  const stage = fs.mkdtempSync(path.join(store.root, '.ova-ice-'));
  try {
    let ovfPath = file;
    if (/\.ova$/i.test(file)) {
      await tar.x({ file, cwd: stage, strict: true, filter: (p) => !p.includes('..') && !path.isAbsolute(p) });
      const ovf = fs.readdirSync(stage).find((f) => f.toLowerCase().endsWith('.ovf'));
      if (!ovf) throw new Error('OVA içinde .ovf bulunamadı');
      ovfPath = path.join(stage, ovf);
    }
    const xml = fs.readFileSync(ovfPath, 'utf8'); const dir = path.dirname(ovfPath);
    const items = [...xml.matchAll(/<(?:ovf:)?Item>([\s\S]*?)<\/(?:ovf:)?Item>/g)].map((m) => m[1]);
    const val = (it, tag) => (it.match(new RegExp(`<rasd:${tag}>([^<]*)</rasd:${tag}>`)) || [])[1];
    const cpuItem = items.find((it) => val(it, 'ResourceType') === '3');
    const memItem = items.find((it) => val(it, 'ResourceType') === '4');
    let ram = memItem ? +val(memItem, 'VirtualQuantity') : 2048;
    const unit = memItem ? (val(memItem, 'AllocationUnits') || '') : '';
    if (/2\^30|giga/i.test(unit)) ram *= 1024; // GB → MB
    else if (/^\s*bytes?\s*$/i.test(unit)) ram = Math.round(ram / 1048576); // bayt → MB
    const osType = (xml.match(/<vbox:OSType[^>]*>([^<]+)</) || [])[1] || '';
    const name = (xml.match(/<(?:ovf:)?VirtualSystem\s[^>]*ovf:id="([^"]+)"/) || [])[1] || path.basename(file).replace(/\.[^.]+$/, '');
    const refs = allTags(xml, 'File').map((f) => f['ovf:href']).filter(Boolean);
    const product = (xml.match(/<(?:ovf:)?Product>([^<]+)</) || [])[1];
    const version = product && PROFILES[product] ? product : profileForOsType(osType); // RetroVM'den çıkan OVA'larda tam profil korunur
    const vm = await store.create({ name, version, ram, cpus: cpuItem ? +val(cpuItem, 'VirtualQuantity') : 1, disk: null });
    const disks = [];
    for (const [i, href] of refs.entries()) {
      const src = path.join(dir, path.basename(href));
      if (!fs.existsSync(src)) continue;
      onProgress && onProgress({ step: `Disk ${i + 1}/${refs.length} dönüştürülüyor` });
      const out = path.join(store.dirOf(vm.id), `disk${i}.qcow2`);
      const r = await run(store.qemuImg(), ['convert', '-O', 'qcow2', src, out], 6 * 3600000);
      if (r.err) throw new Error('Disk dönüştürülemedi: ' + r.out.trim());
      disks.push({ path: out, format: 'qcow2', bus: 'sata' });
    }
    return store.update(vm.id, { disks });
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}

module.exports = { findVBoxMachines, parseVBox, profileForOsType, exportRetroVM, importRetroVM, exportOVA, importOVA, buildOvf };
