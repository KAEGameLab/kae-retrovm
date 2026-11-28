# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · **Português (Brasil)** · [Italiano](README.it.md) · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · [العربية](README.ar.md)

**Um gerenciador de máquinas virtuais baseado em QEMU com visual retrô (Platinum)** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

O RetroVM é um gerenciador de máquinas virtuais para Windows no estilo do VirtualBox. Ele usa o [QEMU](https://www.qemu.org/) para emulação real, e a interface se inspira nos desktops clássicos do fim dos anos 90, com fonte pixelada e janelas no estilo Mac. Ele roda Windows, Linux, BSD, DOS, Mac OS clássico, macOS e seus próprios sistemas operacionais.

## Recursos

- **Gerenciador estilo desktop:** as VMs ficam como ícones com miniatura da tela ao vivo; organize-as com pastas e rótulos coloridos, pesquise (Ctrl+F), escolha ícones pequenos / médios / grandes e selecione várias de uma vez.
- **Assistente passo a passo** com padrões adequados a cada sistema (TPM 2.0 + Secure Boot ativados automaticamente para o Windows 11) e um controle de memória com zonas coloridas.
- **Download de sistemas gratuitos:** as versões mais recentes de Ubuntu, Debian, Fedora, Alpine, FreeBSD, Tiny Core e FreeDOS dos servidores oficiais.
- **Muitas arquiteturas:** x86_64 / i386, ARM64, RISC-V, PowerPC (Mac OS 9 / OS X 10.4) e Macintosh 68k (com sua própria ROM); convidados macOS com OpenCore.
- **Hardware retrô:** Sound Blaster 16 + AdLib, VGA Cirrus Logic, unidade de disquete, processadores Pentium / 486.
- **Para o seu próprio sistema:** inicialização direta do kernel, imagens de boot brutas, console serial e servidor GDB.
- **Janela da VM:** animação de inicialização, escala (ajustar / 1x / 2x / automática), efeito CRT, tela cheia, uma janela pequena sempre no topo, luzes de status clicáveis, tempo de execução no título e um menu Teclas (Ctrl+Alt+Del, tecla Windows…).
- **Três formas de fechar:** salvar o estado, enviar o sinal de desligamento ou puxar o plugue. Se o QEMU travar, uma tela de erro clássica oferece reiniciar.
- **Instantâneos:** uma árvore de instantâneos para voltar ou excluir, além de instantâneos automáticos agendados. Clone máquinas, amplie discos e use discos VDI / VMDK / VHD / VHDX / IMG diretamente.
- **Compartilhamento:** pastas compartilhadas, envio de arquivos arrastando e área de transferência compartilhada; Adicionais para convidado com scripts de instalação em 10 idiomas.
- **Portabilidade:** pacotes `.retrovm` (clique duplo para abrir), importação/exportação **OVA** para VirtualBox e VMware e importação automática das suas VMs do VirtualBox.
- **Segurança:** criptografia de disco (qcow2 + LUKS) com senha pedida ao iniciar e bloqueio opcional do aplicativo.
- **Agendamentos:** iniciar, desligar, salvar ou tirar instantâneos em horários definidos; o RetroVM pode iniciar ao entrar no sistema e continua na bandeja.
- **Atalhos na área de trabalho** que abrem uma VM diretamente.
- **Gravação:** capturas de tela (PNG), vídeo (WebM) e GIF com um clique.
- **Monitor de atividade** com gráficos ao vivo de CPU, memória e disco de cada VM.
- **Temas:** Platinum, Platinum escuro, Fósforo verde e Alto contraste, além de uma cor de destaque; escolhidos na primeira abertura.
- **10 idiomas** com layout totalmente espelhado para o árabe; o instalador, a linha de comando e os Adicionais para convidado também estão traduzidos, e outros idiomas podem vir como plugins. A opção hebraico na lista não é um idioma, é uma posição: **Free Palestine** 🇵🇸
- **Plugins e loja:** temas, perfis de sistema, pacotes de idioma, ferramentas e correções de interface, listados automaticamente a partir de repositórios do GitHub com o tópico `retrovm-eklenti`. Plugins com código rodam isolados e pedem permissão.
- **Acessibilidade:** uso completo pelo teclado (menus F10), rótulos para leitores de tela, tamanho do texto e ajuda em balões.
- **Linha de comando:** `retrovm` controla as máquinas, incluindo as abertas no aplicativo.
- **Atualizações automáticas** pelo GitHub Releases.

## Capturas de tela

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

Os pacotes prontos para Windows estão na página [Releases](https://github.com/KAEGameLab/kae-retrovm/releases):

- `RetroVM-Kurulum-<versão>.exe` — assistente de instalação (atalho na área de trabalho, atualizações automáticas)
- `RetroVM-Tasinabilir-<versão>.exe` — sem instalação, também roda de um pendrive

Os dois pacotes incluem o QEMU; você não precisa instalar mais nada.

## Primeiros passos

1. Abra o RetroVM e escolha um tema.
2. Clique duas vezes em **Nova VM** na área de trabalho (ou Ctrl+N).
3. Escolha um sistema ou baixe um gratuito com **Baixar um sistema operacional gratuito**.
4. Conclua o assistente e clique duas vezes no ícone da máquina para iniciá-la.
5. Clique na tela para usar a máquina; pressione **Ctrl direito** para liberar o teclado e o mouse.

## Linha de comando

Instale em **Ajuda → Instalar ferramenta de linha de comando**. Nomes de comandos em turco e em inglês funcionam (`list`, `start`, `shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## Desenvolvimento

Requisitos: Node.js 20+ e QEMU no sistema (apenas para desenvolvimento; os pacotes publicados incluem o QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

Para publicar uma nova versão, aumente o número da versão e envie a tag; o GitHub Actions compila os pacotes do Windows e os coloca em Releases:

```bash
npm version major
```

```bash
git push --follow-tags
```

Guia de plugins: [docs/EKLENTI.md](docs/EKLENTI.md) · Todas as decisões de design: [KARARLAR.md](KARARLAR.md)

## Observações

- **Aceleração de hardware:** no Windows, a “Plataforma do Hipervisor do Windows” (WHPX) precisa estar ativada; se não estiver, o RetroVM mostra como ativá-la. O Linux usa KVM e o macOS, Hypervisor.framework.
- **Convidados macOS:** você fornece o carregador de inicialização OpenCore e a chave SMC. A licença da Apple só permite máquinas virtuais macOS em hardware Apple.
- **Macintosh 68k:** você fornece o arquivo ROM do Quadra 800.

## Licença

GPL-2.0 — veja [LICENSE](LICENSE). QEMU, noVNC (MPL-2.0) e Pixelify Sans (OFL-1.1) são distribuídos com suas próprias licenças.
