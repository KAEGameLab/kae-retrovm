// OStore (Q133–Q136): ücretsiz işletim sistemleri için retro yazılım kutusu rafı.
// İndirme bitince sorulur: sanal makine de oluşturulsun mu, yoksa yalnızca ISO mu kalsın?
(() => {
  const api = window.retrovm;
  const ui = () => window.RVUI;
  const KATS = [['', 'Tümü'], ['linux', 'Linux'], ['bsd', 'BSD'], ['alternatif', 'Alternatif sistemler'], ['hafif', 'Hafif / eski bilgisayar']];
  const size = (gb) => (gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.max(1, Math.round(gb * 1024))} MB`);
  const shade = (hex, f) => { const n = parseInt(String(hex).slice(1), 16); const c = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f))); return `rgb(${c(16)},${c(8)},${c(0)})`; };
  const active = new Map(); // id → { got, total } süren indirmeler (pencere kapansa da sürer)

  function boxArt(c) {
    const { esc } = ui();
    return `<div class="os-box" style="--box:${esc(c.renk)};--box-side:${shade(c.renk, 0.62)};--box-top:${shade(c.renk, 1.25)}" aria-hidden="true">
      <div class="os-box-top"></div><div class="os-box-side"></div>
      <div class="os-box-front"><span class="os-box-badge" data-notr>${esc(c.rozet)}</span><span class="os-box-name" data-notr>${esc(c.name)}</span>
        <span class="os-box-strip"><span data-notr>RetroVM</span> · <span>OStore</span></span></div></div>`;
  }

  async function openOStore(onlyCat) {
    const { h, makeWindow, $, $$, esc, dialog } = ui();
    const existing = document.getElementById('ostore'); if (existing) { existing.remove(); }
    const body = h(`<div style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div class="infobar"><input class="field" type="search" id="osq" placeholder="Sistem ara…" style="width:220px" aria-label="Sistem ara"><span class="hint">Resmî sunuculardan en güncel sürüm iner; ücretsiz ve yasal.</span></div>
      <div style="display:flex;flex:1;min-height:0">
        <div class="content os-cats" style="width:180px;flex:none;padding:6px" role="listbox" aria-label="Kategoriler">${KATS.map(([k, n]) => `<div class="help-item" role="option" tabindex="0" data-kat="${k}">${n}</div>`).join('')}</div>
        <div class="content os-shelf" style="flex:1;padding:12px"></div>
      </div></div>`);
    const win = makeWindow({ id: 'ostore', title: 'OStore', x: 90, y: 40, w: 820, hgt: 540, body });
    let kat = onlyCat || ''; let cat = [];
    try { cat = await api.osCatalog(); } catch (e) { $('.os-shelf', win).textContent = e.message; return win; }

    const render = () => {
      $$('.os-cats .help-item', win).forEach((x) => { x.classList.toggle('selected', x.dataset.kat === kat); x.setAttribute('aria-selected', String(x.dataset.kat === kat)); });
      const q = $('#osq', win).value.trim().toLocaleLowerCase();
      const list = cat.filter((c) => (!kat || c.kat === kat) && (!q || `${c.name} ${c.desc}`.toLocaleLowerCase().includes(q)));
      const shelf = $('.os-shelf', win);
      shelf.innerHTML = list.length ? '' : '<div class="hint" style="padding:20px;text-align:center">Aramayla eşleşen sistem yok.</div>';
      const grid = h('<div class="os-grid"></div>'); shelf.appendChild(grid);
      for (const c of list) {
        const a = active.get(c.id);
        const el = h(`<div class="os-item" data-id="${esc(c.id)}">${boxArt(c)}
          <div class="os-item-info"><b data-notr>${esc(c.name)}</b><span class="hint">${esc(c.desc)}</span><span class="hint">${size(c.sizeGB)}</span></div>
          <div class="os-item-act">${a ? `<div class="progress"><i style="width:${a.total ? Math.floor((a.got / a.total) * 100) : 0}%"></i></div><button class="btn" data-a="cancel">Vazgeç</button>` : '<button class="btn default" data-a="get">Kur</button>'}</div></div>`);
        grid.appendChild(el);
      }
    };
    $$('.os-cats .help-item', win).forEach((x) => {
      x.addEventListener('click', () => { kat = x.dataset.kat; render(); });
      x.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kat = x.dataset.kat; render(); } });
    });
    $('#osq', win).addEventListener('input', render);
    win.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-a]'); if (!btn) return;
      const id = btn.closest('.os-item').dataset.id; const c = cat.find((x) => x.id === id);
      if (btn.dataset.a === 'cancel') { api.cancelDownload(id); return; }
      if (active.has(id)) return;
      active.set(id, { got: 0, total: 0 }); render(); window.RVSound && RVSound.play('click');
      const off = api.onDownload((p) => {
        if (p.id !== id) return; active.set(id, { got: p.got, total: p.total });
        const bar = document.querySelector(`#ostore .os-item[data-id="${CSS.escape(id)}"] .progress i`);
        if (bar) bar.style.width = Math.min(100, Math.floor((p.got / Math.max(1, p.total)) * 100)) + '%';
      });
      try {
        const r = await api.downloadOS(id);
        off(); active.delete(id); if (document.getElementById('ostore')) render();
        window.RVSound && RVSound.play('snapshot');
        await afterDownload(c, r.file);
      } catch (err) {
        off(); active.delete(id); if (document.getElementById('ostore')) render();
        if (!/abort/i.test(err.message)) dialog({ icon: 'stop', title: 'İndirme başarısız', text: err.message });
      }
    });
    render();
    return win;
  }

  /** Q136: indirme bitince sor — sanal makine oluştur ya da yalnızca ISO */
  async function afterDownload(c, file) {
    const { dialog } = ui();
    const r = await dialog({ icon: 'vm', title: window.t('{a} indirildi', { a: c.name }), text: 'Ne yapılsın?',
      choices: [{ value: 'vm', label: 'Sanal makine de oluştur', desc: 'Uygun ayarlarla bir sanal makine kurulur ve ISO takılır; açmaya hazır olur.' },
        { value: 'iso', label: 'Yalnızca ISO kalsın', desc: 'ISO Kütüphanesi’nde durur; makineyi sonra siz oluşturursunuz.' }],
      buttons: [{ label: 'Tamam', value: 'ok', default: true }] });
    if (r.choice !== 'vm') return;
    try {
      const profs = await api.profiles(); const p = profs.profiles[c.profile] || {};
      const vm = await api.createVM({ name: c.name, version: c.profile, os: p.os, arch: p.arch, ram: p.ram, cpus: p.cpus, firmware: p.firmware, iso: file, disk: { mode: 'new', size: p.disk || 16, format: 'qcow2' } });
      const s = await dialog({ icon: 'vm', title: window.t('“{a}” hazır', { a: vm.name }), text: 'Sanal makine oluşturuldu ve kurulum ISO’su takıldı.', buttons: [{ label: 'Sonra', value: 'no', cancel: true }, { label: 'Şimdi başlat', value: 'go', default: true }] });
      if (s.button === 'go') api.openVM(vm.id);
    } catch (e) { dialog({ icon: 'stop', title: 'Sanal makine oluşturulamadı', text: e.message }); }
  }

  window.RVOStore = { open: openOStore, boxArt };
})();
