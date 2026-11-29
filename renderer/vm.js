// RetroVM — VM ekran penceresi (çerçevesiz Electron penceresi, Platinum başlık çubuğu, noVNC ile QEMU ekranı)
(() => {
  const I = window.RVIcons;
  const { $, $$, h, esc, fmtRam, dialog } = window.RVUI;
  const api = window.retrovm;
  const id = new URLSearchParams(location.search).get('id');
  let vm = null; let rfb = null; let info = null; let state = 'off'; let thumbTimer = null; let scale = 'fit'; let host = {};

  // ---------- Başlık çubuğu (Mac tarzı: kapatma kutusu solda) ----------
  function buildTitle() {
    $('#tb').replaceWith(h(window.RVUI.titlebarHtml(`${vm.name} — RetroVM`)));
    const tb = $('.titlebar');
    $('.close', tb).addEventListener('click', () => requestClose());
    $('.zoom', tb).addEventListener('click', () => api.win('zoom'));
    $('.collapse', tb).addEventListener('click', () => api.win('minimize'));
    tb.addEventListener('dblclick', () => api.win('zoom'));
    document.title = `${vm.name} — RetroVM`;
  }
  let startedAt = null;
  function uptime() {
    if (!startedAt) return '';
    const m = Math.floor((Date.now() - startedAt) / 60000);
    return m < 1 ? window.t('1 dk’dan az') : m < 60 ? window.t('{a} dk', { a: m }) : window.t('{a} sa {b} dk', { a: Math.floor(m / 60), b: m % 60 });
  }
  function setTitle() {
    if (state === 'running' || state === 'paused') startedAt = startedAt || (info && info.startedAt) || Date.now(); else startedAt = null;
    const st = window.t({ running: 'Çalışıyor', paused: 'Duraklatıldı', off: 'Kapalı', saved: 'Kaydedildi' }[state] || state);
    const up = uptime();
    const el = $('.titlebar .title'); el.setAttribute('data-notr', '');
    el.textContent = `${vm.name} [${up ? `${st} · ${up}` : st}] — RetroVM`;
  }
  setInterval(() => { if (vm && startedAt) setTitle(); }, 30000);

  // ---------- Kapatma: 3 seçenekli diyalog ----------
  async function requestClose() {
    if (state !== 'running' && state !== 'paused') return api.win('close');
    const canSave = (vm.disks || []).every((d) => d.format === 'qcow2');
    const r = await dialog({
      icon: 'vm', title: `“${vm.name}” kapatılsın mı?`, text: 'Sanal makineye ne yapmak istersiniz?',
      choices: [
        { value: 'save', label: 'Durumu kaydet', desc: canSave ? 'Makine olduğu gibi dondurulur; sonra kaldığı yerden devam eder.' : '(Yalnızca qcow2 disklerle kullanılabilir.)' },
        { value: 'acpi', label: 'Kapatma sinyali gönder', desc: 'İşletim sistemine “kapan” denir; açık dosyalar güvenle kaydedilir.' },
        { value: 'off', label: 'Fişi çek', desc: 'Anında kapatır. Kaydedilmemiş veriler kaybolabilir.' },
      ].filter((c) => c.value !== 'save' || canSave),
      buttons: [{ label: 'Vazgeç', value: 'cancel', cancel: true }, { label: 'Tamam', value: 'ok', default: true }],
    });
    if (r.button !== 'ok') return;
    try {
      if (r.choice === 'save') { showMsg('Durum kaydediliyor…'); await sendThumb(); await api.saveState(id); api.win('close'); }
      if (r.choice === 'acpi') { await api.acpiShutdown(id); showMsg('Kapatma sinyali gönderildi. İşletim sistemi kapanıyor…', [{ label: 'Fişi çek', fn: () => api.powerOff(id) }]); }
      if (r.choice === 'off') { await sendThumb(); await api.powerOff(id); api.win('close'); }
    } catch (e) { hideMsg(); dialog({ icon: 'stop', title: 'İşlem başarısız', text: e.message }); }
  }

  // ---------- Araç çubuğu ----------
  const TOOLS = [
    ['power', 'play', 'Başlat'], ['pause', 'pause', 'Duraklat'], ['acpi', 'stop', 'Kapat'], ['reset', 'reset', 'Sıfırla'], '|',
    ['snap', 'snap', 'Anlık görüntü'], ['rec', 'rec', 'Kayıt'], ['iso', 'disc', 'CD/ISO'], ['usb', 'gear', 'USB'], ['cad', 'gear', 'Tuşlar'], '|',
    ['scale', 'full', 'Ölçek: Sığdır'], ['crt', 'gear', 'CRT'], ['pip', 'pip', 'Küçük pencere'], ['full', 'full', 'Tam ekran'],
  ];
  function buildToolbar() {
    const bar = $('#toolbar');
    bar.innerHTML = TOOLS.map((t) => (t === '|' ? '<span class="sep"></span>' : `<span class="tbtn ${['snap', 'rec', 'usb', 'cad', 'crt', 'pip', 'full', 'reset'].includes(t[0]) ? 'minor' : ''}" data-t="${t[0]}" title="${t[2]}">${I.toolIcon(t[1])}<span>${t[2]}</span></span>`)).join('');
    bar.addEventListener('click', async (e) => {
      const b = e.target.closest('.tbtn'); if (!b || b.classList.contains('disabled')) return;
      RVSound.play('click');
      try {
        switch (b.dataset.t) {
          case 'power': return state === 'paused' ? api.resumeVM(id) : state === 'running' ? null : boot();
          case 'pause': return state === 'paused' ? api.resumeVM(id) : api.pauseVM(id);
          case 'acpi': return requestClose();
          case 'reset': { const r = await dialog({ title: 'Sanal makine sıfırlansın mı?', text: 'Bilgisayarın reset düğmesine basmak gibidir; kaydedilmemiş veriler kaybolur.', buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Sıfırla', value: 'yes', default: true }] }); if (r.button === 'yes') api.resetVM(id); return; }
          case 'snap': return takeSnapshot();
          case 'rec': return recMenu(b);
          case 'iso': return isoMenu(b);
          case 'usb': return usbMenu(b);
          case 'cad': return keysMenu(b);
          case 'scale': return cycleScale();
          case 'crt': return filterMenu(b);
          case 'pip': return api.win('pip');
          case 'full': return document.fullscreenElement ? document.exitFullscreen() : $('#screen').requestFullscreen();
        }
      } catch (err) { dialog({ icon: 'stop', title: 'İşlem başarısız', text: err.message }); }
    });
  }
  function updateToolbar() {
    const on = state === 'running' || state === 'paused';
    const t = (k) => $(`.tbtn[data-t=${k}]`);
    t('power').classList.toggle('disabled', state === 'running');
    $('span', t('power')).textContent = state === 'paused' ? 'Devam' : 'Başlat';
    ['pause', 'acpi', 'reset', 'snap', 'rec', 'iso', 'usb', 'cad'].forEach((k) => t(k).classList.toggle('disabled', !on));
    $('span', t('pause')).textContent = state === 'paused' ? 'Devam' : 'Duraklat';
    $('span', t('scale')).textContent = 'Ölçek: ' + { fit: 'Sığdır', 1: '1x', 2: '2x', auto: 'Otomatik' }[scale] + (zoom > 1 ? ` · ${window.t('%{a}', { a: Math.round(zoom * 100) })}` : '');
    setTitle(); updateStatus();
  }
  function popup(anchor, items) {
    const dd = h('<div class="dropdown show"></div>');
    const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, top: anchor.y, bottom: anchor.y - 2 }; Object.assign(dd.style, { left: r.left + 'px', top: r.bottom + 2 + 'px' });
    items.forEach((it) => {
      if (it === '-') return dd.appendChild(h('<div class="sep"></div>'));
      const el = h(`<div class="item ${it.disabled ? 'disabled' : ''}"><span>${esc(it.label)}</span></div>`);
      el.addEventListener('mouseup', () => { dd.remove(); if (!it.disabled) it.fn(); }); dd.appendChild(el);
    });
    document.body.appendChild(dd);
    if (dd.getBoundingClientRect().bottom > innerHeight) dd.style.top = Math.max(0, r.top - dd.offsetHeight - 2) + 'px'; // altta yer yoksa yukarı aç
    const over = dd.getBoundingClientRect().right - innerWidth; if (over > 0) dd.style.left = Math.max(0, r.left - over - 4) + 'px';
    setTimeout(() => addEventListener('mousedown', function rm(e) { if (!dd.contains(e.target)) { dd.remove(); removeEventListener('mousedown', rm); } }), 0);
  }
  function isoMenu(anchor) {
    popup(anchor, [
      { label: vm.iso ? `Takılı: ${vm.iso.split(/[\\/]/).pop()}` : 'Sürücü boş', disabled: true }, '-',
      { label: 'ISO seç ve tak…', fn: async () => { const f = await api.pickFile('iso'); if (f) { await api.changeIso(id, f); vm.iso = f; } } },
      { label: 'Çıkar', disabled: !vm.iso, fn: async () => { await api.changeIso(id, ''); vm.iso = ''; } }, '-',
      { label: 'Misafir Eklentilerini Tak', fn: async () => {
        try {
          vm.iso = await api.insertGuestAdditions(id);
          dialog({ icon: 'vm', title: 'Misafir Eklentileri takıldı', text: vm.os === 'windows' ? 'Misafirde CD sürücüsünü açın ve windows\\RetroVM-Kur.cmd dosyasını “Yönetici olarak çalıştır” ile başlatın.' : 'Misafirde terminal açıp CD içindeki linux/retrovm-kur.sh betiğini sudo ile çalıştırın.' });
        } catch (e) { dialog({ icon: 'stop', title: 'Takılamadı', text: e.message }); }
      } },
    ]);
  }
  // Ana bilgisayarın yakaladığı tuş birleşimleri (Win, Alt+Tab…) için "Tuşlar" menüsü
  const K = { ctrl: [0xffe3, 'ControlLeft'], alt: [0xffe9, 'AltLeft'], del: [0xffff, 'Delete'], win: [0xffeb, 'MetaLeft'], tab: [0xff09, 'Tab'], esc: [0xff1b, 'Escape'], f4: [0xffc1, 'F4'], prt: [0xff61, 'PrintScreen'], f1: [0xffbe, 'F1'], f2: [0xffbf, 'F2'], f7: [0xffc4, 'F7'], bsp: [0xff08, 'Backspace'] };
  // Q158: kendi kombinasyonlar için tüm F tuşları, harfler, rakamlar ve birkaç özel tuş
  for (let i = 1; i <= 12; i++) K['f' + i] = [0xffbe + i - 1, 'F' + i];
  for (let c = 97; c <= 122; c++) K[String.fromCharCode(c)] = [c, 'Key' + String.fromCharCode(c - 32)];
  for (let d = 0; d <= 9; d++) K[String(d)] = [0x30 + d, 'Digit' + d];
  Object.assign(K, { shift: [0xffe1, 'ShiftLeft'], enter: [0xff0d, 'Enter'], space: [0x20, 'Space'] });
  function combo(...names) {
    if (!rfb) return;
    names.forEach((n) => rfb.sendKey(K[n][0], K[n][1], true));
    names.slice().reverse().forEach((n) => rfb.sendKey(K[n][0], K[n][1], false));
    rfb.focus();
  }
  function keysMenu(anchor) {
    popup(anchor, [
      { label: 'Ctrl+Alt+Del', fn: () => rfb && rfb.sendCtrlAltDel() },
      { label: 'Windows tuşu', fn: () => combo('win') },
      { label: 'Alt+Tab', fn: () => combo('alt', 'tab') },
      { label: 'Alt+F4', fn: () => combo('alt', 'f4') },
      { label: 'Ctrl+Esc', fn: () => combo('ctrl', 'esc') },
      { label: 'Print Screen', fn: () => combo('prt') }, '-',
      { label: 'Ctrl+Alt+F1 (Linux konsol 1)', fn: () => combo('ctrl', 'alt', 'f1') },
      { label: 'Ctrl+Alt+F2 (Linux konsol 2)', fn: () => combo('ctrl', 'alt', 'f2') },
      { label: 'Ctrl+Alt+F7 (Linux masaüstü)', fn: () => combo('ctrl', 'alt', 'f7') },
      { label: 'Ctrl+Alt+Backspace', fn: () => combo('ctrl', 'alt', 'bsp') },
      ...(customKeys().length ? ['-', ...customKeys().map((c) => ({ label: c.label, fn: () => combo(...c.keys) }))] : []),
      '-', { label: 'Kendi kombinasyonum…', fn: () => customKeyDialog() },
    ]);
  }
  // Q158: kullanıcının kaydettiği tuş kombinasyonları (tüm VM'lerde ortak, settings.customKeys)
  let appSettings = {};
  const customKeys = () => (appSettings.customKeys || []).filter((c) => (c.keys || []).every((k) => K[k]));
  const KEYNAME = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', win: 'Win', esc: 'Esc', tab: 'Tab', bsp: 'Backspace', del: 'Delete', prt: 'Print Screen' };
  const keyLabel = (k) => KEYNAME[k] || k.toUpperCase();
  function keyFromEvent(e) {
    const m = { Control: 'ctrl', Alt: 'alt', Shift: 'shift', Meta: 'win', OS: 'win', Escape: 'esc', Tab: 'tab', Backspace: 'bsp', Delete: 'del', PrintScreen: 'prt', Enter: 'enter', ' ': 'space' };
    let k = m[e.key] || (/^F\d{1,2}$/.test(e.key) ? e.key.toLowerCase() : e.key.length === 1 ? e.key.toLowerCase() : null);
    return k && K[k] ? k : null;
  }
  async function customKeyDialog() {
    const keys = [];
    const html = `<div class="hint">${esc(t('Göndermek istediğiniz tuşlara sırayla basın (en fazla 4). Kaydedince menüde görünür.'))}</div><div class="ck-show" style="margin:10px 0;padding:8px;border:1px solid #000;background:#fff;min-height:20px;font-weight:bold" data-notr>—</div>
      <div class="row"><label style="width:60px">${esc(t('Ad:'))}</label><input class="field" data-in="label" placeholder="${esc(t('ör. Ctrl+Alt+F3'))}"></div>
      ${customKeys().length ? `<div class="hint" style="margin-top:6px">${esc(t('Kayıtlı:'))} <span data-notr>${customKeys().map((c) => esc(c.label)).join(' · ')}</span> <a href="#" class="ck-clear">${esc(t('hepsini sil'))}</a></div>` : ''}`;
    const onKey = (e) => {
      if (e.target.matches && e.target.matches('input')) return;
      e.preventDefault(); e.stopPropagation(); const k = keyFromEvent(e); if (!k || keys.includes(k) || keys.length >= 4) return;
      keys.push(k); const s = $('.ck-show'); if (s) s.textContent = keys.map(keyLabel).join('+'); const l = $('[data-in=label]'); if (l && !l.dataset.touched) l.value = keys.map(keyLabel).join('+');
    };
    addEventListener('keydown', onKey, true);
    setTimeout(() => { const l = $('[data-in=label]'); if (l) { l.addEventListener('input', () => { l.dataset.touched = 1; }); l.blur(); } const c = $('.ck-clear'); if (c) c.addEventListener('click', async (e) => { e.preventDefault(); appSettings = await api.setSettings({ customKeys: [] }); c.parentElement.remove(); }); }, 50);
    const r = await dialog({ icon: 'none', title: 'Kendi tuş kombinasyonum', html, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Kaydet ve gönder', value: 'ok', default: true }] });
    removeEventListener('keydown', onKey, true);
    if (r.button !== 'ok' || !keys.length) return;
    const label = (r.inputs.label || '').trim() || keys.map(keyLabel).join('+');
    appSettings = await api.setSettings({ customKeys: [...(appSettings.customKeys || []).filter((c) => c.label !== label), { label, keys }].slice(-12) });
    combo(...keys);
  }
  // ---------- Q173: yeni USB cihazı takılınca sor ----------
  async function attachUsb(d) {
    try { await api.usbAttach(id, d); toast(t('{a} bağlandı', { a: d.name })); } catch (err) { dialog({ icon: 'stop', title: 'USB cihazı bağlanamadı', text: err.message + (navigator.platform.startsWith('Win') ? '\n\n' + t('Windows’ta USB aktarımı için cihazın WinUSB sürücüsüyle kullanılması gerekebilir (ör. Zadig aracıyla).') : '') }); }
  }
  if (api.onUsbNew) api.onUsbNew(async (d) => {
    if (!(state === 'running' || state === 'paused')) return;
    const r = await dialog({ icon: 'vm', title: t('Yeni USB cihazı: {a}', { a: d.name }), text: t('“{a}” sanal makinesine bağlansın mı? Bağlanınca bu bilgisayarda kullanılamaz.', { a: vm.name }),
      choices: [{ value: 'once', label: 'Yalnızca bu sefer' }, { value: 'always', label: 'Bu cihaz takılınca hep bu makineye bağla' }],
      buttons: [{ label: 'Bir daha sorma', value: 'ignore' }, { label: 'Hayır', value: 'no', cancel: true }, { label: 'Bağla', value: 'yes', default: true }] });
    if (r.button === 'ignore') return api.usbIgnore(d.vendorId + ':' + d.productId);
    if (r.button !== 'yes') return;
    if (r.choice === 'always') { const usb = { ...(vm.usb || {}), devices: [...((vm.usb || {}).devices || []).filter((x) => !(x.vendorId === d.vendorId && x.productId === d.productId)), { name: d.name, vendorId: d.vendorId, productId: d.productId, auto: true }] }; vm.usb = usb; await api.updateVM(id, { usb }); }
    attachUsb(d);
  });
  // ---------- Q172: misafirden gelen resim/dosya ----------
  if (api.onPanoIn) api.onPanoIn((p) => {
    if (p.type === 'resim') return toast(t('Misafirdeki resim panonuza kopyalandı'));
    if (p.type === 'dosya') dialog({ icon: 'vm', title: t('Misafirden {a} dosya kopyalandı', { a: p.files.length }), text: p.files.slice(0, 8).join('\n') + (p.files.length > 8 ? '\n…' : ''), buttons: [{ label: 'Kapat', value: 'no', cancel: true }, { label: 'Klasörü aç', value: 'open', default: true }] }).then((r) => { if (r.button === 'open') api.panoOpenOut(id); });
  });
  function toast(text) {
    const el = h(`<div class="vm-toast" role="status">${esc(text)}</div>`); document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3200);
  }
  // ---------- Q174: gamepad → klavye eşleştirme (DOS / Win9x oyunları) ----------
  const GP_CONTROLS = [['up', 'Yukarı'], ['down', 'Aşağı'], ['left', 'Sol'], ['right', 'Sağ'], ['a', 'A'], ['b', 'B'], ['x', 'X'], ['y', 'Y'], ['lb', 'LB'], ['rb', 'RB'], ['start', 'Start'], ['select', 'Select / Back']];
  const GP_DEFAULT = { up: 'up', down: 'down', left: 'left', right: 'right', a: 'ctrl', b: 'alt', x: 'space', y: 'shift', lb: 'pgup', rb: 'pgdn', start: 'enter', select: 'esc' };
  Object.assign(K, { up: [0xff52, 'ArrowUp'], down: [0xff54, 'ArrowDown'], left: [0xff51, 'ArrowLeft'], right: [0xff53, 'ArrowRight'], pgup: [0xff55, 'PageUp'], pgdn: [0xff56, 'PageDown'] });
  const gpMap = () => ({ ...GP_DEFAULT, ...((vm.gamepad && vm.gamepad.map) || {}) });
  let gpPrev = {}; let gpTimer = null;
  function gpLoop() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (rfb && pads.length && vm.gamepad && vm.gamepad.on && document.hasFocus()) {
      const g = pads[0]; const ax = g.axes || []; const bt = (i) => !!(g.buttons[i] && g.buttons[i].pressed);
      const now = { up: bt(12) || ax[1] < -0.5, down: bt(13) || ax[1] > 0.5, left: bt(14) || ax[0] < -0.5, right: bt(15) || ax[0] > 0.5, a: bt(0), b: bt(1), x: bt(2), y: bt(3), lb: bt(4), rb: bt(5), select: bt(8), start: bt(9) };
      const m = gpMap();
      for (const k of Object.keys(now)) if (!!now[k] !== !!gpPrev[k] && K[m[k]]) rfb.sendKey(K[m[k]][0], K[m[k]][1], !!now[k]);
      gpPrev = now;
    }
    gpTimer = requestAnimationFrame(gpLoop);
  }
  addEventListener('gamepadconnected', () => { if (!gpTimer) gpLoop(); if (vm && !vm.gamepad) toast(t('Gamepad bağlandı · eşleştirme için sağ tık → Gamepad…')); });
  async function gamepadDialog() {
    const m = gpMap(); const KEYS = Object.keys(K).filter((k) => k.length > 1 || /[a-z0-9]/.test(k));
    const html = `<div class="row"><label style="width:auto"><input type="checkbox" data-in="on" ${vm.gamepad && vm.gamepad.on ? 'checked' : ''}> ${esc(t('Gamepad tuşlarını klavye tuşlarına çevir'))}</label></div>
      <div class="hint">${esc(t('DOS ve Windows 9x oyunları gamepad tanımaz; tuşlar klavye olarak gönderilir. Modern sistemlerde gamepad’i USB menüsünden doğrudan bağlayabilirsiniz.'))}</div>
      <div class="gp-grid">${GP_CONTROLS.map(([c, n]) => `<label>${esc(t(n))}</label><select class="field" data-in="k_${c}">${KEYS.map((k) => `<option value="${k}" ${m[c] === k ? 'selected' : ''} data-notr>${esc((KEYNAME[k] || k).replace(/^./, (x) => x.toUpperCase()))}</option>`).join('')}</select>`).join('')}</div>
      <div class="hint gp-state">${navigator.getGamepads && [...navigator.getGamepads()].some(Boolean) ? esc(t('Gamepad algılandı.')) : esc(t('Gamepad algılanmadı — bir düğmesine basın.'))}</div>`;
    const r = await dialog({ icon: 'none', title: 'Gamepad eşleştirme', html, buttons: [{ label: 'Varsayılan', value: 'def' }, { label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Kaydet', value: 'ok', default: true }] });
    if (r.button === 'def') { vm.gamepad = { on: true, map: {} }; await api.updateVM(id, { gamepad: vm.gamepad }); return; }
    if (r.button !== 'ok') return;
    const map = {}; for (const [c] of GP_CONTROLS) if (r.inputs['k_' + c] && r.inputs['k_' + c] !== GP_DEFAULT[c]) map[c] = r.inputs['k_' + c];
    vm.gamepad = { on: !!r.inputs.on, map }; await api.updateVM(id, { gamepad: vm.gamepad });
    if (vm.gamepad.on && !gpTimer) gpLoop();
  }
  // Q179: ekran filtreleri
  const FILTERS = [['', 'Yok (keskin pikseller)'], ['crt', 'CRT'], ['crt-plus', 'CRT gelişmiş (eğrilik + parlama)'], ['smooth', 'Yumuşatma (bilinear)'], ['lcd', 'LCD ızgara'], ['gameboy', 'Game Boy yeşili']];
  const curFilter = () => (vm.display && (vm.display.filter ?? (vm.display.crt ? 'crt' : ''))) || '';
  function applyFilter() {
    const sc = $('#screen'); const f = curFilter();
    sc.classList.remove('crt', 'crt-plus', 'f-smooth', 'f-lcd', 'f-gameboy');
    if (f === 'crt') sc.classList.add('crt');
    if (f === 'crt-plus') sc.classList.add('crt', 'crt-plus');
    if (f === 'smooth') sc.classList.add('f-smooth');
    if (f === 'lcd') sc.classList.add('f-lcd');
    if (f === 'gameboy') sc.classList.add('f-gameboy');
    const d = vm.display || {};
    sc.style.setProperty('--curve', ((d.curve ?? 5) / 10).toFixed(2)); sc.style.setProperty('--glow', ((d.glow ?? 5) / 10).toFixed(2));
  }
  function filterMenu(anchor) {
    popup(anchor, FILTERS.map(([k, n]) => ({ label: `${curFilter() === k ? '✓ ' : ''}${t(n)}`, fn: async () => { vm.display = { ...(vm.display || {}), filter: k, crt: k === 'crt' || k === 'crt-plus' }; applyFilter(); await api.updateVM(id, { display: vm.display }); } })));
  }
  // Q186: hazır çözünürlükler
  const RESOLUTIONS = [[640, 480], [800, 600], [1024, 768], [1280, 720], [1280, 1024], [1920, 1080]];
  function resMenu(anchor) {
    const d = vm.display || {}; const cur = d.xres ? `${d.xres}×${d.yres}` : '';
    popup(anchor, [
      { label: t('Çözünürlük (misafir destekliyorsa)'), disabled: true },
      ...RESOLUTIONS.map(([w, hh]) => ({ label: `${cur === `${w}×${hh}` ? '✓ ' : ''}${w}×${hh}`, fn: () => setResolution(w, hh) })),
      '-', { label: `${!cur ? '✓ ' : ''}${t('Misafir seçsin')}`, fn: () => setResolution(0, 0) },
    ]);
  }
  async function setResolution(w, hh) {
    const display = { ...(vm.display || {}), xres: w || null, yres: hh || null };
    vm.display = display; await api.updateVM(id, { display });
    const live = (display.vga === 'virtio' || display.vga === 'virtio-gpu') && rfb && w;
    if (w) { scale = '1'; applyScale && applyScale(); api.win && api.win('fit', { w, h: hh + 90 }); }
    if (!live && (state === 'running' || state === 'paused')) dialog({ icon: 'vm', title: t('{a}×{b} seçildi', { a: w || '—', b: hh || '—' }), text: w ? 'Ekran kartına bu çözünürlük önerilir; makine yeniden başlatılınca geçerli olur. Misafirin içinden de seçebilirsiniz.' : 'Çözünürlüğü yeniden misafir seçecek (yeniden başlatınca).' });
  }
  // Q185: ses düzeyi paneli
  function volumePanel(anchor) {
    document.querySelectorAll('.vol-panel').forEach((x) => x.remove());
    const v = vm.volume === undefined ? 100 : vm.volume;
    const p = h(`<div class="dropdown show vol-panel" style="padding:8px 10px;width:190px"><div style="display:flex;align-items:center;gap:6px"><span aria-hidden="true">🔈</span><input type="range" min="0" max="100" step="5" value="${v}" aria-label="${esc(t('Ses düzeyi'))}" style="flex:1"><span class="vol-v" data-notr>${v}%</span></div>
      <label style="display:flex;gap:4px;margin-top:6px"><input type="checkbox" class="vol-mute" ${vm.muted ? 'checked' : ''}> ${esc(t('Sessiz'))}</label>
      <label style="display:flex;gap:4px"><input type="checkbox" class="vol-bg" ${vm.bgMute ? 'checked' : ''}> ${esc(t('Arka plandayken sustur'))}</label><div class="hint vol-msg"></div></div>`);
    document.body.appendChild(p);
    const r = anchor.getBoundingClientRect(); Object.assign(p.style, { left: Math.min(r.left, innerWidth - 200) + 'px', top: Math.max(0, r.top - p.offsetHeight - 4) + 'px' });
    const apply = async () => {
      const lv = +$('input[type=range]', p).value; const m = $('.vol-mute', p).checked; $('.vol-v', p).textContent = lv + '%';
      vm.volume = lv; vm.muted = m; updateStatus();
      const ok = await api.setVolume(id, lv, m).catch(() => false);
      $('.vol-msg', p).textContent = ok || state !== 'running' ? '' : t('Misafir ses çalmaya başlayınca uygulanır.');
    };
    let tm = null; $('input[type=range]', p).addEventListener('input', () => { clearTimeout(tm); $('.vol-v', p).textContent = $('input[type=range]', p).value + '%'; tm = setTimeout(apply, 250); });
    $('.vol-mute', p).addEventListener('change', apply);
    $('.vol-bg', p).addEventListener('change', async (e) => { vm.bgMute = e.target.checked; await api.updateVM(id, { bgMute: vm.bgMute }); });
    setTimeout(() => addEventListener('mousedown', function rm(e) { if (!p.contains(e.target)) { p.remove(); removeEventListener('mousedown', rm); } }), 0);
  }
  // Q175: ağ kablosu
  async function toggleCable() {
    const down = !(info && info.linkDown);
    try { await api.setLink(id, down ? false : true); info = { ...(info || {}), linkDown: down }; updateStatus(); } catch (err) { dialog({ icon: 'stop', title: 'İşlem başarısız', text: err.message }); }
  }
  async function usbMenu(anchor) {
    const devs = (vm.usb && vm.usb.devices) || [];
    let host = []; try { host = api.usbList ? await api.usbList() : []; } catch { host = []; }
    const known = new Set(devs.map((d) => d.vendorId + ':' + d.productId));
    popup(anchor, [
      ...(devs.length ? devs.map((d) => ({ label: `${d.name} (${d.vendorId}:${d.productId})`, fn: () => api.usbAttach && api.usbAttach(id, d) })) : [{ label: 'Tanımlı USB cihazı yok', disabled: true }]),
      ...(host.filter((d) => !known.has(d.vendorId + ':' + d.productId)).length ? ['-', { label: t('Bu bilgisayarda takılı:'), disabled: true }, ...host.filter((d) => !known.has(d.vendorId + ':' + d.productId)).slice(0, 12).map((d) => ({ label: `${d.name} (${d.vendorId}:${d.productId})`, fn: () => attachUsb(d) }))] : []),
      '-', { label: 'USB ayarları…', fn: () => dialog({ icon: 'none', title: 'USB cihazları', text: 'Ana pencerede VM → Ayarlar → USB sekmesinden cihaz ekleyin.' }) },
    ]);
  }
  async function takeSnapshot() {
    const r = await dialog({ icon: 'none', title: 'Anlık görüntü al', html: `<div class="row"><label style="width:50px">Ad:</label><input class="field" data-in="name" value="Anlık görüntü ${(vm.snapshots || []).length + 1}"></div>`, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Al', value: 'ok', default: true }] });
    if (r.button !== 'ok') return;
    RVSound.play('snapshot');
    try { await api.snapshot(id, r.inputs.name); vm = await api.getVM(id); } catch (e) { dialog({ icon: 'stop', title: 'Anlık görüntü alınamadı', text: (vm.disks || []).some((d) => d.format !== 'qcow2') ? 'Anlık görüntü için tüm diskler qcow2 olmalı.' : e.message }); }
  }

  // ---------- Ölçekleme ----------
  let zoom = 1; // Q130: Ctrl+tekerlek ile %100–%400 büyüteç
  function fitFactor(canvas) {
    const scr = $('#screen'); if (!canvas || !canvas.width) return 1;
    return Math.min(scr.clientWidth / canvas.width, scr.clientHeight / canvas.height) || 1;
  }
  function applyScale() {
    const scr = $('#screen');
    scr.classList.toggle('int-scale', scale === '1' || scale === '2' || zoom > 1);
    scr.classList.toggle('zoomed', zoom > 1);
    if (!rfb) return;
    const canvas = $('#screen canvas');
    const base = scale === '2' ? 2 : scale === 'fit' && zoom > 1 ? fitFactor(canvas) : 1;
    rfb.scaleViewport = scale === 'fit' && zoom === 1;
    rfb.resizeSession = scale === 'auto';
    if (canvas) canvas.style.zoom = zoom > 1 || scale === '2' ? base * zoom : 1;
  }
  function setZoom(z, ev) {
    const scr = $('#screen'); const old = zoom;
    zoom = Math.round(Math.min(4, Math.max(1, z)) * 4) / 4;
    if (zoom === old) return;
    // imlecin altındaki nokta yerinde kalsın
    const r = scr.getBoundingClientRect();
    const fx = ev ? (ev.clientX - r.left + scr.scrollLeft) / Math.max(1, scr.scrollWidth) : 0.5;
    const fy = ev ? (ev.clientY - r.top + scr.scrollTop) / Math.max(1, scr.scrollHeight) : 0.5;
    applyScale(); updateToolbar();
    requestAnimationFrame(() => { scr.scrollLeft = fx * scr.scrollWidth - (ev ? ev.clientX - r.left : r.width / 2); scr.scrollTop = fy * scr.scrollHeight - (ev ? ev.clientY - r.top : r.height / 2); });
    let tip = $('#zoomTip'); if (!tip) { tip = h('<div id="zoomTip" class="zoom-tip" aria-live="polite"></div>'); document.body.appendChild(tip); }
    tip.textContent = window.t('%{a}', { a: Math.round(zoom * 100) }); tip.classList.add('show');
    clearTimeout(setZoom.t); setZoom.t = setTimeout(() => tip.classList.remove('show'), 900);
  }
  async function cycleScale() {
    const order = ['fit', '1', '2', 'auto']; scale = order[(order.indexOf(scale) + 1) % order.length]; zoom = 1;
    applyScale(); updateToolbar();
    api.updateVM(id, { display: { ...vm.display, scale } });
  }

  // ---------- Durum çubuğu ----------
  function updateStatus() {
    const notes = (info && info.notes) || [];
    const netOn = vm.net && vm.net.mode !== 'none' && state === 'running' && !(info && info.linkDown);
    const usbOn = !!(vm.usb && vm.usb.devices && vm.usb.devices.length) && state === 'running';
    const led = (k, label, on, tip) => `<span class="led2 ${on ? 'on' : ''}" data-led="${k}" id="led-${k}" title="${tip}" role="button" tabindex="0"><i></i>${label}</span>`;
    $('#status').innerHTML = `${led('hd', 'HD', false, 'Disk etkinliği')}${led('cd', 'CD', !!vm.iso, 'CD/ISO')}${led('net', 'NET', netOn, 'Ağ')}${led('usb', 'USB', usbOn, 'USB cihazları')}${vm.audio && vm.audio !== 'none' ? `<span class="led2 snd ${vm.muted ? 'muted' : ''}" data-led="snd" id="led-snd" title="${esc(t('Ses düzeyi'))}" role="button" tabindex="0">${vm.muted ? '🔇' : '🔊'} <span data-notr>${vm.muted ? '' : (vm.volume === undefined ? 100 : vm.volume) + '%'}</span></span>` : ''}${led('mouse', 'FARE', $('#capHint') && $('#capHint').classList.contains('show'), 'Fare yakalandı')}
      <span class="perf"><span class="m">CPU <span class="bar cpu"><i id="pfCpu" style="width:0"></i></span></span><span class="m">RAM <span class="bar ram"><i id="pfRam" style="width:0"></i></span></span><span class="m" id="pfDisk">Disk 0 KB/s</span></span>
      <span class="grow" title="${esc(notes.join('\n'))}">${notes.length ? '⚠︎ ' + esc(notes[0]) : ''}</span>
      <span>${fmtRam(vm.ram)} · ${vm.cpus} CPU · ${esc(vm.arch)} · ${esc(host.accel || '')}</span><span>${esc(t('{a}: klavyeyi bırak', { a: t(window.RVKeys.label('birak')) }))}</span>`;
  }
  const fmtRate = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB/s` : `${Math.round(b / 1024)} KB/s`);
  function onStats(p) {
    const s = p.list.find((x) => x.id === id); if (!s || !$('#pfCpu')) return;
    $('#pfCpu').style.width = s.cpu + '%';
    $('#pfRam').style.width = Math.min(100, Math.round((s.ramMB / Math.max(1, vm.ram)) * 100)) + '%';
    $('#pfCpu').parentElement.title = `İşlemci: %${s.cpu}`; $('#pfRam').parentElement.title = `Bellek: ${s.ramMB} MB / ${vm.ram} MB`;
    const io = s.diskReadBps + s.diskWriteBps;
    $('#pfDisk').textContent = `Disk ${fmtRate(io)}`;
    $('#led-hd') && $('#led-hd').classList.toggle('on', io > 0); // disk etkinliğinde HD ışığı yanar
  }

  /** LED'e tıklayınca ilgili menü (Q94) */
  function onLedClick(e) {
    const l = e.target.closest('[data-led]'); if (!l) return;
    const k = l.dataset.led;
    if (k === 'cd') return isoMenu(l);
    if (k === 'usb') return usbMenu(l);
    if (k === 'hd') return popup(l, (vm.disks || []).map((d) => ({ label: `${d.path.split(/[\\/]/).pop()} · ${d.format || ''}`, disabled: true })).concat(vm.disks && vm.disks.length ? [] : [{ label: 'Disk yok', disabled: true }]));
    if (k === 'net') return popup(l, [{ label: `${t('Ağ:')} ${(vm.net && vm.net.mode || 'nat').toUpperCase()}${vm.net && vm.net.slow ? ' · ' + t('yavaş ağ') : ''}`, disabled: true }, ...(state === 'running' || state === 'paused') && vm.net && vm.net.mode !== 'none' ? [{ label: info && info.linkDown ? t('Ağ kablosunu tak') : t('Ağ kablosunu çek'), fn: toggleCable }] : []]);
    if (k === 'snd') return volumePanel(l);
    if (k === 'mouse') return popup(l, [{ label: t('{a}: klavyeyi bırak', { a: t(window.RVKeys.label('birak')) }), disabled: true }]);
  }

  // ---------- Mesaj katmanı ----------
  function showMsg(text, buttons = []) {
    const o = $('#msgOverlay'); o.classList.add('show');
    o.innerHTML = ''; const d = h(`<div class="dialog"><div class="inner"><div class="msg">${I.computerIcon(vm.os, state)}<div><h3>${esc(text)}</h3></div></div><div class="buttons"></div></div></div>`);
    buttons.forEach((b) => { const el = h(`<button class="btn ${b.default ? 'default' : ''}">${esc(b.label)}</button>`); el.addEventListener('click', b.fn); $('.buttons', d).appendChild(el); });
    o.appendChild(d);
  }
  /** Çökme ekranı (Q95): klasik bomba uyarısı */
  const BOMB = '<svg viewBox="0 0 32 32" width="40" height="40" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="32" height="32" fill="#fff" stroke="#000" stroke-width="2"/><circle cx="14" cy="19" r="8" fill="#000"/><rect x="11" y="14" width="3" height="3" fill="#fff"/><rect x="19" y="8" width="4" height="4" fill="#000"/><path d="M22 9 q4 -5 7 -2" stroke="#000" stroke-width="2" fill="none"/><rect x="27" y="3" width="2" height="2" fill="#e33"/><rect x="29" y="5" width="2" height="2" fill="#fb0"/><rect x="26" y="1" width="2" height="2" fill="#fb0"/></svg>';
  function showCrash(error, restart) {
    RVSound.play('error');
    const o = $('#msgOverlay'); o.classList.add('show'); o.innerHTML = '';
    const d = h(`<div class="dialog crash" role="alertdialog"><div class="inner"><div class="msg">${BOMB}<div><h3>Beklenmedik bir hata oluştu</h3>
      <div class="hint">QEMU beklenmedik şekilde kapandı. Makineyi yeniden başlatabilir ya da ayrıntılara bakabilirsiniz.</div></div></div><div class="buttons"></div></div></div>`);
    [{ label: 'Ayrıntılar', fn: () => dialog({ icon: 'stop', title: 'QEMU çıktısı', text: error }) },
      { label: 'Günlüğü göster', fn: () => api.showLog && api.showLog() },
      { label: 'Pencereyi kapat', fn: () => api.win('close') },
      { label: 'Yeniden başlat', default: true, fn: restart }].forEach((b) => { const el = h(`<button class="btn ${b.default ? 'default' : ''}">${esc(b.label)}</button>`); el.addEventListener('click', b.fn); $('.buttons', d).appendChild(el); });
    o.appendChild(d); $('.btn.default', d).focus();
  }
  function hideMsg() { $('#msgOverlay').classList.remove('show'); }

  // ---------- Açılış animasyonu + başlatma ----------
  /** Şifreli VM için parola sor (Vazgeç → null) */
  async function askPassword(wrong) {
    const r = await dialog({
      icon: wrong ? 'stop' : 'vm', title: wrong ? 'Parola yanlış' : `“${vm.name}” şifreli`,
      text: wrong ? 'Lütfen tekrar deneyin.' : 'Diski açmak için parolayı girin.',
      html: '<div class="row"><label style="width:60px">Parola:</label><input class="field" type="password" data-in="pw" autocomplete="off"></div>',
      buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Aç', value: 'ok', default: true }],
    });
    return r.button === 'ok' && r.inputs.pw ? r.inputs.pw : null;
  }
  async function boot(wrongPassword = false) {
    hideMsg();
    let password;
    if (vm.encrypted) {
      password = await askPassword(wrongPassword);
      if (!password) { state = 'off'; showMsg('Sanal makine şifreli', [{ label: 'Pencereyi kapat', fn: () => api.win('close') }, { label: 'Parola gir', default: true, fn: () => boot() }]); updateToolbar(); return; }
    }
    const bootEl = $('#boot'); bootEl.style.display = 'flex'; bootEl.style.opacity = 1;
    $('#bootBrand').innerHTML = I.brandBlock(132);
    $('#bootSub').textContent = vm.savedState ? 'Kaydedilmiş durum geri yükleniyor…' : `${vm.version || ''} başlatılıyor…`;
    const bar = $('#boot .bar i'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
    RVSound.play('startup');
    const minAnim = new Promise((r) => setTimeout(r, 1900));
    try {
      const [ri] = await Promise.all([api.startVM(id, password), minAnim]);
      info = ri; state = 'running';
      connect();
    } catch (e) {
      bootEl.style.display = 'none';
      state = 'off';
      if (/Parola yanlış/.test(e.message)) { RVSound.play('error'); return boot(true); }
      showMsg('Sanal makine başlatılamadı', [{ label: 'Ayrıntılar', fn: () => dialog({ icon: 'stop', title: 'QEMU hatası', text: e.message }) }, { label: 'Tekrar dene', default: true, fn: () => boot() }]);
      RVSound.play('error');
    }
    updateToolbar();
  }
  function connect() {
    if (rfb) { try { rfb.disconnect(); } catch { /* yoksay */ } rfb = null; }
    const holder = h('<div class="holder"></div>'); $$('#screen > .holder').forEach((d) => d.remove());
    $('#screen').prepend(holder);
    const RFB = window.RFB;
    rfb = new RFB(holder, `ws://127.0.0.1:${info.wsPort}`, { shared: true });
    rfb.background = '#000'; rfb.focusOnClick = true; rfb.showDotCursor = false;
    applyScale();
    rfb.addEventListener('connect', () => {
      const b = $('#boot'); b.style.opacity = 0; setTimeout(() => (b.style.display = 'none'), 400);
      rfb.focus();
      clearInterval(thumbTimer); thumbTimer = setInterval(sendThumb, 2500); setTimeout(sendThumb, 800);
    });
    rfb.addEventListener('disconnect', () => { clearInterval(thumbTimer); });
    rfb.addEventListener('clipboard', (e) => { if (vm.sharing && vm.sharing.clipboard !== false && navigator.clipboard) navigator.clipboard.writeText(e.detail.text).catch(() => {}); });
    holder.addEventListener('focusin', () => { $('#capHint').classList.add('show'); const l = $('#led-mouse'); if (l) l.classList.add('on'); });
    holder.addEventListener('focusout', () => { $('#capHint').classList.remove('show'); const l = $('#led-mouse'); if (l) l.classList.remove('on'); });
  }
  // ---------- Kayıt: ekran görüntüsü (PNG), video (WebM), GIF ----------
  let rec = null; // { kind, started, stop() }
  const screenCanvas = () => { const c = $('#screen canvas'); if (!c || !c.width) throw new Error('Ekran henüz hazır değil.'); return c; };
  async function saveBlob(blob, ext) {
    const file = await api.saveMedia(id, ext, await blob.arrayBuffer());
    RVSound.play('snapshot');
    const r = await dialog({ icon: 'vm', title: ext === 'png' ? 'Ekran görüntüsü kaydedildi' : ext === 'gif' ? 'GIF kaydedildi' : 'Video kaydedildi', text: file,
      buttons: [{ label: 'Tamam', value: 'ok', cancel: true }, { label: 'Klasörde göster', value: 'show', default: true }] });
    if (r.button === 'show') api.showMedia(file);
  }
  async function screenshotPng() {
    const c = screenCanvas();
    await saveBlob(await new Promise((res) => c.toBlob(res, 'image/png')), 'png');
  }
  async function startVideo() {
    const c = screenCanvas();
    const stream = c.captureStream(25);
    // Q161: ses — Windows'ta sistem sesi (loopback) eklenir; misafir sesi buradan duyulur
    let audioStream = null;
    if (vm.audio && vm.audio !== 'none' && navigator.platform.startsWith('Win')) {
      try { audioStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); audioStream.getVideoTracks().forEach((tr) => tr.stop()); audioStream.getAudioTracks().forEach((tr) => stream.addTrack(tr)); } catch { audioStream = null; }
    }
    const hasAudio = stream.getAudioTracks().length > 0;
    const mime = (hasAudio ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'] : []).concat(['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']).find((m) => MediaRecorder.isTypeSupported(m));
    const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4e6, ...(hasAudio ? { audioBitsPerSecond: 128000 } : {}) });
    const chunks = []; mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = () => { if (audioStream) audioStream.getTracks().forEach((tr) => tr.stop()); saveBlob(new Blob(chunks, { type: 'video/webm' }), 'webm'); };
    mr.start(1000);
    rec = { kind: hasAudio ? 'Video (sesli)' : 'Video', started: Date.now(), stop: () => mr.stop() };
  }
  function startGif() {
    const c = screenCanvas();
    const scale = Math.min(1, 480 / c.width);
    const w = Math.round(c.width * scale); const hh = Math.round(c.height * scale);
    const t = document.createElement('canvas'); t.width = w; t.height = hh; const tc = t.getContext('2d', { willReadFrequently: true });
    const frames = [];
    const timer = setInterval(() => { tc.drawImage(c, 0, 0, w, hh); frames.push(tc.getImageData(0, 0, w, hh).data); if (frames.length >= 200) stopRec(); }, 100); // 10 kare/sn, en fazla 20 sn
    rec = {
      kind: 'GIF', started: Date.now(),
      stop: async () => {
        clearInterval(timer);
        const { GIFEncoder, quantize, applyPalette } = window.GIFEnc;
        const gif = GIFEncoder();
        for (const f of frames) { const palette = quantize(f, 256); gif.writeFrame(applyPalette(f, palette), w, hh, { palette, delay: 100 }); await new Promise((r) => setTimeout(r)); }
        gif.finish();
        await saveBlob(new Blob([gif.bytes()], { type: 'image/gif' }), 'gif');
      },
    };
  }
  async function stopRec() { if (!rec) return; const r = rec; rec = null; updateRecIndicator(); await r.stop(); }
  function updateRecIndicator() {
    let el = $('#recInd');
    if (!rec) { if (el) el.remove(); return; }
    if (!el) { el = h('<span id="recInd" style="color:#c00;font-weight:bold"></span>'); $('#status').prepend(el); }
    const s = Math.floor((Date.now() - rec.started) / 1000);
    el.textContent = `● ${rec.kind} kaydı ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }
  setInterval(() => rec && updateRecIndicator(), 500);
  function recMenu(anchor) {
    popup(anchor, rec ? [{ label: `${rec.kind} kaydını durdur ve kaydet`, fn: () => stopRec() }] : [
      { label: 'Ekran görüntüsü al (PNG)', fn: () => screenshotPng().catch((e) => dialog({ icon: 'stop', title: 'Kaydedilemedi', text: e.message })) }, '-',
      { label: vm.audio && vm.audio !== 'none' && navigator.platform.startsWith('Win') ? 'Video kaydını başlat (WebM, sesli)' : 'Video kaydını başlat (WebM)', fn: async () => { try { await startVideo(); updateRecIndicator(); } catch (e) { dialog({ icon: 'stop', title: 'Kayıt başlamadı', text: e.message }); } } },
      { label: 'GIF kaydını başlat (en fazla 20 sn)', fn: () => { try { startGif(); updateRecIndicator(); } catch (e) { dialog({ icon: 'stop', title: 'Kayıt başlamadı', text: e.message }); } } },
    ]);
  }

  async function sendThumb() {
    const c = $('#screen canvas'); if (!c || !c.width) return;
    const t = document.createElement('canvas'); t.width = 160; t.height = 112;
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    try { await api.sendThumb(id, t.toDataURL('image/png')); } catch { /* yoksay */ }
  }

  // Sağ Ctrl: klavye/fare yakalamayı bırak. Ana makine panosu → misafir panosu.
  let hostDown = false;
  addEventListener('keydown', (e) => {
    if (window.RVKeys.isHostKey(e)) { hostDown = true; if (rfb) { e.preventDefault(); rfb.blur(); $('#capHint').classList.remove('show'); } return; }
    if (hostDown && e.code === 'KeyF') { e.preventDefault(); e.stopPropagation(); if (document.fullscreenElement) document.exitFullscreen(); else $('#screen').requestFullscreen(); }
  }, true);
  addEventListener('keyup', (e) => { if (window.RVKeys.isHostKey(e)) hostDown = false; }, true);
  addEventListener('blur', () => { hostDown = false; });
  addEventListener('focus', async () => {
    if (api.panoPush && (state === 'running' || state === 'paused')) api.panoPush(id).then((r) => { if (r) toast(r.type === 'resim' ? t('Panodaki resim misafire gönderildi') : t('Panodaki {a} dosya misafire gönderildi', { a: r.count })); }).catch(() => {});
    if (!rfb || !vm.sharing || vm.sharing.clipboard === false || !navigator.clipboard) return;
    try { const t = await navigator.clipboard.readText(); if (t) rfb.clipboardPasteFrom(t); } catch { /* izin yoksa geç */ }
  });
  // Sürükle-bırak: dosyayı paylaşılan "Gelen Dosyalar" klasörüne kopyalar (ana süreç)
  $('#screen').addEventListener('dragover', (e) => { if (vm && vm.sharing && vm.sharing.dragDrop !== false) e.preventDefault(); });
  $('#screen').addEventListener('drop', async (e) => {
    e.preventDefault();
    const files = [...e.dataTransfer.files].map((f) => f.path).filter(Boolean);
    if (!files.length || !api.dropFiles) return;
    try { const r = await api.dropFiles(id, files); dialog({ icon: 'vm', title: `${files.length} dosya gönderildi`, text: `Misafirde “Gelen Dosyalar” paylaşımında: ${r}` }); } catch (err) { dialog({ icon: 'stop', title: 'Dosya gönderilemedi', text: err.message }); }
  });

  // ---------- Başlangıç ----------
  async function init() {
    [vm, host] = await Promise.all([api.getVM(id), api.hostInfo()]);
    if (!vm) { document.body.textContent = 'VM bulunamadı'; return; }
    const settings = await api.getSettings(); appSettings = settings;
    window.RVUI.applyTheme.locale = host.locale;
    window.RVUI.applyTheme(settings); window.RVKeys.set(settings.shortcuts);
    api.onSettings((s) => { appSettings = s; window.RVUI.applyTheme(s); window.RVKeys.set(s.shortcuts); updateStatus && updateStatus(); });
    window.RVPlugins.applyContributions();
    if (api.onStats) api.onStats(onStats);
    scale = (vm.display && vm.display.scale) || 'fit';
    applyFilter(); if (vm.gamepad && vm.gamepad.on) gpLoop();
    buildTitle(); buildToolbar();
    // Q147: araç çubuğu / durum çubuğunda sağ tık hızlı menü
    const quickMenu = (e) => {
      e.preventDefault(); const on = state === 'running' || state === 'paused';
      popup({ x: e.clientX, y: e.clientY }, [
        { label: 'Anlık görüntü al', disabled: !on, fn: () => takeSnapshot() },
        { label: 'Ekran görüntüsü al (PNG)', disabled: !on, fn: () => screenshotPng().catch((err) => dialog({ icon: 'stop', title: 'Kaydedilemedi', text: err.message })) }, '-',
        { label: 'CD/ISO…', disabled: !on, fn: () => isoMenu({ x: e.clientX, y: e.clientY }) },
        { label: 'Küçük pencere', fn: () => api.win('pip') },
        { label: 'Tam ekran', fn: () => (document.fullscreenElement ? document.exitFullscreen() : $('#screen').requestFullscreen()) },
        { label: 'Çözünürlük…', fn: () => resMenu({ x: e.clientX, y: e.clientY }) },
        { label: 'Gamepad…', fn: () => gamepadDialog() },
        ...(on && vm.net && vm.net.mode !== 'none' ? [{ label: info && info.linkDown ? 'Ağ kablosunu tak' : 'Ağ kablosunu çek', fn: toggleCable }] : []), '-',
        { label: 'Ayarlar…', fn: () => api.openSettingsInMain && api.openSettingsInMain(id) },
      ]);
    };
    $('#toolbar').addEventListener('contextmenu', quickMenu); $('#status').addEventListener('contextmenu', quickMenu);
    // Q145: kurulum ipuçları şeridi
    const tipBar = h('<div class="tip-bar" id="tipBar" role="status"><span aria-hidden="true">💡</span><span class="tip-tx"></span><button class="btn" data-tip="next">Sonraki ipucu</button><button class="btn" data-tip="close" aria-label="Kapat">×</button></div>');
    $('#toolbar').after(tipBar);
    let tipI = 0; const tips = (window.RVInstallTips && vm && vm.iso && !vm.tipsDone) ? window.RVInstallTips.tipsFor(vm) : [];
    const showTip = () => { $('.tip-tx', tipBar).textContent = window.t(tips[tipI % tips.length]); tipBar.classList.add('show'); };
    tipBar.addEventListener('click', async (e) => {
      const a = e.target.dataset.tip; if (!a) return;
      if (a === 'next') { tipI++; showTip(); }
      if (a === 'close') { tipBar.classList.remove('show'); vm.tipsDone = true; await api.updateVM(id, { tipsDone: true }); }
    });
    if (tips.length) showTip();
    // Q146: kurulumdan sonra yeniden başlarken kurulum diski hâlâ takılıysa sor
    let askingEject = false;
    const maybeAskEject = async () => {
      if (askingEject || !vm.iso || vm.isoAskFor === vm.iso) return;
      let size = 0; try { size = (await api.diskInfo(id, 0)).actual || 0; } catch { return; }
      if (size < 150 * 1048576) return; // diske henüz kurulum yapılmamış
      askingEject = true;
      const r = await dialog({ icon: 'vm', title: 'Kurulum bitti mi?', text: 'Makine yeniden başlıyor ve kurulum diski hâlâ takılı. Kurulum bittiyse diski çıkarın; yoksa makine kurulumu yeniden başlatabilir.',
        buttons: [{ label: 'Takılı kalsın', value: 'keep', cancel: true }, { label: 'Diski çıkar', value: 'eject', default: true }] });
      const iso = vm.iso; vm.isoAskFor = iso;
      if (r.button === 'eject') { try { if (state === 'running' || state === 'paused') await api.changeIso(id, ''); else await api.updateVM(id, { iso: '' }); vm.iso = ''; } catch (err) { dialog({ icon: 'stop', title: 'Takılamadı', text: err.message }); } }
      await api.updateVM(id, { isoAskFor: iso });
      askingEject = false;
    };
    if (api.onReset) api.onReset((x) => { if (x.id === id && x.guest) maybeAskEject(); });
    window.__vm_askEject = maybeAskEject;
    $('#screen').addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); setZoom(zoom + (e.deltaY < 0 ? 0.25 : -0.25), e); }, { capture: true, passive: false });
    window.addEventListener('resize', () => { if (zoom > 1) applyScale(); });
    if (api.onPip) api.onPip((on) => { document.body.classList.toggle('pip', on); if (!on) return; if (!$('#pipBar')) document.body.appendChild(h('<div id="pipBar"><span class="pip-drag"></span><button class="btn" id="pipBack" title="Büyük pencereye dön">⤢</button></div>')); $('#pipBack').onclick = () => api.win('pip'); });
    document.addEventListener('dblclick', (e) => { if (document.body.classList.contains('pip') && !e.target.closest('#screen')) api.win('pip'); }); $('#status').addEventListener('click', onLedClick); $('#status').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onLedClick(e); } });
    if (api.onRequestClose) api.onRequestClose(() => requestClose());
    api.onState((s) => {
      if (s.id !== id) return;
      state = s.state; updateToolbar();
      if (s.state === 'off' || s.state === 'saved') {
        if (rfb) { try { rfb.disconnect(); } catch { /* yoksay */ } rfb = null; }
        const restart = async () => { vm = await api.getVM(id); boot(); };
        if (s.error) { showCrash(s.error, restart); return; }
        showMsg(s.state === 'saved' ? 'Durum kaydedildi' : 'Sanal makine kapandı', [
          { label: 'Pencereyi kapat', fn: () => api.win('close') }, { label: 'Yeniden başlat', default: true, fn: restart }]);
      }
    });
    const ri = await api.runInfo(id);
    if (ri) { info = ri; state = ri.state; $('#boot').style.display = 'none'; connect(); updateToolbar(); }
    else boot();
  }
  window.__vm = { showCrash, updateStatus, setZoom, askEject: () => window.__vm_askEject && window.__vm_askEject() };
  init();
})();
