// Çeviri ana listesi: kaynak koddan çıkarılan + arayüzde toplanan Türkçe metinler → tools/i18n/kaynak.txt
// Her satır bir kaynak metin (\n kaçışlı). Dil dosyaları aynı sırada satır satır çevrilir (tools/i18n/<dil>.txt),
// tools/build-i18n.js ikisini birleştirip renderer/i18n/<dil>.json üretir.
'use strict';
const fs = require('fs');
const path = require('path');

const stat = require('./strings-static.json');
const run = fs.existsSync(path.join(__dirname, 'strings-runtime.json')) ? require('./strings-runtime.json') : [];
const DEMO_NAMES = ['Alpine Linux', 'Windows 11', 'Gizli Kasa', 'Win10 Oyun', 'Ubuntu Sunucu', 'macOS Sonoma', 'Mac OS 9.2', 'FreeDOS', 'Windows 98 SE', 'Oyun', 'İş', 'Alpine'];
const KEEP_AS_IS = new Set(['Platinum', 'RetroVM', 'by KAE Labs', 'NAT', 'BIOS', 'UEFI', 'Secure Boot', 'TPM 2.0', 'CRT', 'HD', 'CD', 'NET', 'USB', 'RAM', 'CPU', 'ISO', 'ISO:', 'GB', 'VM', 'OS', 'WIN', 'LNX', 'MAC', 'DOS', 'BSD',
  'IDE', 'SATA', 'NVMe', 'SCSI', 'VirtIO', 'QXL', 'VDI', 'VHD', 'VHDX', 'VMDK', 'qcow2', 'Linux', 'Windows', 'macOS', 'Pentium', 'Del', 'Alt+F4', 'Alt+Tab', 'Print Screen', 'Ctrl+Esc', 'Ctrl+Alt+Del', 'Ctrl+Alt+Backspace',
  'ARM Cortex-A72', 'AMD PCnet', 'NE2000 PCI', 'Realtek 8139', 'Intel HD Audio', 'Intel 82574 (e1000e)', 'Intel PRO/1000 (e1000)', 'VMware SVGA', 'VMware vmxnet3', "AC'97", 'Sound Blaster 16 + AdLib', 'Mac99 (PowerPC)', 'Quadra 800 (68k)',
  'Q35 (modern)', 'UEFI + Secure Boot + TPM 2.0', 'OVA (VirtualBox / VMware)', 'Fedora Workstation', 'FreeBSD', 'FreeDOS 1.3', 'Tiny Core Linux', 'Ubuntu 24.04 LTS', 'Windows 10', 'Windows 7', 'Windows XP', 'Windows 98', 'Amber fosfor', 'Amber Fosfor Teması',
  'kvm', 'initrd:', 'Macintosh ROM', 'Intel Penryn (macOS)', 'virt (ARM/RISC-V)', 'ramfb (ARM)', 'OpenBIOS (PowerPC)', '\\\\10.0.2.100\\DavWWWRoot', 'dav://10.0.2.100/', 'Mantıksal ağlar', 'NAT ağı', 'Sanal donanım', 'Disk Image', 'arayüz', 'Disk {a}']);
const DROP = [
  /^[\/~]|^[A-Z]:\\/, /^\d/, /^Ctrl\+/, /^\[data-/, /^\d+px /, /npm run/, /^Geliştirme sürümünde/, /1980'lerin/, /^Eklentiler menüsüne tüm sanal makineleri/, /^Bellek: \d/, /^İşlemci: %\d/, /^Disk [\d.]+ [KM]B/,
  /^Takılı: [^{]/, /^Hızlandırma: Yok/, /^Şu anki durum: Yok/, /^Ana makine: linux/, /^Ana makinede \d/, /—\s*(RetroVM|Ayarlar|Anlık Görüntüler)$/, /\[(Çalışıyor|Kapalı)\] — RetroVM$/, / Bilgileri$/, /^“(?!\{)/, /, (Kapalı|Çalışıyor|Kaydedildi|Duraklatıldı)$/,
  / · x86_64$/, /\(x86_64\)$/, /başlatılıyor…$/, /^Örnek:$/, /^disk0/, /^\{[a-z]\}$/, /^Debian \(güncel\)$/, /^Kopyası$/, /^Ubuntu · \d/, /^Windows 10 · 6 GB/, /^Windows 11, macOS/, /^npm /, /Zamanlama RetroVM açıkken çalışır\. Tercihler'den “Oturum açılınca RetroVM'i başlat”ı açabilirsiniz\.(\{c\}| Şifreli)/,
  /^0 eklenti/, /^\{d\} — RetroVM \(by KAE Labs\)/, /^yükleniyor…$/, /qemu-system-\{a\}\{b\}/,
];
// Düzeltme öncesi taramadan kalan parçalar, komut adları ve yinelenen kalıplar
const STALE = new Set(['; kurulum Z: sürücüsünü otomatik bağlar ve panoyu açar. Sürükle-bırak ile gönderilen dosyalar “Gelen Dosyalar” paylaşımına düşer.',
  '(Linux) adresindedir. En kolayı: VM penceresinde CD/ISO →', '(Windows) veya', 'Misafirde paylaşımlar', 'Linux’ta kullanıcıyı', 'grubuna ekleyin:', 'Fare yakalandı · bırakmak için', 'Araç ·', 'Tema ·', '· Kurulu',
  'İş (0)', 'İş (1)', 'Oyun (0)', 'Oyun (2)', 'İş / Mavi', '{e} çekirdek', '{h} çekirdek', '{k} çekirdek', 'Ana makine: {b} · {c} çekirdek · {d}', 'Hızlandırma: {e} · TPM: {f}', '● {a} kaydı {b}:{c}',
  'Disk dönüştürülemedi:', 'Klonlama başarısız:', 'Dönüştürme başarısız:', 'UEFI değişkenleri hazırlanamadı:', 'Disk oluşturulamadı:', 'başlat', 'oluştur', 'sürüm', 'yardım', 'dışa-aktar', 'içe-aktar', '[seçenekler]', 'Sürüm 0.2',
  'pause', 'power', 'scale', 'Bu mimari için QEMU bulunamadı: qemu-system-{a}{b}', 'Geliştirme sürümünde: npm run cli -- liste\nKurulu sürümde: {a}', '{d} — RetroVM (by KAE Labs) ile dışa aktarıldı',
  '(Yalnızca qcow2 disklerle kullanılabilir.)', 'Başlat menüsünde “Windows özelliklerini aç veya kapat” yazın, bu kutuyu işaretleyin ve bilgisayarı yeniden başlatın.']);
const EXTRA = [ // dinamik metin kalıpları ve elle eklenenler
  'Fare yakalandı · bırakmak için Sağ Ctrl', 'Sürüm {a}', '{a} çekirdek', '(Yalnızca qcow2 disklerle kullanılabilir.)',
  'AD', 'SİSTEM', 'DURUM', 'BELLEK', 'Kimlik', 'evet', 'Hata:', 'Kullanım:', 'Örnek:', 'komut satırı', 'Ürün yazılımı',
  '{a}, Kapalı', '{a}, Çalışıyor', '{a}, Kaydedildi', '{a}, Duraklatıldı', '{a} [{b}] — RetroVM', '{a} — RetroVM', '{a} Bilgileri', '{a} başlatılıyor…', '{a} eklenti · GitHub “retrovm-eklenti”',
  '{a} GB yeni {b}', '{a} · {b} CPU · {c} · {d}', '{a} · {b} · {c} CPU · {d} disk', 'Bellek: {a} MB / {b} MB', 'İşlemci: %{a}', 'Disk {a}', '⚠︎ {a}', 'Yok (TCG)', 'Takılı: {a}', '{a} ({b})',
  'Ana makine: {a} · {b} çekirdek · {c}', 'Ana makinede {a} bellek ve {b} çekirdek var. Önerilen değerler seçili.', 'Hızlandırma: {a} · TPM: {b}', 'var', 'yok', 'Şu anki durum: {a}', '{a} GB kullanılabilir · Hızlandırma: {b}',
  'Çalışan sanal makinelerle birlikte {a} bellek gerekecek; bu bilgisayarda {b} var. Bilgisayar yavaşlayabilir.', '{a} indiriliyor…', '%{a} · {b} / {c} MB', 'Video', 'GIF', '● {a} kaydı {b}', 'Kurulu',
  '✓ Windows 11 için Secure Boot ve TPM 2.0 otomatik açılır.', '✓ Windows 11 için Secure Boot ve TPM 2.0 otomatik açılır (bu bilgisayarda swtpm yok, TPM atlanacak).', 'Şifreli makineler parola gerektirdiği için zamanlanmış olarak başlatılamaz.',
  'Bu mimari için QEMU bulunamadı: {a}', 'Disk dönüştürülemedi: {a}', 'Disk oluşturulamadı: {a}', 'Klonlama başarısız: {a}', 'Dönüştürme başarısız: {a}', 'UEFI değişkenleri hazırlanamadı: {a}', 'Durum kaydedilemedi: {a}', '{a} Kopyası',
  'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz', 'Kapat (sinyal)', 'Durumu kaydet', 'Fişi çek', 'Başlat', 'Otomatik (sistem dili)', 'Gelen Dosyalar',
];

const tidy = (s) => s.replace(/\s+$/, '').replace(/^\s+/, '');
// Koddaki t('…') çağrılarının ilk bağımsız değişkenleri her zaman listeye girer
const tcalls = [];
for (const f of ['renderer/app.js', 'renderer/vm.js', 'renderer/ui.js', 'renderer/plugins-ui.js', 'renderer/help.js', 'cli/retrovm.js']) {
  const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  for (const m of src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) tcalls.push(m[1].replace(/\\'/g, "'"));
}
const all = new Set();
for (const s of [...stat, ...run, ...EXTRA, ...tcalls]) {
  const x = tidy(s);
  if (!x || KEEP_AS_IS.has(x) || DEMO_NAMES.includes(x) || STALE.has(x)) continue;
  if (!/\{[a-z]\}/.test(x) && DROP.some((re) => re.test(x))) continue; // kalıplar korunur
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(x.replace(/\{[a-z]\}/g, ''))) continue;
  all.add(x);
}
// Kısmi şablon parçalarını at (kaynakta {..} olan bir kalıp ile çakışan çalışma örnekleri zaten DROP ile atıldı)
const list = [...all].sort((a, b) => a.localeCompare(b, 'tr'));
fs.mkdirSync(path.join(__dirname, 'i18n'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'i18n', 'kaynak.txt'), list.map((s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n')).join('\n') + '\n');
console.log('Ana liste:', list.length, 'metin');
