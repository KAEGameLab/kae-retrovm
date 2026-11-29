#!/bin/sh
# RetroVM pano ajanı (Linux misafir) — by KAE Labs
# Resim ve dosyaları ana makineyle paylaşır (X11: xclip, Wayland: wl-clipboard). Metin panosu spice-vdagent ile çalışır.
# Paylaşım: /mnt/retrovm/Gelen Dosyalar/.pano
DIR="/mnt/retrovm/Gelen Dosyalar/.pano"
LOCAL="$HOME/RetroVM Pano"
LAST_IN=""; LAST_OUT=""
if [ -n "$WAYLAND_DISPLAY" ] && command -v wl-paste >/dev/null 2>&1; then
  get_types() { wl-paste --list-types 2>/dev/null; }
  get_as() { wl-paste --type "$1" 2>/dev/null; }
  set_as() { wl-copy --type "$1"; }
else
  get_types() { xclip -selection clipboard -t TARGETS -o 2>/dev/null; }
  get_as() { xclip -selection clipboard -t "$1" -o 2>/dev/null; }
  set_as() { xclip -selection clipboard -t "$1" -i; }
fi
while true; do
  sleep 1.2
  [ -d "$DIR" ] || continue
  # --- ana makine → misafir ---
  if [ -f "$DIR/gelen.json" ]; then
    IN=$(cat "$DIR/gelen.json")
    if [ "$IN" != "$LAST_IN" ]; then
      LAST_IN="$IN"
      if echo "$IN" | grep -q '"resim"'; then
        set_as image/png < "$DIR/gelen.png"; LAST_OUT=$(md5sum < "$DIR/gelen.png" | cut -d' ' -f1)
      elif echo "$IN" | grep -q '"dosya"'; then
        mkdir -p "$LOCAL"; URIS=""
        for f in "$DIR"/gelen/*; do [ -f "$f" ] || continue; cp -f "$f" "$LOCAL/"; URIS="${URIS}file://$LOCAL/$(basename "$f")
"; done
        printf '%s' "$URIS" | set_as text/uri-list; LAST_OUT="dosya:$URIS"
      fi
    fi
  fi
  # --- misafir → ana makine ---
  TYPES=$(get_types)
  if echo "$TYPES" | grep -qx 'image/png'; then
    get_as image/png > /tmp/.rv-pano.png
    H=$(md5sum < /tmp/.rv-pano.png | cut -d' ' -f1)
    if [ -s /tmp/.rv-pano.png ] && [ "$H" != "$LAST_OUT" ]; then
      LAST_OUT="$H"; cp -f /tmp/.rv-pano.png "$DIR/giden.png"
      printf '{"type":"resim","at":%s000}\n' "$(date +%s)" > "$DIR/giden.json"
    fi
  elif echo "$TYPES" | grep -qx 'text/uri-list'; then
    URIS=$(get_as text/uri-list | grep '^file://' | head -20)
    if [ -n "$URIS" ] && [ "dosya:$URIS" != "$LAST_OUT" ]; then
      LAST_OUT="dosya:$URIS"; rm -rf "$DIR/giden"; mkdir -p "$DIR/giden"; NAMES=""
      echo "$URIS" | while IFS= read -r u; do p=$(printf '%b' "$(echo "${u#file://}" | sed 's/%/\\x/g')"); [ -f "$p" ] && cp -f "$p" "$DIR/giden/"; done
      for f in "$DIR"/giden/*; do [ -f "$f" ] && NAMES="$NAMES\"$(basename "$f" | sed 's/"/\\"/g')\","; done
      printf '{"type":"dosya","files":[%s],"at":%s000}\n' "${NAMES%,}" "$(date +%s)" > "$DIR/giden.json"
    fi
  fi
done
