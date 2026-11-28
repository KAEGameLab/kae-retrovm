# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · **Español** · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**Un gestor de máquinas virtuales basado en QEMU con aspecto retro (Platinum)** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM es un gestor de máquinas virtuales para Windows al estilo de VirtualBox. Usa [QEMU](https://www.qemu.org/) para una emulación real, y su interfaz se inspira en los escritorios clásicos de finales de los 90, con fuente de píxeles y ventanas al estilo Mac. Ejecuta Windows, Linux, BSD, DOS, Mac OS clásico, macOS y sus propios sistemas operativos.

## Características

- **Gestor tipo escritorio:** las VM aparecen como iconos con miniatura de la pantalla en vivo; organícelas con carpetas y etiquetas de color, búsquelas (Ctrl+F), elija iconos pequeños / medianos / grandes y seleccione varias a la vez.
- **Asistente paso a paso** con valores adecuados para cada sistema (TPM 2.0 + Secure Boot activados automáticamente para Windows 11) y un control de memoria con zonas de color.
- **Descarga de sistemas gratuitos:** las últimas versiones de Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core y FreeDOS desde sus servidores oficiales.
- **Muchas arquitecturas:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) y Macintosh 68k (con su propia ROM); invitados macOS con OpenCore.
- **Hardware retro:** Sound Blaster 16 + AdLib, VGA Cirrus Logic, disquetera, procesadores Pentium / 486.
- **Para su propio sistema:** arranque directo del núcleo, imágenes de arranque en bruto, consola serie y servidor GDB.
- **Ventana de la VM:** animación de arranque, escalado (ajustar / 1x / 2x / automático), efecto CRT, pantalla completa, una ventana pequeña siempre visible, luces de estado clicables, tiempo de ejecución en el título y un menú Teclas (Ctrl+Alt+Supr, tecla Windows…).
- **Tres formas de cerrar:** guardar el estado, enviar la señal de apagado o desenchufar. Si QEMU falla, una pantalla de error clásica ofrece reiniciar.
- **Instantáneas:** un árbol de instantáneas para volver atrás o eliminar, e instantáneas automáticas programadas. Clonar máquinas, ampliar discos y usar directamente discos VDI / VMDK / VHD / VHDX / IMG.
- **Compartir:** carpetas compartidas, envío de archivos arrastrando y portapapeles compartido; Complementos de invitado con scripts de instalación en 10 idiomas.
- **Portabilidad:** paquetes `.retrovm` (doble clic para abrir), importación/exportación **OVA** para VirtualBox y VMware, e importación automática de sus VM de VirtualBox.
- **Seguridad:** cifrado de disco (qcow2 + LUKS) con contraseña al iniciar y bloqueo opcional de la aplicación.
- **Programación:** iniciar, apagar, guardar o tomar instantáneas a horas fijas; RetroVM puede iniciarse al entrar en la sesión y sigue en la bandeja del sistema.
- **Accesos directos en el escritorio** que abren una VM directamente.
- **Grabación:** capturas (PNG), vídeo (WebM) y GIF con un clic.
- **Monitor de actividad** con gráficos en vivo de CPU, memoria y disco de cada VM.
- **Temas:** Platinum, Platinum oscuro, Fósforo verde y Alto contraste, más un color de acento propio; se eligen en el primer inicio.
- **10 idiomas** con diseño totalmente en espejo para el árabe; el instalador, la línea de comandos y los Complementos de invitado también están traducidos, y más idiomas pueden llegar como complementos. La opción hebreo de la lista no es un idioma sino una postura: **Free Palestine** 🇵🇸
- **Complementos y tienda:** temas, perfiles de sistema, paquetes de idioma, herramientas y arreglos de interfaz, listados automáticamente desde repositorios de GitHub con el tema `retrovm-eklenti`. Los complementos con código se ejecutan aislados y piden permiso.
- **Accesibilidad:** uso completo con teclado (menús F10), etiquetas para lectores de pantalla, tamaño de texto y ayuda en globos.
- **Línea de comandos:** `retrovm` controla las máquinas, incluidas las abiertas en la aplicación.
- **Actualizaciones automáticas** mediante GitHub Releases.

## Capturas de pantalla

| | |
|---|---|
| ![45-ilk-acilis-tema](screens/45-ilk-acilis-tema.png) | ![05-canli-simge](screens/05-canli-simge.png) |
| ![04-vm-alpine](screens/04-vm-alpine.png) | ![08-kapat-diyalog](screens/08-kapat-diyalog.png) |
| ![10a-os-katalog](screens/10a-os-katalog.png) | ![20-etkinlik-monitoru](screens/20-etkinlik-monitoru.png) |
| ![54-anlik-goruntu-agaci](screens/54-anlik-goruntu-agaci.png) | ![29-zamanlama](screens/29-zamanlama.png) |
| ![33-magaza](screens/33-magaza.png) | ![57-arama-kucuk-simge](screens/57-arama-kucuk-simge.png) |
| ![21-tema-karanlik](screens/21-tema-karanlik.png) | ![22-tema-fosfor](screens/22-tema-fosfor.png) |
| ![43-dil-ar](screens/43-dil-ar.png) | ![41-ibranice-free-palestine](screens/41-ibranice-free-palestine.png) |

## Descarga

Los paquetes para Windows listos para usar están en la página [Releases](https://github.com/KAEGameLab/kae-retrovm/releases):

- `RetroVM-Kurulum-<versión>.exe` — asistente de instalación (acceso directo en el escritorio, actualizaciones automáticas)
- `RetroVM-Tasinabilir-<versión>.exe` — sin instalación, también funciona desde una memoria USB

Ambos paquetes incluyen QEMU; no necesita instalar nada más.

## Primeros pasos

1. Abra RetroVM y elija un tema.
2. Haga doble clic en **Nueva VM** en el escritorio (o Ctrl+N).
3. Elija un sistema o descargue uno gratuito con **Descargar un sistema operativo gratuito**.
4. Termine el asistente y haga doble clic en el icono de la máquina para iniciarla.
5. Haga clic en la pantalla para usar la máquina; pulse **Ctrl derecho** para liberar el teclado y el ratón.

## Línea de comandos

Se instala desde **Ayuda → Instalar herramienta de línea de comandos**. Funcionan los nombres de comandos en turco y en inglés (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Desarrollo

Requisitos: Node.js 20+ y QEMU en el sistema (solo para desarrollo; los paquetes publicados incluyen QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Para publicar una versión nueva, suba el número de versión y envíe la etiqueta; GitHub Actions compila los paquetes de Windows y los pone en Releases:

```bash
npm version major
```

```bash
git push --follow-tags
```

Guía de complementos: [docs/EKLENTI.md](docs/EKLENTI.md) · Todas las decisiones de diseño: [KARARLAR.md](KARARLAR.md)

## Notas

- **Aceleración por hardware:** en Windows debe estar activada la «Plataforma del hipervisor de Windows» (WHPX); si no, RetroVM indica cómo activarla. Linux usa KVM y macOS Hypervisor.framework.
- **Invitados macOS:** usted aporta el cargador de arranque OpenCore y la clave SMC. La licencia de Apple solo permite máquinas virtuales macOS en hardware de Apple.
- **Macintosh 68k:** usted aporta el archivo ROM del Quadra 800.

## Licencia

GPL-2.0 — consulte [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) y Pixelify Sans (OFL-1.1) se distribuyen con sus propias licencias.
