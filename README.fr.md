# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · **Français** · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**Un gestionnaire de machines virtuelles basé sur QEMU, au look rétro (Platinum)** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM est un gestionnaire de machines virtuelles pour Windows, dans l'esprit de VirtualBox. Il utilise [QEMU](https://www.qemu.org/) pour une vraie émulation ; son interface s'inspire des bureaux classiques de la fin des années 90, avec une police pixel et des fenêtres façon Mac. Il fait tourner Windows, Linux, BSD, DOS, Mac OS classique, macOS et vos propres systèmes.

## Fonctionnalités

- **Gestionnaire façon bureau :** les VM sont des icônes avec une miniature d'écran en direct ; rangez-les dans des dossiers avec des étiquettes de couleur, recherchez-les (Ctrl+F), choisissez des icônes petites / moyennes / grandes et sélectionnez-en plusieurs à la fois.
- **Assistant pas à pas** avec des réglages adaptés à chaque système (TPM 2.0 + Secure Boot activés automatiquement pour Windows 11) et un curseur de mémoire à zones de couleur.
- **Téléchargement de systèmes gratuits :** les dernières versions d'Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core et FreeDOS depuis leurs serveurs officiels.
- **Nombreuses architectures :** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) et Macintosh 68k (avec votre propre ROM) ; invités macOS avec OpenCore.
- **Matériel rétro :** Sound Blaster 16 + AdLib, VGA Cirrus Logic, lecteur de disquettes, processeurs Pentium / 486.
- **Pour votre propre système :** démarrage direct du noyau, images de démarrage brutes, console série et serveur GDB.
- **Fenêtre VM :** animation de démarrage, mise à l'échelle (ajuster / 1x / 2x / automatique), effet CRT, plein écran, petite fenêtre toujours au premier plan, voyants cliquables dans la barre d'état, durée de fonctionnement dans le titre et menu Touches (Ctrl+Alt+Suppr, touche Windows…).
- **Trois façons de fermer :** enregistrer l'état, envoyer le signal d'arrêt ou débrancher la prise. Si QEMU plante, un écran d'erreur classique propose de redémarrer.
- **Instantanés :** arbre d'instantanés pour revenir en arrière ou supprimer, et instantanés automatiques planifiés. Cloner des machines, agrandir des disques et utiliser directement des disques VDI / VMDK / VHD / VHDX / IMG.
- **Partage :** dossiers partagés, envoi de fichiers par glisser-déposer et presse-papiers partagé ; Additions invité avec scripts d'installation en 10 langues.
- **Portabilité :** paquets `.retrovm` (double-clic pour ouvrir), import/export **OVA** pour VirtualBox et VMware, et import automatique de vos VM VirtualBox.
- **Sécurité :** chiffrement de disque (qcow2 + LUKS) avec mot de passe demandé au démarrage, et verrou d'application facultatif.
- **Planification :** démarrer, éteindre, enregistrer ou prendre un instantané à heure fixe ; RetroVM peut se lancer à l'ouverture de session et continue dans la zone de notification.
- **Raccourcis sur le bureau** qui ouvrent directement une VM.
- **Enregistrement :** captures d'écran (PNG), vidéo (WebM) et GIF en un clic.
- **Moniteur d'activité** avec graphiques en direct du processeur, de la mémoire et du disque de chaque VM.
- **Thèmes :** Platinum, Platinum sombre, Phosphore vert et Contraste élevé, plus une couleur d'accent ; choisis au premier démarrage.
- **10 langues** avec une mise en page entièrement en miroir pour l'arabe ; l'installateur, la ligne de commande et les Additions invité sont traduits aussi, et d'autres langues peuvent arriver par extensions. L'option hébreu de la liste n'est pas une langue mais une prise de position : **Free Palestine** 🇵🇸
- **Extensions et boutique :** thèmes, profils de systèmes, packs de langue, outils et corrections d'interface, listés automatiquement depuis les dépôts GitHub ayant le sujet `retrovm-eklenti`. Les extensions qui exécutent du code tournent dans un bac à sable et demandent des autorisations.
- **Accessibilité :** utilisation complète au clavier (menus F10), libellés pour lecteurs d'écran, taille du texte et bulles d'aide.
- **Ligne de commande :** `retrovm` pilote les machines, y compris celles ouvertes dans l'application.
- **Mises à jour automatiques** via GitHub Releases.

## Captures d'écran

| | |
|---|---|
| ![45-ilk-acilis-tema](screens/45-ilk-acilis-tema.png) | ![05-canli-simge](screens/05-canli-simge.png) |
| ![04-vm-alpine](screens/04-vm-alpine.png) | ![08-kapat-diyalog](screens/08-kapat-diyalog.png) |
| ![10a-os-katalog](screens/10a-os-katalog.png) | ![20-etkinlik-monitoru](screens/20-etkinlik-monitoru.png) |
| ![54-anlik-goruntu-agaci](screens/54-anlik-goruntu-agaci.png) | ![29-zamanlama](screens/29-zamanlama.png) |
| ![33-magaza](screens/33-magaza.png) | ![57-arama-kucuk-simge](screens/57-arama-kucuk-simge.png) |
| ![21-tema-karanlik](screens/21-tema-karanlik.png) | ![22-tema-fosfor](screens/22-tema-fosfor.png) |
| ![43-dil-ar](screens/43-dil-ar.png) | ![41-ibranice-free-palestine](screens/41-ibranice-free-palestine.png) |

## Téléchargement

Les paquets Windows prêts à l'emploi sont sur la page [Releases](https://github.com/KAEGameLab/kae-retrovm/releases) :

- `RetroVM-Kurulum-<version>.exe` — assistant d'installation (raccourci sur le bureau, mises à jour automatiques)
- `RetroVM-Tasinabilir-<version>.exe` — sans installation, fonctionne aussi depuis une clé USB

Les deux paquets incluent QEMU ; rien d'autre à installer.

## Premiers pas

1. Ouvrez RetroVM et choisissez un thème.
2. Double-cliquez sur **Nouvelle VM** sur le bureau (ou Ctrl+N).
3. Choisissez un système, ou téléchargez-en un gratuit avec **Télécharger un système gratuit**.
4. Terminez l'assistant et double-cliquez sur l'icône de la machine pour la démarrer.
5. Cliquez dans l'écran pour utiliser la machine ; appuyez sur **Ctrl droite** pour libérer le clavier et la souris.

## Ligne de commande

Installez-la depuis **Aide → Installer l'outil en ligne de commande**. Les noms de commandes turcs et anglais fonctionnent (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Développement

Prérequis : Node.js 20+ et QEMU sur le système (uniquement pour le développement ; les paquets de version incluent QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Pour publier une nouvelle version, augmentez le numéro et poussez l'étiquette ; GitHub Actions compile les paquets Windows et les place dans Releases :

```bash
npm version major
```

```bash
git push --follow-tags
```

Guide des extensions : [docs/EKLENTI.md](docs/EKLENTI.md) · Toutes les décisions de conception : [KARARLAR.md](KARARLAR.md)

## Remarques

- **Accélération matérielle :** sous Windows, la « Plateforme de l'hyperviseur Windows » (WHPX) doit être activée ; sinon RetroVM explique comment l'activer. Linux utilise KVM, macOS Hypervisor.framework.
- **Invités macOS :** vous fournissez le chargeur d'amorçage OpenCore et la clé SMC. La licence d'Apple n'autorise les machines virtuelles macOS que sur du matériel Apple.
- **Macintosh 68k :** vous fournissez le fichier ROM du Quadra 800.

## Licence

GPL-2.0 — voir [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) et Pixelify Sans (OFL-1.1) sont distribués sous leurs propres licences.
