// RetroVM — ana pencere (masaüstü, VM simgeleri, sihirbaz, ayarlar)
(() => {
  const I = window.RVIcons;
  const { $, $$, h, esc, fmtRam, makeWindow, dialog, tabs } = window.RVUI;
  const api = window.retrovm;
  const STATE_TR = { off: 'Kapalı', running: 'Çalışıyor', saved: 'Kaydedildi', paused: 'Duraklatıldı' };

  let vms = []; let host = {}; let prof = { families: [], profiles: {} }; let settings = {};
  let selectedId = null; const liveThumbs = {};
  let multi = new Set(); // Ctrl/Shift ile seçilen VM'ler (Q100)
  const isSel = (id) => (multi.size ? multi.has(id) : id === selectedId);
  const selectedList = () => (multi.size ? vms.filter((v) => multi.has(v.id)) : vms.filter((v) => v.id === selectedId));
  const selected = () => vms.find((v) => v.id === selectedId);

  async function refresh() { vms = await api.listVMs(); renderGrids(); renderDeskFolders(); }

  // ================= Uygulama başlık çubuğu + menü =================
  function buildAppTitle() {
    const bar = h(window.RVUI.titlebarHtml('RetroVM', 'apptitle'));
    document.body.prepend(bar);
    $('.close', bar).addEventListener('click', () => api.win('close'));
    $('.zoom', bar).addEventListener('click', () => api.win('zoom'));
    $('.collapse', bar).addEventListener('click', () => api.win('minimize'));
    bar.addEventListener('dblclick', () => api.win('zoom'));
  }

  const MENUS = {
    dosya: [['Yeni Sanal Makine…', '@yeni', () => openWizard()], ['OStore…', '@ostore', () => window.RVOStore.open()], '@recent', ['Yeni Klasör', '', () => { const w = $('.window.active'); newGroup(w && w.id.startsWith('grp-') ? w.id.slice(4) : ''); }], ['Disk İçe Aktar…', '', () => importDisk()], '-', ['Sanal Makine İçe Aktar (.retrovm / .ova)…', '', () => importVMFile()], ['VirtualBox’tan Aktar…', '', () => vboxImport(false)], '-', ['Masaüstü Arka Planı…', '', () => openDesktopPrefs()], ['Tercihler…', '@tercihler', () => openDesktopPrefs()], '-', ['Çıkış', 'Ctrl+Q', () => (api.requestQuit ? api.requestQuit() : api.win('close'))]],
    duzen: [['Geri Al', 'Ctrl+Z', null, true], '-', ['Kes', 'Ctrl+X', null, true], ['Kopyala', 'Ctrl+C', null, true], ['Yapıştır', 'Ctrl+V', null, true], ['Tümünü Seç', 'Ctrl+A', null, true]],
    makine: [['Başlat', '@baslat', () => selected() && startVM(selected())], ['Ayarlar…', '@ayarlar', () => selected() && openSettings(selected())], ['Bilgi Al', '@bilgi', () => selected() && openInfo(selected())], '-',
      ['Klonla…', '', () => selected() && cloneVM(selected())], ['Dışa Aktar…', '', () => selected() && exportVM(selected())], ['Etiket', '', () => selected() && pickLabel(selected())], ['Klasöre Taşı…', '', () => selected() && moveToGroup(selected())], '-', ['Çöp Kutusuna At', '@sil', () => selected() && trashVM(selected())]],
    gorunum: [['Simge Olarak', '', () => setView('icons')], ['Liste Olarak', '', () => setView('list')], '-', ['Küçük Simgeler', '', () => setIconSize('kucuk')], ['Orta Simgeler', '', () => setIconSize('orta')], ['Büyük Simgeler', '', () => setIconSize('buyuk')], '-', ['Ada Göre Sırala', '', () => sortBy('name')], ['Duruma Göre Sırala', '', () => sortBy('state')], ['Etikete Göre Sırala', '', () => sortBy('label')], '-', ['Etkinlik Monitörü', '@etkinlik', () => openActivityMonitor()], ['Tema ve Masaüstü…', '', () => openDesktopPrefs()]],
    eklentiler: [['Eklenti Mağazası…', '', () => window.RVPlugins.openStore()], ['Dosyadan Eklenti Kur…', '', async () => { const f = await api.pickFile('plugin'); if (f) window.RVPlugins.installFile(f); }]],
    yardim: [['Günün İpucu…', '', () => showTip(true)], ['Tanıtım Turu', '', () => startTour()], ['RetroVM Yardım', '@yardim', () => window.RVHelp.open()], ['Klavye Kısayolları…', '@kisayollar', () => openShortcuts()], ['Balon İpuçlarını Göster/Gizle', '', () => toggleBalloons()], '-', ['Sorun Bildir…', '', () => reportProblem()], ['Donanım Hızlandırma Nasıl Açılır?', '', () => showAccelHelp(true)], ['Komut Satırı Aracını Kur', '', () => installCli()], '-', ['Neler Yeni?', '', () => openWhatsNew()], ['Güncellemeleri Denetle…', '', () => checkUpdates(true)], ['RetroVM Hakkında', '', () => openAbout()]],
  };
  let openMenu = null;
  function buildMenus() {
    $('#logo').innerHTML = I.logoIcon(); $('#logo2').innerHTML = I.logoIcon();
    $$('#menubar .menu').forEach((m) => {
      const dd = h('<div class="dropdown"></div>');
      MENUS[m.dataset.menu].forEach((it) => {
        if (it === '-') return dd.appendChild(h('<div class="sep"></div>'));
        if (it === '@recent') return dd.appendChild(h('<div class="recent-slot" style="display:contents"></div>'));
        const [label, key, fn, disabled] = it;
        const sc = key && key[0] === '@' ? key.slice(1) : '';
        const el = h(`<div class="item ${disabled ? 'disabled' : ''}"><span>${esc(label)}</span><span class="key" data-notr ${sc ? `data-sc="${sc}"` : ''}>${esc(sc ? window.RVKeys.label(sc) : key)}</span></div>`);
        el.addEventListener('mouseup', () => { closeMenus(); if (!disabled && fn) fn(); });
        dd.appendChild(el);
      });
      m._dd = dd; $('#dropdowns').appendChild(dd);
      m.addEventListener('mousedown', (e) => { e.stopPropagation(); const was = openMenu === m; closeMenus(); if (!was) openDropdown(m); });
      m.addEventListener('mouseenter', () => { if (openMenu && openMenu !== m) { closeMenus(); openDropdown(m); } });
    });
    addEventListener('mousedown', (e) => { if (!(e.target.closest && e.target.closest('.dropdown'))) closeMenus(); });
    // Q165: Ctrl+1…5 son açılan makineyi başlatır
    addEventListener('keydown', (e) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey || !/^[1-5]$/.test(e.key) || capturingKey) return;
      const vm = vms.find((v) => v.id === (settings.recent || [])[+e.key - 1]); if (vm) { e.preventDefault(); startVM(vm); }
    });
    // Q151: kısayollar kullanıcı tarafından değiştirilebilir (RVKeys)
    addEventListener('keydown', (e) => {
      if (capturingKey) return;
      const act = window.RVKeys.match(e, 'main'); if (!act) return;
      const typing = e.target.closest && e.target.closest('input,textarea,select,[contenteditable]');
      if (typing && !(e.ctrlKey || e.altKey || /^F\d+$/.test(e.key))) return; // yazarken düz tuşları kaçırma
      const run = {
        yeni: () => openWizard(), ostore: () => window.RVOStore.open(), tercihler: () => openDesktopPrefs(), etkinlik: () => openActivityMonitor(),
        baslat: () => selected() && startVM(selected()), ayarlar: () => selected() && openSettings(selected()), bilgi: () => selected() && openInfo(selected()),
        sil: () => selected() && trashVM(selected()), yardim: () => window.RVHelp.open(), kisayollar: () => openShortcuts(),
        ara: () => { const s = $('.window.active .vm-search') || $('.vm-search'); if (!s) { openManager().then(() => { const n = $('.vm-search'); if (n) n.focus(); }); return; } s.focus(); s.select(); },
      }[act];
      if (run) { e.preventDefault(); run(); }
    });
  }
  /** Eklenti komutlarını Eklentiler menüsüne yerleştir */
  function setPluginMenus(menus) {
    const m = $('#menubar .menu[data-menu=eklentiler]'); if (!m || !m._dd) return;
    const dd = m._dd; dd.innerHTML = '';
    const withSettings = (setPluginMenus.settingsList || []).map((p) => [t('{a} Ayarları…', { a: p.ad }), '', () => window.RVPlugins.openPluginSettings(p.id)]);
    const items = [...MENUS.eklentiler, ...(menus.length ? ['-', ...menus.map((x) => [x.label, '', () => api.pluginCommand(x.pluginId, x.cmdId)])] : []), ...(withSettings.length ? ['-', ...withSettings] : [])];
    items.forEach((it) => {
      if (it === '-') return dd.appendChild(h('<div class="sep"></div>'));
      const el = h(`<div class="item"><span>${esc(it[0])}</span><span class="key">${esc(it[1])}</span></div>`);
      el.addEventListener('mouseup', () => { closeMenus(); it[2](); }); dd.appendChild(el);
    });
  }
  function openDropdown(m) { openMenu = m; m.classList.add('open'); m._dd.style.left = m.offsetLeft + 'px'; m._dd.classList.add('show'); RVSound.play('click'); }
  function closeMenus() { openMenu = null; $$('#menubar .menu').forEach((m) => m.classList.remove('open')); $$('.dropdown').forEach((d) => d.classList.remove('show')); }
  // Q195: menü çubuğu — çalışan VM sayısı, bilgisayar yükü, internet durumu
  function setupMenubarIndicators() {
    const net = () => { const el = $('#mbNet'); if (!el) return; const on = navigator.onLine; el.textContent = on ? '●' : '○'; el.className = 'mb-net ' + (on ? 'on' : 'off'); el.title = t(on ? 'Çevrimiçi' : 'Çevrimdışı — OStore ve güncellemeler çalışmaz'); };
    addEventListener('online', net); addEventListener('offline', net); net();
    if (api.onHostLoad) api.onHostLoad((l) => {
      const c = $('#mbCpu'); const m = $('#mbMem'); if (!c) return;
      c.style.height = l.cpu + '%'; m.style.height = l.mem + '%';
      $('#mbLoad').title = t('Bilgisayar: işlemci %{a} · bellek %{b}', { a: l.cpu, b: l.mem });
      const r = $('#mbRun'); r.textContent = l.running ? '▶ ' + l.running : ''; r.style.display = l.running ? '' : 'none';
    });
    const run = $('#mbRun');
    if (run) run.addEventListener('click', () => { const b = run.getBoundingClientRect(); const on = vms.filter((v) => v.state === 'running' || v.state === 'paused'); showMenuAt(b.left - 120, b.bottom + 2, on.length ? on.map((v) => [`${v.state === 'paused' ? '❚❚ ' : '▶ '}${v.name}`, () => api.openVM(v.id)]) : [[t('Çalışan sanal makine yok'), () => {}, true]]); });
  }
  function tickClock() { $('#clock').textContent = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }

  // ================= Masaüstü =================
  function applySettings() {
    const d = settings.desktop || {};
    const desk = $('#desktop');
    const base = d.color || '#5f6b9c';
    const patterns = {
      dots: [`radial-gradient(circle at 1px 1px, rgba(255,255,255,.09) 1px, transparent 1.5px)`, '6px 6px'],
      grid: [`linear-gradient(rgba(255,255,255,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.07) 1px, transparent 1px)`, '8px 8px'],
      checker: [`conic-gradient(rgba(0,0,0,.08) 25%, transparent 0 50%, rgba(0,0,0,.08) 0 75%, transparent 0)`, '4px 4px'],
      sky: [`radial-gradient(ellipse 120px 40px at 20% 30%, rgba(255,255,255,.55), transparent 70%), radial-gradient(ellipse 160px 50px at 70% 20%, rgba(255,255,255,.45), transparent 70%), radial-gradient(ellipse 140px 45px at 50% 70%, rgba(255,255,255,.4), transparent 70%), linear-gradient(#6fa0e8, #b8d4f5)`, '100% 100%'],
      none: ['none', 'auto'],
    };
    const pb = d.kind === 'eklenti' && (window.RVUI.applyTheme.pluginBackgrounds || []).find((b) => b.key === d.key);
    if (pb) { // eklenti arka planı (Q123): renk + gradyan deseni
      desk.style.backgroundColor = pb.renk; desk.style.backgroundImage = pb.desen || 'none'; desk.style.backgroundSize = pb.boyut || 'auto';
    } else if (d.kind === 'image' && d.image) {
      desk.style.backgroundImage = `url("${d.image.replace(/"/g, '%22')}")`; desk.style.backgroundSize = 'cover'; desk.style.backgroundColor = base;
    } else {
      const [img, size] = patterns[d.pattern] || patterns.dots;
      desk.style.backgroundColor = base;
      desk.style.backgroundImage = d.pattern === 'sky' ? img : `${img === 'none' ? '' : img + ', '}linear-gradient(135deg, ${base}, ${shade(base, -12)})`;
      desk.style.backgroundSize = d.pattern === 'sky' ? '100% 100%' : `${size}, 100% 100%`;
    }
    window.RVUI.applyTheme(settings);
  }
  function shade(hex, pct) {
    const n = parseInt(hex.slice(1), 16); const f = (c) => Math.max(0, Math.min(255, Math.round(c + (pct / 100) * 255)));
    return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('');
  }

  function buildDesk() {
    const items = [
      { label: 'Sanal Makineler', icon: I.computerIcon('other', 'running'), fn: () => openManager() },
      { label: 'Yeni VM', icon: I.newVmIcon(), fn: () => openWizard() },
      { label: 'OStore', icon: I.ostoreIcon(), fn: () => window.RVOStore.open(), title: 'Ücretsiz işletim sistemleri: Linux, BSD, alternatif ve hafif sistemler' },
      { label: 'ISO Kütüphanesi', icon: I.discIcon(), fn: () => openIsoLibrary() },
      { label: 'Eklenti Mağazası', icon: I.storeIcon(), fn: () => window.RVPlugins.openStore(), title: 'Temalar, işletim sistemi profilleri, diller ve araçlar' },
      { label: 'Anlık Görüntüler', icon: I.snapshotIcon(), fn: () => selected() ? openSnapshots(selected()) : dialog({ title: 'Önce bir sanal makine seçin', text: 'Anlık görüntü ağacını görmek için bir VM simgesine tıklayın.' }) },
    ];
    const box = $('#deskIcons'); box.innerHTML = '';
    items.forEach((it) => { const el = deskIcon(it.label, it.icon, it.fn); if (it.title) el.title = it.title; box.appendChild(el); });
    box.appendChild(h('<div id="deskFolders" style="display:contents"></div>'));
    const trash = deskIcon('Çöp Kutusu', I.trashIcon(), () => openTrash());
    trash.id = 'trashIcon'; makeDropTarget(trash, (id) => trashVM(vms.find((v) => v.id === id)));
    box.appendChild(trash);
    renderDeskFolders(); setupDesktopDrop(); renderDeskAliases();
  }
  function deskIcon(label, icon, fn) {
    const el = h(`<div class="desk-icon">${icon}<span class="label">${esc(label)}</span></div>`);
    el.addEventListener('mousedown', () => { $$('.desk-icon').forEach((d) => d.classList.remove('selected')); el.classList.add('selected'); });
    el.addEventListener('dblclick', fn);
    return el;
  }
  function renderDeskFolders() {
    const box = $('#deskFolders'); if (!box) return;
    box.innerHTML = '';
    (settings.groups || []).filter((g) => !g.includes('/')).forEach((g) => box.appendChild(folderItem(g, deskIcon)));
  }
  async function dropIso(vm, file) {
    const name = file.split(/[\\/]/).pop();
    try {
      if (vm.state === 'running' || vm.state === 'paused') await api.changeIso(vm.id, file); else await api.updateVM(vm.id, { iso: file });
      RVSound.play('click'); await refresh();
      dialog({ icon: 'vm', title: t('{a} takıldı', { a: name }), text: t('“{a}” sanal makinesinin CD/DVD sürücüsüne takıldı.', { a: vm.name }) });
    } catch (err) { dialog({ icon: 'stop', title: 'Takılamadı', text: err.message }); }
  }
  // Q159: VM'i masaüstüne bırak → RetroVM masaüstünde kısayol simgesi
  function renderDeskAliases() {
    const box = $('#deskAliases'); if (!box) return;
    box.innerHTML = '';
    for (const a of settings.desktopAliases || []) {
      const vm = vms.find((v) => v.id === a.id); if (!vm) continue;
      const el = h(`<div class="desk-icon alias" style="left:${a.x}px;top:${a.y}px" data-id="${esc(vm.id)}" draggable="true" title="${esc(t('{a} (kısayol)', { a: vm.name }))}">${I.computerIcon(vm.os, vm.state)}<span class="alias-arrow" aria-hidden="true">↗</span><span class="label">${esc(vm.name)}</span></div>`);
      el.addEventListener('mousedown', () => { $$('.desk-icon').forEach((d) => d.classList.remove('selected')); el.classList.add('selected'); });
      el.addEventListener('dblclick', () => startVM(vm));
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-alias', vm.id); e.dataTransfer.effectAllowed = 'move'; });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); showMenuAt(e.clientX, e.clientY, [[t('Başlat'), () => startVM(vm)], [t('Kısayolu kaldır'), () => removeAlias(vm.id)]]); });
      box.appendChild(el);
    }
  }
  async function removeAlias(id) { settings = await api.setSettings({ desktopAliases: (settings.desktopAliases || []).filter((a) => a.id !== id) }); renderDeskAliases(); }
  function setupDesktopDrop() {
    const desk = $('#desktop'); if (!desk || desk._drop) return; desk._drop = true;
    if (!$('#deskAliases')) desk.appendChild(h('<div id="deskAliases" class="desk-aliases"></div>'));
    desk.addEventListener('dragover', (e) => { const ty = [...e.dataTransfer.types]; if ((ty.includes('text/x-vm') || ty.includes('text/x-alias')) && (e.target === desk || e.target.id === 'deskAliases')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    desk.addEventListener('drop', async (e) => {
      const id = e.dataTransfer.getData('text/x-vm') || e.dataTransfer.getData('text/x-alias'); if (!id) return;
      if (!(e.target === desk || e.target.id === 'deskAliases')) return;
      e.preventDefault();
      const r = desk.getBoundingClientRect(); const pos = { id, x: Math.max(4, Math.round(e.clientX - r.left - 36)), y: Math.max(4, Math.round(e.clientY - r.top - 30)) };
      settings = await api.setSettings({ desktopAliases: [...(settings.desktopAliases || []).filter((a) => a.id !== id), pos] });
      renderDeskAliases();
    });
    // Kısayolu Çöp Kutusu'na bırakmak yalnızca kısayolu kaldırır
    const trash = $('#trashIcon');
    if (trash) trash.addEventListener('drop', (e) => { const id = e.dataTransfer.getData('text/x-alias'); if (id) { e.preventDefault(); e.stopPropagation(); trash.classList.remove('selected'); removeAlias(id); } }, true);
  }
  // ================= Klasörler (Q164): renkli ve iç içe ("Üst/Alt" biçiminde saklanır) =================
  const FOLDER_COLORS = [['', 'Varsayılan'], ['#e8c547', 'Sarı'], ['#e07a3f', 'Turuncu'], ['#d9534f', 'Kırmızı'], ['#b06ad1', 'Mor'], ['#4a8fe0', 'Mavi'], ['#4cae4c', 'Yeşil'], ['#8a8a8a', 'Gri']];
  const folderName = (g) => g.split('/').pop();
  const childGroups = (g) => (settings.groups || []).filter((x) => x.startsWith(g + '/') && !x.slice(g.length + 1).includes('/'));
  const inFolderTree = (v, g) => v.group === g || (v.group || '').startsWith(g + '/');
  function folderItem(g, make) {
    const n = vms.filter((v) => inFolderTree(v, g)).length; const sub = childGroups(g).length;
    const el = make(`${folderName(g)} (${n})`, I.folderIcon((settings.groupColors || {})[g]), () => openManager(g));
    el.classList.add('folder'); el.dataset.folder = g;
    if (sub) el.title = t('{a} alt klasör', { a: sub });
    makeDropTarget(el, async (id) => { await api.updateVM(id, { group: g }); await refresh(); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); folderMenu(e.clientX, e.clientY, g); });
    return el;
  }
  function folderMenu(x, y, g) {
    showMenuAt(x, y, [[t('Aç'), () => openManager(g)], [t('Alt klasör oluştur…'), () => newGroup(g)], [t('Renk…'), () => pickFolderColor(g)], [t('Yeniden adlandır…'), () => renameGroup(g)], '-', [t('Klasörü sil'), () => deleteGroup(g)]]);
  }
  async function pickFolderColor(g) {
    const cur = (settings.groupColors || {})[g] || '';
    const html = `<div class="fcolors">${FOLDER_COLORS.map(([c, n]) => `<label class="choice fcolor"><input type="radio" name="fc" data-in="fc_${c.slice(1) || 'def'}" ${cur === c ? 'checked' : ''}><span style="display:flex;flex-direction:column;align-items:center;width:52px">${I.folderIcon(c).replace('<svg ', '<svg width="32" height="32" ')}<span>${esc(t(n))}</span></span></label>`).join('')}</div>`;
    const r = await dialog({ icon: 'none', title: t('“{a}” klasör rengi', { a: folderName(g) }), html, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Tamam', value: 'ok', default: true }] });
    if (r.button !== 'ok') return;
    const k = Object.keys(r.inputs).find((y) => r.inputs[y]); const c = !k || k === 'fc_def' ? '' : '#' + k.slice(3);
    const groupColors = { ...(settings.groupColors || {}) }; if (c) groupColors[g] = c; else delete groupColors[g];
    settings = await api.setSettings({ groupColors }); renderDeskFolders(); renderGrids();
  }
  async function renameGroup(g) {
    const r = await dialog({ icon: 'none', title: 'Klasörü yeniden adlandır', html: `<div class="row"><label style="width:60px">Ad:</label><input class="field" data-in="name" value="${esc(folderName(g))}"></div>`, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Tamam', value: 'ok', default: true }] });
    const nn = (r.inputs.name || '').trim().replace(/\//g, '-'); if (r.button !== 'ok' || !nn) return;
    const parent = g.includes('/') ? g.slice(0, g.lastIndexOf('/') + 1) : ''; const ng = parent + nn;
    if (ng === g || (settings.groups || []).includes(ng)) return;
    const ren = (x) => (x === g ? ng : x.startsWith(g + '/') ? ng + x.slice(g.length) : x);
    const groupColors = {}; for (const [k, v] of Object.entries(settings.groupColors || {})) groupColors[ren(k)] = v;
    for (const v of vms.filter((v) => inFolderTree(v, g))) await api.updateVM(v.id, { group: ren(v.group) });
    settings = await api.setSettings({ groups: (settings.groups || []).map(ren), groupColors });
    $$('.window').forEach((w) => { if (w.id === 'grp-' + g || w.id.startsWith('grp-' + g + '/')) w.remove(); });
    await refresh();
  }
  async function deleteGroup(g) {
    const n = vms.filter((v) => inFolderTree(v, g)).length;
    const r = await dialog({ icon: 'warn', title: t('“{a}” klasörü silinsin mi?', { a: folderName(g) }), text: n ? t('İçindeki {a} sanal makine silinmez; üst klasöre taşınır.', { a: n }) : '', buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Sil', value: 'yes', default: true }] });
    if (r.button !== 'yes') return;
    const parent = g.includes('/') ? g.slice(0, g.lastIndexOf('/')) : null;
    for (const v of vms.filter((v) => inFolderTree(v, g))) await api.updateVM(v.id, { group: parent });
    const groupColors = { ...(settings.groupColors || {}) }; for (const k of Object.keys(groupColors)) if (k === g || k.startsWith(g + '/')) delete groupColors[k];
    settings = await api.setSettings({ groups: (settings.groups || []).filter((x) => x !== g && !x.startsWith(g + '/')), groupColors });
    $$('.window').forEach((w) => { if (w.id === 'grp-' + g || w.id.startsWith('grp-' + g + '/')) w.remove(); });
    await refresh();
  }
  function makeDropTarget(el, onDrop) {
    el.addEventListener('dragover', (e) => { const ty = [...e.dataTransfer.types]; if (!ty.includes('text/x-vm') && !ty.includes('text/x-alias')) return; e.preventDefault(); el.classList.add('selected'); });
    el.addEventListener('dragleave', () => el.classList.remove('selected'));
    el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('selected'); const id = e.dataTransfer.getData('text/x-vm'); if (id) onDrop(id); });
  }

  // ================= Sanal makineler penceresi (ve klasör pencereleri) =================
  async function openManager(group = null) {
    const id = group ? 'grp-' + group : 'mgr';
    const body = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div class="infobar"><span class="count"></span><input type="search" class="field vm-search" placeholder="Ara…" aria-label="Sanal makinelerde ara" title="Ad, sistem, etiket veya notlarda arar (Ctrl+F)">
        <select class="field vm-filter" data-f="state" aria-label="Durum" title="Durum"><option value="">Tüm durumlar</option><option value="on">Çalışan</option><option value="off">Kapalı</option><option value="saved">Kaydedilmiş</option></select>
        <select class="field vm-filter" data-f="os" aria-label="Sistem" title="Sistem"><option value="">Tüm sistemler</option><option value="windows">Windows</option><option value="linux">Linux</option><option value="other">Diğer</option></select>
        <select class="field vm-filter" data-f="label" aria-label="Etiket" title="Etiket"><option value="">Tüm etiketler</option>${Object.keys(I.LABEL_COLORS).filter((k) => k !== 'yok').map((k) => `<option value="${k}">${esc(t(I.LABEL_NAMES[k]))}</option>`).join('')}</select><span class="ib-info" title="${esc(t('{a} GB kullanılabilir · Hızlandırma: {b}', { a: host.freeDisk ?? '?', b: host.accel || '?' }))}">${host.freeDisk ?? '?'} GB kullanılabilir · Hızlandırma: ${esc(host.accel || '?')}</span></div>
      <div class="content"><div class="vm-grid" data-group="${esc(group || '')}"></div></div></div>`);
    const off = group ? 30 + (settings.groups || []).indexOf(group) * 24 : 0;
    const win = makeWindow({ id, title: group ? group.split('/').join(' ▸ ') : 'Sanal Makineler', x: 30 + off, y: 24 + off, w: 700, hgt: 380, body });
    $('.vm-search', win).addEventListener('input', () => renderGrids());
    $$('.vm-filter', win).forEach((f) => f.addEventListener('change', () => { f.classList.toggle('on', !!f.value); renderGrids(); }));
    $('.vm-search', win).addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = ''; renderGrids(); } });
    if (group) makeDropTarget($('.content', win), async (vmId) => { await api.updateVM(vmId, { group }); await refresh(); });
    else makeDropTarget($('.content', win), async (vmId) => { await api.updateVM(vmId, { group: null }); await refresh(); });
    renderGrids();
  }
  /** Arama (Q113): ad, sistem sürümü, işletim sistemi, etiket adı, klasör ve notlar */
  function matchVM(v, q) {
    const hay = [v.name, v.version, v.os, v.arch, v.group, v.notes, I.LABEL_NAMES[v.label || 'yok'], window.t(I.LABEL_NAMES[v.label || 'yok'] || '')].filter(Boolean).join('\n').toLocaleLowerCase();
    return q.split(/\s+/).every((w) => hay.includes(w));
  }
  function renderGrids() {
    refreshRecent(); renderDeskAliases();
    $$('.vm-grid').forEach((grid) => {
      const group = grid.dataset.group || null;
      const win = grid.closest('.window');
      const q = (($('.vm-search', win) || {}).value || '').trim().toLocaleLowerCase();
      const F = {}; $$('.vm-filter', win).forEach((f) => { F[f.dataset.f] = f.value; });
      const okF = (v) => (!F.state || (F.state === 'on' ? v.state === 'running' || v.state === 'paused' : v.state === F.state))
        && (!F.os || (F.os === 'other' ? !['windows', 'linux'].includes(v.os) : v.os === F.os)) && (!F.label || v.label === F.label);
      const filtering = q || F.state || F.os || F.label;
      const list = (group ? vms.filter((v) => (filtering ? inFolderTree(v, group) : v.group === group)) : vms).filter((v) => (!q || matchVM(v, q)) && okF(v));
      $('.count', win).textContent = `${list.length} öğe`;
      grid.dataset.size = settings.iconSize || 'orta';
      grid.innerHTML = '';
      if (settings.view === 'list') { grid.style.display = 'block'; grid.appendChild(listView(list)); return; }
      grid.style.display = '';
      if (group && !filtering) childGroups(group).forEach((g) => grid.appendChild(folderItem(g, (label, icon, fn) => { const el = h(`<div class="vm-icon folder-in"><div class="thumbwrap">${icon}</div><span class="label">${esc(label)}</span></div>`); el.addEventListener('dblclick', fn); return el; })));
      list.forEach((vm) => grid.appendChild(vmIcon(vm)));
      if (!list.length && filtering) { grid.appendChild(h('<div class="hint" style="grid-column:1/-1;padding:20px;text-align:center">Aramayla eşleşen sanal makine yok.</div>')); return; }
      if (!list.length && !(group && childGroups(group).length)) grid.appendChild(h(`<div class="hint" style="grid-column:1/-1;padding:20px;text-align:center">${group ? 'Bu klasör boş. VM simgelerini buraya sürükleyin.' : 'Henüz sanal makine yok. “Yeni VM” simgesine çift tıklayın.'}</div>`));
    });
  }
  // Q156: VM simgesinin üstünde bekleyince baloncukta canlı küçük ekran (kapalıysa son ekran)
  let peekTimer = null; let peekId = null;
  function peekHide() { clearTimeout(peekTimer); peekId = null; const p = $('#vmPeek'); if (p) p.remove(); }
  function peekShow(vm, el) {
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => {
      const img = liveThumbs[vm.id] || vm.thumb; peekHide(); peekId = vm.id;
      const live = vm.state === 'running' || vm.state === 'paused';
      const p = h(`<div class="vm-peek" id="vmPeek" role="tooltip">${img ? `<img src="${esc(img)}" alt="">` : `<div class="peek-empty">${I.computerIcon(vm.os, vm.state)}</div>`}
        <div class="peek-cap"><b>${esc(vm.name)}</b><span>${live ? '<span class="peek-live">● CANLI</span> ' : ''}${esc(t(STATE_TR[vm.state] || vm.state))} · <span data-notr>${fmtRam(vm.ram)} · ${vm.cpus} CPU${vm.diskBytes ? ' · ' + fmtBytes(vm.diskBytes) : ''}</span></span></div></div>`);
      document.body.appendChild(p);
      const r = el.getBoundingClientRect(); const pw = p.offsetWidth; const ph = p.offsetHeight;
      let x = r.right + 8; if (x + pw > innerWidth - 4) x = r.left - pw - 8; if (x < 4) x = 4;
      let y = r.top; if (y + ph > innerHeight - 4) y = innerHeight - ph - 4;
      Object.assign(p.style, { left: x + 'px', top: Math.max(24, y) + 'px' });
    }, 450);
  }
  function peekRefresh(id) { const p = $('#vmPeek'); if (p && peekId === id && liveThumbs[id]) { const im = $('img', p); if (im) im.src = liveThumbs[id]; } }
  function fmtBytes(b) { return b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1048576)) + ' MB'; }
  function vmIcon(vm) {
    const thumb = liveThumbs[vm.id] || vm.thumb;
    const lc = I.LABEL_COLORS[vm.label || 'yok'];
    const el = h(`<div class="vm-icon ${isSel(vm.id) ? 'selected' : ''}" data-id="${esc(vm.id)}" draggable="true" ${vm.notes ? `title="${esc(vm.notes.slice(0, 300))}"` : ''}>
      <div class="thumbwrap">${I.computerIcon(vm.os, vm.state)}${thumb && vm.state !== 'off' || thumb && vm.state === 'off' ? `<img src="${esc(thumb)}" alt="">` : ''}</div>
      <span class="label" ${lc ? `style="box-shadow: inset 0 -3px 0 ${lc}"` : ''}>${esc(vm.name)}</span>
      <span class="state"><span class="state-dot ${vm.state}"></span>${STATE_TR[vm.state] || vm.state}${vm.version ? ` · <span data-notr>${esc(vm.version)}</span>` : ''}</span>${vm.diskBytes ? `<span class="disksz" data-notr>${fmtBytes(vm.diskBytes)}</span>` : ''}</div>`);
    el.addEventListener('mousedown', (e) => { if (e.button === 2 && isSel(vm.id)) return; selectClick(vm.id, e, el); });
    el.addEventListener('dblclick', () => startVM(vm));
    el.addEventListener('mouseenter', () => peekShow(vm, el)); el.addEventListener('mouseleave', peekHide); el.addEventListener('mousedown', peekHide);
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (multi.size > 1 && multi.has(vm.id)) return batchMenu(e.clientX, e.clientY, selectedList());
      multi.clear(); selectedId = vm.id; renderGrids(); contextMenu(e.clientX, e.clientY, vm);
    });
    el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-vm', vm.id); e.dataTransfer.effectAllowed = 'copyMove'; peekHide(); });
    // Q159: bilgisayardan .iso dosyasını VM simgesine bırak → takılır
    el.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); el.classList.add('drop-iso'); } });
    el.addEventListener('dragleave', () => el.classList.remove('drop-iso'));
    el.addEventListener('drop', (e) => {
      if (![...e.dataTransfer.types].includes('Files')) return;
      e.preventDefault(); e.stopPropagation(); el.classList.remove('drop-iso');
      const f = [...e.dataTransfer.files].map((x) => (api.pathForFile ? api.pathForFile(x) : x.path)).find((p) => /\.(iso|img|cdr)$/i.test(p || ''));
      if (!f) return dialog({ icon: 'warn', title: 'ISO dosyası değil', text: 'Sanal makineye yalnızca .iso, .img veya .cdr disk görüntüsü bırakılabilir.' });
      dropIso(vm, f);
    });
    return el;
  }
  function listView(list) {
    const t = h(`<table class="mini-table" style="border:none"><thead><tr><th>Ad</th><th>Sistem</th><th>Durum</th><th>Bellek</th><th>Disk</th><th>Klasör</th></tr></thead><tbody></tbody></table>`);
    list.forEach((vm) => {
      const lc = I.LABEL_COLORS[vm.label || 'yok'];
      const tr = h(`<tr data-id="${esc(vm.id)}" style="${isSel(vm.id) ? 'background:#000;color:#fff' : ''}"><td>${lc ? `<span class="label-dot" style="background:${lc}"></span>` : ''}${esc(vm.name)}</td><td>${esc(vm.version || '')}</td><td><span class="state-dot ${vm.state}"></span>${STATE_TR[vm.state]}</td><td>${fmtRam(vm.ram)}</td><td data-notr>${vm.diskBytes ? fmtBytes(vm.diskBytes) : '—'}</td><td>${esc(vm.group || '—')}</td></tr>`);
      tr.addEventListener('mousedown', (e) => { if (e.button === 2 && isSel(vm.id)) return; selectClick(vm.id, e, tr); });
      tr.addEventListener('contextmenu', (e) => { e.preventDefault(); if (multi.size > 1 && multi.has(vm.id)) batchMenu(e.clientX, e.clientY, selectedList()); else { multi.clear(); selectedId = vm.id; renderGrids(); contextMenu(e.clientX, e.clientY, vm); } });
      tr.addEventListener('dblclick', () => startVM(vm));
      $('tbody', t).appendChild(tr);
    });
    return t;
  }
  /** RAM sürgüsü renkleri (Q96): ana makine belleğinin yarısına kadar yeşil, %75'e kadar sarı, sonrası kırmızı */
  function ramZones(max) {
    const total = host.ram || max; const g = Math.min(100, (total * 0.5 / max) * 100); const y = Math.min(100, (total * 0.75 / max) * 100);
    return `--zones:linear-gradient(90deg,#4caf50 0 ${g}%,#e0b020 ${g}% ${y}%,#d04030 ${y}% 100%)`;
  }
  /** Tıklama ile seçim: tek / Ctrl (ekle-çıkar) / Shift (aralık) */
  function selectClick(id, e, el) {
    if (e.ctrlKey || e.metaKey) {
      if (!multi.size && selectedId) multi.add(selectedId);
      if (multi.has(id)) multi.delete(id); else multi.add(id);
      selectedId = id;
    } else if (e.shiftKey && selectedId) {
      const scope = el.parentElement; const ids = [...scope.querySelectorAll('[data-id]')].map((x) => x.dataset.id);
      const a = ids.indexOf(selectedId); const b = ids.indexOf(id);
      if (a >= 0 && b >= 0) { multi = new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)); } else multi = new Set([selectedId, id]);
    } else { multi.clear(); selectedId = id; }
    if (multi.size === 1) { selectedId = [...multi][0]; multi.clear(); }
    renderGrids();
  }
  /** Birden fazla VM seçiliyken sağ tık menüsü */
  function batchMenu(x, y, list) {
    const off = list.filter((v) => v.state === 'off' || v.state === 'saved'); const on = list.filter((v) => v.state === 'running' || v.state === 'paused');
    const items = [
      [`${t('{a} öğe', { a: list.length })}`, null, true], '-',
      ['Başlat', async () => { for (const v of off) await startVM(v); }, !off.length],
      ['Kapatma sinyali gönder', () => on.forEach((v) => api.acpiShutdown(v.id)), !on.length],
      ['Durumu kaydet', () => on.forEach((v) => api.saveState(v.id).catch((e) => dialog({ icon: 'stop', title: v.name, text: e.message }))), !on.length], '-',
      ['Etiket…', () => pickLabel(list)], ['Klasöre Taşı…', () => moveToGroup(list)], '-',
      ['Çöp Kutusuna At', () => trashVM(list), !!on.length],
    ];
    showMenuAt(x, y, items);
  }
  function showMenuAt(x, y, items) {
    const dd = h('<div class="dropdown show"></div>');
    Object.assign(dd.style, { left: x + 'px', top: y + 'px' });
    items.forEach((it) => {
      if (it === '-') return dd.appendChild(h('<div class="sep"></div>'));
      const el = h(`<div class="item ${it[2] ? 'disabled' : ''}"><span>${esc(it[0])}</span></div>`);
      el.addEventListener('mouseup', () => { if (it[2]) return; dd.remove(); it[1](); }); dd.appendChild(el);
    });
    document.body.appendChild(dd);
    const r = dd.getBoundingClientRect(); if (r.bottom > innerHeight) dd.style.top = Math.max(0, y - r.height) + 'px'; if (r.right > innerWidth) dd.style.left = Math.max(0, x - r.width) + 'px';
    setTimeout(() => addEventListener('mousedown', function rm(e) { if (!dd.contains(e.target)) { dd.remove(); removeEventListener('mousedown', rm); } }), 0);
  }
  /** Masaüstüne kısayol (Q99): simge, VM'in işletim sistemi simgesinden üretilir */
  async function createShortcut(vm) {
    let png = null;
    try {
      let svg = I.computerIcon(vm.os, 'off').replace('<svg ', '<svg width="256" height="256" ');
      if (!/xmlns=/.test(svg)) svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const img = new Image(); await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = url; });
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 256, 256);
      URL.revokeObjectURL(url); png = c.toDataURL('image/png');
    } catch { /* simgesiz kısayol */ }
    try { await api.createShortcut(vm.id, png); RVSound.play('click'); dialog({ icon: 'vm', title: 'Kısayol oluşturuldu', text: `“${vm.name}” masaüstüne eklendi. Çift tıklayınca doğrudan açılır.` }); }
    catch (e) { dialog({ icon: 'stop', title: 'Kısayol oluşturulamadı', text: e.message }); }
  }
  function contextMenu(x, y, vm) {
    const items = [['Başlat', () => startVM(vm)], ['Ayarlar…', () => openSettings(vm)], ['Bilgi Al', () => openInfo(vm)], ['Anlık Görüntüler…', () => openSnapshots(vm)], '-', ['Klonla…', () => cloneVM(vm)], ['Dışa Aktar…', () => exportVM(vm)], ['Etiket…', () => pickLabel(vm)], ['Klasöre Taşı…', () => moveToGroup(vm)], ['Masaüstüne Kısayol Oluştur', () => createShortcut(vm)], ['Şablon Olarak Kaydet…', () => saveAsTemplate(vm)], '-', ['Çöp Kutusuna At', () => trashVM(vm)]];
    const dd = h('<div class="dropdown show"></div>');
    Object.assign(dd.style, { left: x + 'px', top: y + 'px' });
    items.forEach((it) => {
      if (it === '-') return dd.appendChild(h('<div class="sep"></div>'));
      const el = h(`<div class="item"><span>${esc(it[0])}</span></div>`);
      el.addEventListener('mouseup', () => { dd.remove(); it[1](); }); dd.appendChild(el);
    });
    document.body.appendChild(dd);
    setTimeout(() => addEventListener('mousedown', function rm(e) { if (!dd.contains(e.target)) { dd.remove(); removeEventListener('mousedown', rm); } }), 0);
  }
  async function setView(v) { settings = await api.setSettings({ view: v }); renderGrids(); }
  async function setIconSize(s) { settings = await api.setSettings({ iconSize: s, view: 'icons' }); renderGrids(); }
  function sortBy(k) {
    const order = { running: 0, paused: 1, saved: 2, off: 3 };
    vms.sort((a, b) => (k === 'state' ? order[a.state] - order[b.state] : k === 'label' ? String(a.label || 'zz').localeCompare(String(b.label || 'zz')) : a.name.localeCompare(b.name, 'tr')));
    renderGrids();
  }

  // ================= VM işlemleri =================
  let accelWarned = false;
  async function startVM(vm) {
    if (!host.qemu) return dialog({ icon: 'stop', title: 'QEMU bulunamadı', text: 'RetroVM paketindeki QEMU klasörü eksik görünüyor. Uygulamayı yeniden kurmayı deneyin.' });
    if (host.accelHint && !accelWarned && ['windows', 'linux', 'macos', 'bsd'].includes(vm.os)) { accelWarned = true; const ok = await showAccelHelp(false); if (!ok) return; }
    // Q143: başlatma öncesi denetim — sorunlar tek pencerede, düzeltilebilenler tek tıkla
    if (vm.state !== 'running' && vm.state !== 'paused' && api.preflight) {
      let issues = []; try { issues = await api.preflight(vm.id); } catch { issues = []; }
      if (issues.length) {
        const blocking = issues.some((x) => x.seviye === 'hata');
        const fixes = issues.filter((x) => x.duzelt).map((x) => x.duzelt);
        const html = `<div class="pf-list">${issues.map((x) => `<div class="pf-item ${x.seviye}"><span class="pf-ic" aria-hidden="true">${x.seviye === 'hata' ? '⛔' : '⚠︎'}</span><span class="pf-tx">${esc(t(x.metin)).replace(/\n/g, '<br>')}${x.duzelt ? ' <span class="hint">· düzeltilebilir</span>' : ''}</span></div>`).join('')}</div>`;
        const buttons = [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Ayarları aç', value: 'settings' }];
        if (fixes.length) buttons.push({ label: 'Düzelt ve başlat', value: 'fix', default: true });
        else if (!blocking) buttons.push({ label: 'Yine de başlat', value: 'go', default: true });
        const r = await dialog({ icon: blocking ? 'stop' : 'warn', title: blocking ? t('“{a}” başlatılamıyor', { a: vm.name }) : t('“{a}” için uyarılar', { a: vm.name }), html, buttons });
        if (r.button === 'settings') return openSettings(vm);
        if (r.button === 'fix') {
          await api.fixVM(vm.id, fixes); await refresh();
          const again = await api.preflight(vm.id);
          if (again.some((x) => x.seviye === 'hata')) return dialog({ icon: 'stop', title: t('“{a}” başlatılamıyor', { a: vm.name }), html: `<div class="pf-list">${again.filter((x) => x.seviye === 'hata').map((x) => `<div class="pf-item hata"><span class="pf-ic">⛔</span><span class="pf-tx">${esc(t(x.metin)).replace(/\n/g, '<br>')}</span></div>`).join('')}</div>` });
        } else if (r.button !== 'go') return;
      }
    }
    await api.openVM(vm.id);
  }

  /** Ana pencere kapatılırken VM'ler çalışıyorsa sor */
  async function confirmQuit(list) {
    const r = await dialog({
      icon: 'vm', title: `${list.length} sanal makine çalışıyor`, text: list.map((v) => v.name).join(', '),
      choices: [
        { value: 'save', label: 'Durumlarını kaydet ve çık', desc: 'Sonra kaldıkları yerden devam ederler (qcow2 olmayan diskli VM\'ler kapatılır).' },
        { value: 'acpi', label: 'Hepsine kapatma sinyali gönder', desc: 'İşletim sistemleri düzgünce kapanır, sonra RetroVM çıkar.' },
        { value: 'off', label: 'Hepsinin fişini çek', desc: 'Anında kapatır; kaydedilmemiş veriler kaybolabilir.' },
      ],
      buttons: [{ label: 'Vazgeç', value: 'cancel', cancel: true }, { label: 'Çık', value: 'ok', default: true }],
    });
    if (r.button === 'ok') api.quit(r.choice);
  }
  async function showAccelHelp(fromMenu) {
    const win = host.accelHint === 'whpx' || host.platform === 'win32';
    const steps = win
      ? '<ol class="hint" style="padding-left:18px;margin:8px 0"><li>Başlat menüsünde “Windows özelliklerini aç veya kapat” yazın.</li><li>“Windows Hiper Yönetici Platformu” kutusunu işaretleyin.</li><li>Tamam’a basın ve bilgisayarı yeniden başlatın.</li><li>BIOS’ta sanallaştırma (Intel VT-x / AMD-V) kapalıysa açın.</li></ol>'
      : '<ol class="hint" style="padding-left:18px;margin:8px 0"><li>BIOS’ta Intel VT-x / AMD-V’yi açın.</li><li>Linux’ta kullanıcıyı kvm grubuna ekleyin:</li></ol><div class="cmd-box" data-notr style="height:auto">sudo usermod -aG kvm $USER</div><div class="hint">Oturumu kapatıp açın.</div>';
    const r = await dialog({
      title: fromMenu ? 'Donanım hızlandırma' : 'Donanım hızlandırma kapalı',
      text: fromMenu ? `Şu anki durum: ${host.accel}` : 'VM çalışır ama çok yavaş olur. Hızlandırmayı açmak için:',
      html: steps,
      buttons: fromMenu ? [{ label: 'Microsoft belgesi', value: 'doc' }, { label: 'Tamam', value: 'ok', default: true }] : [{ label: 'Nasıl açılır? (web)', value: 'doc' }, { label: 'Vazgeç', value: 'cancel', cancel: true }, { label: 'Yine de başlat', value: 'go', default: true }],
    });
    if (r.button === 'doc') api.openHelp(win ? 'whpx' : 'kvm');
    return r.button === 'go';
  }
  const many = (x) => (Array.isArray(x) ? x : [x]).filter(Boolean);
  const nameOf = (list) => (list.length > 1 ? t('{a} öğe', { a: list.length }) : list[0].name);
  async function trashVM(x) {
    const list = many(x); if (!list.length) return;
    const vm = list.length > 1 ? { name: nameOf(list) } : list[0];
    const days = settings.trashDays === undefined ? 30 : +settings.trashDays;
    const r = await dialog({ icon: 'warn', title: `“${vm.name}” silinsin mi?`, text: '', choices: [
      { value: 'trash', label: 'Çöp Kutusu’na taşı', desc: days ? t('Geri alınabilir; {a} gün sonra kalıcı silinir.', { a: days }) : 'Geri alınabilir; siz boşaltana kadar kalır.' },
      { value: 'all', label: 'Tüm dosyalarıyla kalıcı sil', desc: 'Sanal diskler de silinir. Geri alınamaz.' },
      { value: 'keep', label: 'Listeden kaldır', desc: 'Disk dosyaları klasörde kalır.' }], buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Sil', value: 'yes', default: true }] });
    if (r.button !== 'yes') return;
    RVSound.play('trash');
    for (const v of list) { await api.deleteVM(v.id, r.choice === 'trash' || !r.choice ? { trash: true } : { deleteFiles: r.choice === 'all' }); if (selectedId === v.id) selectedId = null; }
    multi.clear();
    await refresh();
  }
  // Q177: Çöp Kutusu penceresi
  async function openTrash() {
    const body = h(`<div class="content gray" style="box-shadow:none;padding:10px;display:flex;flex-direction:column;gap:8px">
      <div class="trash-list" style="min-height:150px;max-height:300px;overflow:auto;border:1px solid var(--ink);background:var(--field-bg,#fff)"></div>
      <div class="row" style="align-items:center;gap:6px"><label style="width:auto">Kalıcı silme:</label><select class="field" data-days style="width:150px">${[[7, '7 gün sonra'], [30, '30 gün sonra'], [90, '90 gün sonra'], [0, 'Hiç (ben boşaltırım)']].map(([v, n]) => `<option value="${v}" ${(settings.trashDays === undefined ? 30 : +settings.trashDays) === v ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select>
      <span style="flex:1"></span><button class="btn" data-a="empty">Çöpü Boşalt</button></div></div>`);
    const win = makeWindow({ id: 'trash', title: 'Çöp Kutusu', x: 380, y: 120, w: 480, body });
    const draw = async () => {
      const list = await api.trashList(); const days = settings.trashDays === undefined ? 30 : +settings.trashDays;
      $('.trash-list', win).innerHTML = list.length ? list.map((x) => { const left = days ? Math.max(0, Math.ceil(days - (Date.now() - x.at) / 86400000)) : null; return `<div class="trash-row" data-id="${esc(x.id)}"><span class="trash-ic">${I.computerIcon(x.os, 'off')}</span><span class="trash-tx"><b data-notr>${esc(x.name)}</b><span class="hint">${esc(t('Silinme: {a}', { a: new Date(x.at).toLocaleDateString() }))}${left !== null ? ' · ' + esc(t('{a} gün kaldı', { a: left })) : ''}</span></span><button class="btn" data-a="restore">Geri al</button><button class="btn" data-a="purge">Kalıcı sil</button></div>`; }).join('') : `<div class="hint" style="padding:30px;text-align:center">${esc(t('Çöp Kutusu boş.'))}</div>`;
      $('[data-a=empty]', win).disabled = !list.length;
    };
    win.addEventListener('click', async (e) => {
      const a = e.target.dataset.a; if (!a) return;
      const row = e.target.closest('.trash-row'); const id = row && row.dataset.id;
      try {
        if (a === 'restore') { await api.trashRestore(id); RVSound.play('open'); await refresh(); }
        if (a === 'purge') { const r = await dialog({ icon: 'warn', title: 'Kalıcı olarak silinsin mi?', text: 'Sanal diskler de silinir. Geri alınamaz.', buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Sil', value: 'yes', default: true }] }); if (r.button !== 'yes') return; await api.trashPurge(id); RVSound.play('trash'); }
        if (a === 'empty') { const r = await dialog({ icon: 'warn', title: 'Çöp Kutusu boşaltılsın mı?', text: 'İçindeki tüm sanal makineler kalıcı olarak silinir.', buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Boşalt', value: 'yes', default: true }] }); if (r.button !== 'yes') return; await api.trashEmpty(); RVSound.play('trash'); }
      } catch (err) { dialog({ icon: 'stop', title: 'İşlem başarısız', text: err.message }); }
      draw();
    });
    $('[data-days]', win).addEventListener('change', async (e) => { settings = await api.setSettings({ trashDays: +e.target.value }); draw(); });
    draw();
  }
  async function cloneVM(vm) {
    const r = await dialog({ icon: 'vm', title: 'Sanal makineyi klonla', html: `<div class="row"><label style="width:60px">Ad:</label><input class="field" data-in="name" value="${esc(vm.name)} Kopyası"></div>`, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Klonla', value: 'yes', default: true }] });
    if (r.button !== 'yes') return;
    try { const c = await api.cloneVM(vm.id, r.inputs.name); selectedId = c.id; await refresh(); } catch (e) { dialog({ icon: 'stop', title: 'Klonlanamadı', text: e.message }); }
  }
  async function pickLabel(x) {
    const list = many(x); const vm = list.length > 1 ? { name: nameOf(list) } : list[0];
    const html = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px">${Object.keys(I.LABEL_COLORS).map((k) => `<label class="choice"><input type="radio" name="lbl" data-in="lbl_${k}" ${String(vm.label || 'yok') === k ? 'checked' : ''}><span>${I.LABEL_COLORS[k] ? `<span class="label-dot" style="background:${I.LABEL_COLORS[k]}"></span>` : ''}${I.LABEL_NAMES[k]}</span></label>`).join('')}</div>`;
    const r = await dialog({ icon: 'none', title: `“${vm.name}” etiketi`, html, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Tamam', value: 'ok', default: true }] });
    if (r.button !== 'ok') return;
    const k = Object.keys(r.inputs).find((y) => r.inputs[y]); for (const v of list) await api.updateVM(v.id, { label: k ? k.slice(4) : 'yok' }); await refresh();
  }
  async function newGroup(parent = '') {
    const groups = settings.groups || [];
    const html = `<div class="row"><label style="width:80px">Ad:</label><input class="field" data-in="name" value="${esc(t('Yeni Klasör'))}"></div>
      <div class="row"><label style="width:80px">Konum:</label><select class="field" data-in="parent" style="width:200px"><option value="">${esc(t('Masaüstü'))}</option>${groups.map((g) => `<option value="${esc(g)}" ${g === parent ? 'selected' : ''}>${esc('  '.repeat(g.split('/').length - 1) + folderName(g))}</option>`).join('')}</select></div>
      <div class="row"><label style="width:80px">Renk:</label><select class="field" data-in="color" style="width:200px">${FOLDER_COLORS.map(([c, n]) => `<option value="${c}">${esc(t(n))}</option>`).join('')}</select></div>`;
    const r = await dialog({ icon: 'none', title: 'Yeni klasör', html, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Oluştur', value: 'ok', default: true }] });
    const name = (r.inputs.name || '').trim().replace(/\//g, '-'); const full = (r.inputs.parent ? r.inputs.parent + '/' : '') + name;
    if (r.button !== 'ok' || !name || groups.includes(full)) return;
    const groupColors = { ...(settings.groupColors || {}) }; if (r.inputs.color) groupColors[full] = r.inputs.color;
    settings = await api.setSettings({ groups: [...groups, full], groupColors }); renderDeskFolders(); renderGrids();
  }
  async function moveToGroup(x) {
    const list = many(x); const vm = list.length > 1 ? { name: nameOf(list) } : list[0];
    const groups = settings.groups || [];
    const r = await dialog({ icon: 'none', title: `“${vm.name}” nereye taşınsın?`, choices: [{ value: '', label: 'Klasörsüz (masaüstü)' }, ...groups.map((g) => ({ value: g, label: '\u00a0\u00a0'.repeat(g.split('/').length - 1) + folderName(g) }))], buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Taşı', value: 'ok', default: true }] });
    if (r.button !== 'ok') return;
    for (const v of list) await api.updateVM(v.id, { group: r.choice || null }); await refresh();
  }
  async function importDisk() {
    const file = await api.pickFile('disk'); if (!file) return;
    const name = file.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
    openWizard(0, { name, disk: { mode: 'exist', path: file } });
  }

  // ================= Bilgi Al =================
  function openInfo(vm) {
    const body = h(`<div class="content gray" style="box-shadow:none">
      <div class="info-head">${I.computerIcon(vm.os, vm.state)}<div><div class="name">${esc(vm.name)}</div><div class="hint">${esc(vm.version || '')} · ${esc(vm.arch || '')}</div></div></div>
      <table class="info-table">
        <tr><td>Durum:</td><td><span class="state-dot ${vm.state}"></span>${STATE_TR[vm.state]}</td></tr>
        <tr><td>Bellek:</td><td>${fmtRam(vm.ram)}</td></tr>
        <tr><td>İşlemci:</td><td><span>${vm.cpus} çekirdek</span>${vm.cpuModel ? ` <span data-notr>(${esc(vm.cpuModel)})</span>` : ''}</td></tr>
        <tr><td>Disk:</td><td>${(vm.disks || []).map((d) => esc(d.path.split(/[\\/]/).pop()) + ` (${esc(d.format)})`).join('<br>') || '—'}</td></tr>
        <tr><td>Optik sürücü:</td><td>${esc((vm.iso || '').split(/[\\/]/).pop() || 'Boş')}</td></tr>
        <tr><td>Ürün yazılımı:</td><td>${{ uefi: 'UEFI', bios: 'BIOS', openbios: 'OpenBIOS', rom: 'Macintosh ROM' }[vm.firmware] || vm.firmware}${vm.secureBoot ? ' + Secure Boot' : ''}${vm.tpm ? ' + TPM 2.0' : ''}</td></tr>
        <tr><td>Ağ:</td><td>${vm.net && vm.net.mode === 'nat' ? 'NAT' : vm.net && vm.net.mode === 'bridge' ? 'Köprü' : 'Yok'}</td></tr>
        <tr><td>Klasör / Etiket:</td><td>${esc(vm.group || '—')} / ${I.LABEL_NAMES[vm.label || 'yok']}</td></tr>
      </table>
      <div style="padding:0 10px"><div class="hint" style="margin-bottom:3px;display:flex;justify-content:space-between;align-items:center"><span>Notlar:</span><span class="note-tools"><button class="btn mini" data-cmd="bold" title="Kalın"><b>B</b></button><button class="btn mini" data-cmd="italic" title="İtalik"><i>I</i></button><button class="btn mini" data-cmd="insertUnorderedList" title="Liste">•</button><button class="btn mini" data-shot title="Ekran görüntüsü ekle">📷</button><button class="btn mini" data-img title="Resim ekle">🖼</button></span></div>
      <div class="field note-ed" id="infoNotes" contenteditable="true" spellcheck="false" data-notr role="textbox" aria-multiline="true" aria-label="Notlar:">${noteHtml(vm)}</div></div>
      <div style="padding:10px;text-align:right"><button class="btn" data-a="settings">Ayarlar…</button></div></div>`);
    const win = makeWindow({ id: 'info-' + vm.id, title: `${vm.name} Bilgileri`, x: 650, y: 40, w: 300, body });
    $('[data-a=settings]', win).addEventListener('click', () => { win.close(); openSettings(vm); });
    // Q106 + Q188: biçimli notlar (kalın, italik, liste) ve ekran görüntüsü / resim ekleme
    const ed = $('#infoNotes', win); let saveT = null;
    const saveNotes = async () => { const html = cleanNoteHtml(ed.innerHTML); const text = ed.innerText.trim(); await api.updateVM(vm.id, { notesHtml: html, notes: text }); vm.notesHtml = html; vm.notes = text; };
    ed.addEventListener('input', () => { clearTimeout(saveT); saveT = setTimeout(saveNotes, 600); });
    ed.addEventListener('blur', () => { clearTimeout(saveT); saveNotes().then(refresh); });
    ed.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    $$('.note-tools [data-cmd]', win).forEach((b) => b.addEventListener('mousedown', (e) => { e.preventDefault(); document.execCommand(b.dataset.cmd); ed.dispatchEvent(new Event('input')); }));
    const addImg = (url) => { ed.focus(); document.execCommand('insertHTML', false, `<img src="${esc(url)}" alt="">`); ed.dispatchEvent(new Event('input')); };
    $('.note-tools [data-shot]', win).addEventListener('click', async () => { try { const u = await api.noteAttach(vm.id, 'shot'); if (u) addImg(u); else dialog({ icon: 'warn', title: 'Ekran görüntüsü yok', text: 'Bu makinenin henüz bir ekran görüntüsü yok; önce başlatın.' }); } catch (err) { dialog({ icon: 'stop', title: 'Eklenemedi', text: err.message }); } });
    $('.note-tools [data-img]', win).addEventListener('click', async () => { try { const u = await api.noteAttach(vm.id, 'file'); if (u) addImg(u); } catch (err) { dialog({ icon: 'stop', title: 'Eklenemedi', text: err.message }); } });
  }

  // ================= Klavye kısayolları (Q151) =================
  let capturingKey = false;
  // Q165: Dosya menüsünde son açılan 5 sanal makine
  function refreshRecent() {
    const slot = $('#dropdowns .recent-slot'); if (!slot) return;
    const list = (settings.recent || []).map((id) => vms.find((v) => v.id === id)).filter(Boolean);
    slot.innerHTML = '';
    if (!list.length) return;
    slot.appendChild(h('<div class="sep"></div>'));
    slot.appendChild(h(`<div class="item disabled"><span>${esc(t('Son Açılanlar'))}</span><span class="key"></span></div>`));
    list.forEach((vm, i) => {
      const el = h(`<div class="item recent-item"><span><span class="state-dot ${vm.state}"></span> <span data-notr>${esc(vm.name)}</span></span><span class="key" data-notr>${i < 9 ? 'Ctrl+' + (i + 1) : ''}</span></div>`);
      el.addEventListener('mouseup', () => { closeMenus(); startVM(vm); });
      slot.appendChild(el);
    });
  }
  function refreshMenuKeys() { $$('#dropdowns .key[data-sc]').forEach((k) => { k.textContent = window.RVKeys.label(k.dataset.sc); }); }
  function openShortcuts() {
    const K = window.RVKeys;
    const body = h(`<div class="content gray" style="box-shadow:none;padding:10px">
      <div class="row"><input class="field sc-search" placeholder="${esc(t('Kısayol ara…'))}" aria-label="${esc(t('Kısayol ara…'))}" style="width:100%"></div>
      <div class="sc-list" style="max-height:340px;overflow:auto;border:1px solid var(--ink);background:var(--field-bg,#fff)"></div>
      <div class="hint sc-msg" style="min-height:14px;margin-top:6px"></div>
      <div style="display:flex;justify-content:space-between;margin-top:6px"><button class="btn" data-a="reset">Varsayılanlara dön</button><button class="btn default" data-a="close">Tamam</button></div></div>`);
    const win = makeWindow({ id: 'shortcuts', title: 'Klavye Kısayolları', x: 300, y: 70, w: 470, body });
    const list = $('.sc-list', win); const msg = $('.sc-msg', win);
    const save = async (map) => { settings = await api.setSettings({ shortcuts: map }); K.set(settings.shortcuts); refreshMenuKeys(); draw(); };
    const draw = () => {
      const q = $('.sc-search', win).value.trim().toLocaleLowerCase();
      const groups = [['main', 'Ana pencere'], ['vm', 'Sanal makine penceresi']];
      list.innerHTML = groups.map(([w, gname]) => {
        const rows = K.ACTIONS.filter((a) => a.where === w && (!q || t(a.label).toLocaleLowerCase().includes(q) || K.label(a.id).toLowerCase().includes(q)));
        if (!rows.length) return '';
        return `<div class="sc-head">${esc(t(gname))}</div>` + rows.map((a) => `<div class="sc-row" data-id="${a.id}"><span class="sc-name">${esc(t(a.label))}</span>
          ${a.host ? `<select class="field" data-host style="width:130px">${K.HOST_KEYS.map(([c, n]) => `<option value="${c}" ${K.get(a.id) === c ? 'selected' : ''}>${esc(t(n))}</option>`).join('')}</select>`
            : a.fixed ? `<span class="sc-key fixed" data-notr>${esc(t(K.label(a.id)))}</span>` : `<button class="btn sc-key" data-notr data-edit title="${esc(t('Değiştirmek için tıklayın'))}">${esc(K.label(a.id))}</button>`}</div>`).join('');
      }).join('');
    };
    draw();
    $('.sc-search', win).addEventListener('input', draw);
    list.addEventListener('change', (e) => { if (e.target.matches('[data-host]')) save({ ...(settings.shortcuts || {}), birak: e.target.value }); });
    list.addEventListener('click', (e) => {
      const b = e.target.closest('[data-edit]'); if (!b) return;
      const id = b.closest('.sc-row').dataset.id;
      b.textContent = t('Bir tuşa basın…'); b.classList.add('wait'); capturingKey = true; msg.textContent = t('Esc: vazgeç · Geri tuşu: kısayolu kaldır');
      const onKey = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (ev.key === 'Escape') return done(null);
        if (ev.key === 'Backspace') return done('—');
        const combo = K.fromEvent(ev); if (!combo) return; // yalnızca Ctrl/Shift: bekle
        const plain = combo.length === 1 || /^[A-Z0-9]$/.test(combo);
        if (plain) { msg.textContent = t('Harf ve rakamlar Ctrl veya Alt ile birlikte kullanılmalı.'); return; }
        const c = K.conflict(id, combo);
        if (c) { msg.textContent = t('“{a}” zaten bu kısayolu kullanıyor.', { a: t(c) }); return; }
        done(combo);
      };
      const done = (combo) => { removeEventListener('keydown', onKey, true); capturingKey = false; msg.textContent = ''; if (combo) save({ ...(settings.shortcuts || {}), [id]: combo }); else draw(); };
      addEventListener('keydown', onKey, true);
    });
    $('[data-a=reset]', win).addEventListener('click', () => save({}));
    $('[data-a=close]', win).addEventListener('click', () => win.close());
  }

  // ================= Neler yeni? (Q149) =================
  const WHATS_NEW = [
    'OStore: 18 işletim sistemini tek tıkla indirin; güncel sürüm etiketi, resmî özetle doğrulama ve kaldığı yerden devam.',
    '11 hazır eklenti; 5’i kurulu gelir. Eklentilerin artık kendi ayarları var.',
    'Başlatmadan önce denetim: eksik dosya ve dolu portlar tek tıkla düzeltilir.',
    'Daha hızlı açılış ve ses aygıtı yoksa sessiz başlatma.',
    'Kurulum ipuçları ve kurulum bitince “Disk çıkarılsın mı?” sorusu.',
    'VM penceresinde sağ tık hızlı menü ve yakınlaştırma (Ctrl+tekerlek).',
    'Uygulama simgesi seçimi ve yakınlaşan pencere efekti.',
    'Klavye kısayollarını değiştirme ve sanal makine işlemci önceliği.',
    'Güncellemeler artık uygulama içinden indirilip kuruluyor.',
  ];
  function openWhatsNew() {
    const body = h(`<div class="content gray" style="box-shadow:none;padding:14px">
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px"><span style="flex:0 0 32px;width:32px;height:32px;overflow:hidden">${I.logoIcon().replace('<svg ', '<svg width="32" height="32" ')}</span><b>${esc(t('RetroVM {a} ile gelenler', { a: host.surumAdi || host.version || '' }))}</b></div>
      <ul class="whatsnew">${WHATS_NEW.map((x) => `<li>${esc(t(x))}</li>`).join('')}</ul>
      <div style="text-align:right;margin-top:8px"><button class="btn default" data-a="ok">Tamam</button></div></div>`);
    const win = makeWindow({ id: 'whatsnew', title: 'Neler Yeni?', x: 330, y: 90, w: 440, body });
    $('[data-a=ok]', win).addEventListener('click', () => win.close());
  }
  /** Güncellemeden sonraki ilk açılışta köşede küçük bildirim */
  function updatedNotice() {
    const name = host.surumAdi || host.version;
    const b = h(`<div class="notice-bubble" role="status" tabindex="0"><span>${esc(t('RetroVM {a} sürümüne güncellendi', { a: name }))}</span> <a href="#" data-a="open">${esc(t('Neler yeni?'))}</a><button class="nb-x" aria-label="${esc(t('Kapat'))}">×</button></div>`);
    document.body.appendChild(b);
    const close = () => b.remove();
    $('[data-a=open]', b).addEventListener('click', (e) => { e.preventDefault(); close(); openWhatsNew(); });
    $('.nb-x', b).addEventListener('click', close);
    setTimeout(close, 20000);
  }

  // ================= Güncelleme (Q150) =================
  let wantInstall = false;
  function showMsg(text) { let b = $('#progMsg'); if (!b) { b = h('<div class="notice-bubble" id="progMsg" role="status" aria-live="polite"></div>'); document.body.appendChild(b); } b.textContent = text; }
  function hideMsg() { const b = $('#progMsg'); if (b) b.remove(); }
  async function offerUpdate(p) {
    if (p.portable) {
      const r = await dialog({ icon: 'vm', title: t('RetroVM {a} çıktı', { a: p.name || p.version }), text: 'Taşınabilir sürüm kendini güncelleyemez; yeni sürümü indirme sayfasından alabilirsiniz.', buttons: [{ label: 'Sonra', value: 'no', cancel: true }, { label: 'İndirme sayfası', value: 'go', default: true }] });
      if (r.button === 'go') api.openReleases();
      return;
    }
    const r = await dialog({ icon: 'vm', title: t('RetroVM {a} çıktı', { a: p.name || p.version }), text: 'Yeni sürüm indirilip kurulsun mu? İndirme bitince RetroVM yeniden başlar; çalışan sanal makineleriniz varsa önce kaydedilmeleri istenir.', buttons: [{ label: 'Sonra', value: 'no', cancel: true }, { label: 'İndir ve yeniden başlat', value: 'go', default: true }] });
    if (r.button !== 'go') return;
    wantInstall = true; showMsg(t('Güncelleme indiriliyor… %{a}', { a: 0 }));
    try { await api.downloadUpdate(); } catch (e) { wantInstall = false; hideMsg(); dialog({ icon: 'stop', title: 'Güncelleme indirilemedi', text: e.message }); }
  }
  async function checkUpdates(manual) {
    if (manual) showMsg(t('Güncellemeler denetleniyor…'));
    let r; try { r = await api.checkUpdate(); } catch (e) { r = { error: e.message }; }
    if (manual) hideMsg();
    if (r && r.version) return offerUpdate(r);
    if (manual) dialog({ icon: 'vm', title: 'Güncellemeleri Denetle', text: r && r.error ? t('Denetlenemedi: {a}', { a: r.error }) : r && r.dev ? 'Güncelleme denetimi yalnızca kurulu sürümde çalışır.' : t('RetroVM {a} en güncel sürüm.', { a: host.surumAdi || host.version }) });
  }

  /** Q188: notlar — yalnızca güvenli etiketler; resimler yalnızca VM klasöründen (file://) */
  function cleanNoteHtml(html) {
    const d = document.createElement('div'); d.innerHTML = html;
    const OK = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'BR', 'P', 'DIV', 'IMG', 'SPAN']);
    const walk = (n) => { for (const c of [...n.children]) {
      if (!OK.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) if (!(c.tagName === 'IMG' && a.name === 'src')) c.removeAttribute(a.name);
      if (c.tagName === 'IMG' && !/^file:\/\/.+\/notlar\/[\w.-]+\.png(\?[\w=.]*)?$/.test(c.getAttribute('src') || '')) { c.remove(); continue; }
      walk(c);
    } };
    walk(d); return d.innerHTML;
  }
  function noteHtml(vm) { return vm.notesHtml ? cleanNoteHtml(vm.notesHtml) : esc(vm.notes || '').replace(/\n/g, '<br>'); }
  function openAbout() {
    const body = h(`<div class="content gray" style="box-shadow:none;padding:16px;text-align:center">
      ${I.brandBlock(84)}
      <div style="font-weight:bold;margin:10px 0 6px">${esc(t('Sürüm {a}', { a: host.surumAdi || host.version || '' }))}</div>${host.surumAdi ? `<div class="hint" data-notr>${esc(host.version)}</div>` : ''}
      <div class="hint">QEMU tabanlı, retro görünümlü sanal makine yöneticisi.<br>Ana makine: ${esc(host.platform || '')} · ${host.cpus || '?'} çekirdek · ${fmtRam(host.ram || 0)}<br>Hızlandırma: ${esc(host.accel || '?')} · TPM: ${host.swtpm ? 'var' : 'yok'}</div></div>`);
    makeWindow({ id: 'about', title: 'RetroVM Hakkında', x: 320, y: 150, w: 320, body });
  }

  // ================= Masaüstü tercihleri =================
  function openDesktopPrefs() {
    const d = { ...(settings.desktop || {}) };
    const COLORS = ['#5f6b9c', '#008080', '#3a6ea5', '#6b4f8f', '#7a7a7a', '#2f5f3f', '#8f5f3f', '#202040'];
    const PATS = [['dots', 'Noktalı'], ['grid', 'Izgara'], ['checker', 'Dama'], ['sky', 'Gökyüzü'], ['none', 'Düz']];
    const ACCENTS = [['', 'Klasik'], ['#3355aa', 'Lacivert'], ['#7a3fb0', 'Mor'], ['#c2410c', 'Turuncu'], ['#15803d', 'Yeşil'], ['#be123c', 'Kırmızı'], ['#0e7490', 'Camgöbeği']];
    const THEME_NAMES = [['auto', 'Otomatik (sistemle)'], ['platinum', 'Platinum'], ['dark', 'Karanlık Platinum'], ['phosphor', 'Yeşil fosfor'], ['contrast', 'Yüksek kontrast'], ...(window.RVUI.applyTheme.pluginThemes || []).map((x) => [x.id, x.name])];
    const L = [...window.RVI18N.allLangs(), window.RVI18N.HEBREW]; // 11. seçenek İbranice: Free Palestine ekranı
    const body = h(`<div class="content gray" style="box-shadow:none;padding:12px">
      <div class="group"><span class="legend">Dil ve erişilebilirlik</span>
        <div class="row"><label style="width:110px">Dil:</label><select class="field" id="lng" style="width:220px"><option value="auto">Otomatik (sistem dili)</option>${L.map(([c, n]) => `<option value="${c}" data-notr>${n}</option>`).join('')}</select></div>
        <div class="row"><label style="width:110px">Yazı boyutu:</label><select class="field" id="scl" style="width:120px">${[[1, '%100'], [1.25, '%125'], [1.5, '%150']].map(([v, n]) => `<option value="${v}" ${(settings.uiScale || 1) == v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="row"><label style="width:auto"><input type="checkbox" id="bal" ${settings.balloons ? 'checked' : ''}> Balon ipuçlarını göster</label></div>
        <div class="row" style="align-items:center"><label style="width:auto;white-space:nowrap">Uygulama simgesi:</label><span class="appicon-pick">${[['klasik', 'Klasik'], ['karanlik', 'Karanlık'], ['fosfor', 'Fosfor'], ['amber', 'Amber']].map(([k, n]) => `<label class="appicon-opt ${(settings.appIcon || 'klasik') === k ? 'on' : ''}" title="${n}"><input type="radio" name="appicon" value="${k}" ${(settings.appIcon || 'klasik') === k ? 'checked' : ''}>${I.appIconSvg(k).replace('<svg ', '<svg width="28" height="28" ')}<span>${n}</span></label>`).join('')}</span></div>
        <div class="row" style="align-items:center;flex-wrap:wrap;gap:6px"><label style="width:auto"><input type="checkbox" id="abOn" ${(settings.autoBackup || {}).enabled ? 'checked' : ''}> Otomatik yedek:</label>
          <select class="field" id="abDay" style="width:auto">${['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'].map((d, i) => `<option value="${i + 1}" ${(+(settings.autoBackup || {}).day || 7) === i + 1 ? 'selected' : ''}>${esc(t(d))}</option>`).join('')}</select>
          <input type="time" class="field" id="abTime" value="${esc((settings.autoBackup || {}).time || '12:00')}" style="width:90px"> <span class="hint">son</span> <input type="number" class="field" id="abKeep" min="1" max="20" value="${(settings.autoBackup || {}).keep || 3}" style="width:44px"> <span class="hint">yedek</span></div>
        <div class="row" style="align-items:center;gap:6px"><label style="width:auto">Klasör:</label><span class="hint" id="abDir" data-notr style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc((settings.autoBackup || {}).folder || t('seçilmedi'))}</span><button class="btn" id="abPick">Seç…</button><button class="btn" id="abNow">Şimdi yedekle</button></div>
        <div class="hint" style="margin:-2px 0 6px">Kapalı ve şifresiz tüm makineler .retrovm paketi olarak yedeklenir; RetroVM o saatte kapalıysa ilk açılışta yapılır.${(settings.autoBackup || {}).last ? ' ' + esc(t('Son yedek: {a}', { a: new Date(settings.autoBackup.last).toLocaleString() })) : ''}</div>
        <div class="row" style="align-items:center"><label style="width:auto;white-space:nowrap">VM disk sınırı (GB):</label><input type="number" class="field" id="dlim" min="0" step="5" value="${+settings.diskLimitGB || 0}" style="width:70px"> <span class="hint" id="dlimInfo">0 = sınırsız</span></div>
        <div class="row"><label style="width:auto"><input type="checkbox" id="rmo" ${settings.reduceMotion ? 'checked' : ''}> Hareketi azalt (pencere efektleri)</label></div></div>
      <div class="group"><span class="legend">Tema</span><div class="row" style="flex-wrap:wrap">${THEME_NAMES.map(([k, n]) => `<label class="choice"><input type="radio" name="thm" value="${k}" ${(settings.theme || 'platinum') === k ? 'checked' : ''}> ${n}</label>`).join('')}</div>
        <div class="row" style="flex-wrap:wrap"><span class="hint" style="width:70px">Vurgu:</span>${ACCENTS.map(([c, n]) => `<span data-acc="${c}" title="${n}" style="width:22px;height:18px;background:${c || '#000'};border:${(settings.accent || '') === c ? '3px solid var(--ink)' : '1px solid #000'};display:inline-block"></span>`).join('')}
        <input type="color" value="${esc(settings.accent || '#3355aa')}" id="acc"></div></div>
      <div class="group"><span class="legend">Desen</span><div class="row" style="flex-wrap:wrap">${PATS.map(([k, n]) => `<label class="choice"><input type="radio" name="pat" value="${k}" ${d.kind !== 'image' && (d.pattern || 'dots') === k ? 'checked' : ''}> ${n}</label>`).join('')}
        <label class="choice"><input type="radio" name="pat" value="image" ${d.kind === 'image' ? 'checked' : ''}> Resim…</label></div>
        ${(window.RVUI.applyTheme.pluginBackgrounds || []).length ? `<div class="hint" style="margin-top:6px">Eklentilerden:</div><div class="bg-swatches">${window.RVUI.applyTheme.pluginBackgrounds.map((b) => `<label class="bg-swatch ${d.kind === 'eklenti' && d.key === b.key ? 'on' : ''}" title="${esc(b.ad)}"><input type="radio" name="pat" value="eklenti:${esc(b.key)}" ${d.kind === 'eklenti' && d.key === b.key ? 'checked' : ''}><span class="sw" style="background-color:${esc(b.renk)};background-image:${esc(b.desen || 'none')};background-size:${esc(b.boyut)}"></span><span>${esc(b.ad)}</span></label>`).join('')}</div>` : ''}</div>
      <div class="group"><span class="legend">Renk</span><div class="row">${COLORS.map((c) => `<span data-c="${c}" style="width:26px;height:20px;background:${c};border:${c === d.color ? '3px solid #000' : '1px solid #000'};display:inline-block"></span>`).join('')}
        <input type="color" value="${esc(d.color || '#5f6b9c')}" id="pc"></div></div>
      <div class="group"><span class="legend">Diğer</span>
        <div class="row"><label style="width:auto"><input type="checkbox" id="snd" ${settings.sounds !== false ? 'checked' : ''}> Retro ses efektleri</label> <label style="width:auto"><input type="checkbox" id="chime" ${settings.startupSound !== false ? 'checked' : ''}> Açılış sesi</label></div>
        ${(window.RVUI.applyTheme.pluginSoundPacks || []).length ? `<div class="row" style="align-items:center"><label style="width:auto">Ses paketi:</label><select class="field" id="spack" style="width:200px"><option value="">${esc(t('RetroVM (varsayılan)'))}</option>${window.RVUI.applyTheme.pluginSoundPacks.map((x) => `<option value="${esc(x.id)}" ${settings.soundPack === x.id ? 'selected' : ''} data-notr>${esc(x.ad || x.id)}</option>`).join('')}</select> <button class="btn" id="spTry">Dinle</button></div>` : ''}
        <div class="row"><label style="width:auto"><input type="checkbox" id="pix" ${settings.font !== 'system' ? 'checked' : ''}> Piksel yazı tipi</label></div>
        <div class="row"><label style="width:auto"><input type="checkbox" id="login" ${settings.openAtLogin ? 'checked' : ''}> Oturum açılınca RetroVM'i başlat (zamanlamalar için)</label></div>
        <div class="row"><label style="width:auto"><input type="checkbox" id="applock" ${settings.appLock ? 'checked' : ''}> Açılışta parola sor (uygulama kilidi)</label></div>
        <div class="row"><label style="width:auto"><input type="checkbox" id="tips" ${settings.tips ? 'checked' : ''}> Açılışta günün ipucunu göster</label></div></div>
    </div>`);
    const win = makeWindow({ id: 'deskprefs', title: 'Masaüstü ve Tercihler', x: 260, y: 60, w: 440, body });
    let accent = settings.accent || '';
    const save = async () => {
      settings = await api.setSettings({ desktop: d, sounds: $('#snd', win).checked, font: $('#pix', win).checked ? 'pixel' : 'system', theme: ($('input[name=thm]:checked', win) || {}).value || 'platinum', accent });
      applySettings();
    };
    $$('input[name=thm]', win).forEach((r) => r.addEventListener('change', save));
    $('#lng', win).value = settings.lang || 'auto';
    $('#lng', win).addEventListener('change', async (e) => { settings = await api.setSettings({ lang: e.target.value }); applySettings(); });
    $('#tips', win).addEventListener('change', async (e) => { settings = await api.setSettings({ tips: e.target.checked }); });
    $('#applock', win).addEventListener('change', async (e) => { e.target.checked = await toggleAppLock(e.target.checked); settings = await api.getSettings(); });
    $('#scl', win).addEventListener('change', async (e) => { settings = await api.setSettings({ uiScale: +e.target.value }); applySettings(); });
    $$('input[name=appicon]', win).forEach((r) => r.addEventListener('change', async () => {
      $$('.appicon-opt', win).forEach((x) => x.classList.toggle('on', x.contains(r)));
      let png = null;
      if (r.value !== 'klasik') {
        const svg = I.appIconSvg(r.value).replace('<svg ', '<svg width="256" height="256" ');
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
        const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, 256, 256); URL.revokeObjectURL(url);
        png = c.toDataURL('image/png');
      }
      try { await api.setAppIcon(r.value, png); settings = await api.getSettings(); } catch (e) { dialog({ icon: 'stop', title: 'Kaydedilemedi', text: e.message }); }
    }));
    const abSave = async (patch) => { settings = await api.setSettings({ autoBackup: { vms: 'all', day: 7, time: '12:00', keep: 3, ...(settings.autoBackup || {}), ...patch } }); };
    $('#abOn', win).addEventListener('change', async (e) => { if (e.target.checked && !(settings.autoBackup || {}).folder) { const f = await api.pickFile('folder'); if (!f) { e.target.checked = false; return; } await abSave({ folder: f }); $('#abDir', win).textContent = f; } abSave({ enabled: e.target.checked }); });
    $('#abDay', win).addEventListener('change', (e) => abSave({ day: +e.target.value }));
    $('#abTime', win).addEventListener('change', (e) => abSave({ time: e.target.value }));
    $('#abKeep', win).addEventListener('change', (e) => abSave({ keep: Math.max(1, Math.min(20, +e.target.value || 3)) }));
    $('#abPick', win).addEventListener('click', async () => { const f = await api.pickFile('folder'); if (f) { await abSave({ folder: f }); $('#abDir', win).textContent = f; } });
    $('#abNow', win).addEventListener('click', async (e) => { if (!(settings.autoBackup || {}).folder) { const f = await api.pickFile('folder'); if (!f) return; await abSave({ folder: f }); $('#abDir', win).textContent = f; } e.target.disabled = true; e.target.textContent = t('Yedekleniyor…'); try { await api.backupRun(); } catch (err) { dialog({ icon: 'stop', title: 'Yedeklenemedi', text: err.message }); } e.target.disabled = false; e.target.textContent = t('Şimdi yedekle'); });
    $('#dlim', win).addEventListener('change', async (e) => { settings = await api.setSettings({ diskLimitGB: Math.max(0, Math.round(+e.target.value || 0)) }); });
    if (api.diskUsage) api.diskUsage().then((u) => { const el = $('#dlimInfo', win); if (el) el.textContent = t('0 = sınırsız · şu an {a} GB kullanılıyor, {b} GB boş', { a: u.usedGB.toFixed(1), b: u.freeGB == null ? '?' : u.freeGB.toFixed(0) }); }).catch(() => {});
    if ($('#spack', win)) { $('#spack', win).addEventListener('change', async (e) => { settings = await api.setSettings({ soundPack: e.target.value || null }); applySettings(); RVSound.play('startup'); }); $('#spTry', win).addEventListener('click', () => { ['open', 'click', 'snapshot', 'trash'].forEach((n, i) => setTimeout(() => RVSound.play(n), i * 450)); }); }
    $('#chime', win).addEventListener('change', async (e) => { settings = await api.setSettings({ startupSound: e.target.checked }); if (e.target.checked) RVSound.play('startup'); });
    $('#rmo', win).addEventListener('change', async (e) => { settings = await api.setSettings({ reduceMotion: e.target.checked }); applySettings(); });
    $('#bal', win).addEventListener('change', async (e) => { settings = await api.setSettings({ balloons: e.target.checked }); applySettings(); });
    $$('[data-acc]', win).forEach((s) => s.addEventListener('click', () => { accent = s.dataset.acc; $$('[data-acc]', win).forEach((x) => (x.style.border = x === s ? '3px solid var(--ink)' : '1px solid #000')); save(); }));
    $('#acc', win).addEventListener('input', (e) => { accent = e.target.value; save(); });
    $$('input[name=pat]', win).forEach((r) => r.addEventListener('change', async () => {
      if (r.value === 'image') { const f = await api.pickFile('any'); if (f) { d.kind = 'image'; d.image = 'file:///' + f.replace(/\\/g, '/').replace(/^\/+/, ''); } }
      else if (r.value.startsWith('eklenti:')) { const b = (window.RVUI.applyTheme.pluginBackgrounds || []).find((x) => x.key === r.value.slice(8)); if (b) { d.kind = 'eklenti'; d.key = b.key; d.color = b.renk; } $$('.bg-swatch', win).forEach((x) => x.classList.toggle('on', x.contains(r))); }
      else { d.kind = 'pattern'; d.pattern = r.value; $$('.bg-swatch', win).forEach((x) => x.classList.remove('on')); }
      save();
    }));
    $$('[data-c]', win).forEach((s) => s.addEventListener('click', () => { d.color = s.dataset.c; $$('[data-c]', win).forEach((x) => (x.style.border = x === s ? '3px solid #000' : '1px solid #000')); save(); }));
    $('#pc', win).addEventListener('input', (e) => { d.color = e.target.value; save(); });
    $('#snd', win).addEventListener('change', save); $('#pix', win).addEventListener('change', save);
    $('#login', win).addEventListener('change', async (e) => { try { const on = await api.setLoginItem(e.target.checked); settings = await api.setSettings({ openAtLogin: on }); } catch (err) { dialog({ icon: 'stop', title: 'Ayarlanamadı', text: err.message }); } });
  }

  // ================= ISO kütüphanesi (basit) =================
  async function openIsoLibrary() {
    const isos = [...new Set(vms.map((v) => v.iso).filter(Boolean))];
    const body = h(`<div class="content" style="padding:10px"><table class="mini-table"><thead><tr><th>ISO dosyası</th><th>Kullanan VM</th></tr></thead><tbody>
      ${isos.map((f) => `<tr><td>${esc(f.split(/[\\/]/).pop())}</td><td>${esc(vms.filter((v) => v.iso === f).map((v) => v.name).join(', '))}</td></tr>`).join('') || '<tr><td colspan="2" class="hint">Henüz ISO kullanılmadı.</td></tr>'}
      </tbody></table></div>`);
    makeWindow({ id: 'isolib', title: 'ISO Kütüphanesi', x: 380, y: 120, w: 420, hgt: 240, body });
  }

  // ================= Anlık görüntü ağacı =================
  async function openSnapshots(vmIn) {
    let vm = (await api.getVM(vmIn.id)) || vmIn; let sel = null;
    const body = h('<div style="display:flex;flex-direction:column;height:100%"><div class="content snap-tree" style="padding:8px;flex:1;overflow:auto"></div><div class="footer snap-actions" style="display:flex;gap:8px;justify-content:flex-end;padding:8px;border-top:1px solid #888"></div></div>');
    const win = makeWindow({ id: 'snaps-' + vm.id, title: `${vm.name} — Anlık Görüntüler`, x: 300, y: 80, w: 460, hgt: 340, body });
    const render = () => {
      const snaps = vm.snapshots || [];
      const kids = (p) => snaps.filter((s) => (s.parent || null) === p);
      const node = (s, depth) => `<div class="snap-node ${sel === s.tag ? 'sel' : ''}" data-tag="${esc(s.tag)}" tabindex="0" role="treeitem" aria-selected="${sel === s.tag}" style="padding:3px 4px 3px ${12 + depth * 20}px">
        ${depth ? '└ ' : ''}${I.toolIcon('snap').replace('<svg', '<svg style="width:12px;height:12px;vertical-align:-2px"')} <b data-notr>${esc(s.name)}</b> <span class="hint">${new Date(s.date).toLocaleString(document.documentElement.lang || 'tr')}</span>${s.auto ? ' <span class="hint">(oto)</span>' : ''}${vm.currentSnapshot === s.tag ? ' <span class="hint">◀ şimdiki</span>' : ''}</div>` + kids(s.tag).map((c) => node(c, depth + 1)).join('');
      $('.snap-tree', win).innerHTML = (snaps.length ? kids(null).map((s) => node(s, 0)).join('') : '<div class="hint" style="padding:16px">Henüz anlık görüntü yok. VM çalışırken araç çubuğundaki “Anlık görüntü” düğmesini kullanın.</div>')
        + '<div style="padding:3px 0 3px 12px;font-family:var(--font-small);font-size:11px">● Şimdiki durum</div>';
      const on = vm.state === 'running' || vm.state === 'paused';
      $('.snap-actions', win).innerHTML = `<button class="btn" data-sa="take">Anlık görüntü al</button><span style="flex:1"></span>
        <button class="btn" data-sa="del" ${sel ? '' : 'disabled'}>Sil</button><button class="btn default" data-sa="restore" ${sel ? '' : 'disabled'}>Geri dön</button>`;
      $('.snap-actions', win).title = on ? '' : t('Kapalıyken alınan anlık görüntü yalnızca diskleri kaydeder.');
    };
    const reload = async () => { vm = (await api.getVM(vm.id)) || vm; if (sel && !(vm.snapshots || []).some((s) => s.tag === sel)) sel = null; render(); };
    win.addEventListener('click', async (e) => {
      const n = e.target.closest('.snap-node'); if (n) { sel = n.dataset.tag; render(); return; }
      const a = e.target.dataset.sa; if (!a || e.target.disabled) return;
      const snap = (vm.snapshots || []).find((s) => s.tag === sel);
      try {
        if (a === 'take') { await api.snapshot(vm.id); RVSound.play('snapshot'); }
        if (a === 'del') {
          const r = await dialog({ icon: 'warn', title: `“${snap.name}” silinsin mi?`, text: 'Bu işlem geri alınamaz.', buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Sil', value: 'yes', default: true }] });
          if (r.button !== 'yes') return; await api.deleteSnapshot(vm.id, sel); sel = null;
        }
        if (a === 'restore') {
          const on = vm.state === 'running' || vm.state === 'paused';
          const r = await dialog({ icon: 'warn', title: `“${snap.name}” anlık görüntüsüne dönülsün mü?`, text: on ? 'Makinenin şimdiki durumu kaybolur; kaydetmek istiyorsanız önce yeni bir anlık görüntü alın.' : 'Makine bir sonraki açılışta bu anlık görüntüden başlar. Kaydedilmiş durum varsa silinir.', buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Geri dön', value: 'yes', default: true }] });
          if (r.button !== 'yes') return; await api.restoreSnapshot(vm.id, sel);
        }
      } catch (err) { dialog({ icon: 'stop', title: 'İşlem başarısız', text: err.message }); }
      await reload(); await refresh();
    });
    render();
    return win;
  }

  // ================= Yeni VM sihirbazı =================
  const STEPS = ['Ad ve Sistem', 'Bellek ve İşlemci', 'Sabit Disk', 'Kurulum Medyası', 'Özet'];
  // ================= Donanım şablonları (Q167) =================
  const HW_TEMPLATES = [
    { id: 'dos486', name: '1993 DOS oyun PC’si (486, Sound Blaster 16)', hw: { ram: 16, cpus: 1, cpuModel: '486', machine: 'pc', audio: 'sb16', firmware: 'bios', display: { vga: 'cirrus' }, net: { model: 'ne2k_pci' } }, disk: 0.5 },
    { id: 'ofis95', name: '1995 ofis PC’si (Pentium, 32 MB)', hw: { ram: 32, cpus: 1, cpuModel: 'pentium', machine: 'pc', audio: 'sb16', firmware: 'bios', display: { vga: 'cirrus' }, net: { model: 'ne2k_pci' } }, disk: 2 },
    { id: 'oyun98', name: '1998 oyun PC’si (Pentium II, 128 MB, SB16)', hw: { ram: 128, cpus: 1, cpuModel: 'pentium2', machine: 'pc', audio: 'sb16', firmware: 'bios', display: { vga: 'cirrus' }, net: { model: 'rtl8139' } }, disk: 8 },
    { id: 'xp2005', name: '2005 XP makinesi (512 MB, AC’97)', hw: { ram: 512, cpus: 1, cpuModel: '', machine: 'pc', audio: 'ac97', firmware: 'bios', display: { vga: 'std' }, net: { model: 'rtl8139' } }, disk: 20 },
    { id: 'w7pc', name: '2012 Windows 7 PC’si (2 GB, HD Audio)', hw: { ram: 2048, cpus: 2, cpuModel: '', machine: 'q35', audio: 'hda', firmware: 'bios', display: { vga: 'std' }, net: { model: 'e1000' } }, disk: 64 },
    { id: 'linux', name: 'Modern Linux masaüstü (4 GB, VirtIO)', hw: { ram: 4096, cpus: 2, cpuModel: '', machine: 'q35', audio: 'hda', firmware: 'uefi', display: { vga: 'virtio' }, net: { model: 'virtio' } }, disk: 32 },
  ];
  const allTemplates = () => [...HW_TEMPLATES, ...(settings.templates || []).map((x) => ({ ...x, custom: true }))];
  function templateOptions(sel = '') { return `<option value="">${esc(t('Profil varsayılanı'))}</option><optgroup label="${esc(t('Hazır'))}">${HW_TEMPLATES.map((x) => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>${esc(t(x.name))}</option>`).join('')}</optgroup>${(settings.templates || []).length ? `<optgroup label="${esc(t('Benim şablonlarım'))}">${settings.templates.map((x) => `<option value="${esc(x.id)}" ${sel === x.id ? 'selected' : ''} data-notr>${esc(x.name)}</option>`).join('')}</optgroup>` : ''}`; }
  /** Oluşturulan VM'e şablonun donanımını uygula */
  async function applyTemplate(vm, tplId) {
    const tp = allTemplates().find((x) => x.id === tplId); if (!tp) return vm;
    const hw = tp.hw || {}; const patch = {};
    for (const k of ['ram', 'cpus', 'cpuModel', 'machine', 'audio', 'firmware']) if (hw[k] !== undefined) patch[k] = hw[k] === '' ? null : hw[k];
    if (hw.display) patch.display = { ...(vm.display || {}), ...hw.display };
    if (hw.net) patch.net = { ...(vm.net || {}), ...hw.net };
    if (patch.firmware === 'bios') { patch.secureBoot = false; }
    return api.updateVM(vm.id, patch);
  }
  async function saveAsTemplate(vm) {
    const r = await dialog({ icon: 'none', title: 'Şablon olarak kaydet', html: `<div class="hint">${esc(t('Bu makinenin donanımı (bellek, işlemci, yonga seti, ses, ekran ve ağ kartı) yeni makinelerde seçilebilir.'))}</div><div class="row" style="margin-top:8px"><label style="width:60px">Ad:</label><input class="field" data-in="name" value="${esc(t('{a} donanımı', { a: vm.name }))}"></div>`, buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Kaydet', value: 'ok', default: true }] });
    const name = (r.inputs.name || '').trim(); if (r.button !== 'ok' || !name) return;
    const d = (vm.disks || [])[0]; let diskGB = 0; try { if (d) diskGB = Math.ceil((await api.diskInfo(vm.id, 0)).virtual / 1073741824); } catch { /* yoksay */ }
    const tpl = { id: 'k-' + Date.now().toString(36), name, hw: { ram: vm.ram, cpus: vm.cpus, cpuModel: vm.cpuModel || '', machine: vm.machine, audio: vm.audio || 'none', firmware: vm.firmware, display: { vga: (vm.display || {}).vga || 'std' }, net: { model: (vm.net || {}).model || 'e1000' } }, disk: diskGB || undefined };
    settings = await api.setSettings({ templates: [...(settings.templates || []), tpl] });
    dialog({ icon: 'vm', title: 'Şablon kaydedildi', text: t('“{a}” artık Yeni Sanal Makine penceresinde seçilebilir.', { a: name }) });
  }
  async function openWizard(startStep = 0, preset = {}) {
    if (settings.wizardQuick && !preset.full && startStep === 0) return openQuickWizard(preset);
    const versionsOf = (os) => Object.entries(prof.profiles).filter(([, p]) => p.os === os).map(([n]) => n);
    const applyProfile = (cfg, version) => {
      const p = prof.profiles[version] || {};
      Object.assign(cfg, { version, os: p.os, arch: p.arch, ram: p.ram, cpus: p.cpus, firmware: p.firmware });
      if (cfg.disk.mode === 'new') cfg.disk.size = p.disk;
    };
    const cfg = { name: t('Yeni Sanal Makine'), disk: { mode: 'new', size: 64, format: 'qcow2' }, iso: '', ...preset };
    applyProfile(cfg, preset.version || 'Windows 11');
    let step = startStep; let nameTouched = !!preset.name;
    const body = h(`<div style="display:flex;flex-direction:column"><div class="content gray" style="box-shadow:none"><div class="wizard"><div class="side"></div><div class="main"></div></div></div>
      <div class="footer" style="display:flex;justify-content:flex-end;gap:10px;padding:10px 14px;border-top:1px solid #888">
        <button class="btn" data-a="cancel">Vazgeç</button><button class="btn" data-a="back">◀ Geri</button><button class="btn default" data-a="next">İleri ▶</button></div></div>`);
    const win = makeWindow({ id: 'wizard', title: 'Yeni Sanal Makine', x: 140, y: 70, w: 640, body });
    const side = $('.side', win); const main = $('.main', win);
    const ramMax = Math.max(512, host.ram || 8192);

    const views = [
      () => `<div class="sample-strip"><span>İlk kez mi deniyorsunuz?</span> <button class="btn" id="wSample">▶ Örnek makine kur</button> <span class="hint">KolibriOS · ~100 MB · saniyeler içinde açılır</span></div>
        <h2>Sanal makinenize bir ad verin</h2><div class="hint">Ve kuracağınız işletim sistemini seçin. <a href="#" id="wQuick">Hızlı moda geç</a></div>
        <div class="row"><button class="btn" id="wDetect">💿 ISO seç ve sistemi tanı…</button><span class="hint" id="wDetectMsg">${cfg.detected ? esc(t('Tanındı: {a}', { a: cfg.detected })) : ''}</span></div>
        <div class="row"><label>Ad:</label><input class="field" id="wName" value="${esc(cfg.name)}"></div>
        <div class="os-picks">${prof.families.map((o) => `<div class="os-pick ${o.id === cfg.os ? 'selected' : ''}" data-os="${o.id}">${I.computerIcon(o.id)}${esc(o.name)}</div>`).join('')}</div>
        <div class="row"><label>Sürüm:</label><select class="field" id="wVer">${versionsOf(cfg.os).map((v) => `<option ${v === cfg.version ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
        <div class="hint">Mimari: <b>${esc(cfg.arch)}</b>${cfg.arch !== 'x86_64' && cfg.arch !== 'i386' ? ' (yazılım emülasyonu)' : ''}</div>
        ${cfg.os === 'macos' ? '<div class="hint" style="margin-top:6px">⚠︎ macOS için OpenCore önyükleyici imajı ve SMC anahtarı gerekir (Ayarlar → Sistem). Apple lisansı macOS sanal makinelerine yalnızca Apple donanımında izin verir.</div>' : ''}
        ${cfg.os === 'classicmac' && cfg.arch === 'm68k' ? '<div class="hint" style="margin-top:6px">⚠︎ 68k Macintosh için kendi Quadra 800 ROM dosyanız gerekir (Ayarlar → Sistem).</div>' : ''}
        ${(prof.profiles[cfg.version] || {}).not ? `<div class="hint" style="margin-top:6px" data-notr>ⓘ ${esc(window.t(prof.profiles[cfg.version].not))}</div>` : ''}
        <div class="row"><label>Donanım şablonu:</label><select class="field" id="wTpl" style="width:300px">${templateOptions(cfg.template || '')}</select></div>`,
      () => `<h2>Bellek ve işlemci</h2><div class="hint">Ana makinede ${fmtRam(host.ram || 0)} bellek ve ${host.cpus || '?'} çekirdek var. Önerilen değerler seçili.</div>
        <div class="group"><span class="legend">Bellek (RAM)</span>
          <div class="row"><input type="range" class="ram-zones" id="wRam" min="16" max="${ramMax}" step="16" value="${cfg.ram}" style="flex:1;${ramZones(ramMax)}" aria-label="Bellek (MB):">
            <input type="number" class="field" id="wRamN" min="16" max="${ramMax}" step="16" value="${cfg.ram}" style="width:76px" aria-label="Bellek (MB):"> <span class="hint">MB</span></div>
          <div class="row" style="justify-content:space-between"><span class="hint">16 MB</span><b id="wRamV">${fmtRam(cfg.ram)}</b><span class="hint">${fmtRam(ramMax)}</span></div>
          ${cfg.ram > ramMax * 0.75 ? '<div class="hint">⚠︎ Ana makine belleğinin çoğunu ayırıyorsunuz.</div>' : ''}</div>
        <div class="group"><span class="legend">İşlemci</span>
          <input type="range" id="wCpu" min="1" max="${host.cpus || 8}" value="${cfg.cpus}" ${cfg.arch === 'ppc' || cfg.arch === 'm68k' ? 'disabled' : ''}>
          <div class="row" style="justify-content:space-between"><span class="hint">1</span><b id="wCpuV">${cfg.cpus} çekirdek</b><span class="hint">${host.cpus || 8}</span></div></div>`,
      () => `<h2>Sabit disk</h2><div class="hint">Yeni bir sanal disk oluşturun veya mevcut bir diski kullanın.</div>
        <div class="group"><span class="legend">Disk</span>
          <div class="row"><label style="width:auto"><input type="radio" name="dm" value="new" ${cfg.disk.mode === 'new' ? 'checked' : ''}> Yeni disk oluştur</label></div>
          <div class="row"><label>Boyut:</label><input class="field" id="wDisk" type="number" min="0.1" step="0.5" value="${cfg.disk.size}" style="width:90px"> GB <span class="hint">(dinamik büyür)</span></div>
          <div class="row"><label>Biçim:</label><select class="field" id="wFmt" style="width:220px">
            ${[['qcow2', 'qcow2 (önerilen, anlık görüntü)'], ['raw', 'IMG (ham)'], ['vdi', 'VDI'], ['vmdk', 'VMDK'], ['vhdx', 'VHDX'], ['vhd', 'VHD']].map(([f, n]) => `<option value="${f}" ${f === cfg.disk.format ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="row"><label style="width:auto"><input type="checkbox" id="wEnc" ${cfg.disk.encrypt ? 'checked' : ''} ${cfg.disk.format !== 'qcow2' ? 'disabled' : ''}> 🔒 Diski parolayla şifrele (qcow2 + LUKS)</label></div>
          <div id="wEncBox" style="display:${cfg.disk.encrypt ? 'block' : 'none'}">
            <div class="row"><label>Parola:</label><input class="field" type="password" id="wPw" value="${esc(cfg.disk.password || '')}" style="width:200px" autocomplete="new-password"></div>
            <div class="row"><label>Parola (tekrar):</label><input class="field" type="password" id="wPw2" value="${esc(cfg.disk.password || '')}" style="width:200px" autocomplete="new-password"></div>
            <div class="hint">⚠︎ Parolayı unutursanız diskteki veriler kurtarılamaz. Şifreli makineler klonlanamaz ve dışa aktarılamaz.</div></div>
          <div class="row"><label style="width:auto"><input type="radio" name="dm" value="exist" ${cfg.disk.mode === 'exist' ? 'checked' : ''}> Mevcut diski kullan</label><button class="btn" id="wPickDisk">Seç…</button></div>
          <div class="hint" id="wDiskPath">${esc(cfg.disk.path || '')}</div>
          <div class="row"><label style="width:auto"><input type="radio" name="dm" value="none" ${cfg.disk.mode === 'none' ? 'checked' : ''}> Disk yok (canlı CD / kendi OS)</label></div></div>`,
      () => `<h2>Kurulum medyası</h2><div class="hint">İşletim sistemini kuracağınız ISO dosyasını seçin (isteğe bağlı, sonra da takılabilir).</div>
        <div class="group"><span class="legend">Optik sürücü</span>
          <div class="row"><input class="field" id="wIso" value="${esc(cfg.iso)}" placeholder="ISO seçilmedi"><button class="btn" id="wPickIso">Gözat…</button></div>
          <div class="row"><button class="btn" id="wDownload">⇣ OStore'dan indir…</button><span class="hint">Ubuntu, Mint, Debian, Fedora, FreeBSD, Haiku, ReactOS…</span></div></div>
        <div class="group"><span class="legend">Ürün yazılımı</span>
          <div class="row">${cfg.firmware === 'openbios' || cfg.firmware === 'rom' ? `<span class="hint">${cfg.firmware === 'rom' ? 'Macintosh ROM (Ayarlar → Sistem)' : 'OpenBIOS (PowerPC)'}</span>` :
            `<label style="width:auto"><input type="radio" name="fw" value="uefi" ${cfg.firmware === 'uefi' ? 'checked' : ''}> UEFI</label>
             <label style="width:auto"><input type="radio" name="fw" value="bios" ${cfg.firmware === 'bios' ? 'checked' : ''}> BIOS (eski)</label>`}</div>
          ${cfg.version === 'Windows 11' ? `<div class="hint">✓ Windows 11 için Secure Boot ve TPM 2.0 otomatik açılır${host.swtpm === false ? ' (bu bilgisayarda swtpm yok, TPM atlanacak)' : ''}.</div>` : ''}</div>`,
      () => `<h2>Özet</h2><div class="hint">“Oluştur”a bastığınızda sanal makine hazırlanacak.</div>
        <table class="info-table" style="margin-top:10px">
        <tr><td>Ad:</td><td>${esc(cfg.name)}</td></tr><tr><td>Sistem:</td><td>${esc(cfg.version)} (${esc(cfg.arch)})</td></tr>
        <tr><td>Bellek:</td><td>${fmtRam(cfg.ram)}</td></tr><tr><td>İşlemci:</td><td>${cfg.cpus} çekirdek</td></tr>
        <tr><td>Disk:</td><td>${cfg.disk.mode === 'new' ? `${cfg.disk.size} GB yeni ${esc(cfg.disk.format)}${cfg.disk.encrypt ? ' · 🔒 şifreli' : ''}` :cfg.disk.mode === 'exist' ? esc(cfg.disk.path || '—') : 'Yok'}</td></tr>
        <tr><td>ISO:</td><td>${esc((cfg.iso || '—').split(/[\\/]/).pop())}</td></tr>${cfg.template ? `<tr><td>Şablon:</td><td>${esc(t((allTemplates().find((x) => x.id === cfg.template) || {}).name || ''))}</td></tr>` : ''}
        <tr><td>Ürün yazılımı:</td><td>${esc(String(cfg.firmware).toUpperCase())}</td></tr></table>
        <div class="row"><label style="width:auto"><input type="checkbox" id="wStart" checked> Oluşturduktan sonra başlat</label></div>`,
    ];
    // Q190: ISO'dan sistemi tanı; auto=true ise profili doğrudan uygula, değilse farklıysa sor
    async function detectInto(f, auto) {
      let d = null; try { d = await api.detectIso(f); } catch { d = null; }
      if (!d || !d.version || !prof.profiles[d.version]) { cfg.detected = null; if (auto) { render(); dialog({ icon: 'warn', title: 'Sistem tanınamadı', text: t('“{a}” için bir profil bulunamadı; sürümü listeden seçin.', { a: (d && d.label) || f.split(/[\\/]/).pop() }) }); } return; }
      cfg.detected = d.version;
      if (d.version !== cfg.version) {
        let ok = auto;
        if (!auto) { const r = await dialog({ icon: 'vm', title: t('Bu ISO “{a}” gibi görünüyor', { a: d.version }), text: t('Birim adı: {a}. Profil “{b}” olarak değiştirilsin mi? (Bellek, işlemci ve disk önerileri güncellenir.)', { a: d.label, b: d.version }), buttons: [{ label: 'Hayır', value: 'no', cancel: true }, { label: 'Değiştir', value: 'yes', default: true }] }); ok = r.button === 'yes'; }
        if (ok) { const keep = cfg.disk.mode !== 'new' ? cfg.disk : null; applyProfile(cfg, d.version); if (keep) cfg.disk = keep; if (!nameTouched) cfg.name = d.version; }
      }
      render();
    }
    function render() {
      side.innerHTML = STEPS.map((s, i) => `<div class="step ${i < step ? 'done' : i === step ? 'current' : ''}"><span>${i + 1}.</span> <span>${s}</span></div>`).join('');
      $('[data-a=back]', win).disabled = step === 0;
      $('[data-a=next]', win).textContent = step === STEPS.length - 1 ? 'Oluştur' : 'İleri ▶';
      main.innerHTML = views[step](); wire();
    }
    function wire() {
      const on = (sel, ev, fn) => { const el = $(sel, win); if (el) el.addEventListener(ev, fn); };
      on('#wName', 'input', (e) => { cfg.name = e.target.value; nameTouched = true; });
      $$('.os-pick', win).forEach((p) => p.addEventListener('click', () => { applyProfile(cfg, versionsOf(p.dataset.os)[0]); if (!nameTouched) cfg.name = cfg.version; RVSound.play('click'); render(); }));
      on('#wVer', 'change', (e) => { applyProfile(cfg, e.target.value); if (!nameTouched) cfg.name = cfg.version; render(); });
      on('#wRam', 'input', (e) => { cfg.ram = +e.target.value; $('#wRamV', win).textContent = fmtRam(cfg.ram); $('#wRamN', win).value = cfg.ram; });
      on('#wRamN', 'change', (e) => { cfg.ram = Math.max(16, Math.min(ramMax, Math.round((+e.target.value || 16) / 16) * 16)); e.target.value = cfg.ram; $('#wRam', win).value = cfg.ram; $('#wRamV', win).textContent = fmtRam(cfg.ram); });
      on('#wCpu', 'input', (e) => { cfg.cpus = +e.target.value; $('#wCpuV', win).textContent = cfg.cpus + ' çekirdek'; });
      on('#wDisk', 'input', (e) => (cfg.disk.size = +e.target.value));
      on('#wFmt', 'change', (e) => { cfg.disk.format = e.target.value; if (cfg.disk.format !== 'qcow2') cfg.disk.encrypt = false; render(); });
      on('#wEnc', 'change', (e) => { cfg.disk.encrypt = e.target.checked; $('#wEncBox', win).style.display = e.target.checked ? 'block' : 'none'; });
      on('#wPw', 'input', (e) => (cfg.disk.password = e.target.value));
      on('#wPw2', 'input', (e) => (cfg.disk.password2 = e.target.value));
      $$('input[name=dm]', win).forEach((r) => r.addEventListener('change', () => (cfg.disk.mode = r.value)));
      $$('input[name=fw]', win).forEach((r) => r.addEventListener('change', () => (cfg.firmware = r.value)));
      on('#wPickDisk', 'click', async () => { const f = await api.pickFile('disk'); if (f) { cfg.disk.mode = 'exist'; cfg.disk.path = f; render(); } });
      on('#wPickIso', 'click', async () => { const f = await api.pickFile('iso'); if (f) { cfg.iso = f; $('#wIso', win).value = f; await detectInto(f, false); } });
      on('#wDetect', 'click', async () => { const f = await api.pickFile('iso'); if (f) { cfg.iso = f; await detectInto(f, true); } });
      on('#wQuick', 'click', async (e) => { e.preventDefault(); settings = await api.setSettings({ wizardQuick: true }); win.close(); openQuickWizard(cfg); });
      on('#wTpl', 'change', (e) => { cfg.template = e.target.value; const tp = allTemplates().find((x) => x.id === cfg.template); if (tp) { if (tp.hw.ram) cfg.ram = tp.hw.ram; if (tp.hw.cpus) cfg.cpus = tp.hw.cpus; if (tp.hw.firmware) cfg.firmware = tp.hw.firmware; if (tp.disk && cfg.disk.mode === 'new') cfg.disk.size = tp.disk; } });
      on('#wSample', 'click', async () => { win.close(); await installSample(); });
      on('#wDownload', 'click', async () => {
        const r = await downloadOS(); if (!r) return;
        if (prof.profiles[r.profile] && cfg.os !== prof.profiles[r.profile].os) { const keep = { disk: cfg.disk }; applyProfile(cfg, r.profile); cfg.disk = keep.disk; if (!nameTouched) cfg.name = r.name; }
        else if (!nameTouched) cfg.name = r.name;
        cfg.iso = r.file; render();
      });
      on('#wIso', 'input', (e) => (cfg.iso = e.target.value));
    }
    win.addEventListener('click', async (e) => {
      const a = e.target.dataset && e.target.dataset.a; if (!a) return;
      if (a === 'cancel') return win.close();
      if (a === 'back' && step > 0) { step--; render(); }
      if (a === 'next') {
        if (step === 2 && cfg.disk.mode === 'new' && cfg.disk.encrypt) {
          const pw = cfg.disk.password || ''; const pw2 = cfg.disk.password2 ?? pw;
          if (pw.length < 6) return dialog({ icon: 'stop', title: 'Parola çok kısa', text: 'En az 6 karakterlik bir parola seçin.' });
          if (pw !== pw2) return dialog({ icon: 'stop', title: 'Parolalar eşleşmiyor', text: 'İki parola alanı aynı olmalı.' });
        }
        if (step < STEPS.length - 1) { step++; RVSound.play('click'); render(); return; }
        const startAfter = $('#wStart', win) && $('#wStart', win).checked;
        e.target.disabled = true; e.target.textContent = 'Hazırlanıyor…';
        try {
          const { password, password2, encrypt, ...disk } = cfg.disk;
          let vm = await api.createVM({ ...cfg, disk: cfg.disk.mode === 'none' ? null : { ...disk, ...(encrypt && disk.mode === 'new' ? { password } : {}) } });
          cfg.disk.password = cfg.disk.password2 = ''; // parola bellekte tutulmaz
          if (cfg.template) vm = await applyTemplate(vm, cfg.template);
          selectedId = vm.id; win.close(); await refresh();
          if (startAfter) startVM(vm);
        } catch (err) { e.target.disabled = false; e.target.textContent = 'Oluştur'; dialog({ icon: 'stop', title: 'Sanal makine oluşturulamadı', text: err.message }); }
      }
    });
    render();
    return win;
  }

  // ================= Hızlı sihirbaz (Q190): tek sayfa =================
  function openQuickWizard(preset = {}) {
    const names = Object.keys(prof.profiles);
    const cfg = { name: preset.name || '', version: preset.version || 'Windows 11', iso: preset.iso || '', template: preset.template || '', ram: 0, disk: (preset.disk && preset.disk.size) || 0 };
    const p0 = prof.profiles[cfg.version] || {}; cfg.ram = preset.ram || p0.ram; cfg.disk = cfg.disk || p0.disk;
    const body = h(`<div style="display:flex;flex-direction:column"><div class="content gray" style="box-shadow:none;padding:12px 16px">
      <div class="qw-grid">
        <label>ISO:</label><div style="display:flex;gap:6px"><input class="field" id="qIso" value="${esc(cfg.iso)}" placeholder="${esc(t('ISO seçilmedi (isteğe bağlı)'))}" style="flex:1"><button class="btn" id="qPick">Gözat…</button></div>
        <span></span><span class="hint" id="qMsg"></span>
        <label>Ad:</label><input class="field" id="qName" value="${esc(cfg.name || cfg.version)}">
        <label>Sistem:</label><select class="field" id="qVer">${names.map((n) => `<option ${n === cfg.version ? 'selected' : ''} data-notr>${esc(n)}</option>`).join('')}</select>
        <label>Şablon:</label><select class="field" id="qTpl">${templateOptions(cfg.template)}</select>
        <label>Bellek:</label><div><input class="field" type="number" id="qRam" min="16" step="16" value="${cfg.ram}" style="width:90px"> MB</div>
        <label>Disk:</label><div><input class="field" type="number" id="qDisk" min="0" step="1" value="${cfg.disk}" style="width:90px"> GB <span class="hint">(0 = disk yok)</span></div>
        <span></span><label style="width:auto"><input type="checkbox" id="qStart" checked> Oluşturduktan sonra başlat</label>
      </div></div>
      <div class="footer" style="display:flex;justify-content:space-between;gap:10px;padding:10px 14px;border-top:1px solid #888">
        <a href="#" id="qFull" style="align-self:center">Adım adım sihirbaz</a><span><button class="btn" data-a="cancel">Vazgeç</button> <button class="btn default" data-a="ok">Oluştur</button></span></div></div>`);
    const win = makeWindow({ id: 'wizard', title: 'Yeni Sanal Makine (hızlı)', x: 180, y: 90, w: 520, body });
    let nameTouched = !!preset.name;
    const setVer = (v) => { const p = prof.profiles[v] || {}; cfg.version = v; $('#qVer', win).value = v; $('#qRam', win).value = p.ram; $('#qDisk', win).value = p.disk; if (!nameTouched) $('#qName', win).value = v; $('#qTpl', win).value = ''; };
    $('#qName', win).addEventListener('input', () => { nameTouched = true; });
    $('#qVer', win).addEventListener('change', (e) => setVer(e.target.value));
    $('#qTpl', win).addEventListener('change', (e) => { const tp = allTemplates().find((x) => x.id === e.target.value); if (tp) { if (tp.hw.ram) $('#qRam', win).value = tp.hw.ram; if (tp.disk) $('#qDisk', win).value = tp.disk; } });
    const detect = async (f) => { const d = await api.detectIso(f).catch(() => null); const m = $('#qMsg', win); if (d && d.version && prof.profiles[d.version]) { setVer(d.version); m.textContent = t('Tanındı: {a} ({b})', { a: d.version, b: d.label }); } else m.textContent = t('Sistem tanınamadı; listeden seçin.'); };
    $('#qPick', win).addEventListener('click', async () => { const f = await api.pickFile('iso'); if (f) { $('#qIso', win).value = f; detect(f); } });
    $('#qFull', win).addEventListener('click', async (e) => { e.preventDefault(); settings = await api.setSettings({ wizardQuick: false }); win.close(); openWizard(0, { full: true, name: nameTouched ? $('#qName', win).value : undefined, version: $('#qVer', win).value, iso: $('#qIso', win).value }); });
    win.addEventListener('click', async (e) => {
      const a = e.target.dataset && e.target.dataset.a; if (!a) return;
      if (a === 'cancel') return win.close();
      const p = prof.profiles[$('#qVer', win).value] || {}; const gb = +$('#qDisk', win).value || 0;
      e.target.disabled = true; e.target.textContent = t('Hazırlanıyor…');
      try {
        let vm = await api.createVM({ name: $('#qName', win).value.trim() || $('#qVer', win).value, version: $('#qVer', win).value, os: p.os, arch: p.arch, ram: +$('#qRam', win).value || p.ram, cpus: p.cpus, firmware: p.firmware, iso: $('#qIso', win).value.trim(), disk: gb > 0 ? { mode: 'new', size: gb, format: 'qcow2' } : null });
        if ($('#qTpl', win).value) vm = await applyTemplate(vm, $('#qTpl', win).value);
        const go = $('#qStart', win).checked; selectedId = vm.id; win.close(); await refresh(); if (go) startVM(vm);
      } catch (err) { e.target.disabled = false; e.target.textContent = t('Oluştur'); dialog({ icon: 'stop', title: 'Sanal makine oluşturulamadı', text: err.message }); }
    });
    if (cfg.iso) detect(cfg.iso);
    return win;
  }

  async function toggleBalloons() { settings = await api.setSettings({ balloons: !settings.balloons }); applySettings(); }
  async function reportProblem() {
    const info = await api.logInfo();
    const r = await dialog({
      icon: 'vm', title: 'Sorun bildir', text: 'GitHub’da önceden doldurulmuş bir sorun sayfası açılır. Göndermeden önce içeriği görebilir ve düzenleyebilirsiniz; ev klasörü ve kullanıcı adınız gizlenir.',
      html: `<div class="hint" style="margin-top:8px">Günlüğün son satırları:</div><div class="cmd-box" data-notr style="height:140px">${esc(info.tail || '(günlük boş)')}</div>`,
      buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Günlüğü göster', value: 'log' }, { label: 'GitHub’da bildir', value: 'go', default: true }],
    });
    if (r.button === 'log') api.showLog();
    if (r.button === 'go') api.reportIssue('Sorun bildirimi');
  }
  async function installCli() {
    try {
      const r = await api.installCli();
      dialog({ icon: 'vm', title: r.done ? '“retrovm” komutu kuruldu' : 'Komut satırı aracı', text: r.how,
        html: '<div class="cmd-box" style="height:auto;margin-top:8px">retrovm liste\nretrovm baslat "Windows 11"\nretrovm kapat "Windows 11" --bekle\nretrovm disa-aktar "Ubuntu" yedek.retrovm</div>' });
    } catch (e) { dialog({ icon: 'stop', title: 'Kurulamadı', text: e.message }); }
  }

  // ================= Etkinlik Monitörü =================
  const statHistory = new Map(); // vmId → son 60 ölçüm
  let lastStats = { list: [] };
  function recordStats(p) {
    lastStats = p;
    for (const s of p.list) { const h2 = statHistory.get(s.id) || []; h2.push({ ...s, at: Date.now() }); while (h2.length && Date.now() - h2[0].at > 300000) h2.shift(); statHistory.set(s.id, h2); }
    renderActivity();
  }
  const fmtRate = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB/s` : `${Math.round(b / 1024)} KB/s`);
  function spark(canvas, values, color) {
    const c = canvas.getContext('2d'); const W = canvas.width; const H = canvas.height;
    c.fillStyle = '#0b1236'; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < H; y += 7) c.fillRect(0, y, W, 1);
    const bw = W / 60;
    values.forEach((v, i) => { const hh = Math.max(1, Math.round((v / 100) * (H - 2))); c.fillStyle = color; c.fillRect(Math.floor(W - (values.length - i) * bw), H - hh, Math.ceil(bw) - 1, hh); });
  }
  function openActivityMonitor() {
    const body = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div class="infobar"><span class="am-sum">Çalışan sanal makine yok</span><span>Son 5 dakika · ayrıntı için satıra tıklayın</span></div>
      <div class="content" style="padding:8px"><table class="mini-table actmon"><thead><tr><th>Sanal makine</th><th>İşlemci</th><th></th><th>Bellek</th><th>Disk (okuma / yazma)</th></tr></thead><tbody></tbody></table>
      <div class="am-detail" hidden><div class="am-title"></div><div class="am-charts"><div><span>İşlemci (%)</span><canvas data-c="cpu" width="290" height="80"></canvas></div><div><span>Bellek (MB)</span><canvas data-c="ram" width="290" height="80"></canvas></div><div><span>Disk okuma</span><canvas data-c="rd" width="290" height="80"></canvas></div><div><span>Disk yazma</span><canvas data-c="wr" width="290" height="80"></canvas></div></div></div></div></div>`);
    const amWin = makeWindow({ id: 'actmon', title: 'Etkinlik Monitörü', x: 160, y: 90, w: 660, hgt: 520, body });
    $('tbody', amWin).addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; amSel = tr.dataset.id; $$('tr', amWin).forEach((r) => r.classList.toggle('sel', r === tr)); renderActivity(); });
    renderActivity();
  }
  let amSel = null;
  /** Basit çizgi grafik: son 5 dakika, ızgara ve en büyük değer etiketi */
  function lineChart(c, times, vals, color, maxFixed) {
    const g = c.getContext('2d'); const W = c.width; const H = c.height;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.strokeStyle = '#e2e2e2'; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, Math.round(H * i / 4) + 0.5); g.lineTo(W, Math.round(H * i / 4) + 0.5); g.stroke(); }
    for (let m = 1; m < 5; m++) { const x = Math.round(W - (m * 60000 / 300000) * W) + 0.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    g.strokeStyle = '#000'; g.strokeRect(0.5, 0.5, W - 1, H - 1);
    if (!vals.length) return;
    const max = maxFixed || Math.max(1, ...vals) * 1.15; const now = Date.now();
    const xy = (i) => [W - ((now - times[i]) / 300000) * W, H - 2 - (Math.min(vals[i], max) / max) * (H - 6)];
    g.beginPath(); vals.forEach((v, i) => { const [x, y] = xy(i); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.strokeStyle = color; g.lineWidth = 1.5; g.stroke();
    const [lx] = xy(vals.length - 1); const [fx] = xy(0); g.lineTo(lx, H); g.lineTo(fx, H); g.closePath(); g.globalAlpha = 0.15; g.fillStyle = color; g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#000'; g.font = '10px sans-serif'; g.fillText(maxFixed ? String(Math.round(maxFixed)) : (max >= 1024 ? (max / 1024).toFixed(1) + ' MB/s' : Math.round(max) + (c.dataset.c === 'ram' ? '' : ' KB/s')), 4, 11);
  }
  function renderActivity() {
    const win = document.getElementById('actmon'); if (!win) return;
    const tbody = $('tbody', win);
    const list = lastStats.list.filter((s) => vms.some((v) => v.id === s.id));
    $('.am-sum', win).textContent = list.length ? `${list.length} sanal makine çalışıyor · toplam ${fmtRam(list.reduce((a, s) => a + s.ramMB, 0))} bellek` : 'Çalışan sanal makine yok';
    for (const tr of [...tbody.children]) if (!list.some((s) => s.id === tr.dataset.id)) tr.remove();
    for (const s of list) {
      const vm = vms.find((v) => v.id === s.id);
      let tr = tbody.querySelector(`tr[data-id="${s.id}"]`);
      if (!tr) {
        tr = h(`<tr data-id="${s.id}"><td style="white-space:nowrap"><span class="state-dot ${vm.state}"></span>${esc(vm.name)}</td><td><canvas width="160" height="28"></canvas></td><td class="am-cpu" style="width:42px;text-align:right"></td><td class="am-ram"></td><td class="am-disk"></td></tr>`);
        tbody.appendChild(tr);
      }
      spark($('canvas', tr), (statHistory.get(s.id) || []).map((x) => x.cpu), s.state === 'paused' ? '#f2b55a' : '#6fdc8c');
      $('.am-cpu', tr).textContent = `%${s.cpu}`;
      $('.am-ram', tr).textContent = `${s.ramMB} / ${vm.ram} MB`;
      $('.am-disk', tr).textContent = `${fmtRate(s.diskReadBps)} / ${fmtRate(s.diskWriteBps)}`;
    }
    // Q183: seçili VM'in 5 dakikalık grafikleri
    if (!amSel || !list.some((s) => s.id === amSel)) amSel = list.length ? list[0].id : null;
    const det = $('.am-detail', win); det.hidden = !amSel;
    if (amSel) {
      const hist = statHistory.get(amSel) || []; const vmS = vms.find((v) => v.id === amSel);
      $$('tr[data-id]', win).forEach((r) => r.classList.toggle('sel', r.dataset.id === amSel));
      $('.am-title', win).textContent = vmS ? vmS.name : '';
      const draw = (key, vals, color, max) => lineChart($(`canvas[data-c=${key}]`, win), hist.map((x) => x.at), vals, color, max);
      draw('cpu', hist.map((x) => x.cpu), '#2e9e4f', 100);
      draw('ram', hist.map((x) => x.ramMB), '#3a6ad6', vmS ? vmS.ram : null);
      draw('rd', hist.map((x) => x.diskReadBps / 1024), '#c27a12', null);
      draw('wr', hist.map((x) => x.diskWriteBps / 1024), '#b0342c', null);
    }
    if (!list.length && !tbody.children.length) tbody.innerHTML = '<tr><td colspan="5" class="hint" style="padding:14px;text-align:center">Bir sanal makine başlatın; grafikler burada canlı görünecek.</td></tr>';
    else [...tbody.querySelectorAll('tr:not([data-id])')].forEach((r) => r.remove());
  }

  // ================= İçe / dışa aktarma ve VirtualBox =================
  /** Uzun işler için ilerleme penceresi (adım metni ana süreçten gelir) */
  function jobWindow(title) {
    const back = h(`<div class="modal-backdrop"><div class="dialog" style="width:380px"><div class="inner"><div class="msg">${I.computerIcon('other', 'running')}<div style="flex:1">
      <h3>${esc(title)}</h3><div class="hint job-step">Hazırlanıyor…</div><div class="progress indeterminate"><i></i></div></div></div></div></div></div>`);
    document.body.appendChild(back);
    const off = api.onJob((p) => { $('.job-step', back).textContent = p.step || ''; });
    return { close() { off && off(); back.remove(); } };
  }
  async function exportVM(vm) {
    if (vm.state === 'running' || vm.state === 'paused') return dialog({ title: 'Önce sanal makineyi kapatın', text: 'Çalışan bir makine dışa aktarılamaz.' });
    const r = await dialog({
      icon: 'vm', title: `“${vm.name}” dışa aktar`,
      choices: [
        { value: 'retrovm', label: 'RetroVM paketi (.retrovm)', desc: 'Tüm ayarlar ve diskler tek dosyada; başka bir RetroVM\'de çift tıklayarak açılır.' },
        { value: 'ova', label: 'OVA (VirtualBox / VMware)', desc: 'Standart format; diskler VMDK\'ya dönüştürülür.' },
      ],
      buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Kaydet…', value: 'ok', default: true }],
    });
    if (r.button !== 'ok') return;
    const job = jobWindow(`“${vm.name}” dışa aktarılıyor`);
    try {
      const out = await api.exportVM(vm.id, r.choice); job.close();
      if (out) { RVSound.play('snapshot'); dialog({ icon: 'vm', title: 'Dışa aktarma tamamlandı', text: out }); }
    } catch (e) { job.close(); dialog({ icon: 'stop', title: 'Dışa aktarılamadı', text: e.message }); }
  }
  async function importVMFile(file) {
    if (!file) file = await api.pickFile('vmpkg');
    if (!file) return;
    const job = jobWindow('Sanal makine içe aktarılıyor');
    try {
      const vm = await api.importVM(file); job.close();
      if (vm) { selectedId = vm.id; await refresh(); RVSound.play('snapshot'); }
    } catch (e) { job.close(); dialog({ icon: 'stop', title: 'İçe aktarılamadı', text: e.message }); }
  }
  /** VirtualBox VM'lerini bul ve seçilenleri aktar. auto=true: açılışta yalnızca yeni bulunanlar için bir kez sorulur */
  async function vboxImport(auto) {
    let list = [];
    try { list = (await api.scanVBox()).filter((p) => !p.error); } catch { list = []; }
    if (auto) list = list.filter((p) => !(settings.vboxSeen || []).includes(p.source));
    if (!list.length) { if (!auto) dialog({ icon: 'none', title: 'VirtualBox sanal makinesi bulunamadı', text: 'Bu bilgisayarda içe aktarılmamış VirtualBox VM\'i yok. .vbox dosyanız başka bir yerdeyse “Sanal Makine İçe Aktar” ile .ova olarak aktarabilirsiniz.' }); return 0; }
    const html = `<div class="os-list" style="max-height:260px">${list.map((p, i) => `<label class="os-row"><input type="checkbox" data-in="vb${i}" checked>
      <span class="os-ic">${I.computerIcon((prof.profiles[p.profile] || {}).os || 'other')}</span>
      <span class="os-tx"><b data-notr>${esc(p.name)}</b><span class="hint"><span>${esc(p.profile)} · ${fmtRam(p.ram || 0)} · ${p.cpus} CPU · ${p.disks.length} disk</span>${p.warnings.length ? ` · ⚠︎ <span>${esc(p.warnings[0])}</span>` : ''}</span></span></label>`).join('')}</div>`;
    const r = await dialog({ icon: 'vm', title: `${list.length} VirtualBox sanal makinesi bulundu`, text: 'Seçtikleriniz RetroVM\'e eklenir. Diskler kopyalanmaz, olduğu yerde kullanılır.', html,
      buttons: [{ label: auto ? 'Şimdi değil' : 'Vazgeç', value: 'no', cancel: true }, { label: 'İçe Aktar', value: 'ok', default: true }] });
    if (auto) settings = await api.setSettings({ vboxSeen: [...new Set([...(settings.vboxSeen || []), ...list.map((p) => p.source)])] });
    if (r.button !== 'ok') return 0;
    let n = 0;
    for (const [i, p] of list.entries()) {
      if (!r.inputs[`vb${i}`]) continue;
      try { await api.importVBox(p); n++; } catch (e) { dialog({ icon: 'stop', title: `${p.name} aktarılamadı`, text: e.message }); }
    }
    await refresh(); if (n) RVSound.play('snapshot');
    return n;
  }

  // ================= Ücretsiz OS indirme =================
  /** Katalogdan OS seçtirir ve indirir. Dönüş: { file, profile, name } veya null */
  async function downloadOS() {
    const cat = await api.osCatalog();
    const osOf = (c) => (prof.profiles[c.profile] || {}).os || 'other';
    const back = h(`<div class="modal-backdrop"><div class="dialog" style="max-width:520px;width:520px"><div class="inner">
      <h3>Ücretsiz işletim sistemi indir</h3><div class="hint">Resmî sunuculardan en güncel sürüm indirilir ve Belgeler\\RetroVM\\ISO klasörüne kaydedilir.</div>
      <div class="os-list">${cat.map((c, i) => `<label class="os-row"><input type="radio" name="osdl" value="${c.id}" ${i === 0 ? 'checked' : ''}>
        <span class="os-ic">${I.computerIcon(osOf(c))}</span><span class="os-tx"><b>${esc(c.name)}</b><span class="hint">${esc(c.desc)}</span></span><span class="hint">${c.sizeGB >= 1 ? c.sizeGB.toFixed(1) + ' GB' : Math.round(c.sizeGB * 1024) + ' MB'}</span></label>`).join('')}</div>
      <div class="dl-progress" style="display:none"><div class="hint dl-label">Hazırlanıyor…</div><div class="progress"><i></i></div><div class="hint dl-num"></div></div>
      <div class="buttons"><button class="btn" data-v="cancel">Vazgeç</button><button class="btn default" data-v="go">İndir</button></div></div></div></div>`);
    document.body.appendChild(back); RVSound.play('open');
    return new Promise((resolve) => {
      let current = null; let off = null;
      const close = (v) => { if (off) off(); back.remove(); resolve(v); };
      $('[data-v=cancel]', back).addEventListener('click', () => { if (current) api.cancelDownload(current); close(null); });
      $('[data-v=go]', back).addEventListener('click', async (e) => {
        const id = $('input[name=osdl]:checked', back).value; const c = cat.find((x) => x.id === id);
        current = id; e.target.disabled = true; $('.os-list', back).style.opacity = 0.5; $('.dl-progress', back).style.display = 'block';
        $('.dl-label', back).textContent = `${c.name} indiriliyor…`;
        off = api.onDownload((p) => {
          if (p.id !== id) return;
          const pct = Math.min(100, Math.floor((p.got / p.total) * 100));
          $('.progress i', back).style.width = pct + '%';
          $('.dl-num', back).textContent = `%${pct} · ${(p.got / 1048576).toFixed(0)} / ${(p.total / 1048576).toFixed(0)} MB`;
        });
        try {
          const r = await api.downloadOS(id);
          RVSound.play('snapshot');
          close({ file: r.file, profile: c.profile, name: c.name });
        } catch (err) {
          if (off) off(); back.remove();
          if (!/abort/i.test(err.message)) dialog({ icon: 'stop', title: 'İndirme başarısız', text: err.message });
          resolve(null);
        }
      });
    });
  }

  // ================= Ayarlar (sekmeli) =================
  async function openSettings(vmIn, tabIndex = 0) {
    const vm = JSON.parse(JSON.stringify(await api.getVM(vmIn.id) || vmIn));
    vm.display ||= { vga: 'std', scale: 'fit' }; vm.net ||= { mode: 'nat', model: 'e1000', forwards: [] }; vm.net.forwards ||= [];
    vm.sharing ||= { folders: [], clipboard: true, dragDrop: true }; vm.usb ||= { devices: [] };
    vm.schedule ||= { autostart: false, rules: [] }; vm.schedule.rules ||= [];
    const running = vm.state === 'running' || vm.state === 'paused';
    const sel = (id, opts, val) => `<select class="field" data-k="${id}" style="width:240px">${opts.map(([v, n]) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    const chk = (id, val, label) => `<label style="width:auto"><input type="checkbox" data-k="${id}" ${val ? 'checked' : ''}> ${esc(label)}</label>`;
    const inp = (id, val, w = 240, type = 'text') => `<input class="field" type="${type}" data-k="${id}" value="${esc(val ?? '')}" style="width:${w}px">`;
    const fileRow = (id, val, kind, label) => `<div class="row"><label>${esc(label)}</label>${inp(id, val, 220)}<button class="btn" data-pick="${id}" data-kind="${kind}">Seç…</button></div>`;
    const get = (path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), vm);
    const set = (path, v) => { const ks = path.split('.'); const last = ks.pop(); ks.reduce((o, k) => (o[k] ||= {}), vm)[last] = v; };

    const defs = [
      { label: 'Genel', render: () => `<div class="row"><label>Ad:</label>${inp('name', vm.name)}</div>
          <div class="row"><label>Sistem:</label><span>${esc(vm.version || '')} · ${esc(vm.arch)}</span></div>
          <div class="row"><label>Etiket:</label>${sel('label', Object.keys(I.LABEL_NAMES).map((k) => [k, I.LABEL_NAMES[k]]), vm.label || 'yok')}</div>
          <div class="row"><label>Klasör:</label>${sel('group', [['', '— Yok —'], ...(settings.groups || []).map((g) => [g, g])], vm.group || '')}</div>
          <div class="row" style="align-items:flex-start"><label>Notlar:</label><textarea class="field" data-k="notes" rows="5" style="width:300px">${esc(vm.notes || '')}</textarea></div>` },
      { label: 'Sistem', render: () => `<div class="group"><span class="legend">Anakart</span>
          <div class="row"><label>Bellek (MB):</label>${inp('ram', vm.ram, 90, 'number')}</div>
          <div class="row"><label>İşlemci sayısı:</label>${inp('cpus', vm.cpus, 60, 'number')}</div>
          <div class="row"><label>Saat:</label>${sel('clock', [['auto', 'Otomatik (Windows/DOS yerel, diğerleri UTC)'], ['local', 'Yerel saat'], ['utc', 'UTC']], vm.clock || 'auto')}</div>
          <div class="row"><label>Başlangıç tarihi:</label><input class="field" type="date" data-k="clockDate" value="${esc(vm.clockDate || '')}" min="1980-01-01" max="2099-12-31" style="width:150px"> <input class="field" type="time" data-k="clockTime" value="${esc(vm.clockTime || '09:00')}" style="width:90px"> <a href="#" data-act="clearclock">${esc(t('bugün'))}</a></div>
          <div class="hint" style="margin:-2px 0 6px 0">Boş bırakılırsa gerçek tarih kullanılır. Eski yazılımlar için ör. 1999 seçebilirsiniz; tarih her açılışta yeniden bu güne döner.</div>
          <div class="row"><label>Öncelik:</label>${sel('priority', [['dusuk', 'Düşük (arka planda)'], ['normal', 'Normal'], ['yuksek', 'Yüksek (daha akıcı)']], vm.priority || 'normal')}</div>
          <div class="row"><label>İşlemci modeli:</label>${sel('cpuModel', [['', 'Otomatik'], ['max', 'En yeni (max)'], ['qemu64', 'Genel 64-bit'], ['pentium', 'Pentium'], ['486', '486'], ['Penryn', 'Intel Penryn (macOS)'], ['cortex-a72', 'ARM Cortex-A72']], vm.cpuModel || '')}</div>
          <div class="row"><label>Yonga seti:</label>${sel('machine', [['q35', 'Q35 (modern)'], ['pc', 'i440FX (klasik)'], ['isapc', 'ISA PC (çok eski)'], ['virt', 'virt (ARM/RISC-V)'], ['mac99,via=pmu', 'Mac99 (PowerPC)'], ['q800', 'Quadra 800 (68k)']], vm.machine)}</div>
          <div class="row"><label>Ürün yazılımı:</label>${sel('firmware', [['bios', 'BIOS'], ['uefi', 'UEFI'], ['openbios', 'OpenBIOS (PowerPC)'], ['rom', 'Macintosh ROM']], vm.firmware)}</div>
          <div class="row"><label></label>${chk('secureBoot', vm.secureBoot, 'Secure Boot')} ${chk('tpm', vm.tpm, 'TPM 2.0')}</div></div>
          ${vm.os === 'macos' ? `<div class="group"><span class="legend">macOS</span>${fileRow('macos.opencore', vm.macos && vm.macos.opencore, 'disk', 'OpenCore imajı:')}
            <div class="row"><label>SMC anahtarı (OSK):</label>${inp('macos.osk', vm.macos && vm.macos.osk, 220)}</div><div class="hint">Apple lisansı macOS sanal makinelerine yalnızca Apple donanımında izin verir.</div></div>` : ''}
          ${vm.arch === 'm68k' ? `<div class="group"><span class="legend">Macintosh ROM</span>${fileRow('rom', vm.rom, 'any', 'ROM dosyası:')}</div>` : ''}
          <div class="group"><span class="legend">Kendi OS / Geliştirici</span>${fileRow('kernel', vm.kernel, 'any', 'Çekirdek (-kernel):')}${fileRow('initrd', vm.initrd, 'any', 'initrd:')}
            <div class="row"><label>Komut satırı:</label>${inp('append', vm.append)}</div>
            <div class="row"><label></label>${chk('serial', vm.serial, 'Seri konsol penceresi')} ${chk('gdb', vm.gdb, 'GDB sunucusu')} ${chk('gdbWait', vm.gdbWait, 'GDB bekle (-S)')}</div></div>` },
      { label: 'Ekran', render: () => `<div class="row"><label>Ekran kartı:</label>${sel('display.vga', [['std', 'Standart VGA'], ['virtio', 'VirtIO (Linux, otomatik çözünürlük)'], ['qxl', 'QXL'], ['vmware', 'VMware SVGA'], ['cirrus', 'Cirrus Logic (Win95/98)'], ['ramfb', 'ramfb (ARM)']], vm.display.vga)}</div>
          <div class="row"><label>Video belleği (MB):</label>${inp('display.vram', vm.display.vram || 16, 70, 'number')}</div>
          <div class="row"><label>Ölçekleme:</label>${sel('display.scale', [['fit', 'Pencereye sığdır'], ['1', 'Piksel-kusursuz 1x'], ['2', 'Piksel-kusursuz 2x'], ['auto', 'Otomatik çözünürlük (misafir)']], vm.display.scale || 'fit')}</div>
          <div class="row"><label>Ekran filtresi:</label>${sel('display.filter', [['', 'Yok (keskin pikseller)'], ['crt', 'CRT'], ['crt-plus', 'CRT gelişmiş (eğrilik + parlama)'], ['smooth', 'Yumuşatma (bilinear)'], ['lcd', 'LCD ızgara'], ['gameboy', 'Game Boy yeşili']], vm.display.filter ?? (vm.display.crt ? 'crt' : ''))}</div>
          ${(vm.display.filter ?? (vm.display.crt ? 'crt' : '')) === 'crt-plus' ? `<div class="row"><label>Eğrilik:</label><input type="range" min="0" max="10" data-k="display.curve" value="${vm.display.curve ?? 5}" style="width:160px"></div><div class="row"><label>Parlama:</label><input type="range" min="0" max="10" data-k="display.glow" value="${vm.display.glow ?? 5}" style="width:160px"></div>` : ''}
          ${['pc', 'q35'].includes(String(vm.machine).split(',')[0]) && vm.firmware !== 'uefi' ? `<div class="row"><label></label>${chk('display.splash', vm.display.splash !== false, 'Açılışta RetroVM logosu (BIOS yazıları yerine; ESC ile açılış menüsü)')}</div>` : ''}` },
      { label: 'Ses', render: () => `<div class="row"><label>Ses kartı:</label>${sel('audio', [['none', 'Yok'], ['hda', 'Intel HD Audio'], ['ac97', 'AC\'97'], ['sb16', 'Sound Blaster 16 + AdLib']], vm.audio || 'none')}</div>
          <div class="row"><label></label>${chk('mic', vm.mic, 'Mikrofon girişi (yalnızca Intel HD Audio)')}</div>
          <div class="row"><label></label>${chk('bgMute', vm.bgMute, 'Pencere arka plandayken sustur')}</div>
          <div class="row"><label>Ses düzeyi:</label><input type="range" min="0" max="100" step="5" data-k="volume" value="${vm.volume === undefined ? 100 : vm.volume}" style="width:200px"></div>
          <div class="hint">Ses doğrudan bilgisayarınızın hoparlöründen çalar. Mikrofon açıksa misafir sistem mikrofonunuzu duyabilir.</div>` },
      { label: 'Depolama', render: () => `<table class="mini-table"><thead><tr><th>Disk</th><th>Biçim</th><th>Veri yolu</th><th></th></tr></thead><tbody>
          ${(vm.disks || []).map((d, i) => `<tr><td>${esc(d.path)}</td><td>${esc(d.format)}</td><td><select data-k="disks.${i}.bus">${[['ide', 'IDE'], ['sata', 'SATA'], ['virtio', 'VirtIO'], ['nvme', 'NVMe'], ['scsi', 'SCSI']].map(([v, n]) => `<option value="${v}" ${d.bus === v ? 'selected' : ''}>${n}</option>`).join('')}</select></td><td><a href="#" data-act="growdisk" data-i="${i}">Boyutu artır…</a></td></tr>`).join('') || '<tr><td colspan="3" class="hint">Disk yok</td></tr>'}
          </tbody></table><div class="row"><button class="btn" data-act="adddisk">Disk ekle…</button></div>
          ${fileRow('iso', vm.iso, 'iso', 'CD/DVD (ISO):')}${fileRow('floppy', vm.floppy, 'floppy', 'Disket (A:):')}
          <div class="row"><label></label>${chk('bootFloppy', vm.bootFloppy, 'Disketten önyükle')}</div>` },
      { label: 'Ağ', render: () => `<div class="row"><label>Bağlantı:</label>${sel('net.mode', [['nat', 'NAT'], ['internal', 'İç ağ (VM\'ler arası)'], ['bridge', 'Köprü (TAP)'], ['none', 'Bağlı değil']], vm.net.mode)}</div>
          ${vm.net.mode === 'internal' ? `<div class="row"><label>Ağ adı:</label>${inp('net.internal', vm.net.internal || 'retrovm', 160)}</div><div class="hint">Aynı ağ adını seçen sanal makineler birbirini görür (ör. eski LAN oyunları). İnternete çıkış yoktur.</div>` : ''}
          <div class="row"><label>Yavaş ağ:</label>${sel('net.slow', [['', 'Kapalı'], ['isdn', 'ISDN (~40 ms gecikme)'], ['modem', '56k modem (~150 ms gecikme)'], ['uydu', 'Uydu (~600 ms gecikme)']], vm.net.slow || '')}</div>
          <div class="row"><label>Ağ kartı:</label>${sel('net.model', [['e1000', 'Intel PRO/1000 (e1000)'], ['e1000e', 'Intel 82574 (e1000e)'], ['virtio', 'VirtIO'], ['rtl8139', 'Realtek 8139'], ['ne2k_pci', 'NE2000 PCI'], ['pcnet', 'AMD PCnet'], ['vmxnet3', 'VMware vmxnet3']], vm.net.model)}</div>
          <div class="group"><span class="legend">Port yönlendirme (NAT)</span><table class="mini-table"><thead><tr><th>Protokol</th><th>Ana port</th><th>VM portu</th><th></th></tr></thead><tbody>
          ${vm.net.forwards.map((f, i) => `<tr><td><select data-k="net.forwards.${i}.proto"><option ${f.proto === 'tcp' ? 'selected' : ''}>tcp</option><option ${f.proto === 'udp' ? 'selected' : ''}>udp</option></select></td><td><input data-k="net.forwards.${i}.host" value="${esc(f.host)}"></td><td><input data-k="net.forwards.${i}.guest" value="${esc(f.guest)}"></td><td><a href="#" data-act="delfwd" data-i="${i}">sil</a></td></tr>`).join('')}
          </tbody></table><div class="row"><button class="btn" data-act="addfwd">Kural ekle</button><span class="hint">Örn: 2222 → 22 (SSH)</span></div></div>` },
      { label: 'USB', render: () => `<div class="hint">Çalışan VM'in araç çubuğundaki USB menüsünden cihaz takabilirsiniz. Burada her açılışta otomatik takılacak cihazları belirleyin.</div>
          <table class="mini-table" style="margin-top:8px"><thead><tr><th>Ad</th><th>Üretici ID</th><th>Ürün ID</th><th></th></tr></thead><tbody>
          ${vm.usb.devices.map((d, i) => `<tr><td><input data-k="usb.devices.${i}.name" value="${esc(d.name)}"></td><td><input data-k="usb.devices.${i}.vendorId" value="${esc(d.vendorId)}"></td><td><input data-k="usb.devices.${i}.productId" value="${esc(d.productId)}"></td><td><a href="#" data-act="delusb" data-i="${i}">sil</a></td></tr>`).join('')}
          </tbody></table><div class="row"><button class="btn" data-act="addusb">Filtre ekle</button></div>
          <div class="hint">Windows'ta USB aktarımı için cihaza WinUSB sürücüsü gerekebilir.</div>` },
      { label: 'Paylaşım', render: () => `<div class="row"><label></label>${chk('sharing.clipboard', vm.sharing.clipboard !== false, 'Ortak pano (kopyala/yapıştır)')}</div>
          <div class="row"><label></label>${chk('sharing.dragDrop', vm.sharing.dragDrop !== false, 'Sürükle-bırak ile dosya gönder')}</div>
          <div class="group"><span class="legend">Paylaşılan klasörler</span><table class="mini-table"><thead><tr><th>Klasör</th><th>Ad</th><th>Salt okunur</th><th></th></tr></thead><tbody>
          ${vm.sharing.folders.map((f, i) => `<tr><td>${esc(f.path)}</td><td><input data-k="sharing.folders.${i}.tag" value="${esc(f.tag)}"></td><td><input type="checkbox" data-k="sharing.folders.${i}.readonly" ${f.readonly ? 'checked' : ''}></td><td><a href="#" data-act="delfolder" data-i="${i}">sil</a></td></tr>`).join('')}
          </tbody></table><div class="row"><button class="btn" data-act="addfolder">Klasör ekle…</button></div>
          <div class="hint">Misafirde paylaşımlar Windows’ta \\\\10.0.2.100\\DavWWWRoot, Linux’ta dav://10.0.2.100/ adresindedir.</div>
          <div class="hint">En kolayı: VM penceresinde CD/ISO → Misafir Eklentilerini Tak. Kurulum Z: sürücüsünü otomatik bağlar ve panoyu açar.</div>
          <div class="hint">Sürükle-bırak ile gönderilen dosyalar “Gelen Dosyalar” paylaşımına düşer.</div></div>` },
      { label: 'Zamanlama', render: () => {
        const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
        const ACT = [['start', 'Başlat'], ['acpi', 'Kapat (sinyal)'], ['save', 'Durumu kaydet'], ['off', 'Fişi çek'], ['snapshot', 'Anlık görüntü al']];
        return `<div class="row"><label></label>${chk('schedule.autostart', vm.schedule.autostart, 'RetroVM açılınca bu makineyi otomatik başlat')}</div>
          <div class="group"><span class="legend">Zamanlanmış işlemler</span><table class="mini-table"><thead><tr><th>Saat</th><th>Günler</th><th>İşlem</th><th></th></tr></thead><tbody>
          ${vm.schedule.rules.map((r, i) => `<tr><td><input type="time" class="field" data-k="schedule.rules.${i}.time" value="${esc(r.time)}" style="width:100px"></td>
            <td style="white-space:nowrap"><div class="daypresets"><a href="#" data-preset="${i},1-5">Hafta içi</a> · <a href="#" data-preset="${i},6-7">Hafta sonu</a> · <a href="#" data-preset="${i},1-7">Her gün</a></div>${DAYS.map((d, j) => `<label class="daychip"><input type="checkbox" data-day="${i},${j + 1}" ${(r.days || []).includes(j + 1) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</td>
            <td><select class="field" style="width:140px" data-k="schedule.rules.${i}.action">${ACT.map(([v, n]) => `<option value="${v}" ${r.action === v ? 'selected' : ''}>${n}</option>`).join('')}</select>${r.action === 'start' ? `<div class="hint" style="white-space:nowrap">${sel(`schedule.rules.${i}.then`, [['', 'Açık kalsın'], ['acpi', 'Sonra kapat'], ['save', 'Sonra kaydet']], r.then || '').replace('width:240px', 'width:100px')} <input type="number" class="field" min="1" max="1440" data-k="schedule.rules.${i}.after" value="${r.after || 60}" style="width:52px" ${r.then ? '' : 'disabled'}> <span>dk sonra</span></div>` : ''}${r.action === 'snapshot' ? `<div class="hint" style="white-space:nowrap"><span>Tutulacak sayı:</span> <input type="number" class="field" min="1" max="50" data-k="schedule.rules.${i}.keep" value="${r.keep || 5}" style="width:46px"></div>` : ''}</td>
            <td><a href="#" data-act="delrule" data-i="${i}">sil</a></td></tr>`).join('') || '<tr><td colspan="4" class="hint">Henüz kural yok.</td></tr>'}
          </tbody></table><div class="row"><button class="btn" data-act="addrule">Kural ekle</button><span class="hint">Örn: hafta içi 09:00 başlat, 18:00 kapat</span></div></div>
          <div class="hint">Zamanlama RetroVM açıkken çalışır. Tercihler'den “Oturum açılınca RetroVM'i başlat”ı açabilirsiniz.</div>${vm.encrypted ? '<div class="hint">Şifreli makineler parola gerektirdiği için zamanlanmış olarak başlatılamaz.</div>' : ''}`;
      } },
      { label: 'Gelişmiş', render: () => `<div class="row" style="align-items:flex-start"><label>Ek QEMU argümanları:</label><textarea class="field" data-k="extraArgs" rows="3" style="width:330px;font-family:Consolas,monospace">${esc(vm.extraArgs || '')}</textarea></div>
          <div class="hint" style="margin:6px 0">Oluşturulan QEMU komutu (salt okunur):</div><div class="cmd-box" id="cmdBox">yükleniyor…</div>`,
        wire: async (p) => { try { $('#cmdBox', p).textContent = await api.qemuCommand(vm.id); } catch (e) { $('#cmdBox', p).textContent = e.message; } } },
    ];
    const body = h(`<div style="display:flex;flex-direction:column"><div class="content gray" style="box-shadow:none" id="setBody"></div>
      <div class="footer" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 14px;border-top:1px solid #888">
        <span style="display:flex;gap:8px;align-items:center"><button class="btn" data-hist-open>Geçmiş…</button><span class="hint">${running ? '● ' + esc(t('Hemen uygulanır: CD/ISO, öncelik, ses düzeyi, ad, notlar, etiket. Diğerleri yeniden başlatınca.')) : ''}</span></span>
        <span><button class="btn" data-s="cancel">Vazgeç</button> <button class="btn default" data-s="ok">Tamam</button></span></div></div>`);
    const win = makeWindow({ id: 'set-' + vm.id, title: `${vm.name} — Ayarlar`, x: 110, y: 40, w: 640, body });
    const original = JSON.stringify((({ state, thumb, diskBytes, ...p }) => p)(vm));
    const tabsCtl = tabs($('#setBody', win), defs, tabIndex);
    let current = tabIndex;
    $$('.tab', win).forEach((tb, i) => tb.addEventListener('click', () => (current = i)));
    const rerender = () => tabsCtl.show(current);
    win.addEventListener('input', (e) => {
      if (e.target.dataset.day) { // zamanlama gün seçimi
        const [ri, d] = e.target.dataset.day.split(',').map(Number); const days = new Set(vm.schedule.rules[ri].days || []);
        e.target.checked ? days.add(d) : days.delete(d); vm.schedule.rules[ri].days = [...days].sort(); return;
      }
      const k = e.target.dataset.k; if (!k) return;
      let v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (['ram', 'cpus', 'display.vram', 'volume', 'display.curve', 'display.glow'].includes(k) || /\.(keep|after)$/.test(k)) v = Number(v);
      if (k === 'cpuModel' && !v) v = null;
      set(k, v);
    });
    win.addEventListener('change', async (e) => {
      if (e.target.dataset.k === 'mic' && e.target.checked) {
        const r = await dialog({ icon: 'warn', title: 'Mikrofon izni', text: 'Bu sanal makinedeki sistem bilgisayarınızın mikrofonunu duyabilecek. İzin verilsin mi?', buttons: [{ label: 'İzin verme', value: 'no', cancel: true }, { label: 'İzin ver', value: 'yes', default: true }] });
        if (r.button !== 'yes') { e.target.checked = false; vm.mic = false; return; }
      }
    });
    win.addEventListener('change', (e) => { if (e.target.dataset.k) { e.target.dispatchEvent(new Event('input', { bubbles: true })); if (/schedule\.rules\.\d+\.(action|then)$|^net\.mode$|^display\.filter$/.test(e.target.dataset.k)) rerender(); } });
    win.addEventListener('click', (e) => { const p = e.target.closest('[data-preset]'); if (!p) return; e.preventDefault(); const [ri, rng] = p.dataset.preset.split(','); const [a, b] = rng.split('-').map(Number); vm.schedule.rules[+ri].days = Array.from({ length: b - a + 1 }, (_, k) => a + k); rerender(); });
    win.addEventListener('click', async (e) => {
      const pick = e.target.dataset.pick;
      if (pick) { const f = await api.pickFile(e.target.dataset.kind); if (f) { set(pick, f); rerender(); } return; }
      const act = e.target.dataset.act;
      if (act) {
        e.preventDefault(); const i = +e.target.dataset.i;
        if (act === 'addfwd') vm.net.forwards.push({ proto: 'tcp', host: '2222', guest: '22' });
        if (act === 'delfwd') vm.net.forwards.splice(i, 1);
        if (act === 'addusb') vm.usb.devices.push({ name: 'USB bellek', vendorId: '0781', productId: '5567' });
        if (act === 'delusb') vm.usb.devices.splice(i, 1);
        if (act === 'addfolder') { const f = await api.pickFile('folder'); if (f) vm.sharing.folders.push({ path: f, tag: f.split(/[\\/]/).pop() || 'paylasim', readonly: false }); }
        if (act === 'delfolder') vm.sharing.folders.splice(i, 1);
        if (act === 'clearclock') { vm.clockDate = ''; }
        if (act === 'addrule') vm.schedule.rules.push({ time: '09:00', days: [1, 2, 3, 4, 5], action: 'start' });
        if (act === 'delrule') vm.schedule.rules.splice(i, 1);
        if (act === 'growdisk') { await growDiskDialog(vm, i); return; }
        if (act === 'adddisk') { const f = await api.pickFile('disk'); if (f) vm.disks.push({ path: f, format: f.split('.').pop().toLowerCase().replace('img', 'raw'), bus: (vm.disks[0] || {}).bus || 'sata' }); }
        rerender(); return;
      }
      if (e.target.closest('[data-hist-open]')) return openHistory(vm, win);
      const s = e.target.dataset.s; if (!s) return;
      const { state, thumb, diskBytes, ...patch } = vm;
      if (s === 'cancel') {
        if (JSON.stringify(patch) !== original) {
          const r = await dialog({ icon: 'warn', title: 'Değişiklikler kaydedilmedi', text: 'Yaptığınız değişiklikler kaybolacak. Kaydetmeden kapatılsın mı?', buttons: [{ label: 'Geri dön', value: 'no', cancel: true }, { label: 'Kaydetmeden kapat', value: 'yes', default: true }] });
          if (r.button !== 'yes') return;
        }
        return win.close();
      }
      try {
        const before = JSON.parse(original);
        await api.updateVM(vm.id, patch, { history: true }); win.close(); await refresh();
        if (running) { // Q191: canlı uygulananlar hemen; diğerleri için bilgi
          const LIVE = new Set(['iso', 'priority', 'volume', 'muted', 'bgMute', 'name', 'notes', 'notesHtml', 'label', 'group', 'schedule', 'gamepad', 'tipsDone', 'isoAskFor']);
          const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify(before[k]));
          if (changed.includes('iso')) { try { await api.changeIso(vm.id, patch.iso || ''); } catch { /* yoksay */ } }
          if (changed.includes('volume') || changed.includes('muted')) api.setVolume(vm.id, patch.volume ?? 100, !!patch.muted).catch(() => {});
          const NAMES = { ram: 'Bellek', cpus: 'İşlemci sayısı', cpuModel: 'İşlemci modeli', machine: 'Yonga seti', firmware: 'Ürün yazılımı', display: 'Ekran', audio: 'Ses kartı', mic: 'Mikrofon', disks: 'Depolama', net: 'Ağ', usb: 'USB', sharing: 'Paylaşım', extraArgs: 'Ek QEMU argümanları', tpm: 'TPM 2.0', secureBoot: 'Secure Boot', clock: 'Saat', clockDate: 'Başlangıç tarihi', clockTime: 'Başlangıç tarihi', floppy: 'Disket', bootFloppy: 'Disketten önyükle', kernel: 'Çekirdek', initrd: 'initrd', append: 'Komut satırı' };
          const later = [...new Set(changed.filter((k) => !LIVE.has(k)).map((k) => t(NAMES[k] || k)))];
          if (later.length) dialog({ icon: 'vm', title: t('“{a}” yeniden başlatınca', { a: vm.name }), text: t('Şu değişiklikler makine bir sonraki açılışında geçerli olur: {a}. Diğerleri hemen uygulandı.', { a: later.join(', ') }) });
        }
      } catch (err) { dialog({ icon: 'stop', title: 'Kaydedilemedi', text: err.message }); }
    });
    return win;
  }
  /** Q166: ayar geçmişi — son 10 değişiklik, tek tıkla eski hâline dön */
  async function openHistory(vm, settingsWin) {
    const NAMES = { ram: 'Bellek (MB)', cpus: 'İşlemci sayısı', name: 'Ad', machine: 'Yonga seti', firmware: 'Ürün yazılımı', audio: 'Ses kartı', iso: 'CD/DVD (ISO)', priority: 'Öncelik', cpuModel: 'İşlemci modeli', display: 'Ekran', net: 'Ağ', disks: 'Depolama', usb: 'USB', sharing: 'Paylaşım', schedule: 'Zamanlama', tpm: 'TPM 2.0', secureBoot: 'Secure Boot', group: 'Klasör', label: 'Etiket', extraArgs: 'Ek QEMU argümanları', floppy: 'Disket (A:)', bootFloppy: 'Disketten önyükle' };
    const short = (v) => { if (v === null || v === undefined || v === '') return '—'; if (typeof v === 'object') return '…'; const s = String(v); return s.length > 24 ? '…' + s.slice(-22) : s; };
    const list = await api.vmHistory(vm.id);
    const html = list.length ? `<div class="hist-list">${list.map((x, i) => `<div class="hist-row"><div class="hist-head"><b>${esc(new Date(x.at).toLocaleString())}</b><button class="btn" data-hist="${i}">Bu değişiklikten önceki hâline dön</button></div>${Object.keys(x.new).map((k) => `<div class="hist-ch"><span>${esc(t(NAMES[k] || k))}:</span> <span data-notr>${esc(short(x.old[k]))} → ${esc(short(x.new[k]))}</span></div>`).join('')}</div>`).join('')}</div>` : `<div class="hint" style="padding:20px">${esc(t('Henüz kaydedilmiş bir değişiklik yok.'))}</div>`;
    const dlg = dialog({ icon: 'none', title: t('“{a}” ayar geçmişi', { a: vm.name }), html, buttons: [{ label: 'Kapat', value: 'no', cancel: true }] });
    setTimeout(() => $$('.modal-backdrop [data-hist]').forEach((b) => b.addEventListener('click', async () => {
      try { await api.vmHistoryRestore(vm.id, +b.dataset.hist); $$('.modal-backdrop').forEach((m) => m.remove()); if (settingsWin) settingsWin.close(); await refresh(); RVSound.play('click'); const v = vms.find((y) => y.id === vm.id); if (v) openSettings(v); } catch (err) { dialog({ icon: 'stop', title: 'Geri alınamadı', text: err.message }); }
    })), 50);
    return dlg;
  }

  /** Günün ipucu (Q111): Tercihler'den açılır; her açılışta sıradaki ipucu */
  const TIPS = [
    'Bir VM simgesine sağ tıklayıp “Masaüstüne Kısayol Oluştur” ile makineyi tek tıkla açabilirsiniz.',
    'Ctrl veya Shift ile birden fazla VM seçip hepsini birlikte başlatabilir, etiketleyebilir ya da klasöre taşıyabilirsiniz.',
    'Ctrl+F ile sanal makineleriniz arasında ad, sistem, etiket ve notlara göre arama yapabilirsiniz.',
    'Bir şeyi denemeden önce anlık görüntü alın; sorun çıkarsa Anlık Görüntüler penceresinden geri dönebilirsiniz.',
    'VM penceresindeki “Küçük pencere” düğmesi makineyi her zaman üstte duran küçük bir pencereye çevirir.',
    'Ayarlar → Zamanlama’da makineleri belirli saatlerde başlatıp kapatabilir, otomatik anlık görüntü alabilirsiniz.',
    'Durum çubuğundaki CD veya USB ışığına tıklayarak ilgili menüyü hızlıca açabilirsiniz.',
    'Sağ Ctrl tuşu, VM’e yakalanan klavye ve fareyi bırakır.',
    'Sanal makineler çalışırken pencereyi kapatırsanız RetroVM saatin yanındaki simgede çalışmaya devam eder.',
    'Eklenti Mağazası’ndan yeni temalar, işletim sistemi profilleri ve dil paketleri ekleyebilirsiniz.',
  ];
  async function showTip(force) {
    if (!force && !settings.tips) return;
    const i = (settings.tipIndex || 0) % TIPS.length;
    const r = await dialog({ icon: 'vm', title: 'Günün ipucu', text: TIPS[i], html: `<label style="display:block;margin-top:10px"><input type="checkbox" data-in="off"> Bir daha gösterme</label>`,
      buttons: [{ label: 'Sonraki ipucu', value: 'next' }, { label: 'Kapat', value: 'ok', default: true, cancel: true }] });
    settings = await api.setSettings({ tipIndex: i + 1, ...(r.inputs.off ? { tips: false } : {}) });
    if (r.button === 'next') return showTip(true);
  }
  /** Kilit ekranı (Q107): parola doğrulanana kadar masaüstünü örter */
  function lockScreen() {
    return new Promise((resolve) => {
      const el = h(`<div id="lockscreen" role="dialog" aria-modal="true" aria-labelledby="lockTitle"><div class="dialog"><div class="inner" style="text-align:center;min-width:300px">
        ${I.brandBlock(64)}<h3 id="lockTitle" style="margin:10px 0 4px">RetroVM kilitli</h3><div class="hint">Devam etmek için parolayı girin.</div>
        <div class="row" style="justify-content:center;margin-top:10px"><input class="field" type="password" id="lockPw" style="width:200px" aria-label="Parola:" autocomplete="current-password"></div>
        <div class="hint" id="lockErr" style="color:#b00;min-height:14px"></div>
        <div class="buttons" style="justify-content:center"><button class="btn default" id="lockGo">Kilidi aç</button></div></div></div></div>`);
      document.body.appendChild(el);
      const pw = $('#lockPw', el); setTimeout(() => pw.focus(), 50);
      const go = async () => {
        $('#lockGo', el).disabled = true;
        const ok = await api.unlock(pw.value);
        $('#lockGo', el).disabled = false;
        if (ok) { el.remove(); resolve(); return; }
        RVSound.play('error'); $('#lockErr', el).textContent = t('Parola yanlış.'); pw.select();
        el.querySelector('.dialog').classList.remove('shake'); void el.offsetWidth; el.querySelector('.dialog').classList.add('shake');
      };
      $('#lockGo', el).addEventListener('click', go);
      pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    });
  }
  /** Tercihler: uygulama kilidini aç/kapat */
  async function toggleAppLock(enable) {
    const field = (k, label) => `<div class="row"><label style="width:120px">${label}</label><input class="field" type="password" data-in="${k}" style="width:180px"></div>`;
    if (enable) {
      const r = await dialog({ icon: 'none', title: 'Uygulama parolası belirle', text: 'RetroVM her açılışta bu parolayı sorar. Bu kilit RetroVM’in açılmasını engeller; disklerdeki verileri korumak için disk şifrelemesini kullanın.',
        html: field('a', t('Parola:')) + field('b', t('Parola (tekrar):')), buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Tamam', value: 'ok', default: true }] });
      if (r.button !== 'ok') return false;
      if ((r.inputs.a || '').length < 4) { await dialog({ icon: 'stop', title: 'Parola çok kısa', text: 'Parola en az 4 karakter olmalı.' }); return false; }
      if (r.inputs.a !== r.inputs.b) { await dialog({ icon: 'stop', title: 'Parolalar eşleşmiyor', text: 'İki parola alanı aynı olmalı.' }); return false; }
      await api.setLock(r.inputs.a); return true;
    }
    const r = await dialog({ icon: 'none', title: 'Uygulama kilidini kaldır', html: field('old', t('Parola:')), buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Kaldır', value: 'ok', default: true }] });
    if (r.button !== 'ok') return true;
    try { await api.setLock(null, r.inputs.old); return false; } catch (e) { await dialog({ icon: 'stop', title: 'Kilit kaldırılamadı', text: e.message }); return true; }
  }

  /** Q131: tek tıkla örnek makine — KolibriOS'u OStore'dan indirir, VM kurar ve başlatır */
  async function installSample() {
    const back = h(`<div class="modal-backdrop"><div class="dialog" style="width:420px"><div class="inner">
      <h3>Örnek makine hazırlanıyor</h3><div class="hint">KolibriOS indiriliyor; minik bir sistem, saniyeler içinde açılır.</div>
      <div class="progress" style="margin-top:10px"><i></i></div><div class="hint dl-num"></div>
      <div class="buttons"><button class="btn" data-v="cancel">Vazgeç</button></div></div></div></div>`);
    document.body.appendChild(back);
    const off = api.onDownload((p) => { if (p.id !== 'kolibrios') return; const pct = Math.min(100, Math.floor((p.got / Math.max(1, p.total)) * 100)); $('.progress i', back).style.width = pct + '%'; $('.dl-num', back).textContent = `%${pct} · ${(p.got / 1048576).toFixed(0)} / ${(p.total / 1048576).toFixed(0)} MB`; });
    $('[data-v=cancel]', back).addEventListener('click', () => api.cancelDownload('kolibrios'));
    try {
      const r = await api.downloadOS('kolibrios');
      const p = prof.profiles.KolibriOS || {};
      const vm = await api.createVM({ name: t('Örnek: KolibriOS'), version: 'KolibriOS', os: p.os, arch: p.arch, ram: p.ram, cpus: p.cpus, firmware: p.firmware, iso: r.file, disk: { mode: 'new', size: p.disk || 1, format: 'qcow2' } });
      off(); back.remove(); selectedId = vm.id; await refresh(); RVSound.play('snapshot');
      await api.openVM(vm.id);
    } catch (e) {
      off(); back.remove();
      if (!/abort/i.test(e.message)) dialog({ icon: 'stop', title: 'Örnek makine kurulamadı', text: e.message });
    }
  }

  /** Disk büyütme (Q104) */
  async function growDiskDialog(vm, i) {
    if (vm.state === 'running' || vm.state === 'paused') return dialog({ icon: 'stop', title: 'Önce sanal makineyi kapatın', text: 'Disk yalnızca sanal makine kapalıyken büyütülebilir.' });
    let info; try { info = await api.diskInfo(vm.id, i); } catch (e) { return dialog({ icon: 'stop', title: 'Disk okunamadı', text: e.message }); }
    const curGB = Math.ceil(info.virtual / 1024 ** 3);
    const r = await dialog({ icon: 'none', title: 'Diski büyüt', text: `Şu anki boyut: ${curGB} GB. Yalnızca büyütme yapılabilir.`,
      html: `<div class="row" style="margin-top:8px"><label style="width:90px">Yeni boyut:</label><input class="field" type="number" data-in="gb" min="${curGB + 1}" value="${curGB * 2}" style="width:80px"> GB</div>`,
      buttons: [{ label: 'Vazgeç', value: 'no', cancel: true }, { label: 'Boyutu artır', value: 'ok', default: true }] });
    if (r.button !== 'ok') return;
    try {
      const out = await api.growDisk(vm.id, i, +r.inputs.gb);
      dialog({ icon: 'vm', title: 'Disk büyütüldü', text: `Yeni boyut: ${Math.round(out.virtual / 1024 ** 3)} GB. Misafir işletim sisteminde bölümü de genişletin (Windows: Disk Yönetimi → Birimi Genişlet).` });
    } catch (e) { dialog({ icon: 'stop', title: 'Disk büyütülemedi', text: e.message }); }
  }

  /** İlk açılış: tema seçimi (Q91). Seçenekler arasında gezinirken tema canlı uygulanır. */
  // ================= Tanıtım turu (Q184) =================
  function startTour() {
    const deskBy = (label) => $$('#deskIcons .desk-icon').find((d) => ($('.label', d) || {}).textContent === t(label) || ($('.label', d) || {}).textContent === label);
    const STEPS_T = [
      { el: () => deskBy('Sanal Makineler'), title: 'Sanal makineleriniz', text: 'Tüm makineleriniz burada. Simgeye çift tıklayınca başlar; sağ tıkla ayarlar, anlık görüntü ve daha fazlası.' },
      { el: () => deskBy('OStore'), title: 'OStore', text: 'Linux, BSD ve alternatif sistemleri tek tıkla indirin. RetroVM sanal makineyi sizin için hazırlar.' },
      { el: () => deskBy('Yeni VM'), title: 'Yeni sanal makine', text: 'Kendi ISO dosyanızla yeni bir makine oluşturun. ISO seçince sistem çoğu zaman kendiliğinden tanınır.' },
      { el: () => $('#menubar .menu[data-menu=makine]'), title: 'Sanal makine penceresi', text: 'Makine kendi penceresinde açılır. Fareyi bırakmak için Sağ Ctrl; araç çubuğuna sağ tıklayınca hızlı menü açılır.' },
      { el: () => $('#menubar .menu[data-menu=eklentiler]'), title: 'Eklentiler', text: 'Temalar, araçlar ve sistem profilleriyle RetroVM’i genişletin. Bu turu Yardım menüsünden yeniden açabilirsiniz.' },
    ];
    let i = 0;
    const ov = h('<div class="tour" role="dialog" aria-modal="true"><div class="tour-hole"></div><div class="tour-card"><div class="tour-step"></div><h3></h3><p></p><div class="tour-btns"><button class="btn" data-t="skip">Turu atla</button><span><button class="btn" data-t="back">◀ Geri</button> <button class="btn default" data-t="next">İleri ▶</button></span></div></div></div>');
    document.body.appendChild(ov);
    const end = async () => { ov.remove(); removeEventListener('keydown', onKey, true); if (!settings.tourDone) settings = await api.setSettings({ tourDone: true }); };
    const show = () => {
      const st = STEPS_T[i]; const el = st.el(); const hole = $('.tour-hole', ov); const card = $('.tour-card', ov);
      $('.tour-step', ov).textContent = t('{a} / {b}', { a: i + 1, b: STEPS_T.length });
      $('h3', ov).textContent = t(st.title); $('p', ov).textContent = t(st.text);
      $('[data-t=back]', ov).disabled = i === 0; $('[data-t=next]', ov).textContent = i === STEPS_T.length - 1 ? t('Bitir') : t('İleri ▶');
      if (el) {
        const r = el.getBoundingClientRect(); const pad = 6;
        Object.assign(hole.style, { display: 'block', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
        const cw = 300; let x = r.left - cw - 18; if (x < 8) x = r.right + 18; if (x + cw > innerWidth - 8) x = Math.max(8, innerWidth - cw - 8);
        let y = Math.max(30, Math.min(r.top, innerHeight - 190)); if (r.bottom < 60) y = r.bottom + 14;
        Object.assign(card.style, { left: x + 'px', top: y + 'px' });
      } else { hole.style.display = 'none'; Object.assign(card.style, { left: (innerWidth - 300) / 2 + 'px', top: innerHeight / 3 + 'px' }); }
      RVSound.play('click');
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); end(); } if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); $('[data-t=next]', ov).click(); } if (e.key === 'ArrowLeft') { e.preventDefault(); $('[data-t=back]', ov).click(); } };
    addEventListener('keydown', onKey, true);
    ov.addEventListener('click', (e) => {
      const a = e.target.dataset && e.target.dataset.t; if (!a) return;
      if (a === 'skip') return end();
      if (a === 'back' && i > 0) { i--; show(); }
      if (a === 'next') { if (i === STEPS_T.length - 1) return end(); i++; show(); }
    });
    show(); $('[data-t=next]', ov).focus();
  }
  async function chooseFirstTheme() {
    const opts = [['platinum', 'Platinum', 'Klasik açık gri görünüm'], ['dark', 'Karanlık Platinum', 'Göz yormayan koyu görünüm'], ['phosphor', 'Yeşil fosfor', 'Eski monitörler gibi yeşil'], ['contrast', 'Yüksek kontrast', 'Okunması en kolay görünüm']];
    const p = dialog({ icon: 'vm', title: 'RetroVM\'e hoş geldiniz', text: 'Bir tema seçin. Daha sonra Tercihler\'den değiştirebilirsiniz.',
      choices: opts.map(([value, label, desc]) => ({ value, label, desc })), buttons: [{ label: 'Devam', value: 'ok', default: true }] });
    document.querySelectorAll('input[name=dlgc]').forEach((r) => r.addEventListener('change', () => window.RVUI.applyTheme({ ...settings, theme: r.value })));
    const r = await p;
    settings = await api.setSettings({ theme: r.choice || 'platinum', temaSecildi: true });
    applySettings();
  }

  // ================= Başlangıç =================
  async function init() {
    buildAppTitle(); buildMenus(); tickClock(); setInterval(tickClock, 15000);
    document.addEventListener('rv-plugins-applied', async () => { if (settings) applySettings(); try { prof = await api.profiles(); } catch { /* yoksay */ } }); // eklenti profilleri yeniden başlatmadan gelir
    [host, prof, settings] = await Promise.all([api.hostInfo(), api.profiles(), api.getSettings()]);
    window.RVUI.applyTheme.locale = host.locale;
    applySettings();
    if (api.lockStatus && (await api.lockStatus()).locked) await lockScreen(); // Q107
    buildDesk();
    // Sistem dili İbranice ise (dil: otomatik) ilk açılışta bir kez kapatılabilir "Free Palestine" mesajı; arayüz İngilizce açılır
    if ((settings.lang || 'auto') === 'auto' && window.RVI18N.isHebrew(host.locale) && !settings.fpGosterildi) {
      await window.RVUI.freePalestine('bir-kez');
      settings = await api.setSettings({ fpGosterildi: true });
    }
    if (!settings.temaSecildi && !new URLSearchParams(location.search).get('demo')) { await chooseFirstTheme(); if (!settings.tourDone) setTimeout(startTour, 600); } // Q91, Q184
    await refresh();
    await openManager();
    const demoMode = !!new URLSearchParams(location.search).get('demo');
    if (!api.mock && !demoMode) {
      // Q141: VirtualBox taraması açılışı bekletmez; masaüstü hemen kullanılabilir
      setTimeout(async () => {
        try { await vboxImport(true); } catch { /* yoksay */ } // bilgisayarda VirtualBox VM'leri varsa bir kez öner
        if (!vms.length) openWizard(); // ilk açılış: doğrudan sihirbaz
        else showTip();
      }, 300);
    }
    if (api.onOpenFile) api.onOpenFile((f) => (/\.rvplugin$/i.test(f) ? window.RVPlugins.installFile(f) : importVMFile(f))); // .retrovm / .ova / .rvplugin çift tıklama
    window.RVPlugins.initMain({ setPluginMenus });
    window.RVPlugins.applyContributions();
    if (api.onStats) api.onStats(recordStats);
    if (api.onOpenSettings) api.onOpenSettings((id) => { const v = vms.find((x) => x.id === id); if (v) openSettings(v); });
    if (api.onHostChanged) api.onHostChanged((x) => { Object.assign(host, x); renderGrids(); }); // hızlandırma denetimi arka planda bitti
    if (api.onNotice) api.onNotice((n) => dialog({ icon: 'vm', title: n.title, text: n.text }));
    window.RVKeys.set(settings.shortcuts); refreshMenuKeys(); setupMenubarIndicators();
    api.onSettings && api.onSettings((x) => { if (!x) return; if (x.shortcuts !== undefined) { window.RVKeys.set(x.shortcuts); refreshMenuKeys(); } if (x.recent) { settings.recent = x.recent; refreshRecent(); } });
    // Q149: güncellemeden sonraki ilk açılışta küçük bildirim (ilk kurulumda gösterilmez)
    if (host.version && settings.lastVersion !== host.version) {
      if (settings.lastVersion) setTimeout(updatedNotice, 1500);
      api.setSettings({ lastVersion: host.version }).then((x) => { settings = x; });
    }
    if (api.onUpdate) api.onUpdate(async (kind, p) => {
      if (kind === 'available') return offerUpdate(p);
      if (kind === 'progress') { if (wantInstall) showMsg(t('Güncelleme indiriliyor… %{a}', { a: p.percent })); return; }
      if (kind === 'ready' && wantInstall) { hideMsg(); return api.installUpdate(); }
      if (kind === 'ready') {
        const r = await dialog({ icon: 'vm', title: `RetroVM ${p.version} hazır`, text: 'Güncelleme indirildi. Şimdi yeniden başlatıp kurulsun mu? (Çalışan VM\'leriniz varsa önce kapatın.)', buttons: [{ label: 'Çıkışta kur', value: 'later', cancel: true }, { label: 'Yeniden başlat', value: 'now', default: true }] });
        if (r.button === 'now') api.installUpdate();
      }
    });
    if (api.onConfirmQuit) api.onConfirmQuit((list) => confirmQuit(list));
    api.onState(async (s) => {
      if (s.error) dialog({ icon: 'stop', title: 'Sanal makine durdu', text: s.error });
      if (s.state === 'off' || s.state === 'saved') delete liveThumbs[s.id];
      await refresh();
    });
    api.onChanged(() => refresh());
    api.onSettings((s) => { settings = s; applySettings(); renderDeskFolders(); });
    api.onThumb(({ id, dataUrl }) => {
      liveThumbs[id] = dataUrl; peekRefresh(id);
      $$('.vm-icon').forEach(() => {}); renderGrids();
    });
    if (!api.mock && settings.sounds !== false && settings.startupSound !== false) RVSound.play('startup'); // Q160
    window.__rv = { startTour, openQuickWizard, saveAsTemplate, openTrash, startVM, installSample, openOStore: (k) => window.RVOStore.open(k), setIconSize, showTip, lockScreen, toggleAppLock, growDiskDialog, chooseFirstTheme, batchMenu, selectedList, get multi() { return multi; }, set multi(v) { multi = v; renderGrids(); }, createShortcut, openStore: () => window.RVPlugins.openStore(), openHelp: (id) => window.RVHelp.open(id), openActivityMonitor, vboxImport, exportVM, importVMFile, openWizard, openSettings, openInfo, openManager, openSnapshots, openDesktopPrefs, showAccelHelp, trashVM, get vms() { return vms; }, select(id) { selectedId = id; renderGrids(); } };
    demo();
  }
  function demo() {
    const q = new URLSearchParams(location.search); const d = q.get('demo'); if (!d) return;
    const pick = (i) => vms[i] || vms[0];
    if (d === 'wizard') openWizard(+(q.get('step') || 0));
    if (d === 'settings' && vms.length) { selectedId = pick(0).id; renderGrids(); openSettings(pick(0), +(q.get('tab') || 0)); }
    if (d === 'info' && vms.length) { selectedId = pick(0).id; renderGrids(); openInfo(pick(0)); }
    if (d === 'groups') { openManager('Oyun'); }
    if (d === 'menu') { $('[data-menu=makine]').dispatchEvent(new MouseEvent('mousedown')); }
  }
  init();
})();
