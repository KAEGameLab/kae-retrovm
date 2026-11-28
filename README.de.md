# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · **Deutsch** · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**Ein QEMU-basierter Manager für virtuelle Maschinen im Retro-Look (Platinum)** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM ist ein Manager für virtuelle Maschinen im Stil von VirtualBox für Windows. Für echte Emulation nutzt er [QEMU](https://www.qemu.org/); die Oberfläche ist von den klassischen Desktops der späten 90er inspiriert, mit Pixelschrift und Fenstern im Mac-Stil. Er führt Windows, Linux, BSD, DOS, klassisches Mac OS, macOS und eigene Betriebssysteme aus.

## Funktionen

- **Desktop-Manager:** VMs liegen als Symbole mit Live-Vorschau; ordnen Sie sie mit Ordnern und Farbetiketten, durchsuchen Sie sie (Strg+F), wählen Sie kleine / mittlere / große Symbole und markieren Sie mehrere gleichzeitig.
- **Schritt-für-Schritt-Assistent** mit passenden Vorgaben je System (TPM 2.0 + Secure Boot für Windows 11 automatisch) und einem farbig unterteilten Speicherregler.
- **Kostenlose Betriebssysteme herunterladen:** die neuesten Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core und FreeDOS von den offiziellen Servern.
- **Viele Architekturen:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) und 68k-Macintosh (mit eigenem ROM); macOS-Gäste mit OpenCore.
- **Retro-Hardware:** Sound Blaster 16 + AdLib, Cirrus-Logic-VGA, Diskettenlaufwerk, Pentium- / 486-CPU.
- **Für eigene Betriebssysteme:** direkter Kernel-Start, Roh-Bootimages, serielle Konsole und GDB-Server.
- **VM-Fenster:** Startanimation, Skalierung (einpassen / 1x / 2x / automatisch), CRT-Effekt, Vollbild, ein kleines Fenster, das immer oben bleibt, anklickbare Statusleuchten, Laufzeit in der Titelleiste und ein Tasten-Menü (Strg+Alt+Entf, Windows-Taste…).
- **Drei Arten zu schließen:** Zustand speichern, Signal zum Herunterfahren senden oder Stecker ziehen. Stürzt QEMU ab, bietet ein klassischer Fehlerbildschirm den Neustart an.
- **Snapshots:** ein Snapshot-Baum zum Zurückkehren und Löschen sowie automatische, geplante Snapshots. Maschinen klonen, Festplatten vergrößern und VDI- / VMDK- / VHD- / VHDX- / IMG-Festplatten direkt verwenden.
- **Freigaben:** freigegebene Ordner, Dateien per Drag & Drop senden und eine gemeinsame Zwischenablage; Gasterweiterungen mit Installationsskripten in 10 Sprachen.
- **Portabilität:** `.retrovm`-Pakete (Doppelklick zum Öffnen), **OVA**-Import/-Export für VirtualBox und VMware und automatischer Import Ihrer VirtualBox-VMs.
- **Sicherheit:** Festplattenverschlüsselung (qcow2 + LUKS) mit Passwortabfrage beim Start und eine optionale App-Sperre.
- **Zeitpläne:** Maschinen zu festen Zeiten starten, herunterfahren, speichern oder einen Snapshot erstellen; RetroVM kann bei der Anmeldung starten und läuft im Infobereich weiter.
- **Desktopverknüpfungen**, die eine VM direkt öffnen.
- **Aufnahme:** Screenshots (PNG), Video (WebM) und GIF mit einem Klick.
- **Aktivitätsanzeige** mit Live-Grafiken zu CPU, Speicher und Festplatte jeder VM.
- **Designs:** Platinum, Dunkles Platinum, Grüner Phosphor und Hoher Kontrast sowie eine eigene Akzentfarbe; Auswahl beim ersten Start.
- **10 Sprachen** mit vollständig gespiegeltem Layout für Arabisch; Installationsprogramm, Befehlszeile und Gasterweiterungen sind ebenfalls übersetzt, weitere Sprachen kommen als Plugins. Die Option Hebräisch in der Liste ist keine Sprache, sondern eine Haltung: **Free Palestine** 🇵🇸
- **Plugins und Store:** Designs, Betriebssystemprofile, Sprachpakete, Werkzeuge und Oberflächenkorrekturen, automatisch gelistet aus GitHub-Repositories mit dem Thema `retrovm-eklenti`. Plugins mit Code laufen in einer Sandbox und fragen nach Berechtigungen.
- **Barrierefreiheit:** vollständige Tastaturbedienung (F10-Menüs), Bildschirmleser-Beschriftungen, Textgröße und Sprechblasenhilfe.
- **Befehlszeile:** `retrovm` steuert Maschinen, auch die in der App geöffneten.
- **Automatische Updates** über GitHub Releases.

## Bildschirmfotos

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

Fertige Windows-Pakete gibt es auf der Seite [Releases](https://github.com/KAEGameLab/kae-retrovm/releases):

- `RetroVM-Kurulum-<Version>.exe` — Installationsassistent (Desktopverknüpfung, automatische Updates)
- `RetroVM-Tasinabilir-<Version>.exe` — ohne Installation, läuft auch vom USB-Stick

Beide Pakete enthalten QEMU; Sie müssen nichts weiter installieren.

## Erste Schritte

1. Öffnen Sie RetroVM und wählen Sie ein Design.
2. Doppelklicken Sie auf dem Desktop auf **Neue VM** (oder Strg+N).
3. Wählen Sie ein System oder laden Sie mit **Kostenloses Betriebssystem herunterladen** eines herunter.
4. Schließen Sie den Assistenten ab und doppelklicken Sie auf das Symbol der Maschine, um sie zu starten.
5. Klicken Sie in den Bildschirm, um die Maschine zu bedienen; mit **rechter Strg-Taste** geben Sie Tastatur und Maus wieder frei.

## Befehlszeile

Installation über **Hilfe → Befehlszeilenwerkzeug installieren**. Türkische und englische Befehlsnamen funktionieren (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Entwicklung

Voraussetzungen: Node.js 20+ und QEMU auf dem System (nur für die Entwicklung; die Release-Pakete enthalten QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Für eine neue Version die Versionsnummer erhöhen und den Tag pushen; GitHub Actions baut die Windows-Pakete und legt sie unter Releases ab:

```bash
npm version major
```

```bash
git push --follow-tags
```

Plugin-Anleitung: [docs/EKLENTI.md](docs/EKLENTI.md) · Alle Designentscheidungen: [KARARLAR.md](KARARLAR.md)

## Hinweise

- **Hardwarebeschleunigung:** Unter Windows muss die „Windows-Hypervisorplattform“ (WHPX) aktiviert sein; ist sie aus, zeigt RetroVM, wie man sie einschaltet. Linux nutzt KVM, macOS Hypervisor.framework.
- **macOS-Gäste:** OpenCore-Bootloader und SMC-Schlüssel stellen Sie selbst bereit. Apples Lizenz erlaubt virtuelle macOS-Maschinen nur auf Apple-Hardware.
- **68k-Macintosh:** Die ROM-Datei des Quadra 800 stellen Sie selbst bereit.

## Lizenz

GPL-2.0 — siehe [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) und Pixelify Sans (OFL-1.1) werden unter ihren eigenen Lizenzen verteilt.
