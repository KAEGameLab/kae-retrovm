// Ortak arayüz yardımcıları: Platinum pencereler, diyaloglar, sekmeler
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtRam = (mb) => (mb >= 1024 ? `${+(mb / 1024).toFixed(1)} GB` : `${mb} MB`);

  /** Mac tarzı başlık çubuğu HTML'i (kapat solda, büyüt/daralt sağda) */
  const titlebarHtml = (title, cls = '') => `<div class="titlebar ${cls}"><span class="wbtn close" title="Kapat"></span><span class="stripes"></span>
    <span class="title">${esc(title)}</span><span class="wbtn-right"><span class="wbtn zoom" title="Büyüt"></span><span class="wbtn collapse" title="Daralt"></span></span></div>`;

  let zTop = 10;
  function focusWin(win) {
    $$('.window').forEach((w) => w.classList.add('inactive'));
    win.classList.remove('inactive');
    win.style.zIndex = ++zTop;
  }
  function dragBy(handle, win) {
    handle.addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('wbtn') || e.button !== 0) return;
      const sx = e.clientX - win.offsetLeft; const sy = e.clientY - win.offsetTop;
      const move = (ev) => { win.style.left = ev.clientX - sx + 'px'; win.style.top = Math.max(0, ev.clientY - sy) + 'px'; };
      const up = () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
      addEventListener('mousemove', move); addEventListener('mouseup', up);
    });
  }
  /** Masaüstü içinde Platinum pencere */
  function makeWindow({ id, title, x, y, w, hgt, body, onClose, parent }) {
    const existing = id && document.getElementById(id);
    if (existing) { focusWin(existing); return existing; }
    if (document.documentElement.dir === 'rtl') x = Math.max(8, (($('#desktop') || document.body).clientWidth || innerWidth) - x - w); // sağdan sola düzende aynala
    const win = h(`<div class="window" ${id ? `id="${id}"` : ''} style="left:${x}px;top:${y}px;width:${w}px;${hgt ? `height:${hgt}px;` : ''}">${titlebarHtml(title)}</div>`);
    win.appendChild(body);
    (parent || $('#desktop')).appendChild(win);
    win.addEventListener('mousedown', () => focusWin(win));
    win.close = () => { window.RVSound && RVSound.play('close'); win.remove(); onClose && onClose(); };
    $('.close', win).addEventListener('click', (e) => { e.stopPropagation(); win.close(); });
    $('.zoom', win).addEventListener('click', () => {
      if (win.dataset.zoomed) { Object.assign(win.style, JSON.parse(win.dataset.zoomed)); delete win.dataset.zoomed; return; }
      win.dataset.zoomed = JSON.stringify({ left: win.style.left, top: win.style.top, width: win.style.width, height: win.style.height });
      Object.assign(win.style, { left: '8px', top: '8px', width: 'calc(100% - 130px)', height: 'calc(100% - 16px)' });
    });
    $('.collapse', win).addEventListener('click', () => {
      const collapsed = win.dataset.collapsed === '1';
      [...win.children].slice(1).forEach((c) => (c.style.display = collapsed ? '' : 'none'));
      if (!collapsed) { win.dataset.h = win.style.height; win.style.height = 'auto'; } else win.style.height = win.dataset.h || '';
      win.dataset.collapsed = collapsed ? '0' : '1';
    });
    dragBy($('.titlebar', win), win);
    focusWin(win);
    window.RVSound && RVSound.play('open');
    return win;
  }

  /**
   * Modal diyalog. buttons: [{label, value, default, cancel}]; choices: [{value,label,desc}] → seçili değeri döndürür.
   * @returns Promise<{button, choice, inputs}>
   */
  function dialog({ icon = 'warn', title, text = '', html = '', buttons = [{ label: 'Tamam', value: 'ok', default: true }], choices = null }) {
    return new Promise((resolve) => {
      const I = window.RVIcons;
      const ic = icon === 'stop' ? I.stopIcon() : icon === 'vm' ? I.computerIcon('other') : icon === 'none' ? '' : I.warnIcon();
      const back = h(`<div class="modal-backdrop"><div class="dialog"><div class="inner">
        <div class="msg">${ic}<div style="flex:1"><h3>${esc(title)}</h3><div class="hint">${esc(text)}</div>${html}
        ${choices ? `<div style="margin-top:8px">${choices.map((c, i) => `<label class="choice"><input type="radio" name="dlgc" value="${esc(c.value)}" ${i === 0 ? 'checked' : ''}><span><b>${esc(c.label)}</b><span class="hint">${esc(c.desc || '')}</span></span></label>`).join('')}</div>` : ''}
        </div></div>
        <div class="buttons">${buttons.map((b) => `<button class="btn ${b.default ? 'default' : ''}" data-v="${esc(b.value)}">${esc(b.label)}</button>`).join('')}</div>
      </div></div></div>`);
      document.body.appendChild(back);
      window.RVSound && RVSound.play(icon === 'stop' ? 'error' : 'open');
      const finish = (v) => {
        const choice = choices ? ($('input[name=dlgc]:checked', back) || {}).value : null;
        const inputs = Object.fromEntries($$('[data-in]', back).map((el) => [el.dataset.in, el.type === 'checkbox' ? el.checked : el.value]));
        back.remove(); removeEventListener('keydown', key, true);
        resolve({ button: v, choice, inputs });
      };
      const key = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); const d = buttons.find((b) => b.default); if (d) finish(d.value); }
        if (e.key === 'Escape') { e.preventDefault(); const c = buttons.find((b) => b.cancel); if (c) finish(c.value); }
      };
      addEventListener('keydown', key, true);
      $$('button', back).forEach((b) => b.addEventListener('click', () => finish(b.dataset.v)));
      const first = $('[data-in]', back); if (first) first.focus();
    });
  }

  /** Sekmeli panel */
  function tabs(container, defs, active = 0) {
    const bar = h('<div class="tabs"></div>'); const panel = h('<div class="tabpanel"></div>');
    container.append(bar, panel);
    const show = (i) => {
      $$('.tab', bar).forEach((t, j) => t.classList.toggle('active', i === j));
      panel.innerHTML = ''; const c = defs[i].render(); if (typeof c === 'string') panel.innerHTML = c; else panel.appendChild(c);
      defs[i].wire && defs[i].wire(panel);
    };
    defs.forEach((d, i) => { const t = h(`<span class="tab">${esc(d.label)}</span>`); t.addEventListener('click', () => show(i)); bar.appendChild(t); });
    show(active);
    return { show };
  }

  // Arayüzdeki beklenmedik hatalar yerel günlüğe yazılır
  addEventListener('error', (e) => { if (window.retrovm && window.retrovm.logError) window.retrovm.logError(String(e.message), e.error && e.error.stack); });
  addEventListener('unhandledrejection', (e) => { if (window.retrovm && window.retrovm.logError) window.retrovm.logError(String(e.reason && e.reason.message || e.reason), e.reason && e.reason.stack); });

  /** Tema, vurgu rengi, yazı tipi ve sesler — ana pencere ve VM pencereleri ortak kullanır */
  const THEMES = ['platinum', 'dark', 'phosphor', 'contrast'];
  function applyTheme(s = {}) {
    const b = document.body;
    [...b.classList].filter((c) => c.startsWith('theme-')).forEach((c) => b.classList.remove(c));
    b.classList.add('theme-' + (s.theme || 'platinum'));
    const pt = (applyTheme.pluginThemes || []).find((x) => x.id === s.theme);
    if (pt && pt.koyu) b.classList.add('theme-vars');
    b.classList.toggle('font-system', s.font === 'system');
    if (s.accent) { b.style.setProperty('--accent', s.accent); b.style.setProperty('--sel', s.accent); }
    else { b.style.removeProperty('--accent'); b.style.removeProperty('--sel'); }
    if (window.RVSound) RVSound.setEnabled(s.sounds !== false);
    if (window.retrovm && window.retrovm.setZoom) window.retrovm.setZoom(s.uiScale || 1);
    b.classList.toggle('balloons-on', !!s.balloons);
    b.classList.toggle('kbd-focus', true);
    if (window.RVI18N && (s.lang || 'auto') !== applyTheme._lang) { applyTheme._lang = s.lang || 'auto'; RVI18N.setLang(s.lang || 'auto', applyTheme.locale); }
  }

  window.RVUI = { $, $$, h, esc, fmtRam, titlebarHtml, makeWindow, focusWin, dragBy, dialog, tabs, applyTheme, THEMES };
})();
