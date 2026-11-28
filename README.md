# RetroVM

**QEMU tabanlı, retro (Platinum) görünümlü sanal makine yöneticisi** — *by KAE Labs*

![RetroVM tanıtımı](screens/tanitim.gif)

RetroVM, VirtualBox benzeri bir sanal makine yöneticisidir. Arka planda gerçek emülasyon için [QEMU](https://www.qemu.org/)
kullanır; arayüzü ise 90'ların sonundaki klasik masaüstlerinden esinlenmiş, piksel yazı tipli bir tasarımdır.
Arayüz 10 dilde kullanılabilir ve Windows'un diline göre otomatik açılır.

## Özellikler

- **Masaüstü simgeli yönetici:** VM'ler masaüstünde simge olarak durur; klasörler ve renk etiketleriyle düzenlenir.
  Çalışan VM'lerin simgesinde ekranın **canlı küçük resmi** görünür.
- **Adım adım sihirbaz:** Ad ve sistem → bellek ve işlemci → disk → kurulum medyası → özet.
  Seçilen sisteme göre akıllı varsayılanlar (Windows 11 için TPM 2.0 + Secure Boot otomatik).
- **Ücretsiz OS indirme:** Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core ve FreeDOS'un en güncel sürümü
  resmî sunuculardan bulunup indirilir.
- **Çok mimari:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4), 68k Macintosh (kendi ROM'unuzla).
- **Retro donanım:** Sound Blaster 16 + AdLib, Cirrus Logic VGA, disket sürücü, Pentium / 486 işlemci.
- **Kendi işletim sisteminiz için:** doğrudan çekirdek önyükleme, ham önyükleme imajı, seri konsol, GDB sunucusu.
- **VM penceresi:** Mac tarzı başlık çubuğu, açılış animasyonu, ölçekleme (sığdır / 1x / 2x / otomatik), CRT efekti,
  tam ekran, Ctrl+Alt+Del, ISO değiştirme, USB aktarma.
- **Kapatırken 3 seçenek:** durumu kaydet / kapatma sinyali gönder / fişi çek.
- **Anlık görüntüler** (ağaç görünümü), klonlama, VDI / VMDK / VHD / VHDX / IMG disklerini doğrudan kullanma.
- **Paylaşım:** paylaşılan klasörler (misafirde `\\10.0.2.100\DavWWWRoot`), sürükle-bırak ile dosya gönderme, ortak pano.
- **Misafir Eklentileri ISO'su:** VirtIO ve SPICE sürücüleri + Windows/Linux kurulum betikleri.
- **Gelişmiş sekmesi:** oluşturulan QEMU komutunu görün, kendi QEMU argümanlarınızı ekleyin.
- **Taşınabilirlik:** `.retrovm` paketi (çift tıklayınca açılır) ve **OVA** (VirtualBox / VMware) içe/dışa aktarma.
- **VirtualBox'tan geçiş:** bilgisayardaki VirtualBox VM'leri otomatik bulunur; RAM, CPU, UEFI, diskler, ISO ve
  port yönlendirmeleriyle tek tıkla aktarılır (diskler kopyalanmaz).
- **Güvenli çıkış:** VM'ler çalışırken çıkarsanız durumları kaydedilir / düzgünce kapatılır (siz seçersiniz).
- **Otomatik güncelleme:** GitHub Releases üzerinden (kurulumlu sürüm).
- **Performans:** VM penceresinde CPU / RAM / disk göstergeleri (disk ışığı gerçek etkinlikle yanar) ve tüm VM'ler için
  canlı grafikli **Etkinlik Monitörü** (Ctrl+M).
- **Temalar:** Platinum, Karanlık Platinum, Yeşil fosfor, Yüksek kontrast + özelleştirilebilir vurgu rengi; ilk açılışta seçilir.
- **10 dil:** Türkçe, English, Deutsch, Français, Español, Português (Brasil), Italiano, Nederlands, Azərbaycanca, العربية
  (Arapçada tam ayna düzen). Kurulum programı, komut satırı ve misafir eklentileri de çevrilidir. Başka diller eklentiyle eklenebilir.
  Listedeki İbranice seçeneği bir dil değil, bir duruştur: **Free Palestine** 🇵🇸
- **Eklentiler ve mağaza:** temalar, OS profilleri, dil paketleri, araçlar ve arayüz düzeltmeleri; GitHub'daki
  `retrovm-eklenti` konulu depolardan otomatik listelenir. Kod çalıştıran eklentiler korumalı alanda, izinle çalışır.
- **Erişilebilirlik:** klavyeyle tam kullanım (F10 menü), ekran okuyucu etiketleri, yazı boyutu, balon ipuçları.
- **Kayıt:** VM ekranından tek tıkla ekran görüntüsü (PNG), video (WebM) ve GIF; Resimler/Videolar\RetroVM klasörüne.
- **Zamanlama:** “hafta içi 09:00 başlat, 18:00 kapat” gibi kurallar; RetroVM açılınca otomatik başlatma.
- **Disk şifreleme:** qcow2 + LUKS; parola başlatırken sorulur, diske veya komut satırına yazılmaz.
- **Komut satırı:** `retrovm liste`, `retrovm baslat "Windows 11"`, `retrovm kapat … --bekle`, `retrovm kaydet …`,
  `retrovm olustur …`, `retrovm disa-aktar …` — arayüzde açık makineler de komut satırından kontrol edilebilir.

## Ekran görüntüleri

| | |
|---|---|
| ![İlk açılış: tema seçimi](screens/45-ilk-acilis-tema.png) | ![Masaüstü](screens/05-canli-simge.png) |
| ![VM penceresi](screens/04-vm-alpine.png) | ![Kapatma seçenekleri](screens/08-kapat-diyalog.png) |
| ![Ücretsiz OS indirme](screens/10a-os-katalog.png) | ![Etkinlik Monitörü](screens/20-etkinlik-monitoru.png) |
| ![Ayarlar](screens/06-ayarlar-sistem.png) | ![Zamanlama](screens/29-zamanlama.png) |
| ![Eklenti Mağazası](screens/33-magaza.png) | ![Şifreli disk](screens/27-sifreli-parola.png) |
| ![Karanlık tema](screens/21-tema-karanlik.png) | ![Yeşil fosfor](screens/22-tema-fosfor.png) |
| ![Arapça, ayna düzen](screens/43-dil-ar.png) | ![Free Palestine](screens/41-ibranice-free-palestine.png) |

## İndirme

Windows için hazır paketler [Releases](https://github.com/KAEGameLab/kae-retrovm/releases) sayfasında:

- `RetroVM-Kurulum-<sürüm>.exe` — kurulum sihirbazı (masaüstü kısayolu, otomatik güncelleme)
- `RetroVM-Tasinabilir-<sürüm>.exe` — kurulumsuz, USB bellekten de çalışır

İki paket de QEMU'yu içinde getirir; ek bir şey kurmanız gerekmez.

### Yeni sürüm yayınlama

`package.json` içindeki sürümü artırıp etiket gönderin; GitHub Actions Windows paketlerini derleyip Releases'a koyar:

```bash
npm version patch
```

```bash
git push --follow-tags
```

## Geliştirme

Gereksinimler: Node.js 20+, sistemde QEMU (geliştirme için; dağıtım paketine QEMU gömülür).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Misafir Eklentileri ISO'sunu oluşturmak için (Linux, `xorriso` gerekir):

```bash
./tools/build-guest-iso.sh
```

### Klasör yapısı

| Yol | İçerik |
|---|---|
| `main.js`, `preload.js` | Electron ana süreç ve güvenli köprü |
| `src/qemu-args.js` | VM yapılandırmasından QEMU komut satırı (birim testli) |
| `src/qemu-runner.js` | QEMU süreçleri, QMP kontrolü, kayıtlı durum, anlık görüntü |
| `src/profiles.js` | İşletim sistemi profilleri ve varsayılanlar |
| `src/vm-store.js` | VM'lerin `Belgeler\RetroVM` altında saklanması |
| `src/webdav.js` | Paylaşılan klasörler için WebDAV sunucusu |
| `src/downloads.js` | Ücretsiz OS kataloğu ve indirici |
| `src/portability.js` | VirtualBox'tan aktarma, `.retrovm` ve OVA |
| `src/updater.js` | GitHub Releases üzerinden otomatik güncelleme |
| `tools/` | Simge üretimi, Eklentiler ISO'su, Windows için QEMU indirme |
| `.github/workflows/release.yml` | Windows kurulum + taşınabilir sürüm derlemesi |
| `renderer/` | Arayüz (Platinum tema, masaüstü, sihirbaz, VM penceresi) |
| `guest-additions/` | Misafir Eklentileri betikleri |

## Notlar

- **Donanım hızlandırma:** Windows'ta “Windows Hiper Yönetici Platformu” (WHPX) açık olmalıdır; kapalıysa RetroVM
  nasıl açılacağını gösterir. Linux'ta KVM, macOS'ta Hypervisor.framework kullanılır.
- **macOS misafirleri:** OpenCore önyükleyici ve SMC anahtarı kullanıcı tarafından sağlanır.
  Apple lisansı macOS sanal makinelerine yalnızca Apple donanımında izin verir.
- **68k Macintosh:** Quadra 800 ROM dosyası kullanıcı tarafından sağlanır.

## Lisans

GPL-2.0 — ayrıntılar için [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) ve Pixelify Sans (OFL-1.1) kendi lisanslarıyla dağıtılır.
