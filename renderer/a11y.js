// Erişilebilirlik ve balon yardım: klavye ile gezinme, ekran okuyucu etiketleri, Mac OS 9 tarzı balonlar.
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---- Balon yardım: açıkken fareyle üzerine gelinen öğeyi açıklar ----
  let balloon = null; let lastTarget = null;
  function hideBalloon() { if (balloon) { balloon.remove(); balloon = null; } lastTarget = null; }
  document.addEventListener('mouseover', (e) => {
    if (!document.body.classList.contains('balloons-on')) return;
    const el = e.target.closest('[title], [data-balloon], [aria-label]');
    if (!el || el === lastTarget) { if (!el) hideBalloon(); return; }
    if (el.hasAttribute('title')) { el.dataset.balloon = el.getAttribute('title'); el.removeAttribute('title'); } // tarayıcı ipucu çıkmasın
    const text = el.dataset.balloon || el.getAttribute('aria-label'); if (!text) return;
    hideBalloon(); lastTarget = el;
    balloon = document.createElement('div'); balloon.className = 'balloon'; balloon.setAttribute('role', 'tooltip'); balloon.textContent = text;
    document.body.appendChild(balloon);
    const r = el.getBoundingClientRect();
    const left = Math.min(innerWidth - balloon.offsetWidth - 6, Math.max(6, document.documentElement.dir === 'rtl' ? r.right - balloon.offsetWidth : r.left));
    balloon.style.left = left + 'px';
    balloon.style.top = Math.min(innerHeight - balloon.offsetHeight - 6, r.bottom + 10) + 'px';
  });
  document.addEventListener('mousedown', hideBalloon, true);

  // ---- Ekran okuyucu etiketleri ve klavye odağı: yeni eklenen öğelere otomatik uygulanır ----
  function label(root) {
    if (root.nodeType !== 1) return;
    const each = (sel, fn) => { if (root.matches && root.matches(sel)) fn(root); $$(sel, root).forEach(fn); };
    each('.window', (w) => { w.setAttribute('role', 'dialog'); const t = w.querySelector('.titlebar .title'); if (t) w.setAttribute('aria-label', t.textContent); });
    each('.wbtn', (b) => {
      b.setAttribute('role', 'button'); b.tabIndex = 0;
      if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', b.classList.contains('close') ? 'Kapat' : b.classList.contains('zoom') ? 'Büyüt' : 'Daralt');
    });
    each('.tbtn', (b) => { b.setAttribute('role', 'button'); b.tabIndex = 0; if (!b.hasAttribute('aria-label') && b.title) b.setAttribute('aria-label', b.title); });
    each('.vm-icon, .desk-icon', (i) => { i.setAttribute('role', 'button'); i.tabIndex = 0; const l = i.querySelector('.label'); const st = i.querySelector('.state'); if (l) i.setAttribute('aria-label', l.textContent + (st ? ', ' + st.textContent.trim() : '')); });
    each('.tab', (tb) => { tb.setAttribute('role', 'tab'); tb.tabIndex = 0; tb.setAttribute('aria-selected', tb.classList.contains('active')); });
    each('.dropdown', (d) => d.setAttribute('role', 'menu'));
    each('.dropdown .item', (it) => { it.setAttribute('role', 'menuitem'); if (it.classList.contains('disabled')) it.setAttribute('aria-disabled', 'true'); });
    each('#menubar', (m) => m.setAttribute('role', 'menubar'));
    each('#menubar .menu', (m) => { m.setAttribute('role', 'menuitem'); m.setAttribute('aria-haspopup', 'true'); m.tabIndex = -1; });
    each('.modal-backdrop .dialog', (d) => { d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); const h = d.querySelector('h3'); if (h) d.setAttribute('aria-label', h.textContent); });
    each('.choice', (c) => c.setAttribute('role', 'presentation'));
  }
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(label))).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => label(document.body));

  // ---- Klavye ----
  // Enter / Boşluk: role=button öğeleri tıklanır; simgelerde Enter çift tıklama (aç/başlat) sayılır
  document.addEventListener('keydown', (e) => {
    const el = document.activeElement;
    if (!el || e.target.closest('input, textarea, select')) return;
    if ((e.key === 'Enter' || e.key === ' ') && el.matches('.tbtn, .wbtn, .tab')) { e.preventDefault(); el.click(); }
    if (e.key === 'Enter' && el.matches('.vm-icon, .desk-icon')) { e.preventDefault(); el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }
    if (e.key === ' ' && el.matches('.vm-icon, .desk-icon')) { e.preventDefault(); el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
    if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && el.matches('.vm-icon')) {
      e.preventDefault(); const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 20, clientY: r.bottom }));
    }
    // Ok tuşları: simgeler arasında gezinme
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && el.matches('.vm-icon')) {
      const items = $$('.vm-icon', el.parentElement); const i = items.indexOf(el);
      const cols = Math.max(1, Math.round(el.parentElement.clientWidth / (el.offsetWidth + 8)));
      const rtl = document.documentElement.dir === 'rtl';
      const d = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
      const next = items[Math.min(items.length - 1, Math.max(0, i + d))];
      if (next) { e.preventDefault(); next.focus(); next.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
    }
    // Sekmeler: ok tuşlarıyla geçiş
    if (['ArrowLeft', 'ArrowRight'].includes(e.key) && el.matches('.tab')) {
      const tabs = $$('.tab', el.parentElement); const i = tabs.indexOf(el);
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      e.preventDefault(); next.click(); next.focus();
    }
  });

  // Menü çubuğu klavye kipi: F10 ile açılır, oklarla gezilir, Enter seçer, Esc kapatır
  let kbd = null; // { menuIndex, itemIndex }
  const menus = () => $$('#menubar .menu');
  const openDd = () => $$('.dropdown.show')[0];
  function highlight() {
    const dd = openDd(); if (!dd || !kbd) return;
    const items = $$('.item:not(.disabled)', dd);
    items.forEach((it, i) => it.classList.toggle('kbd', i === kbd.itemIndex));
  }
  function openMenu(i) {
    const m = menus()[i]; if (!m) return;
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    m.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    kbd = { menuIndex: i, itemIndex: 0 }; highlight();
  }
  document.addEventListener('keydown', (e) => {
    if (!document.getElementById('menubar')) return;
    if (e.key === 'F10' && !e.shiftKey) { e.preventDefault(); if (kbd) { document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); kbd = null; } else openMenu(0); return; }
    if (!kbd || !openDd()) { kbd = null; return; }
    const items = $$('.item:not(.disabled)', openDd());
    const n = menus().length; const rtl = document.documentElement.dir === 'rtl';
    if (e.key === 'ArrowDown') { kbd.itemIndex = (kbd.itemIndex + 1) % items.length; highlight(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { kbd.itemIndex = (kbd.itemIndex - 1 + items.length) % items.length; highlight(); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const d = (e.key === 'ArrowRight') !== rtl ? 1 : -1; openMenu((kbd.menuIndex + d + n) % n); e.preventDefault(); }
    else if (e.key === 'Enter') { const it = items[kbd.itemIndex]; kbd = null; if (it) it.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); e.preventDefault(); }
    else if (e.key === 'Escape') { document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); kbd = null; e.preventDefault(); }
  }, true);

  // Ctrl+W: odaktaki Platinum pencereyi kapat
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'w') {
      const w = (document.activeElement && document.activeElement.closest('.window')) || $$('.window:not(.inactive)')[0];
      if (w && w.close) { e.preventDefault(); w.close(); }
    }
  });
})();
