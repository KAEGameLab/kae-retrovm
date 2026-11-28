# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · **Nederlands** · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**Een op QEMU gebaseerde beheerder voor virtuele machines in retrostijl (Platinum)** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM is een beheerder voor virtuele machines voor Windows in de stijl van VirtualBox. Hij gebruikt [QEMU](https://www.qemu.org/) voor echte emulatie, en de interface is geïnspireerd op de klassieke bureaubladen van eind jaren '90, met een pixellettertype en vensters in Mac-stijl. Hij draait Windows, Linux, BSD, DOS, klassiek Mac OS, macOS en uw eigen besturingssystemen.

## Functies

- **Beheer als bureaublad:** VM’s staan als pictogrammen met een live schermminiatuur; orden ze met mappen en kleurlabels, zoek ze (Ctrl+F), kies kleine / middelgrote / grote pictogrammen en selecteer er meerdere tegelijk.
- **Stap-voor-stap-assistent** met passende standaardwaarden per systeem (TPM 2.0 + Secure Boot automatisch aan voor Windows 11) en een geheugenschuif met kleurzones.
- **Gratis besturingssystemen downloaden:** de nieuwste Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core en FreeDOS van de officiële servers.
- **Veel architecturen:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) en 68k-Macintosh (met uw eigen ROM); macOS-gasten met OpenCore.
- **Retrohardware:** Sound Blaster 16 + AdLib, Cirrus Logic-VGA, diskettestation, Pentium- / 486-processors.
- **Voor uw eigen besturingssysteem:** directe kernelstart, ruwe opstartimages, seriële console en GDB-server.
- **VM-venster:** opstartanimatie, schaling (passend / 1x / 2x / automatisch), CRT-effect, volledig scherm, een klein venster dat altijd bovenaan blijft, klikbare statuslampjes, looptijd in de titelbalk en een menu Toetsen (Ctrl+Alt+Del, Windows-toets…).
- **Drie manieren om te sluiten:** toestand bewaren, afsluitsignaal sturen of de stekker eruit trekken. Als QEMU vastloopt, biedt een klassiek foutscherm een herstart aan.
- **Momentopnamen:** een boom met momentopnamen om terug te gaan of te verwijderen, plus automatische geplande momentopnamen. Machines klonen, schijven vergroten en VDI- / VMDK- / VHD- / VHDX- / IMG-schijven direct gebruiken.
- **Delen:** gedeelde mappen, bestanden versturen met slepen en een gedeeld klembord; gasttoevoegingen met installatiescripts in 10 talen.
- **Draagbaarheid:** `.retrovm`-pakketten (dubbelklikken om te openen), **OVA**-import/-export voor VirtualBox en VMware en automatisch importeren van uw VirtualBox-VM’s.
- **Beveiliging:** schijfversleuteling (qcow2 + LUKS) met wachtwoord bij het starten en een optionele app-vergrendeling.
- **Planning:** machines op vaste tijden starten, afsluiten, bewaren of een momentopname maken; RetroVM kan starten bij het aanmelden en blijft draaien in het systeemvak.
- **Snelkoppelingen op het bureaublad** die een VM direct openen.
- **Opnemen:** schermafbeeldingen (PNG), video (WebM) en GIF met één klik.
- **Activiteitenweergave** met live grafieken van processor, geheugen en schijf van elke VM.
- **Thema’s:** Platinum, Donker Platinum, Groene fosfor en Hoog contrast, plus een eigen accentkleur; gekozen bij de eerste start.
- **10 talen** met een volledig gespiegelde indeling voor het Arabisch; ook het installatieprogramma, de opdrachtregel en de gasttoevoegingen zijn vertaald, en meer talen kunnen als plug-in komen. De optie Hebreeuws in de lijst is geen taal maar een standpunt: **Free Palestine** 🇵🇸
- **Plug-ins en winkel:** thema’s, besturingssysteemprofielen, taalpakketten, gereedschappen en interfaceverbeteringen, automatisch opgehaald uit GitHub-repository’s met het onderwerp `retrovm-eklenti`. Plug-ins met code draaien in een sandbox en vragen om toestemming.
- **Toegankelijkheid:** volledig bedienbaar met het toetsenbord (F10-menu’s), labels voor schermlezers, tekstgrootte en ballonhulp.
- **Opdrachtregel:** `retrovm` bestuurt machines, ook die in de app openstaan.
- **Automatische updates** via GitHub Releases.

## Schermafbeeldingen

| | |
|---|---|
| ![45-ilk-acilis-tema](screens/45-ilk-acilis-tema.png) | ![05-canli-simge](screens/05-canli-simge.png) |
| ![04-vm-alpine](screens/04-vm-alpine.png) | ![08-kapat-diyalog](screens/08-kapat-diyalog.png) |
| ![10a-os-katalog](screens/10a-os-katalog.png) | ![20-etkinlik-monitoru](screens/20-etkinlik-monitoru.png) |
| ![54-anlik-goruntu-agaci](screens/54-anlik-goruntu-agaci.png) | ![29-zamanlama](screens/29-zamanlama.png) |
| ![33-magaza](screens/33-magaza.png) | ![57-arama-kucuk-simge](screens/57-arama-kucuk-simge.png) |
| ![21-tema-karanlik](screens/21-tema-karanlik.png) | ![22-tema-fosfor](screens/22-tema-fosfor.png) |
| ![43-dil-ar](screens/43-dil-ar.png) | ![41-ibranice-free-palestine](screens/41-ibranice-free-palestine.png) |

## Downloaden

Kant-en-klare Windows-pakketten staan op de pagina [Releases](https://github.com/KAEGameLab/kae-retrovm/releases):

- `RetroVM-Kurulum-<versie>.exe` — installatieassistent (snelkoppeling op het bureaublad, automatische updates)
- `RetroVM-Tasinabilir-<versie>.exe` — zonder installatie, werkt ook vanaf een USB-stick

Beide pakketten bevatten QEMU; u hoeft niets anders te installeren.

## Aan de slag

1. Open RetroVM en kies een thema.
2. Dubbelklik op het bureaublad op **Nieuwe VM** (of Ctrl+N).
3. Kies een systeem of download er een gratis met **Gratis besturingssysteem downloaden**.
4. Rond de assistent af en dubbelklik op het pictogram van de machine om die te starten.
5. Klik in het scherm om de machine te gebruiken; druk op **rechter Ctrl** om toetsenbord en muis los te laten.

## Opdrachtregel

Installeer via **Help → Opdrachtregelprogramma installeren**. Turkse en Engelse opdrachtnamen werken allebei (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Ontwikkeling

Vereisten: Node.js 20+ en QEMU op het systeem (alleen voor ontwikkeling; de uitgebrachte pakketten bevatten QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Om een nieuwe versie uit te brengen verhoogt u het versienummer en pusht u de tag; GitHub Actions bouwt de Windows-pakketten en zet ze bij Releases:

```bash
npm version major
```

```bash
git push --follow-tags
```

Handleiding voor plug-ins: [docs/EKLENTI.md](docs/EKLENTI.md) · Alle ontwerpbeslissingen: [KARARLAR.md](KARARLAR.md)

## Opmerkingen

- **Hardwareversnelling:** onder Windows moet ‘Windows Hypervisor Platform’ (WHPX) aan staan; staat het uit, dan laat RetroVM zien hoe u het inschakelt. Linux gebruikt KVM, macOS Hypervisor.framework.
- **macOS-gasten:** de OpenCore-opstartlader en de SMC-sleutel levert u zelf. De licentie van Apple staat virtuele macOS-machines alleen toe op Apple-hardware.
- **68k-Macintosh:** het ROM-bestand van de Quadra 800 levert u zelf.

## Licentie

GPL-2.0 — zie [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) en Pixelify Sans (OFL-1.1) worden onder hun eigen licenties verspreid.
