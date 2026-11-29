// RetroVM — piksel havasında SVG simgeler (kendi çizimlerimiz, marka logosu yok)
const OS_BADGES = {
  windows: { label: 'WIN', color: '#2f6fd6' },
  classicmac: { label: 'MAC', color: '#5a5a5a' },
  linux:   { label: 'LNX', color: '#e0a400' },
  macos:   { label: 'MAC', color: '#8a8a8a' },
  dos:     { label: 'DOS', color: '#2b8a3e' },
  bsd:     { label: 'BSD', color: '#b3261e' },
  other:   { label: 'OS',  color: '#7a4fb5' },
};

function computerIcon(os = 'other', state = 'off') {
  const b = OS_BADGES[os] || OS_BADGES.other;
  const screen = state === 'running' ? '#1d3b8f' : state === 'saved' ? '#5a5a2a' : '#2a2a2a';
  const glow = state === 'running' ? '<rect x="14" y="12" width="36" height="3" fill="#6f8fff" opacity=".7"/>' : '';
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <rect x="8" y="6" width="48" height="38" rx="3" fill="#e8e1cf" stroke="#000"/>
    <rect x="12" y="10" width="40" height="28" fill="${screen}" stroke="#000"/>
    ${glow}
    <rect x="12" y="10" width="40" height="2" fill="#fff" opacity=".15"/>
    <rect x="24" y="44" width="16" height="5" fill="#cfc6b0" stroke="#000"/>
    <rect x="10" y="49" width="44" height="9" rx="1" fill="#e8e1cf" stroke="#000"/>
    <rect x="36" y="52" width="14" height="2" fill="#555"/>
    <circle cx="15" cy="53.5" r="1.5" fill="${state === 'running' ? '#3c3' : '#777'}"/>
    <rect x="30" y="24" width="30" height="13" rx="2" fill="${b.color}" stroke="#000"/>
    <text x="45" y="34" text-anchor="middle" font-family="Verdana, sans-serif" font-size="9" font-weight="bold" fill="#fff">${b.label}</text>
  </svg>`;
}

/**
 * RetroVM logosu: "bilgisayarın içinde bilgisayar" — 32x32 piksel ızgarasında çizilmiş retro monitör.
 * Büyük ekranın içindeki küçük monitör sanal makineyi anlatır.
 */
/** 5x7 piksel harfler (simge varyantı için) */
const PIX_GLYPHS = {
  V: ['1...1', '1...1', '1...1', '1...1', '.1.1.', '.1.1.', '..1..'],
  M: ['1...1', '11.11', '1.1.1', '1.1.1', '1...1', '1...1', '1...1'],
};
function pixText(str, x0, y0, color) {
  let out = ''; let x = x0;
  for (const ch of str) {
    (PIX_GLYPHS[ch] || []).forEach((row, y) => [...row].forEach((c, i) => { if (c === '1') out += `<rect x="${x + i}" y="${y0 + y}" width="1" height="1" fill="${color}"/>`; }));
    x += 6;
  }
  return out;
}

/** variant: 'nested' (ekranın içinde küçük monitör) veya 'vm' (ekranda büyük VM yazısı) */
function logoMark(uid = 'm', variant = 'nested') {
  const px = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  if (variant === 'vm') {
    return logoMark(uid, 'nested')
      .replace(/<!--inner-->[\s\S]*<!--\/inner-->/, pixText('VM', 11, 8, '#ffd23f'));
  }
  return `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <defs><linearGradient id="${uid}scr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3f9e"/><stop offset="1" stop-color="#14205a"/></linearGradient></defs>
    ${px(2, 1, 28, 1, '#000')}${px(1, 2, 1, 21, '#000')}${px(30, 2, 1, 21, '#000')}${px(2, 23, 28, 1, '#000')}
    ${px(2, 2, 28, 21, '#e9e0c9')}${px(2, 2, 28, 1, '#fffaf0')}${px(2, 2, 1, 21, '#fffaf0')}${px(2, 22, 28, 1, '#b9ab88')}${px(29, 2, 1, 21, '#b9ab88')}
    ${px(4, 4, 24, 1, '#8a7f66')}${px(4, 4, 1, 15, '#8a7f66')}${px(4, 19, 24, 1, '#fffaf0')}${px(27, 4, 1, 16, '#fffaf0')}
    <rect x="5" y="5" width="22" height="14" fill="url(#${uid}scr)"/>
    ${[6, 8, 10, 12, 14, 16].map((y) => px(5, y, 22, 1, 'rgba(255,255,255,.06)')).join('')}
    ${px(5, 5, 22, 1, 'rgba(255,255,255,.25)')}
<!--inner-->
    ${px(10, 7, 12, 1, '#ffd23f')}${px(10, 7, 1, 8, '#ffd23f')}${px(21, 7, 1, 8, '#ffd23f')}${px(10, 14, 12, 1, '#ffd23f')}
    ${px(11, 8, 10, 6, '#0b1236')}${px(12, 9, 2, 1, '#7dffa0')}${px(15, 9, 4, 1, '#7dffa0')}${px(12, 11, 3, 1, '#7dffa0')}${px(16, 11, 1, 2, '#ffffff')}
    ${px(14, 15, 4, 1, '#ffd23f')}${px(12, 16, 8, 1, '#ffd23f')}
    <!--/inner-->
    ${px(6, 20, 2, 1, '#3fd16b')}${px(22, 20, 4, 1, '#f08a24')}
    ${px(11, 24, 10, 2, '#000')}${px(12, 24, 8, 2, '#cbbf9f')}
    ${px(5, 26, 22, 1, '#000')}${px(4, 27, 1, 3, '#000')}${px(27, 27, 1, 3, '#000')}${px(5, 30, 22, 1, '#000')}
    ${px(5, 27, 22, 3, '#e9e0c9')}${px(5, 27, 22, 1, '#fffaf0')}${px(5, 29, 22, 1, '#b9ab88')}
    ${px(19, 28, 6, 1, '#55503f')}
  </svg>`;
}
function logoIcon() { return logoMark('s' + Math.random().toString(36).slice(2, 6), 'vm'); }

/** Büyük marka bloğu: logo + "RetroVM" yazısı + "by KAE Labs" */
function brandBlock(size = 120) {
  return `<div class="brand-block">
    <div class="brand-mark" style="width:${size}px;height:${size}px">${logoMark('b' + Math.random().toString(36).slice(2, 6))}</div>
    <div class="brand-word"><span class="r">Retro</span><span class="v">VM</span></div>
    <div class="brand-by">by KAE Labs</div>
  </div>`;
}

function discIcon() {
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
    <circle cx="24" cy="24" r="20" fill="#d9dbe6" stroke="#000"/>
    <circle cx="24" cy="24" r="18" fill="url(#g)"/>
    <defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#b9c4ff"/><stop offset=".8" stop-color="#ffd7f5"/><stop offset="1" stop-color="#c8f1ff"/></radialGradient></defs>
    <circle cx="24" cy="24" r="5" fill="#eee" stroke="#000"/>
    <circle cx="24" cy="24" r="2" fill="#5f6b9c"/>
  </svg>`;
}

function newVmIcon() {
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <rect x="5" y="5" width="34" height="26" rx="2" fill="#e8e1cf" stroke="#000"/>
    <rect x="8" y="8" width="28" height="19" fill="#2a2a2a" stroke="#000"/>
    <rect x="12" y="35" width="20" height="6" fill="#e8e1cf" stroke="#000"/>
    <circle cx="37" cy="35" r="9" fill="#3c3" stroke="#000"/>
    <path d="M37 30 v10 M32 35 h10" stroke="#fff" stroke-width="2.5"/>
  </svg>`;
}

/** OStore: rafta dizili yazılım kutuları */
function ostoreIcon() {
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <rect x="3" y="40" width="42" height="4" fill="#8b5a2b" stroke="#000"/>
    <rect x="6" y="14" width="11" height="26" fill="#e95420" stroke="#000"/><rect x="8" y="18" width="7" height="3" fill="#fff"/>
    <rect x="18" y="10" width="11" height="30" fill="#3355aa" stroke="#000"/><rect x="20" y="14" width="7" height="3" fill="#fff"/>
    <rect x="30" y="17" width="12" height="23" fill="#f2ca30" stroke="#000"/><rect x="32" y="21" width="8" height="3" fill="#000"/>
    <circle cx="36" cy="32" r="4" fill="#cfd6ff" stroke="#000"/><circle cx="36" cy="32" r="1" fill="#000"/>
  </svg>`;
}
function storeIcon() {
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <path d="M6 16 L24 8 L42 16 L42 38 L24 46 L6 38 Z" fill="#e8c27a" stroke="#000"/>
    <path d="M6 16 L24 24 L42 16 M24 24 V46" fill="none" stroke="#000"/>
    <path d="M6 16 L24 24 L24 46 L6 38 Z" fill="#d1a85c"/>
    <path d="M15 12 L33 20 V27 L29 25 V21 L11 13 Z" fill="#fff6" stroke="#000"/>
    <rect x="28" y="30" width="10" height="7" fill="#3355aa" stroke="#000"/><path d="M30 33 h6" stroke="#ffd23f"/>
  </svg>`;
}
function trashIcon() {
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <rect x="10" y="10" width="28" height="5" fill="#ccc" stroke="#000"/>
    <rect x="19" y="7" width="10" height="3" fill="#ccc" stroke="#000"/>
    <path d="M12 15 h24 l-2 28 h-20 z" fill="#ddd" stroke="#000"/>
    <path d="M18 19 v20 M24 19 v20 M30 19 v20" stroke="#888"/>
  </svg>`;
}

function snapshotIcon() {
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <rect x="5" y="14" width="38" height="26" rx="3" fill="#bbb" stroke="#000"/>
    <rect x="15" y="9" width="14" height="6" fill="#999" stroke="#000"/>
    <circle cx="24" cy="27" r="9" fill="#333" stroke="#000"/>
    <circle cx="24" cy="27" r="5" fill="#5f6b9c"/>
    <rect x="35" y="17" width="5" height="3" fill="#ff5"/>
  </svg>`;
}

function toolIcon(kind) {
  const p = {
    play:  '<path d="M4 2 L13 8 L4 14 Z" fill="#2a2"/>',
    pause: '<rect x="3" y="2" width="4" height="12" fill="#333"/><rect x="9" y="2" width="4" height="12" fill="#333"/>',
    stop:  '<rect x="3" y="3" width="10" height="10" fill="#c22"/>',
    reset: '<path d="M8 3 a5 5 0 1 0 5 5" fill="none" stroke="#333" stroke-width="2"/><path d="M8 0 L12 3 L8 6 Z" fill="#333"/>',
    snap:  '<rect x="1" y="4" width="14" height="10" rx="1" fill="#999" stroke="#000"/><circle cx="8" cy="9" r="3" fill="#333"/>',
    disc:  '<circle cx="8" cy="8" r="7" fill="#cfd6ff" stroke="#000"/><circle cx="8" cy="8" r="2" fill="#fff" stroke="#000"/>',
    full:  '<path d="M1 5 V1 H5 M11 1 H15 V5 M15 11 V15 H11 M5 15 H1 V11" fill="none" stroke="#000" stroke-width="2"/>',
    gear:  '<circle cx="8" cy="8" r="5" fill="#bbb" stroke="#000"/><circle cx="8" cy="8" r="2" fill="#fff" stroke="#000"/>',
    pip:   '<rect x="1" y="2" width="14" height="11" fill="#fff" stroke="#000"/><rect x="8" y="8" width="6" height="4" fill="#36c" stroke="#000"/>',
    rec:   '<circle cx="8" cy="8" r="6" fill="#fff" stroke="#000"/><circle cx="8" cy="8" r="3.5" fill="#d22"/>',
  }[kind] || '';
  return `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">${p}</svg>`;
}

const LABEL_COLORS = { yok: null, kirmizi: '#e0443a', turuncu: '#f08a24', sari: '#f2d22e', yesil: '#3fa34d', mavi: '#3d7be0', mor: '#8a56c8', gri: '#8c8c8c' };
const LABEL_NAMES = { yok: 'Yok', kirmizi: 'Kırmızı', turuncu: 'Turuncu', sari: 'Sarı', yesil: 'Yeşil', mavi: 'Mavi', mor: 'Mor', gri: 'Gri' };

function folderIcon(color) {
  const c = color || '#a9b6e6';
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <path d="M4 12 h14 l3 4 h23 v26 h-40 z" fill="${c}" stroke="#000"/>
    <path d="M4 18 h40" stroke="#000" opacity=".5"/>
    <path d="M5 17 h38" stroke="#fff" opacity=".6"/>
  </svg>`;
}
function warnIcon() {
  return `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <path d="M20 3 L38 36 H2 Z" fill="#ffd400" stroke="#000"/>
    <rect x="18" y="13" width="4" height="13" fill="#000"/><rect x="18" y="29" width="4" height="4" fill="#000"/>
  </svg>`;
}
function stopIcon() {
  return `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">
    <path d="M12 2 H28 L38 12 V28 L28 38 H12 L2 28 V12 Z" fill="#d22" stroke="#000"/>
    <path d="M13 13 L27 27 M27 13 L13 27" stroke="#fff" stroke-width="4"/>
  </svg>`;
}

/** Uygulama simgesi varyantları (Q148) */
function appIconSvg(variant = 'klasik') {
  let s = logoMark('ai' + variant, 'vm'); // her varyantın degrade kimliği ayrı olsun
  const swap = (pairs) => { for (const [a, b] of pairs) s = s.split(a).join(b); };
  if (variant === 'karanlik') swap([['#e9e0c9', '#3a3f4b'], ['#fffaf0', '#5a6070'], ['#b9ab88', '#23262e'], ['#8a7f66', '#15171c'], ['#cbbf9f', '#2c3038'], ['#55503f', '#9aa3b5']]);
  if (variant === 'fosfor') swap([['#2a3f9e', '#062612'], ['#14205a', '#000'], ['#ffd23f', '#3dff6e']]);
  if (variant === 'amber') swap([['#2a3f9e', '#2a1600'], ['#14205a', '#0c0600'], ['#ffd23f', '#ffb000'], ['#e9e0c9', '#d8c7a4']]);
  return s;
}
window.RVIcons = { appIconSvg, ostoreIcon, storeIcon, logoMark, brandBlock, folderIcon, warnIcon, stopIcon, LABEL_COLORS, LABEL_NAMES, computerIcon, logoIcon, discIcon, newVmIcon, trashIcon, snapshotIcon, toolIcon, OS_BADGES };
