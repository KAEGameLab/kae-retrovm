// OStore (Q133–Q136): ücretsiz işletim sistemleri için retro yazılım kutusu rafı.
// İndirme bitince sorulur: sanal makine de oluşturulsun mu, yoksa yalnızca ISO mu kalsın?
(() => {
  const api = window.retrovm;
  const ui = () => window.RVUI;
  const KATS = [['', 'Tümü'], ['linux', 'Linux'], ['bsd', 'BSD'], ['alternatif', 'Alternatif sistemler'], ['hafif', 'Hafif / eski bilgisayar']];
  const size = (gb) => (gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.max(1, Math.round(gb * 1024))} MB`);
  const shade = (hex, f) => { const n = parseInt(String(hex).slice(1), 16); const c = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f))); return `rgb(${c(16)},${c(8)},${c(0)})`; };
  const active = new Map(); // id → { got, total, verifying } süren indirmeler (pencere kapansa da sürer)
  let versions = null; // Q138: id → sürüm etiketi (oturum boyunca önbellek)

  function boxArt(c) {
    const { esc } = ui();
    return `<div class="os-box" style="--box:${esc(c.renk)};--box-side:${shade(c.renk, 0.62)};--box-top:${shade(c.renk, 1.25)}" aria-hidden="true">
      <div class="os-box-top"></div><div class="os-box-side"></div>
      <div class="os-box-front"><span class="os-box-badge" data-notr>${esc(c.rozet)}</span><span class="os-box-name" data-notr>${esc(c.name)}</span>
        ${versions && versions[c.id] ? `<span class="os-box-ver" data-notr>${esc(versions[c.id])}</span>` : ''}<span class="os-box-strip"><span data-notr>RetroVM</span> · <span>OStore</span></span></div></div>`;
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
    let kat = onlyCat || ''; let cat = []; let detail = null; let profs = { profiles: {} };
    try { cat = await api.osCatalog(); profs = await api.profiles(); } catch (e) { $('.os-shelf', win).textContent = e.message; return win; }
    if (!versions && api.osVersions) api.osVersions().then((v) => { versions = v; if (document.getElementById('ostore')) render(); }).catch(() => {});

    const actHtml = (c) => { const a = active.get(c.id); return a ? `<div class="hint os-st">${a.verifying ? '<span>Doğrulanıyor…</span>' : a.resumed ? '<span>Kaldığı yerden devam ediyor…</span>' : ''}</div><div class="progress"><i style="width:${a.total ? Math.floor((a.got / a.total) * 100) : 0}%"></i></div><button class="btn" data-a="cancel">Vazgeç</button>` : '<button class="btn default" data-a="get">Kur</button>'; };
    /** Q137: ayrıntı sayfası */
    const renderDetail = (c) => {
      const p = profs.profiles[c.profile] || {};
      const shelf = $('.os-shelf', win);
      shelf.innerHTML = '';
      shelf.appendChild(h(`<div class="os-detail" data-id="${esc(c.id)}">
        <div><button class="btn" data-a="back">◀ Rafa dön</button></div>
        <div class="os-detail-main"><div class="os-detail-box">${boxArt(c)}</div>
          <div class="os-detail-info"><h2 data-notr>${esc(c.name)}</h2>
            ${versions && versions[c.id] ? `<div><span>Sürüm:</span> <b data-notr>${esc(versions[c.id])}</b></div>` : ''}
            <div class="hint">${esc(c.desc)}</div>
            <table class="info-table" style="margin-top:8px">
              <tr><td>İndirme boyutu:</td><td>${size(c.sizeGB)}</td></tr>
              <tr><td>Önerilen bellek:</td><td>${p.ram ? ui().fmtRam(p.ram) : '—'}</td></tr>
              <tr><td>Önerilen işlemci:</td><td>${p.cpus ? `${p.cpus} <span>çekirdek</span>` : '—'}</td></tr>
              <tr><td>Önerilen disk:</td><td>${p.disk ? `${p.disk} GB` : '—'}</td></tr>
              <tr><td>Mimari:</td><td data-notr>${esc(p.arch || '—')}</td></tr>
            </table>
            <div class="os-item-act" style="align-items:flex-start;margin-top:10px">${actHtml(c)}</div>
            ${c.site ? `<div style="margin-top:8px"><a href="#" data-a="site">Resmî site</a> <span class="hint" data-notr>${esc(c.site.replace(/^https?:\/\//, ''))}</span></div>` : ''}
          </div></div></div>`));
    };
    const render = () => {
      if (detail) return renderDetail(detail);
      $$('.os-cats .help-item', win).forEach((x) => { x.classList.toggle('selected', x.dataset.kat === kat); x.setAttribute('aria-selected', String(x.dataset.kat === kat)); });
      const q = $('#osq', win).value.trim().toLocaleLowerCase();
      const list = cat.filter((c) => (!kat || c.kat === kat) && (!q || `${c.name} ${c.desc}`.toLocaleLowerCase().includes(q)));
      const shelf = $('.os-shelf', win);
      shelf.innerHTML = list.length ? '' : '<div class="hint" style="padding:20px;text-align:center">Aramayla eşleşen sistem yok.</div>';
      const grid = h('<div class="os-grid"></div>'); shelf.appendChild(grid);
      for (const c of list) {
        const el = h(`<div class="os-item" data-id="${esc(c.id)}"><a href="#" class="os-box-link" data-a="detail" title="${esc(c.name)}">${boxArt(c)}</a>
          <div class="os-item-info"><b data-notr>${esc(c.name)}</b><span class="hint">${esc(c.desc)}</span><span class="hint">${size(c.sizeGB)}</span></div>
          <div class="os-item-act">${actHtml(c)}</div></div>`);
        grid.appendChild(el);
      }
    };
    $$('.os-cats .help-item', win).forEach((x) => {
      x.addEventListener('click', () => { kat = x.dataset.kat; detail = null; render(); });
      x.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kat = x.dataset.kat; render(); } });
    });
    $('#osq', win).addEventListener('input', () => { detail = null; render(); });
    win.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-a]'); if (!btn) return;
      e.preventDefault();
      if (btn.dataset.a === 'back') { detail = null; render(); return; }
      const holder = btn.closest('.os-item, .os-detail'); if (!holder) return;
      const id = holder.dataset.id; const c = cat.find((x) => x.id === id);
      if (btn.dataset.a === 'detail') { detail = c; render(); return; }
      if (btn.dataset.a === 'site') { if (c.site) api.openExternal(c.site); return; }
      if (btn.dataset.a === 'cancel') { api.cancelDownload(id); return; }
      if (active.has(id)) return;
      active.set(id, { got: 0, total: 0 }); render(); window.RVSound && RVSound.play('click');
      const off = api.onDownload((p) => {
        if (p.id !== id) return; const prev = active.get(id) || {};
        active.set(id, { got: p.got, total: p.total, verifying: !!p.verifying, resumed: !!(p.resumed || prev.resumed) });
        const sel = `#ostore [data-id="${CSS.escape(id)}"]`;
        const bar = document.querySelector(`${sel} .progress i`);
        if (bar) bar.style.width = Math.min(100, Math.floor((p.got / Math.max(1, p.total)) * 100)) + '%';
        const st = document.querySelector(`${sel} .os-st`);
        if (st && (p.verifying || p.resumed) && !st.dataset.set) { st.dataset.set = '1'; render(); }
      });
      try {
        const r = await api.downloadOS(id);
        off(); active.delete(id); if (document.getElementById('ostore')) render();
        window.RVSound && RVSound.play('snapshot');
        await afterDownload(c, r.file, r.verified);
      } catch (err) {
        off(); active.delete(id); if (document.getElementById('ostore')) render();
        if (!/abort/i.test(err.message)) dialog({ icon: 'stop', title: 'İndirme başarısız', text: err.message });
      }
    });
    render();
    return win;
  }

  /** Q136: indirme bitince sor — sanal makine oluştur ya da yalnızca ISO */
  async function afterDownload(c, file, verified) {
    const { dialog } = ui();
    const r = await dialog({ icon: 'vm', title: window.t('{a} indirildi', { a: c.name }), text: verified ? window.t('✓ Resmî {a} özetiyle doğrulandı. Ne yapılsın?', { a: verified }) : 'Ne yapılsın?',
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
