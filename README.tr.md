# RetroVM

[English](README.md) · **Türkçe** · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**QEMU tabanlı, retro (Platinum) görünümlü sanal makine yöneticisi** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM, Windows için VirtualBox benzeri bir sanal makine yöneticisidir. Gerçek emülasyon için [QEMU](https://www.qemu.org/) kullanır; arayüzü ise 90'ların sonundaki klasik masaüstlerinden esinlenmiş, piksel yazı tipli ve Mac tarzı pencerelidir. Windows, Linux, BSD, DOS, klasik Mac OS, macOS ve kendi işletim sistemlerinizi çalıştırır.

## Özellikler

- **Masaüstü tarzı yönetici:** VM'ler ekranın canlı küçük resmiyle simge olarak durur; klasörler ve renk etiketleriyle düzenlenir, aranır (Ctrl+F), küçük / orta / büyük simge seçilir, birden fazlası birlikte seçilir.
- **Adım adım sihirbaz:** her sistem için akıllı varsayılanlar (Windows 11 için TPM 2.0 + Secure Boot otomatik) ve renkli bölgeli bellek sürgüsü.
- **Ücretsiz OS indirme:** Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core ve FreeDOS'un en güncel sürümü resmî sunuculardan.
- **Çok mimari:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) ve 68k Macintosh (kendi ROM'unuzla); OpenCore ile macOS misafirleri.
- **Retro donanım:** Sound Blaster 16 + AdLib, Cirrus Logic VGA, disket sürücü, Pentium / 486 işlemci.
- **Kendi işletim sisteminiz için:** doğrudan çekirdek önyükleme, ham önyükleme imajı, seri konsol ve GDB sunucusu.
- **VM penceresi:** açılış animasyonu, ölçekleme (sığdır / 1x / 2x / otomatik), CRT efekti, tam ekran, her zaman üstte duran küçük pencere, tıklanabilir durum çubuğu ışıkları, başlıkta çalışma süresi ve Tuşlar menüsü (Ctrl+Alt+Del, Windows tuşu…).
- **Kapatırken 3 seçenek:** durumu kaydet, kapatma sinyali gönder veya fişi çek. QEMU çökerse klasik bir hata ekranı yeniden başlatmayı önerir.
- **Anlık görüntüler:** geri dönülebilen ve silinebilen anlık görüntü ağacı, zamanlanmış otomatik anlık görüntüler. Klonlama, disk büyütme ve VDI / VMDK / VHD / VHDX / IMG disklerini doğrudan kullanma.
- **Paylaşım:** paylaşılan klasörler, sürükle-bırakla dosya gönderme ve ortak pano; kurulum betikleri 10 dilde olan Misafir Eklentileri.
- **Taşınabilirlik:** `.retrovm` paketi (çift tıklayınca açılır), VirtualBox ve VMware için **OVA** içe/dışa aktarma, VirtualBox VM'lerinizin otomatik aktarımı.
- **Güvenlik:** başlatırken parola soran disk şifreleme (qcow2 + LUKS) ve isteğe bağlı uygulama kilidi.
- **Zamanlama:** makineleri belirli saatlerde başlat, kapat, kaydet veya anlık görüntü al; RetroVM oturum açılınca başlayabilir ve sistem tepsisinde çalışmaya devam eder.
- VM'i doğrudan açan **masaüstü kısayolları**.
- **Kayıt:** tek tıkla ekran görüntüsü (PNG), video (WebM) ve GIF.
- Tüm VM'ler için canlı işlemci, bellek ve disk grafikli **Etkinlik Monitörü**.
- **Temalar:** Platinum, Karanlık Platinum, Yeşil fosfor ve Yüksek kontrast + özel vurgu rengi; ilk açılışta seçilir.
- **10 dil**, Arapçada tam ayna düzen; kurulum programı, komut satırı ve Misafir Eklentileri de çevrilidir, başka diller eklentiyle gelebilir. Listedeki İbranice seçeneği bir dil değil, bir duruştur: **Free Palestine** 🇵🇸
- **Eklentiler ve mağaza:** temalar, OS profilleri, dil paketleri, araçlar ve arayüz düzeltmeleri; `retrovm-eklenti` konulu GitHub depolarından otomatik listelenir. Kod çalıştıran eklentiler korumalı alanda, izin alarak çalışır.
- **Erişilebilirlik:** klavyeyle tam kullanım (F10 menüler), ekran okuyucu etiketleri, yazı boyutu ve balon ipuçları.
- **Komut satırı:** `retrovm` uygulamada açık olanlar dahil makineleri yönetir.
- GitHub Releases üzerinden **otomatik güncelleme**.

## Ekran görüntüleri

| | |
|---|---|
| ![45-ilk-acilis-tema](screens/45-ilk-acilis-tema.png) | ![05-canli-simge](screens/05-canli-simge.png) |
| ![04-vm-alpine](screens/04-vm-alpine.png) | ![08-kapat-diyalog](screens/08-kapat-diyalog.png) |
| ![10a-os-katalog](screens/10a-os-katalog.png) | ![20-etkinlik-monitoru](screens/20-etkinlik-monitoru.png) |
| ![54-anlik-goruntu-agaci](screens/54-anlik-goruntu-agaci.png) | ![29-zamanlama](screens/29-zamanlama.png) |
| ![33-magaza](screens/33-magaza.png) | ![57-arama-kucuk-simge](screens/57-arama-kucuk-simge.png) |
| ![21-tema-karanlik](screens/21-tema-karanlik.png) | ![22-tema-fosfor](screens/22-tema-fosfor.png) |
| ![43-dil-ar](screens/43-dil-ar.png) | ![41-ibranice-free-palestine](screens/41-ibranice-free-palestine.png) |

## İndirme

Windows için hazır paketler [Releases](https://github.com/KAEGameLab/kae-retrovm/releases) sayfasında:

- `RetroVM-Kurulum-<sürüm>.exe` — kurulum sihirbazı (masaüstü kısayolu, otomatik güncelleme)
- `RetroVM-Tasinabilir-<sürüm>.exe` — kurulumsuz, USB bellekten de çalışır

İki paket de QEMU'yu içinde getirir; başka bir şey kurmanız gerekmez.

## Başlarken

1. RetroVM'i açın ve bir tema seçin.
2. Masaüstündeki **Yeni VM** simgesine çift tıklayın (veya Ctrl+N).
3. Bir sistem seçin ya da **Ücretsiz OS indir** ile ücretsiz birini indirin.
4. Sihirbazı bitirin ve başlatmak için makinenin simgesine çift tıklayın.
5. Makineyi kullanmak için ekranına tıklayın; klavye ve fareyi bırakmak için **Sağ Ctrl**'ye basın.

## Komut satırı

**Yardım → Komut Satırı Aracını Kur** ile kurulur. Türkçe ve İngilizce komut adları çalışır (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Geliştirme

Gereksinimler: Node.js 20+ ve sistemde QEMU (yalnızca geliştirme için; dağıtım paketlerinde QEMU gömülüdür).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Yeni sürüm yayınlamak için sürümü artırıp etiketi gönderin; GitHub Actions Windows paketlerini derleyip Releases'a koyar:

```bash
npm version major
```

```bash
git push --follow-tags
```

Eklenti rehberi: [docs/EKLENTI.md](docs/EKLENTI.md) · Tüm tasarım kararları: [KARARLAR.md](KARARLAR.md)

## Notlar

- **Donanım hızlandırma:** Windows'ta “Windows Hiper Yönetici Platformu” (WHPX) açık olmalıdır; kapalıysa RetroVM nasıl açılacağını gösterir. Linux'ta KVM, macOS'ta Hypervisor.framework kullanılır.
- **macOS misafirleri:** OpenCore önyükleyici ve SMC anahtarı kullanıcı tarafından sağlanır. Apple lisansı macOS sanal makinelerine yalnızca Apple donanımında izin verir.
- **68k Macintosh:** Quadra 800 ROM dosyası kullanıcı tarafından sağlanır.

## Lisans

GPL-2.0 — ayrıntılar için [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) ve Pixelify Sans (OFL-1.1) kendi lisanslarıyla dağıtılır.
