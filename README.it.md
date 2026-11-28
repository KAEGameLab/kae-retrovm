# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · **Italiano** · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**Un gestore di macchine virtuali basato su QEMU dall'aspetto retrò (Platinum)** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM è un gestore di macchine virtuali per Windows in stile VirtualBox. Usa [QEMU](https://www.qemu.org/) per un'emulazione reale e la sua interfaccia si ispira ai desktop classici della fine degli anni '90, con carattere pixel e finestre in stile Mac. Esegue Windows, Linux, BSD, DOS, Mac OS classico, macOS e i tuoi sistemi operativi.

## Funzionalità

- **Gestore in stile desktop:** le VM sono icone con anteprima dello schermo in tempo reale; organizzale con cartelle ed etichette colorate, cercale (Ctrl+F), scegli icone piccole / medie / grandi e selezionane più di una insieme.
- **Procedura guidata passo passo** con valori predefiniti adatti a ogni sistema (TPM 2.0 + Secure Boot attivati automaticamente per Windows 11) e un cursore della memoria a zone colorate.
- **Download di sistemi gratuiti:** le ultime versioni di Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core e FreeDOS dai server ufficiali.
- **Molte architetture:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) e Macintosh 68k (con la tua ROM); guest macOS con OpenCore.
- **Hardware retrò:** Sound Blaster 16 + AdLib, VGA Cirrus Logic, unità floppy, processori Pentium / 486.
- **Per il tuo sistema:** avvio diretto del kernel, immagini di avvio raw, console seriale e server GDB.
- **Finestra della VM:** animazione di avvio, ridimensionamento (adatta / 1x / 2x / automatico), effetto CRT, schermo intero, una finestra piccola sempre in primo piano, spie di stato cliccabili, tempo di attività nel titolo e un menu Tasti (Ctrl+Alt+Canc, tasto Windows…).
- **Tre modi per chiudere:** salvare lo stato, inviare il segnale di spegnimento o staccare la spina. Se QEMU si blocca, una classica schermata di errore propone il riavvio.
- **Istantanee:** un albero di istantanee per tornare indietro o eliminare, più istantanee automatiche pianificate. Clona macchine, ingrandisci dischi e usa direttamente dischi VDI / VMDK / VHD / VHDX / IMG.
- **Condivisione:** cartelle condivise, invio di file con trascinamento e appunti condivisi; Aggiunte guest con script di installazione in 10 lingue.
- **Portabilità:** pacchetti `.retrovm` (doppio clic per aprire), importazione/esportazione **OVA** per VirtualBox e VMware e importazione automatica delle tue VM di VirtualBox.
- **Sicurezza:** crittografia del disco (qcow2 + LUKS) con password richiesta all'avvio e blocco facoltativo dell'app.
- **Pianificazioni:** avvia, spegni, salva o crea istantanee a orari fissi; RetroVM può partire all'accesso e continua nell'area di notifica.
- **Collegamenti sul desktop** che aprono direttamente una VM.
- **Registrazione:** screenshot (PNG), video (WebM) e GIF con un clic.
- **Monitoraggio attività** con grafici in tempo reale di CPU, memoria e disco di ogni VM.
- **Temi:** Platinum, Platinum scuro, Fosforo verde e Contrasto elevato, più un colore d'accento; si scelgono al primo avvio.
- **10 lingue** con layout completamente speculare per l'arabo; anche l'installer, la riga di comando e le Aggiunte guest sono tradotti, e altre lingue possono arrivare come plugin. L'opzione ebraico nell'elenco non è una lingua ma una presa di posizione: **Free Palestine** 🇵🇸
- **Plugin e store:** temi, profili di sistema, pacchetti di lingua, strumenti e correzioni dell'interfaccia, elencati automaticamente dai repository GitHub con l'argomento `retrovm-eklenti`. I plugin con codice girano in una sandbox e chiedono i permessi.
- **Accessibilità:** uso completo da tastiera (menu F10), etichette per screen reader, dimensione del testo e fumetti di aiuto.
- **Riga di comando:** `retrovm` controlla le macchine, comprese quelle aperte nell'app.
- **Aggiornamenti automatici** tramite GitHub Releases.

## Schermate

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

I pacchetti pronti per Windows sono nella pagina [Releases](https://github.com/KAEGameLab/kae-retrovm/releases):

- `RetroVM-Kurulum-<versione>.exe` — installazione guidata (collegamento sul desktop, aggiornamenti automatici)
- `RetroVM-Tasinabilir-<versione>.exe` — senza installazione, funziona anche da chiavetta USB

Entrambi i pacchetti includono QEMU; non serve installare altro.

## Per iniziare

1. Apri RetroVM e scegli un tema.
2. Fai doppio clic su **Nuova VM** sul desktop (o Ctrl+N).
3. Scegli un sistema oppure scaricane uno gratuito con **Scarica un sistema operativo gratuito**.
4. Completa la procedura e fai doppio clic sull'icona della macchina per avviarla.
5. Fai clic nello schermo per usare la macchina; premi **Ctrl destro** per rilasciare tastiera e mouse.

## Riga di comando

Si installa da **Aiuto → Installa lo strumento da riga di comando**. Funzionano i nomi dei comandi in turco e in inglese (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Sviluppo

Requisiti: Node.js 20+ e QEMU nel sistema (solo per lo sviluppo; i pacchetti rilasciati includono QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Per pubblicare una nuova versione, aumenta il numero di versione e invia il tag; GitHub Actions compila i pacchetti Windows e li mette in Releases:

```bash
npm version major
```

```bash
git push --follow-tags
```

Guida ai plugin: [docs/EKLENTI.md](docs/EKLENTI.md) · Tutte le scelte di progettazione: [KARARLAR.md](KARARLAR.md)

## Note

- **Accelerazione hardware:** su Windows deve essere attiva la “Piattaforma Windows Hypervisor” (WHPX); se è spenta, RetroVM mostra come attivarla. Linux usa KVM, macOS Hypervisor.framework.
- **Guest macOS:** il boot loader OpenCore e la chiave SMC li fornisci tu. La licenza di Apple consente macchine virtuali macOS solo su hardware Apple.
- **Macintosh 68k:** il file ROM del Quadra 800 lo fornisci tu.

## Licenza

GPL-2.0 — vedi [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) e Pixelify Sans (OFL-1.1) sono distribuiti con le rispettive licenze.
