// RetroVM hesabı: menü çubuğundaki hesap düğmesi, Hesap penceresi (giriş, profil, eşitleme) ve mağaza puanları.
(() => {
  const api = window.retrovm;
  const U = () => window.RVUI;
  const esc = (s) => U().esc(s);
  let info = { configured: false, signedIn: false };

  const PROV = [
    ['google', 'Google ile giriş yap', '<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="7" fill="#fff" stroke="#000"/><path d="M11.5 8.2H8v1.6h2a2.3 2.3 0 1 1-.7-2.6l1.1-1.1A3.9 3.9 0 1 0 12 8.2z" fill="#4285f4"/></svg>'],
    ['microsoft', 'Microsoft ile giriş yap', '<svg viewBox="0 0 16 16" width="14" height="14"><rect x="1" y="1" width="6.5" height="6.5" fill="#f25022"/><rect x="8.5" y="1" width="6.5" height="6.5" fill="#7fba00"/><rect x="1" y="8.5" width="6.5" height="6.5" fill="#00a4ef"/><rect x="8.5" y="8.5" width="6.5" height="6.5" fill="#ffb900"/></svg>'],
    ['apple', 'Apple ile giriş yap', '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M11 8.6c0-1.6 1.3-2.3 1.3-2.4-.7-1-1.8-1.2-2.2-1.2-.9-.1-1.8.5-2.3.5s-1.2-.5-2-.5C4.7 5 3.5 5.8 3 7.1c-1 1.8-.3 4.5.7 6 .5.7 1.1 1.5 1.8 1.5s1-.5 1.9-.5 1.1.5 1.9.4 1.2-.7 1.7-1.5c.5-.8.7-1.6.8-1.6 0 0-1.6-.6-1.6-2.4zM9.5 3.9c.4-.5.7-1.2.6-1.9-.6 0-1.3.4-1.8.9-.4.4-.7 1.1-.6 1.8.7.1 1.4-.3 1.8-.8z"/></svg>'],
  ];
  const initial = (n) => (n || '?').trim().charAt(0).toLocaleUpperCase();
  const avatar = (i, size = 16) => (i.avatar
    ? `<img src="${esc(i.avatar)}" alt="" width="${size}" height="${size}" style="border:1px solid #000;border-radius:50%;vertical-align:middle;object-fit:cover" referrerpolicy="no-referrer">`
    : `<span class="acct-initial" style="width:${size}px;height:${size}px;line-height:${size}px;font-size:${Math.round(size * 0.6)}px">${esc(initial(i.name))}</span>`);

  function renderBadge() {
    const el = document.getElementById('acct'); if (!el) return;
    el.innerHTML = info.signedIn ? `${avatar(info)} <span data-notr>${esc(info.name)}</span>` : '<span>Giriş yap</span>';
    el.title = info.signedIn ? `${info.name} · ${info.email || info.provider}` : window.t('RetroVM hesabı');
  }

  async function openAccount() {
    const { h, $, makeWindow, dialog } = U();
    const old = document.getElementById('account-win'); if (old) old.remove();
    const body = h('<div class="content gray acct-body" style="box-shadow:none;padding:14px"></div>');
    const win = makeWindow({ id: 'account-win', title: 'RetroVM Hesabı', x: 360, y: 60, w: 420, body });
    const fmt = (d) => (d ? new Date(d).toLocaleString(document.documentElement.lang || 'tr') : '—');
    const run = async (btn, fn) => { if (btn) btn.disabled = true; try { await fn(); } catch (e) { dialog({ icon: 'stop', title: 'İşlem başarısız', text: e.message }); } finally { if (btn) btn.disabled = false; } };

    const render = async () => {
      info = await api.accountInfo(); renderBadge();
      if (!info.configured) {
        body.innerHTML = `<div class="msg" style="display:flex;gap:12px"><div><h3 style="margin:0 0 6px">Hesap sunucusu ayarlanmamış</h3>
          <div class="hint">Bu RetroVM derlemesinde hesap sunucusu (Supabase) bilgileri yok. Giriş yapmadan her özellik çalışmaya devam eder.</div>
          <div class="hint" style="margin-top:6px">Kurulum rehberi: depodaki docs/HESAP.md</div></div></div>`;
        return;
      }
      if (!info.signedIn) {
        body.innerHTML = `<div class="hint" style="margin-bottom:10px">Giriş isteğe bağlıdır. Giriş yapınca ayarlarınız bilgisayarlar arasında eşitlenir, mağazada puan ve yorum verebilirsiniz.</div>
          <div style="display:flex;flex-direction:column;gap:6px">${PROV.map(([k, label, ic]) => `<button class="btn acct-prov" data-p="${k}" style="display:flex;align-items:center;gap:8px;justify-content:center">${ic}<span>${label}</span></button>`).join('')}</div>
          <div class="group" style="margin-top:12px"><span class="legend">E-posta ile giriş</span>
            <div class="row"><input class="field" type="email" id="acEmail" placeholder="ad@ornek.com" style="flex:1" autocomplete="email" aria-label="E-posta adresi"><button class="btn" id="acSend">Kod gönder</button></div>
            <div class="row acct-code" style="display:none"><input class="field" id="acCode" inputmode="numeric" maxlength="8" placeholder="123456" style="width:110px" aria-label="Doğrulama kodu" autocomplete="one-time-code"><button class="btn default" id="acVerify">Giriş yap</button></div>
            <div class="hint acct-codehint" style="display:none">E-postanıza gelen 6 haneli kodu girin.</div></div>
          <div class="hint acct-wait" style="display:none;margin-top:8px">Tarayıcıda girişi tamamlayın, sonra buraya dönün…</div>`;
        body.querySelectorAll('.acct-prov').forEach((b) => b.addEventListener('click', () => run(b, async () => {
          body.querySelector('.acct-wait').style.display = '';
          try { await api.signIn(b.dataset.p); await afterSignIn(); } finally { const w = body.querySelector('.acct-wait'); if (w) w.style.display = 'none'; }
        })));
        $('#acSend', body).addEventListener('click', (e) => run(e.target, async () => {
          await api.emailCode($('#acEmail', body).value.trim());
          body.querySelector('.acct-code').style.display = ''; body.querySelector('.acct-codehint').style.display = ''; $('#acCode', body).focus();
        }));
        const verify = (btn) => run(btn, async () => { await api.emailVerify($('#acEmail', body).value.trim(), $('#acCode', body).value.trim()); await afterSignIn(); });
        $('#acVerify', body).addEventListener('click', (e) => verify(e.target));
        $('#acCode', body).addEventListener('keydown', (e) => { if (e.key === 'Enter') verify($('#acVerify', body)); });
        return;
      }
      const s = await api.getSettings();
      body.innerHTML = `<div style="display:flex;gap:12px;align-items:center">${avatar(info, 48)}<div><div style="font-weight:bold" data-notr>${esc(info.name)}</div>
          <div class="hint" data-notr>${esc(info.email || '')}</div><div class="hint">${esc({ google: 'Google', azure: 'Microsoft', apple: 'Apple', email: window.t('E-posta') }[info.provider] || info.provider)}</div></div></div>
        <div class="group" style="margin-top:12px"><span class="legend">Profil</span>
          <div class="row"><label style="width:110px">Ad:</label><input class="field" id="acName" value="${esc(info.name)}" maxlength="60" style="width:200px"></div>
          <div class="row"><label style="width:110px">GitHub kullanıcı adı:</label><input class="field" id="acGh" placeholder="isteğe bağlı" style="width:200px"></div>
          <div class="hint">GitHub kullanıcı adınızı yazarsanız yayınladığınız eklentiler mağaza profilinizde görünür.</div>
          <div class="row" style="justify-content:flex-end"><button class="btn" id="acSaveP">Profili kaydet</button></div></div>
        <div class="group"><span class="legend">Ayar eşitleme</span>
          <div class="row"><label style="width:auto"><input type="checkbox" id="acAuto" ${s.autoSync !== false ? 'checked' : ''}> Otomatik eşitle</label></div>
          <div class="hint">Eşitlenenler: tercihler, tema, klasörler ve VM ayarları. Diskler, parolalar ve bilgisayara özel yollar gönderilmez.</div>
          <div class="hint" style="margin-top:4px"><span>Son eşitleme:</span> <span data-notr>${esc(fmt(s.syncAt))}</span></div>
          <div class="row" style="gap:6px;justify-content:flex-end"><button class="btn" id="acPull">Buluttan al</button><button class="btn" id="acPush">Şimdi gönder</button></div>
          <div class="acct-missing"></div></div>
        <div class="row" style="justify-content:space-between;margin-top:6px"><span></span><button class="btn" id="acOut">Çıkış yap</button></div>`;
      $('#acSaveP', body).addEventListener('click', (e) => run(e.target, async () => { info = await api.updateProfile({ name: $('#acName', body).value, github: $('#acGh', body).value }); renderBadge(); window.RVSound && RVSound.play('click'); }));
      $('#acAuto', body).addEventListener('change', async (e) => { await api.setSettings({ autoSync: e.target.checked }); });
      $('#acPush', body).addEventListener('click', (e) => run(e.target, async () => { await api.syncPush(); await render(); }));
      $('#acPull', body).addEventListener('click', (e) => run(e.target, async () => { const r = await api.syncPull(true); await render(); showMissing(r); }));
      $('#acOut', body).addEventListener('click', (e) => run(e.target, async () => { await api.signOut(); await render(); }));
    };
    function showMissing(r) {
      const box = body.querySelector('.acct-missing'); if (!box) return;
      if (!r) { box.innerHTML = `<div class="hint">${esc(window.t('Bulutta henüz eşitleme yok.'))}</div>`; return; }
      if (!r.missing.length) { box.innerHTML = ''; return; }
      box.innerHTML = `<div class="hint" style="margin-top:6px">Başka bilgisayardaki makineler:</div>${r.missing.map((v) => `<div class="row" style="justify-content:space-between"><span data-notr>${esc(v.name)} · ${esc(v.version || '')}</span><button class="btn" data-mk="${esc(v.id)}">Bu bilgisayarda oluştur</button></div>`).join('')}
        <div class="hint">Makine aynı ayarlarla, yeni ve boş bir diskle oluşturulur.</div>`;
      box.querySelectorAll('[data-mk]').forEach((b) => b.addEventListener('click', () => run(b, async () => { await api.syncCreateVm(b.dataset.mk); b.textContent = window.t('Oluşturuldu'); b.disabled = true; })));
    }
    async function afterSignIn() {
      await render();
      try { const r = await api.syncPull(false); if (r) showMissing(r); } catch { /* eşitleme tablosu yoksa sessiz */ }
    }
    await render();
    return win;
  }

  // ---------- Mağaza: puan ve yorum ----------
  const repoKey = (repo) => String(repo || '').toLowerCase().replace('/', '.').replace(/[^a-z0-9.-]/g, '-').slice(0, 64);
  async function ratingsFor(rows) {
    const ids = rows.map((r) => r.key).filter(Boolean);
    try { return await api.storeRatings(ids); } catch { return {}; }
  }
  async function openReviews(key, title) {
    const { h, makeWindow, dialog } = U();
    const body = h('<div class="content gray" style="box-shadow:none;padding:12px"><div class="rv-list hint">Yükleniyor…</div><div class="rv-form"></div></div>');
    const win = makeWindow({ id: 'rev-' + key, title: `${title} — Puanlar`, x: 420, y: 90, w: 400, body });
    const load = async () => {
      let rows = []; try { rows = await api.storeReviews(key); } catch (e) { body.querySelector('.rv-list').textContent = e.message; }
      body.querySelector('.rv-list').innerHTML = rows.length ? rows.map((r) => `<div style="padding:5px 0;border-bottom:1px solid #bbb"><b>${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</b> <span data-notr>${esc((r.profiles && r.profiles.name) || '')}</span>
        <div data-notr>${esc(r.comment || '')}</div></div>`).join('') : `<span>${esc(window.t('Henüz puan yok.'))}</span>`;
      info = await api.accountInfo();
      const f = body.querySelector('.rv-form');
      if (!info.signedIn) { f.innerHTML = `<div class="row" style="justify-content:space-between;margin-top:8px"><span class="hint">Puan vermek için giriş yapın.</span><button class="btn" id="rvLogin">Giriş yap…</button></div>`; f.querySelector('#rvLogin').addEventListener('click', () => openAccount()); return; }
      f.innerHTML = `<div class="group" style="margin-top:10px"><span class="legend">Puanınız</span>
        <div class="rv-stars" role="radiogroup" aria-label="Puan" data-v="5">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="rv-star on" role="radio" aria-checked="${n === 5}" aria-label="${n} ★" data-n="${n}">★</button>`).join('')}</div>
        <textarea class="field" id="rvC" rows="3" maxlength="1000" style="width:100%;box-sizing:border-box" placeholder="Yorum (isteğe bağlı)" data-notr></textarea>
        <div class="row" style="justify-content:flex-end"><button class="btn default" id="rvSend">Gönder</button></div></div>`;
      const stars = f.querySelector('.rv-stars');
      const setStars = (v) => { stars.dataset.v = v; stars.querySelectorAll('.rv-star').forEach((b) => { b.classList.toggle('on', +b.dataset.n <= v); b.setAttribute('aria-checked', String(+b.dataset.n === v)); }); };
      stars.addEventListener('click', (e) => { const b = e.target.closest('.rv-star'); if (b) setStars(+b.dataset.n); });
      stars.addEventListener('keydown', (e) => { const v = +stars.dataset.v; if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setStars(Math.min(5, v + 1)); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setStars(Math.max(1, v - 1)); } });
      f.querySelector('#rvSend').addEventListener('click', async (e) => {
        e.target.disabled = true;
        try { await api.storeRate(key, +stars.dataset.v, f.querySelector('#rvC').value); await load(); }
        catch (err) { dialog({ icon: 'stop', title: 'İşlem başarısız', text: err.message }); } finally { e.target.disabled = false; }
      });
    };
    await load();
  }

  async function init() {
    const bar = document.getElementById('menubar'); const clock = document.getElementById('clock');
    if (bar && clock && !document.getElementById('acct')) {
      const el = document.createElement('span'); el.id = 'acct'; el.className = 'acct'; el.setAttribute('role', 'button'); el.tabIndex = 0;
      bar.insertBefore(el, clock);
      el.addEventListener('click', () => openAccount());
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAccount(); } });
    }
    try { info = await api.accountInfo(); } catch { /* yoksay */ }
    renderBadge();
    if (api.onAccount) api.onAccount((i) => { info = i; renderBadge(); });
  }

  window.RVAccount = { init, openAccount, openReviews, ratingsFor, repoKey, get info() { return info; } };
})();
