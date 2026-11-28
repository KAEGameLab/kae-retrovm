# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Nederlands](README.nl.md) · **Azərbaycanca** · [العربية](README.ar.md)

**QEMU əsaslı, retro (Platinum) görünüşlü virtual maşın meneceri** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM Windows üçün VirtualBox tərzində virtual maşın meneceridir. Real emulyasiya üçün [QEMU](https://www.qemu.org/) istifadə edir; interfeysi isə 90-cı illərin sonunun klassik iş masalarından ilhamlanıb, piksel şrifti və Mac tərzli pəncərələri var. Windows, Linux, BSD, DOS, klassik Mac OS, macOS və öz əməliyyat sistemlərinizi işə salır.

## İmkanlar

- **İş masası tərzli menecer:** VM-lər ekranın canlı kiçik şəkli ilə ikon kimi durur; onları qovluq və rəngli etiketlərlə nizamlayın, axtarın (Ctrl+F), kiçik / orta / böyük ikon seçin və bir neçəsini birlikdə seçin.
- **Addım-addım sehrbaz:** hər sistem üçün uyğun dəyərlər (Windows 11 üçün TPM 2.0 + Secure Boot avtomatik açılır) və rəngli zonalı yaddaş sürgüsü.
- **Pulsuz ƏS yükləmə:** Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core və FreeDOS-un ən son versiyaları rəsmi serverlərdən.
- **Çoxlu arxitektura:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) və 68k Macintosh (öz ROM-unuzla); OpenCore ilə macOS qonaqları.
- **Retro avadanlıq:** Sound Blaster 16 + AdLib, Cirrus Logic VGA, disket sürücüsü, Pentium / 486 prosessorlar.
- **Öz ƏS-iniz üçün:** nüvədən birbaşa yükləmə, xam yükləmə təsvirləri, ardıcıl konsol və GDB serveri.
- **VM pəncərəsi:** açılış animasiyası, miqyaslama (sığdır / 1x / 2x / avtomatik), CRT effekti, tam ekran, həmişə üstdə qalan kiçik pəncərə, kliklənən status işıqları, başlıqda iş müddəti və Düymələr menyusu (Ctrl+Alt+Del, Windows düyməsi…).
- **Bağlamağın üç yolu:** vəziyyəti saxla, söndürmə siqnalı göndər və ya fişi çək. QEMU çökərsə, klassik xəta ekranı yenidən başlatmağı təklif edir.
- **Snapşotlar:** geri qayıtmaq və silmək üçün snapşot ağacı, həmçinin planlaşdırılmış avtomatik snapşotlar. Maşınları klonlayın, diskləri böyüdün və VDI / VMDK / VHD / VHDX / IMG disklərini birbaşa istifadə edin.
- **Paylaşım:** paylaşılan qovluqlar, sürüklə-burax ilə fayl göndərmə və ortaq pano; quraşdırma skriptləri 10 dildə olan Qonaq əlavələri.
- **Daşınma:** `.retrovm` paketləri (iki kliklə açılır), VirtualBox və VMware üçün **OVA** idxal/ixracı və VirtualBox VM-lərinizin avtomatik idxalı.
- **Təhlükəsizlik:** başlananda parol soruşan disk şifrələməsi (qcow2 + LUKS) və istəyə bağlı tətbiq kilidi.
- **Cədvəllər:** maşınları müəyyən saatlarda başladın, söndürün, saxlayın və ya snapşot çəkin; RetroVM sistemə girişdə başlaya və sistem zonasında işləməyə davam edə bilər.
- VM-i birbaşa açan **iş masası qısayolları**.
- **Qeyd:** bir kliklə ekran görüntüsü (PNG), video (WebM) və GIF.
- Hər VM üçün canlı prosessor, yaddaş və disk qrafikləri olan **Fəaliyyət monitoru**.
- **Mövzular:** Platinum, Tünd Platinum, Yaşıl fosfor və Yüksək kontrast, üstəlik öz vurğu rənginiz; ilk açılışda seçilir.
- Ərəb dili üçün tam güzgü düzəni ilə **10 dil**; quraşdırıcı, əmr sətri və Qonaq əlavələri də tərcümə olunub, başqa dillər plagin kimi gələ bilər. Siyahıdakı İvrit seçimi dil deyil, mövqedir: **Free Palestine** 🇵🇸
- **Plaginlər və mağaza:** mövzular, ƏS profilləri, dil paketləri, alətlər və interfeys düzəlişləri; `retrovm-eklenti` mövzulu GitHub repozitoriyalarından avtomatik siyahılanır. Kod işlədən plaginlər qorunan mühitdə işləyir və icazə istəyir.
- **Əlçatanlıq:** klaviatura ilə tam istifadə (F10 menyuları), ekran oxuyucu etiketləri, mətn ölçüsü və şar ipucları.
- **Əmr sətri:** `retrovm` tətbiqdə açıq olanlar da daxil olmaqla maşınları idarə edir.
- GitHub Releases vasitəsilə **avtomatik yeniləmə**.

## Ekran görüntüləri

| | |
|---|---|
| ![45-ilk-acilis-tema](screens/45-ilk-acilis-tema.png) | ![05-canli-simge](screens/05-canli-simge.png) |
| ![04-vm-alpine](screens/04-vm-alpine.png) | ![08-kapat-diyalog](screens/08-kapat-diyalog.png) |
| ![10a-os-katalog](screens/10a-os-katalog.png) | ![20-etkinlik-monitoru](screens/20-etkinlik-monitoru.png) |
| ![54-anlik-goruntu-agaci](screens/54-anlik-goruntu-agaci.png) | ![29-zamanlama](screens/29-zamanlama.png) |
| ![33-magaza](screens/33-magaza.png) | ![57-arama-kucuk-simge](screens/57-arama-kucuk-simge.png) |
| ![21-tema-karanlik](screens/21-tema-karanlik.png) | ![22-tema-fosfor](screens/22-tema-fosfor.png) |
| ![43-dil-ar](screens/43-dil-ar.png) | ![41-ibranice-free-palestine](screens/41-ibranice-free-palestine.png) |

## Yükləmə

Windows üçün hazır paketlər [Releases](https://github.com/KAEGameLab/kae-retrovm/releases) səhifəsindədir:

- `RetroVM-Kurulum-<versiya>.exe` — quraşdırma sehrbazı (iş masası qısayolu, avtomatik yeniləmə)
- `RetroVM-Tasinabilir-<versiya>.exe` — quraşdırma tələb etmir, USB fləşkadan da işləyir

Hər iki paketin içində QEMU var; başqa heç nə quraşdırmağa ehtiyac yoxdur.

## Başlanğıc

1. RetroVM-i açın və mövzu seçin.
2. İş masasındakı **Yeni VM** ikonuna iki dəfə klikləyin (və ya Ctrl+N).
3. Sistem seçin və ya **Pulsuz ƏS yüklə** ilə pulsuz birini yükləyin.
4. Sehrbazı bitirin və başlatmaq üçün maşının ikonuna iki dəfə klikləyin.
5. Maşından istifadə etmək üçün ekrana klikləyin; klaviatura və siçanı buraxmaq üçün **Sağ Ctrl** düyməsini basın.

## Əmr sətri

**Kömək → Əmr sətri alətini quraşdır** ilə quraşdırılır. Türkcə və ingiliscə əmr adları işləyir (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## İnkişaf

Tələblər: Node.js 20+ və sistemdə QEMU (yalnız inkişaf üçün; buraxılış paketlərində QEMU var).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Yeni versiya buraxmaq üçün versiyanı artırın və teqi göndərin; GitHub Actions Windows paketlərini qurub Releases-ə qoyur:

```bash
npm version major
```

```bash
git push --follow-tags
```

Plagin bələdçisi: [docs/EKLENTI.md](docs/EKLENTI.md) · Bütün dizayn qərarları: [KARARLAR.md](KARARLAR.md)

## Qeydlər

- **Aparat sürətləndirməsi:** Windows-da “Windows Hypervisor Platform” (WHPX) açıq olmalıdır; bağlıdırsa, RetroVM onu necə açmağı göstərir. Linux KVM, macOS isə Hypervisor.framework istifadə edir.
- **macOS qonaqları:** OpenCore yükləyicisini və SMC açarını özünüz təmin edirsiniz. Apple lisenziyası macOS virtual maşınlarına yalnız Apple avadanlığında icazə verir.
- **68k Macintosh:** Quadra 800 ROM faylını özünüz təmin edirsiniz.

## Lisenziya

GPL-2.0 — bax: [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) və Pixelify Sans (OFL-1.1) öz lisenziyaları ilə yayılır.
