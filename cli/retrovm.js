#!/usr/bin/env node
// RetroVM komut satırı aracı (by KAE Labs)
// Windows'ta kurulum klasöründeki retrovm.cmd ile çalışır (RetroVM.exe'yi Node kipinde başlatır).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const host = require('../src/host');
const { VmStore } = require('../src/vm-store');
const { QemuRunner } = require('../src/qemu-runner');
const { PROFILES } = require('../src/profiles');
const portability = require('../src/portability');

const VERSION = (() => { try { return require('../package.json').version; } catch { return '?'; } })();
const out = (s = '') => process.stdout.write(s + '\n');
const fail = (msg, code = 1) => { process.stderr.write(`Hata: ${msg}\n`); process.exit(code); };
const STATE_TR = { off: 'Kapalı', running: 'Çalışıyor', saved: 'Kaydedildi', paused: 'Duraklatıldı' };

function userDataDir() {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'RetroVM');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'RetroVM');
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'RetroVM');
}
function location() {
  if (process.env.RETROVM_DATA) return { vmRoot: process.env.RETROVM_DATA };
  try { return JSON.parse(fs.readFileSync(path.join(userDataDir(), 'konum.json'), 'utf8')); } catch { /* arayüz hiç açılmamış */ }
  const docs = process.platform === 'win32' ? path.join(process.env.USERPROFILE || os.homedir(), 'Documents') : path.join(os.homedir(), 'Documents');
  return { vmRoot: path.join(fs.existsSync(docs) ? docs : os.homedir(), 'RetroVM') };
}

async function setup() {
  const loc = location();
  const qemuDir = (loc.qemuDir && fs.existsSync(loc.qemuDir) && loc.qemuDir) || host.findQemuDir(path.join(__dirname, '..'), process.resourcesPath);
  const firmware = host.findFirmware(qemuDir);
  const store = new VmStore(loc.vmRoot, () => qemuDir, () => firmware);
  const lazyRunner = async () => {
    const accel = await host.detectAccel(qemuDir);
    return new QemuRunner({ qemuDir, firmware, accel: accel.accel, accelLabel: accel.label, platform: process.platform, hostArch: process.arch, swtpm: host.findSwtpm(qemuDir), store, audioBackend: process.env.RETROVM_AUDIO });
  };
  // Durum sorguları için hızlandırıcı tespitine gerek yok
  const quick = new QemuRunner({ qemuDir, firmware, platform: process.platform, hostArch: process.arch, store });
  return { store, quick, lazyRunner, qemuDir };
}

function findVM(store, key) {
  if (!key) fail('Sanal makine adı gerekli. Liste için: retrovm liste');
  const all = store.list();
  // Türkçe I/ı ve İ/i farkı yüzünden "CLI" ile "cli" eşleşsin diye normalleştir
  const norm = (s) => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFC');
  const k = norm(key);
  const hit = all.find((v) => v.id === key) || all.find((v) => norm(v.name) === k) || all.filter((v) => v.id.startsWith(key) || norm(v.name).startsWith(k));
  if (Array.isArray(hit)) {
    if (hit.length === 1) return hit[0];
    if (hit.length > 1) fail(`“${key}” birden fazla makineyle eşleşiyor: ${hit.map((v) => v.name).join(', ')}`);
    fail(`“${key}” adında sanal makine yok.`);
  }
  return hit;
}
const stateOf = (r, vm) => (r.isRunning(vm.id) ? 'running' : vm.savedState ? 'saved' : 'off');
/** Terminalde parolayı ekrana yazmadan sor */
function askHidden(question) {
  return new Promise((resolve) => {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (str) => { if (str.includes(question)) process.stdout.write(str); };
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}
const pad = (s, n) => { s = String(s); return s.length >= n ? s.slice(0, n - 1) + '…' : s + ' '.repeat(n - s.length); };
const parseFlags = (args) => {
  const flags = {}; const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) { const k = args[i].slice(2); const nxt = args[i + 1]; if (nxt !== undefined && !nxt.startsWith('--')) { flags[k] = nxt; i++; } else flags[k] = true; } else pos.push(args[i]);
  }
  return { flags, pos };
};

const HELP = `RetroVM ${VERSION} — komut satırı (by KAE Labs)

Kullanım: retrovm <komut> [seçenekler]

  liste                              Tüm sanal makineleri ve durumlarını gösterir
  bilgi <ad>                         Bir makinenin ayrıntıları
  baslat <ad> [--parola-dosyasi f]   Ekransız (görüntüsüz) başlatır; Ctrl+C kapatma sinyali gönderir
                                     (şifreli makinede parola sorulur ya da RETROVM_PAROLA kullanılır)
  kapat <ad> [--bekle]               Kapatma sinyali gönderir (işletim sistemi düzgün kapanır)
  durdur <ad>                        Fişi çeker (anında kapatır)
  kaydet <ad>                        Durumu kaydedip kapatır
  duraklat <ad> | devam <ad>         Duraklatır / devam ettirir
  olustur <ad> --sistem <profil> [--ram MB] [--cpu N] [--disk GB] [--iso dosya]
  disa-aktar <ad> <dosya> [--ova]    .retrovm paketi ya da OVA olarak dışa aktarır
  ice-aktar <dosya>                  .retrovm / .ova / .ovf içe aktarır
  profiller                          Kullanılabilir sistem profillerini listeler
  surum                              Sürümü gösterir

Örnek:  retrovm baslat "Windows 11"
Arayüzden açık bir makineyi kontrol etmek de mümkündür (kapat, kaydet, duraklat…).`;

async function main(argv) {
  const [cmd, ...rest] = argv;
  const { flags, pos } = parseFlags(rest);
  if (!cmd || ['yardim', 'yardım', 'help', '--help', '-h'].includes(cmd)) return out(HELP);
  if (['surum', 'sürüm', '--version', '-v'].includes(cmd)) return out(`RetroVM ${VERSION}`);
  if (cmd === 'profiller') { for (const [n, p] of Object.entries(PROFILES)) out(`${pad(n, 30)} ${p.arch}`); return; }

  const { store, quick, lazyRunner } = await setup();

  switch (cmd) {
    case 'liste': case 'ls': {
      const vms = store.list();
      if (!vms.length) return out('Henüz sanal makine yok. Oluşturmak için: retrovm olustur "Adı" --sistem Ubuntu');
      out(`${pad('AD', 26)}${pad('SİSTEM', 22)}${pad('DURUM', 14)}${pad('BELLEK', 10)}CPU`);
      for (const v of vms) out(`${pad(v.name, 26)}${pad(v.version || '', 22)}${pad(STATE_TR[stateOf(quick, v)], 14)}${pad(v.ram + ' MB', 10)}${v.cpus}`);
      return;
    }
    case 'bilgi': {
      const v = findVM(store, pos[0]);
      out(`Ad          : ${v.name}\nKimlik      : ${v.id}\nSistem      : ${v.version} (${v.arch})\nDurum       : ${STATE_TR[stateOf(quick, v)]}`);
      out(`Bellek      : ${v.ram} MB\nİşlemci     : ${v.cpus}\nÜrün yaz.   : ${v.firmware}${v.secureBoot ? ' + Secure Boot' : ''}${v.tpm ? ' + TPM' : ''}`);
      (v.disks || []).forEach((d, i) => out(`Disk ${i}      : ${d.path} (${d.format})`));
      out(`ISO         : ${v.iso || '—'}\nŞifreli     : ${v.encrypted ? 'evet' : 'hayır'}\nKlasör      : ${store.dirOf(v.id)}`);
      return;
    }
    case 'baslat': case 'başlat': {
      const v = findVM(store, pos[0]);
      const runner = await lazyRunner();
      let password;
      if (v.encrypted) {
        password = process.env.RETROVM_PAROLA || (flags['parola-dosyasi'] ? fs.readFileSync(flags['parola-dosyasi'], 'utf8').trim() : await askHidden(`“${v.name}” parolası: `));
      }
      const info = await runner.start(v, { password });
      out(`“${v.name}” çalışıyor (ekransız).`);
      (info.notes || []).forEach((n) => out(`  ⚠ ${n}`));
      out('Ekranı görmek için RetroVM arayüzünde simgesine çift tıklayın.');
      out('Ctrl+C: kapatma sinyali gönder · iki kez Ctrl+C: fişi çek');
      let presses = 0;
      process.on('SIGINT', async () => {
        presses++;
        if (presses === 1) { out('\nKapatma sinyali gönderildi, bekleniyor…'); try { await runner.acpiShutdown(v.id); } catch { /* yoksay */ } }
        else { out('Fiş çekiliyor…'); await runner.powerOff(v.id); }
      });
      await new Promise((resolve) => runner.on('state', (s) => { if (s.id === v.id && (s.state === 'off' || s.state === 'saved')) { if (s.error) process.stderr.write(s.error + '\n'); resolve(); } }));
      out(`“${v.name}” kapandı.`);
      return;
    }
    case 'kapat': {
      const v = findVM(store, pos[0]);
      if (!quick.isRunning(v.id)) fail(`“${v.name}” çalışmıyor.`);
      await quick.acpiShutdown(v.id);
      out(`“${v.name}” makinesine kapatma sinyali gönderildi.`);
      if (flags.bekle) {
        for (let i = 0; i < 240 && quick.isRunning(v.id); i++) await new Promise((r) => setTimeout(r, 500));
        out(quick.isRunning(v.id) ? 'Makine 2 dakikada kapanmadı.' : 'Kapandı.');
      }
      return;
    }
    case 'durdur': { const v = findVM(store, pos[0]); if (!quick.isRunning(v.id)) fail(`“${v.name}” çalışmıyor.`); await quick.powerOff(v.id); return out(`“${v.name}” kapatıldı.`); }
    case 'kaydet': { const v = findVM(store, pos[0]); if (!quick.isRunning(v.id)) fail(`“${v.name}” çalışmıyor.`); await quick.saveState(v.id); return out(`“${v.name}” durumu kaydedildi.`); }
    case 'duraklat': { const v = findVM(store, pos[0]); await quick.pause(v.id); return out(`“${v.name}” duraklatıldı.`); }
    case 'devam': { const v = findVM(store, pos[0]); await quick.resume(v.id); return out(`“${v.name}” devam ediyor.`); }
    case 'olustur': case 'oluştur': {
      const name = pos[0] || fail('Ad gerekli.');
      const n = (x) => String(x).toLocaleLowerCase('tr').replace(/ı/g, 'i');
      const version = flags.sistem && Object.keys(PROFILES).find((p) => n(p) === n(flags.sistem));
      if (!version) fail('Geçerli bir --sistem verin. Liste için: retrovm profiller');
      const vm = await store.create({ name, version, ram: flags.ram ? +flags.ram : undefined, cpus: flags.cpu ? +flags.cpu : undefined, iso: flags.iso ? path.resolve(flags.iso) : '', disk: { size: flags.disk ? +flags.disk : PROFILES[version].disk, format: 'qcow2' } });
      return out(`“${vm.name}” oluşturuldu (${vm.id}).`);
    }
    case 'disa-aktar': case 'dışa-aktar': {
      const v = findVM(store, pos[0]); const file = pos[1] || fail('Hedef dosya gerekli.');
      if (quick.isRunning(v.id)) fail('Önce makineyi kapatın.');
      const progress = (p) => out(`  ${p.step}…`);
      await (flags.ova ? portability.exportOVA(store, v.id, path.resolve(file), progress) : portability.exportRetroVM(store, v.id, path.resolve(file), progress));
      return out(`Dışa aktarıldı: ${path.resolve(file)}`);
    }
    case 'ice-aktar': case 'içe-aktar': {
      const file = path.resolve(pos[0] || fail('Dosya gerekli.'));
      const vm = /\.retrovm$/i.test(file) ? await portability.importRetroVM(store, file) : await portability.importOVA(store, file, (p) => out(`  ${p.step}…`));
      return out(`İçe aktarıldı: “${vm.name}” (${vm.id})`);
    }
    default: fail(`Bilinmeyen komut: ${cmd}\n\n${HELP}`);
  }
}

main(process.argv.slice(2)).then(() => process.exit(0)).catch((e) => fail(e.message));
