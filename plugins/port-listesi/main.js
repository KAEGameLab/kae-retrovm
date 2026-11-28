// Port Listesi: tüm sanal makinelerin yönlendirilen portları tek tabloda; aynı ana bilgisayar portunu kullananlar uyarılır.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function goster() {
  const vms = await RetroVM.vmListe();
  const satirlar = [];
  for (const v of vms) for (const p of (v.ag && v.ag.portlar) || []) satirlar.push({ vm: v.ad, durum: v.durum, ...p });
  satirlar.sort((a, b) => a.ana - b.ana || String(a.vm).localeCompare(b.vm));
  const sayac = {};
  for (const s of satirlar) { const k = `${s.protokol}:${s.ana}`; sayac[k] = (sayac[k] || 0) + 1; }
  const cakisma = satirlar.filter((s) => sayac[`${s.protokol}:${s.ana}`] > 1).length;
  const html = satirlar.map((s) => {
    const cak = sayac[`${s.protokol}:${s.ana}`] > 1;
    return `<tr${cak ? ' style="background:#ffe0e0"' : ''}><td><b>${esc(s.ana)}</b></td><td>${esc(String(s.protokol).toUpperCase())}</td><td>→ ${esc(s.misafir)}</td><td>${esc(s.vm)}</td><td>${cak ? '<b>⚠︎ Çakışma</b>' : s.durum === 'running' ? '<span>Açık</span>' : '<span class="hint">Kapalı</span>'}</td></tr>`;
  }).join('');
  await RetroVM.panelAc('portlar', `${cakisma ? '<p><b>⚠︎ Aynı ana bilgisayar portu birden fazla makinede kullanılıyor; aynı anda yalnızca biri çalışabilir.</b></p>' : ''}
    <table class="mini-table"><thead><tr><th>Ana port</th><th>Protokol</th><th>VM portu</th><th>Sanal makine</th><th></th></tr></thead>
    <tbody>${html || '<tr><td colspan="5">Hiçbir makinede port yönlendirme yok. Ayarlar → Ağ bölümünden ekleyebilirsiniz.</td></tr>'}</tbody></table>
    <p><button class="btn" data-komut="yenile">Yenile</button></p>`, { baslik: 'Port Listesi', genislik: 520 });
}

RetroVM.menuEkle('Port Listesi');
RetroVM.on('komut', goster);
RetroVM.on('panel', (o) => { if (o.komut === 'yenile') goster(); });
