// Eklentiler: katkıları uygula (CSS, dil paketleri), Eklenti Mağazası, izin onayı, menü komutları ve paneller.
(() => {
  const api = window.retrovm;
  const ui = () => window.RVUI;
  const I = () => window.RVIcons;
  const t = (s, v) => (window.t ? window.t(s, v) : s);

  // ---------- Katkılar: her pencerede ----------
  async function applyContributions() {
    if (!api || !api.pluginContrib) return;
    let c; try { c = await api.pluginContrib(); } catch { return; }
    document.querySelectorAll('style[data-plugin]').forEach((s) => s.parentNode.removeChild(s));
    for (const { id, css } of c.css) {
      const st = document.createElement('style'); st.dataset.plugin = id;
      st.textContent = css.replace(/@import[^;]*;/gi, ''); // dış kaynak yüklemesin
      document.head.appendChild(st);
    }
    for (const { code, dict } of c.langs) window.RVI18N.addPack(code, dict);
    window.RVUI.applyTheme.pluginThemes = c.themes || [];
    window.RVUI.applyTheme.pluginBackgrounds = c.backgrounds || [];
    window.RVUI.applyTheme.pluginSoundPacks = c.soundPacks || [];
    try { const st = window.RVUI.applyTheme._last || {}; if (window.RVSound) RVSound.setPack((c.soundPacks || []).find((x) => x.id === st.soundPack) || null); } catch { /* yoksay */ }
    if (window.retrovm && window.retrovm.getSettings) window.RVUI.applyTheme(await window.retrovm.getSettings());
    document.dispatchEvent(new Event('rv-plugins-applied'));
  }
  if (api && api.onPluginsChanged) api.onPluginsChanged(applyContributions);
  document.addEventListener('DOMContentLoaded', applyContributions);

  // ---------- Panel HTML'i için güvenli temizleyici (betik, olay, dış bağlantı yok) ----------
  const TAGS = new Set(['DIV', 'SPAN', 'P', 'B', 'I', 'STRONG', 'EM', 'BR', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'BUTTON', 'INPUT', 'LABEL', 'SELECT', 'OPTION', 'PROGRESS', 'PRE', 'CODE', 'IMG', 'HR', 'SMALL', 'TEXTAREA']);
  const ATTRS = new Set(['class', 'data-komut', 'data-deger', 'name', 'value', 'type', 'checked', 'selected', 'placeholder', 'colspan', 'rowspan', 'max', 'min', 'step', 'src', 'alt', 'title', 'style', 'width', 'height', 'disabled', 'rows']);
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const walk = (n) => {
      for (const c of [...n.children]) {
        if (!TAGS.has(c.tagName)) { c.replaceWith(...[...c.childNodes].filter((x) => x.nodeType === 3)); continue; }
        for (const a of [...c.attributes]) {
          const v = a.value;
          if (!ATTRS.has(a.name) || (a.name === 'src' && !/^data:image\//.test(v)) || (a.name === 'style' && /url\(|expression|@import/i.test(v))) c.removeAttribute(a.name);
        }
        walk(c);
      }
    };
    walk(doc.body);
    return doc.body.innerHTML;
  }

  // ---------- Ana pencere: panel, menü, mağaza ----------
  function initMain(app) {
    const refreshSettingsMenu = async () => {
      try { app.setPluginMenus.settingsList = (await api.pluginList()).filter((p) => p.enabled && p.ayarlar && p.ayarlar.length).map((p) => ({ id: p.id, ad: p.ad })); } catch { app.setPluginMenus.settingsList = []; }
      try { app.setPluginMenus(await api.pluginMenus()); } catch { /* yoksay */ }
    };
    refreshSettingsMenu();
    if (api.onPluginsChanged) api.onPluginsChanged(refreshSettingsMenu);
    if (!api.onPluginPanel) return;
    api.onPluginPanel((p) => {
      const { h, makeWindow, $ } = ui();
      const winId = 'pl-' + p.panelId.replace(/[^\w-]/g, '_');
      let win = document.getElementById(winId);
      if (!win) {
        const body = h(`<div style="display:flex;flex-direction:column"><div class="infobar"><span class="hint">Eklenti: ${ui().esc(p.pluginName)}</span></div><div class="content plugin-panel" style="padding:12px"></div></div>`);
        win = makeWindow({ id: winId, title: p.baslik, x: 220, y: 90, w: Math.min(900, Math.max(240, p.genislik)), hgt: p.yukseklik || undefined, body });
        $('.plugin-panel', win).addEventListener('click', (e) => {
          const el = e.target.closest('[data-komut]'); if (!el) return;
          const degerler = Object.fromEntries([...win.querySelectorAll('.plugin-panel [name]')].map((i) => [i.getAttribute('name'), i.type === 'checkbox' ? i.checked : i.value]));
          api.pluginPanelEvent(p.panelId, { komut: el.dataset.komut, deger: el.dataset.deger || null, degerler });
        });
      }
      win.querySelector('.plugin-panel').innerHTML = sanitize(p.html);
    });
    const renderMenus = (menus) => app.setPluginMenus(menus);
    api.onPluginMenus(renderMenus);
    api.pluginMenus().then(renderMenus).catch(() => {});
  }

  // İzin onay penceresi; dönüş: onaylanan izinler ya da null
  async function confirmInstall(info, source) {
    const { dialog, esc } = ui();
    const m = info.manifest;
    const perms = Object.entries(info.perms);
    const html = `<table class="info-table" style="margin:8px 0">
        <tr><td>Eklenti:</td><td><b>${esc(m.ad)}</b> ${esc(m.surum)}</td></tr><tr><td>Geliştirici:</td><td>${esc(m.yazar)}</td></tr>
        <tr><td>Kimlik:</td><td data-notr>${esc(m.id)}</td></tr><tr><td>Türler:</td><td>${esc((m.turler || []).join(', ') || '—')}</td></tr></table>
      <div class="hint">${esc(m.aciklama)}</div>
      <div class="group"><span class="legend">İstenen izinler</span>${perms.length ? perms.map(([k, d]) => `<label class="choice"><input type="checkbox" data-in="perm_${k}" checked><span><b data-notr>${esc(k)}</b><span class="hint">${esc(d)}</span></span></label>`).join('') : '<div class="hint">Bu eklenti özel izin istemiyor.</div>'}</div>
      ${m.kod ? '<div class="hint">⚠︎ Bu eklenti kod içeriyor. Korumalı alanda çalışır ve yalnızca onayladığınız izinleri kullanabilir.</div>' : ''}
      ${source === 'magaza' ? '<div class="hint">⚠︎ Mağazadaki eklentileri herkes yayınlayabilir; yalnızca güvendiğiniz geliştiricilerin eklentilerini kurun.</div>' : ''}`;
    const r = await dialog({ icon: 'vm', title: info.installed ? 'Eklentiyi güncelle' : 'Eklenti kurulsun mu?', html, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: info.installed ? 'Güncelle' : 'Kur', value: 'ok', default: true }] });
    if (r.button !== 'ok') return null;
    return perms.map(([k]) => k).filter((k) => r.inputs[`perm_${k}`]);
  }
  async function installFile(file, source = 'dosya') {
    const { dialog } = ui();
    try {
      const info = await api.pluginInspect(file);
      const approved = await confirmInstall(info, source); if (!approved) return false;
      const p = await api.pluginInstall(file, approved, source);
      window.RVSound && RVSound.play('snapshot');
      dialog({ icon: 'vm', title: 'Eklenti kuruldu', text: `${p.ad} ${p.surum}` });
      return true;
    } catch (e) { dialog({ icon: 'stop', title: 'Eklenti kurulamadı', text: e.message }); return false; }
  }

  /** Eklenti ayarları (Q132): şemadan form üretilir */
  async function openPluginSettings(id) {
    const { h, makeWindow, $, esc, dialog } = ui();
    let info; try { info = await api.pluginSettingsGet(id); } catch (e) { return dialog({ icon: 'stop', title: 'Ayarlar açılamadı', text: e.message }); }
    const val = (a) => (a.anahtar in info.degerler ? info.degerler[a.anahtar] : a.varsayilan);
    const field = (a) => {
      if (a.tur === 'onay') return `<label style="width:auto"><input type="checkbox" data-k="${esc(a.anahtar)}" ${val(a) ? 'checked' : ''}> ${esc(a.etiket)}</label>`;
      const lab = `<label style="width:150px">${esc(a.etiket)}</label>`;
      if (a.tur === 'secim') return lab + `<select class="field" data-k="${esc(a.anahtar)}">${a.secenekler.map(([v, e]) => `<option value="${esc(v)}" ${String(val(a)) === v ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select>`;
      if (a.tur === 'sayi') return lab + `<input class="field" type="number" data-k="${esc(a.anahtar)}" min="${a.min}" max="${a.max}" value="${esc(val(a))}" style="width:90px">`;
      return lab + `<input class="field" data-k="${esc(a.anahtar)}" value="${esc(val(a))}" style="width:200px">`;
    };
    const body = h(`<div class="content gray" style="box-shadow:none;padding:14px">${info.ayarlar.map((a) => `<div class="row">${field(a)}</div>${a.aciklama ? `<div class="hint" style="margin:-2px 0 6px">${esc(a.aciklama)}</div>` : ''}`).join('')}
      <div class="buttons" style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn" data-a="no">Vazgeç</button><button class="btn default" data-a="ok">Tamam</button></div></div>`);
    const win = makeWindow({ id: 'plset-' + id.replace(/[^\w-]/g, '_'), title: `${info.ad} — Ayarlar`, x: 300, y: 120, w: 420, body });
    win.addEventListener('click', async (e) => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'ok') {
        const values = Object.fromEntries([...win.querySelectorAll('[data-k]')].map((x) => [x.dataset.k, x.type === 'checkbox' ? x.checked : x.value]));
        try { await api.pluginSettingsSet(id, values); } catch (err) { return dialog({ icon: 'stop', title: 'Kaydedilemedi', text: err.message }); }
      }
      win.remove();
    });
  }

  // ---------- Eklenti Mağazası (retro katalog) ----------
  const CATS = [['', 'Tümü'], ['hazir', 'Hazır'], ['tema', 'Temalar'], ['profil', 'İşletim sistemleri'], ['arac', 'Araçlar'], ['dil', 'Diller'], ['duzeltme', 'Düzeltmeler'], ['arkaplan', 'Arka planlar'], ['ses', 'Ses paketleri'], ['yuklu', 'Yüklü']];
  const TYPE_NAMES = { tema: 'Tema', profil: 'İşletim sistemi', arac: 'Araç', dil: 'Dil', duzeltme: 'Düzeltme', arkaplan: 'Arka plan', ses: 'Ses paketi' };
  // Q193: mağaza ayrıntısı — sahibi, yıldız, indirme sayısı, sürüm notları, ekran görüntüleri
  async function storeDetailDialog(r) {
    const { h, esc, dialog } = ui();
    const wait = dialog({ icon: 'none', title: r.ad, text: t('Yükleniyor…'), buttons: [{ label: 'Kapat', value: 'no', cancel: true }] });
    let d; try { d = await api.storeDetail(r.repo); } catch (err) { document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove()); return dialog({ icon: 'stop', title: 'Ayrıntı alınamadı', text: err.message }); }
    document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove()); void wait;
    const html = `<div class="st-detail">
      <div class="hint"><span>${esc(t('Sahibi:'))}</span> <a href="#" data-open="${esc(d.sahipSayfa || '')}" data-notr>${esc(d.sahip || '')}</a>${d.sahipTur === 'Organization' ? ` <span>(${esc(t('kuruluş'))})</span>` : ''} · ★ ${d.yildiz} · ⇣ <span data-notr>${d.indirme}</span> <span>${esc(t('indirme'))}</span>${d.surum ? ` · <span data-notr>v${esc(d.surum)}</span>` : ''}${d.lisans ? ` · <span data-notr>${esc(d.lisans)}</span>` : ''}</div>
      ${d.ekranlar.length ? `<div class="st-shots">${d.ekranlar.map((u) => `<img src="${u}" alt="">`).join('')}</div>` : `<div class="hint" style="margin:8px 0">${esc(t('Bu eklenti ekran görüntüsü yayınlamamış.'))}</div>`}
      ${d.notlar ? `<div class="hint" style="margin-top:6px">${esc(t('Sürüm notları:'))}</div><div class="cmd-box" data-notr style="height:auto;max-height:120px;white-space:pre-wrap">${esc(d.notlar)}</div>` : ''}</div>`;
    const p = dialog({ icon: 'none', title: r.ad, html, buttons: [{ label: 'Kapat', value: 'no', cancel: true }] });
    setTimeout(() => document.querySelectorAll('.st-detail [data-open]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); if (a.dataset.open) api.openExternal(a.dataset.open); })), 50);
    return p;
  }
  async function openStore() {
    const { h, makeWindow, $, $$, esc, dialog } = ui();
    const body = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div class="infobar"><input class="field" id="sq" placeholder="Eklentilerde ara…" style="width:230px"><span class="hint st-status">Yükleniyor…</span></div>
      <div style="display:flex;flex:1;min-height:0">
        <div class="content st-cats" style="width:170px;flex:none;padding:6px" role="listbox">${CATS.map(([k, n]) => `<div class="help-item" role="option" tabindex="0" data-cat="${k}">${n}</div>`).join('')}</div>
        <div class="content st-list" style="flex:1;padding:6px"></div>
      </div>
      <div class="footer" style="display:flex;gap:8px;padding:8px 12px;border-top:1px solid #888;align-items:center">
        <button class="btn" data-a="file">Dosyadan kur…</button><button class="btn" data-a="refresh">Yenile</button><span class="grow" style="flex:1"></span>
        <button class="btn" data-a="dev">Eklenti nasıl yapılır?</button></div></div>`);
    const win = makeWindow({ id: 'store', title: 'Eklenti Mağazası', x: 120, y: 50, w: 760, hgt: 480, body });
    let cat = 'hazir'; let items = []; let installed = []; let bundled = []; let updates = [];
    const list = $('.st-list', win);
    const render = () => {
      $$('.st-cats .help-item', win).forEach((c) => c.classList.toggle('selected', c.dataset.cat === cat));
      const q = $('#sq', win).value.toLocaleLowerCase();
      const isInst = (it) => installed.find((p) => p.source === `magaza:${it.repo}`);
      let rows;
      if (cat === 'yuklu') {
        rows = installed.map((p) => ({ installed: p, ad: p.ad, yazar: p.yazar, aciklama: p.aciklama, tur: (p.turler || [])[0] || 'arac', yildiz: null, repo: String(p.source || '').startsWith('magaza:') ? p.source.slice(7) : null, guncelleme: updates.find((u) => u.id === p.id) }));
      } else {
        // Hazır eklentiler (uygulamayla gelir, internet gerekmez) + GitHub mağazası
        const hz = bundled.map((b) => ({ hazir: b.path, ad: b.manifest.ad, yazar: b.manifest.yazar, aciklama: b.manifest.aciklama, tur: (b.manifest.turler || [])[0] || 'arac', yildiz: null, installed: installed.find((p) => p.id === b.manifest.id) }));
        const gh = items.filter((it) => !bundled.some((b) => it.repo && it.repo.toLowerCase().endsWith('/' + b.manifest.id.split('.').pop()))).map((it) => ({ ...it, installed: isInst(it) }));
        rows = cat === 'hazir' ? hz : [...hz, ...gh].filter((it) => !cat || it.tur === cat);
      }
      rows = rows.filter((r) => !q || `${r.ad} ${r.yazar} ${r.aciklama}`.toLocaleLowerCase().includes(q));
      list.innerHTML = '';
      if (!rows.length) list.appendChild(h(`<div class="hint" style="padding:20px;text-align:center">${cat === 'yuklu' ? 'Henüz eklenti kurulmadı.' : 'Bu bölümde eklenti yok. Kendi eklentinizi yayınlamak için “Eklenti nasıl yapılır?” düğmesine bakın.'}</div>`));
      for (const r of rows) {
        const el = h(`<div class="os-row" style="align-items:flex-start;padding:8px">
          <span class="os-ic">${I().folderIcon(r.tur === 'tema' ? '#f2b55a' : r.tur === 'dil' ? '#6fdc8c' : r.tur === 'profil' ? '#9ab6ff' : r.tur === 'duzeltme' ? '#e98aa5' : '#c8c8c8')}</span>
          <span class="os-tx"><b>${esc(r.ad)}</b><span class="hint"><span>${esc(TYPE_NAMES[r.tur] || '')}</span> · <span>${esc(t('Sahibi:'))}</span> <span data-notr>${esc(r.hazir ? 'KAE Labs' : r.yazar || '')}</span>${r.yildiz !== null && r.yildiz !== undefined ? ` · ★ ${r.yildiz}` : ''}${r.guncelleme ? ` · <b class="st-upd">${esc(t('Güncelleme: {a}', { a: r.guncelleme.yeni }))}</b>` : ''}${r.hazir ? ' · <span>Hazır</span>' : ''}${r.installed ? ` · <span>${esc(r.installed.enabled ? 'Kurulu' : 'Kapalı')}</span>` : ''}</span>
            <span class="hint" style="margin-top:3px">${esc(r.aciklama || '')}</span></span>
          <span style="display:flex;flex-direction:column;gap:4px"></span></div>`);
        const btns = el.lastElementChild;
        const add = (label, fn) => { const b = h(`<button class="btn" style="min-width:90px">${label}</button>`); b.addEventListener('click', fn); btns.appendChild(b); };
        if (r.guncelleme) add(t('Güncelle'), async (e) => {
          e.target.disabled = true; e.target.textContent = t('İndiriliyor…');
          try { const f = await api.storeDownload(r.guncelleme.repo); await installFile(f, `magaza:${r.guncelleme.repo}`); updates = updates.filter((u) => u.id !== r.guncelleme.id); } catch (err) { dialog({ icon: 'stop', title: 'İndirilemedi', text: err.message }); }
          await refresh(false);
        });
        if (r.repo && !r.hazir) add(t('Ayrıntı'), () => storeDetailDialog(r));
        if (r.installed) {
          if (r.installed.ayarlar && r.installed.ayarlar.length && r.installed.enabled) add('Ayarlar…', () => openPluginSettings(r.installed.id));
          add(r.installed.enabled ? 'Kapat' : 'Aç', async () => { await api.pluginToggle(r.installed.id, !r.installed.enabled); await refresh(false); });
          add('Kaldır', async () => {
            const c = await dialog({ title: `“${r.installed.ad}” kaldırılsın mı?`, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Kaldır', value: 'yes', default: true }] });
            if (c.button === 'yes') { await api.pluginUninstall(r.installed.id); await refresh(false); }
          });
        } else if (r.hazir) {
          add('Kur', async () => { await installFile(r.hazir, 'hazir'); await refresh(false); });
        } else if (r.repo) {
          add('Kur', async (e) => {
            e.target.disabled = true; e.target.textContent = 'İndiriliyor…';
            try { const f = await api.storeDownload(r.repo); await installFile(f, `magaza:${r.repo}`); } catch (err) { dialog({ icon: 'stop', title: 'İndirilemedi', text: err.message }); }
            await refresh(false);
          });
        }
        if (r.site) add('Sayfası', () => api.openExternal(r.site));
        list.appendChild(el);
      }
    };
    async function refresh(force) {
      installed = await api.pluginList();
      try { bundled = api.pluginBundled ? await api.pluginBundled() : []; } catch { bundled = []; }
      try { updates = api.pluginUpdates ? await api.pluginUpdates(!!force) : []; } catch { updates = []; }
      try { if (force || !items.length) items = await api.storeList(force); $('.st-status', win).textContent = `${items.length} eklenti · GitHub “retrovm-eklenti”`; }
      catch (e) { $('.st-status', win).textContent = e.message; }
      render();
    }
    $$('.st-cats .help-item', win).forEach((c) => c.addEventListener('click', () => { cat = c.dataset.cat; render(); }));
    $('#sq', win).addEventListener('input', render);
    win.addEventListener('click', async (e) => {
      const a = e.target.dataset && e.target.dataset.a; if (!a) return;
      if (a === 'refresh') refresh(true);
      if (a === 'file') { const f = await api.pickFile('plugin'); if (f && await installFile(f)) refresh(false); }
      if (a === 'dev') dialog({ icon: 'vm', title: 'Eklenti nasıl yapılır?', text: 'Herkes eklenti yayınlayabilir: eklenti.json ve dosyalarınızı .rvplugin olarak paketleyin, GitHub’da herkese açık bir repoda sürüm olarak yayınlayın ve repoya “retrovm-eklenti” konusunu ekleyin. Mağazada otomatik görünür.',
        html: '<div class="cmd-box" data-notr style="height:auto">npm run eklenti:paketle -- klasör\n\nKonular: retrovm-eklenti + retrovm-tema | retrovm-profil | retrovm-arac | retrovm-dil | retrovm-duzeltme</div><div class="hint" style="margin-top:6px">Ayrıntılı rehber: depodaki docs/EKLENTI.md</div>' });
    });
    render(); refresh(false);
    return win;
  }

  window.RVPlugins = { openPluginSettings, applyContributions, initMain, openStore, installFile, sanitize };
})();
