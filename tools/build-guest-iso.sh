#!/bin/sh
# RetroVM Misafir Eklentileri ISO'sunu oluşturur (derleme makinesinde çalışır, xorriso gerekir).
# Çıktı: vendor/RetroVM-Eklentileri.iso  → paketlemede uygulamanın yanına kopyalanır.
set -e
cd "$(dirname "$0")/.."
WORK=$(mktemp -d)
cp -r guest-additions/. "$WORK/"
echo "Sürücüler indiriliyor..."
curl -fL --retry 3 -o "$WORK/windows/spice-guest-tools.exe" https://www.spice-space.org/download/windows/spice-guest-tools/spice-guest-tools-latest.exe
curl -fL --retry 3 -o "$WORK/windows/virtio-win-guest-tools.exe" https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/stable-virtio/virtio-win-guest-tools.exe
mkdir -p vendor
xorriso -as mkisofs -quiet -J -joliet-long -R -V RETROVM_EKLENTI -o vendor/RetroVM-Eklentileri.iso "$WORK"
rm -r "$WORK"
ls -la vendor/RetroVM-Eklentileri.iso
