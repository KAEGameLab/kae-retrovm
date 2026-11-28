#!/bin/sh
# RetroVM Misafir Eklentileri — Linux kurulumu (by KAE Labs)
set -e
if [ "$(id -u)" != "0" ]; then echo "Lütfen sudo ile çalıştırın: sudo sh $0"; exit 1; fi
PKGS="spice-vdagent qemu-guest-agent davfs2"
echo "[1/3] Paketler kuruluyor: $PKGS"
if command -v apt-get >/dev/null 2>&1; then
  DEBIAN_FRONTEND=noninteractive apt-get update -q && DEBIAN_FRONTEND=noninteractive apt-get install -y -q $PKGS
elif command -v dnf >/dev/null 2>&1; then dnf install -y $PKGS
elif command -v zypper >/dev/null 2>&1; then zypper --non-interactive install $PKGS
elif command -v pacman >/dev/null 2>&1; then pacman -Sy --noconfirm spice-vdagent qemu-guest-agent davfs2
elif command -v apk >/dev/null 2>&1; then apk add spice-vdagent qemu-guest-agent davfs2
else echo "Paket yöneticisi bulunamadı; $PKGS paketlerini elle kurun."; fi
echo "[2/3] Servisler açılıyor"
if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now spice-vdagentd 2>/dev/null || true
  systemctl enable --now qemu-guest-agent 2>/dev/null || true
fi
echo "[3/3] Paylaşılan klasörler /mnt/retrovm altına bağlanıyor"
mkdir -p /mnt/retrovm
if ! grep -q "10.0.2.100" /etc/fstab 2>/dev/null; then
  echo "http://10.0.2.100/ /mnt/retrovm davfs rw,user,uid=1000,gid=1000,_netdev,auto 0 0" >> /etc/fstab
fi
grep -q "^http://10.0.2.100/" /etc/davfs2/secrets 2>/dev/null || echo 'http://10.0.2.100/ "" ""' >> /etc/davfs2/secrets
mount /mnt/retrovm 2>/dev/null && echo "Tamam: paylaşımlar /mnt/retrovm içinde." || echo "Bağlanamadı; VM ağının NAT olduğundan emin olun."
echo "Kurulum bitti. Oturumu kapatıp açın veya yeniden başlatın."
