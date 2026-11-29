#!/bin/sh
# RetroVM Misafir Eklentileri — Linux kurulumu (by KAE Labs)
# Mesajlar misafirin diline göre ../dil/<dil>.txt dosyasından okunur; yoksa İngilizce.
set -e
DIR=$(cd "$(dirname "$0")/.." && pwd)
LOC=$(echo "${LC_ALL:-${LC_MESSAGES:-${LANG:-en}}}" | cut -d. -f1 | tr _ -)
case "$LOC" in pt*) L=pt-BR ;; *) L=$(echo "$LOC" | cut -d- -f1) ;; esac
[ -f "$DIR/dil/$L.txt" ] || L=en
m() { sed -n "s/^$1=//p" "$DIR/dil/$L.txt"; }
if [ "$(id -u)" != "0" ]; then echo "$(m SUDO) sudo sh $0"; exit 1; fi
PKGS="spice-vdagent qemu-guest-agent davfs2 xclip wl-clipboard"
echo "$(m L1) $PKGS"
if command -v apt-get >/dev/null 2>&1; then
  DEBIAN_FRONTEND=noninteractive apt-get update -q && DEBIAN_FRONTEND=noninteractive apt-get install -y -q $PKGS
elif command -v dnf >/dev/null 2>&1; then dnf install -y $PKGS
elif command -v zypper >/dev/null 2>&1; then zypper --non-interactive install $PKGS
elif command -v pacman >/dev/null 2>&1; then pacman -Sy --noconfirm $PKGS
elif command -v apk >/dev/null 2>&1; then apk add $PKGS
else echo "$(m NOPM) $PKGS"; fi
echo "$(m L2)"
if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now spice-vdagentd 2>/dev/null || true
  systemctl enable --now qemu-guest-agent 2>/dev/null || true
fi
echo "$(m L3)"
mkdir -p /mnt/retrovm
if ! grep -q "10.0.2.100" /etc/fstab 2>/dev/null; then
  echo "http://10.0.2.100/ /mnt/retrovm davfs rw,user,uid=1000,gid=1000,_netdev,auto 0 0" >> /etc/fstab
fi
grep -q "^http://10.0.2.100/" /etc/davfs2/secrets 2>/dev/null || echo 'http://10.0.2.100/ "" ""' >> /etc/davfs2/secrets
mount /mnt/retrovm 2>/dev/null && echo "$(m LOK)" || echo "$(m FAIL)"
echo "$(m L4)"
install -m 755 "$DIR/linux/retrovm-pano.sh" /usr/local/bin/retrovm-pano
mkdir -p /etc/xdg/autostart
printf '[Desktop Entry]\nType=Application\nName=RetroVM Pano\nExec=/usr/local/bin/retrovm-pano\nNoDisplay=true\nX-GNOME-Autostart-enabled=true\n' > /etc/xdg/autostart/retrovm-pano.desktop
echo "$(m LDONE)"
