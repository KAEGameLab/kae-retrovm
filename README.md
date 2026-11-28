# RetroVM

**English** · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**A QEMU-based virtual machine manager with a retro (Platinum) look** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM is a VirtualBox-style virtual machine manager for Windows. It uses [QEMU](https://www.qemu.org/) for real emulation, and its interface is inspired by the classic desktops of the late '90s, with a pixel font and Mac-style windows. It runs Windows, Linux, BSD, DOS, classic Mac OS, macOS and your own operating systems.

## Features

- **Desktop-style manager:** VMs sit as icons with live screen thumbnails; organise them with folders and colour labels, search them (Ctrl+F), choose small / medium / large icons and select several at once.
- **Step-by-step wizard** with smart defaults for each system (TPM 2.0 + Secure Boot turned on automatically for Windows 11) and a colour-zoned memory slider.
- **Free OS downloads:** the latest Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core and FreeDOS from their official servers.
- **Many architectures:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) and 68k Macintosh (with your own ROM); macOS guests with OpenCore.
- **Retro hardware:** Sound Blaster 16 + AdLib, Cirrus Logic VGA, floppy drive, Pentium / 486 CPUs.
- **For your own OS:** direct kernel boot, raw boot images, serial console and a GDB server.
- **VM window:** boot animation, scaling (fit / 1x / 2x / automatic), CRT effect, full screen, a small always-on-top window, clickable status-bar lights, uptime in the title bar and a Keys menu (Ctrl+Alt+Del, Windows key…).
- **Three ways to close:** save the state, send a shutdown signal or pull the plug. If QEMU crashes, a classic error screen offers a restart.
- **Snapshots:** a snapshot tree where you can go back or delete, plus automatic scheduled snapshots. Clone machines, enlarge disks and use VDI / VMDK / VHD / VHDX / IMG disks directly.
- **Sharing:** shared folders, drag-and-drop file sending and a shared clipboard; Guest Additions with setup scripts in 10 languages.
- **Portability:** `.retrovm` packages (double-click to open), **OVA** import/export for VirtualBox and VMware, and automatic import of your VirtualBox VMs.
- **Security:** disk encryption (qcow2 + LUKS) with the password asked at start, and an optional app lock.
- **Schedules:** start, shut down, save or snapshot machines at set times; RetroVM can start at sign-in and keeps running in the system tray.
- **Desktop shortcuts** that open a VM directly.
- **Recording:** screenshots (PNG), video (WebM) and GIF with one click.
- **Activity Monitor** with live CPU, memory and disk graphs for every VM.
- **Themes:** Platinum, Dark Platinum, Green phosphor and High contrast, plus a custom accent colour; chosen on first start.
- **10 languages** with a fully mirrored layout for Arabic; the installer, command line and Guest Additions are translated too, and more languages can come as plugins. The Hebrew option in the list is not a language but a stance: **Free Palestine** 🇵🇸
- **Plugins and store:** themes, OS profiles, language packs, tools and interface fixes, listed automatically from GitHub repositories with the `retrovm-eklenti` topic. Code plugins run in a sandbox and ask for permission.
- **Accessibility:** full keyboard use (F10 menus), screen-reader labels, text size and balloon help.
- **Command line:** `retrovm` controls machines, including those open in the app.
- **Automatic updates** through GitHub Releases.

## Screenshots

| | |
|---|---|
| ![45-ilk-acilis-tema](screens/45-ilk-acilis-tema.png) | ![05-canli-simge](screens/05-canli-simge.png) |
| ![04-vm-alpine](screens/04-vm-alpine.png) | ![08-kapat-diyalog](screens/08-kapat-diyalog.png) |
| ![10a-os-katalog](screens/10a-os-katalog.png) | ![20-etkinlik-monitoru](screens/20-etkinlik-monitoru.png) |
| ![54-anlik-goruntu-agaci](screens/54-anlik-goruntu-agaci.png) | ![29-zamanlama](screens/29-zamanlama.png) |
| ![33-magaza](screens/33-magaza.png) | ![57-arama-kucuk-simge](screens/57-arama-kucuk-simge.png) |
| ![21-tema-karanlik](screens/21-tema-karanlik.png) | ![22-tema-fosfor](screens/22-tema-fosfor.png) |
| ![43-dil-ar](screens/43-dil-ar.png) | ![41-ibranice-free-palestine](screens/41-ibranice-free-palestine.png) |

## Download

Ready-made Windows packages are on the [Releases](https://github.com/KAEGameLab/kae-retrovm/releases) page:

- `RetroVM-Kurulum-<version>.exe` — setup wizard (desktop shortcut, automatic updates)
- `RetroVM-Tasinabilir-<version>.exe` — no installation needed, also runs from a USB stick

Both packages include QEMU; you do not need to install anything else.

## Getting started

1. Open RetroVM and pick a theme.
2. Double-click **New VM** on the desktop (or press Ctrl+N).
3. Choose a system, or download a free one with **Download a free OS**.
4. Finish the wizard and double-click the machine's icon to start it.
5. Click into the screen to use the machine; press **Right Ctrl** to release the keyboard and mouse.

## Command line

Install it from **Help → Install Command-Line Tool**. Turkish and English command names both work (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Development

Requirements: Node.js 20+ and QEMU on the system (for development only; release packages bundle QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

To publish a new release, raise the version and push the tag; GitHub Actions builds the Windows packages and puts them on Releases:

```bash
npm version major
```

```bash
git push --follow-tags
```

Plugin guide: [docs/EKLENTI.md](docs/EKLENTI.md) · All design decisions: [KARARLAR.md](KARARLAR.md)

## Notes

- **Hardware acceleration:** on Windows, “Windows Hypervisor Platform” (WHPX) must be on; if it is off, RetroVM shows how to turn it on. Linux uses KVM, macOS uses Hypervisor.framework.
- **macOS guests:** you provide the OpenCore boot loader and SMC key. Apple’s licence allows macOS virtual machines only on Apple hardware.
- **68k Macintosh:** you provide the Quadra 800 ROM file.

## Licence

GPL-2.0 — see [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) and Pixelify Sans (OFL-1.1) are distributed under their own licences.
