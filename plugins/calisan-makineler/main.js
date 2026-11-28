// Örnek araç eklentisi: korumalı alanda çalışır, yalnızca window.RetroVM API'sini kullanır.
const DURUM = { running: 'Çalışıyor', off: 'Kapalı', saved: 'Kaydedildi' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function goster() {
  const vms = await RetroVM.vmListe();
  const calisan = vms.filter((v) => v.durum === 'running').length;
  const satirlar = vms.map((v) => `<tr><td>${esc(v.ad)}</td><td>${DURUM[v.durum] || v.durum}</td>
    <td>${v.durum === 'running' ? `<button class="btn" data-komut="kapat" data-deger="${esc(v.id)}">Kapat</button>` : `<button class="btn" data-komut="baslat" data-deger="${esc(v.id)}">Başlat</button>`}</td></tr>`).join('');
  await RetroVM.panelAc('liste', `<p class="hint">${vms.length} makine · ${calisan} çalışıyor</p>
    <table class="mini-table"><thead><tr><th>Sanal makine</th><th>Durum</th><th></th></tr></thead><tbody>${satirlar || '<tr><td colspan="3">Henüz sanal makine yok.</td></tr>'}</tbody></table>
    <p><button class="btn" data-komut="yenile">Yenile</button></p>`, { baslik: 'Çalışan Makineler', genislik: 420 });
}

RetroVM.menuEkle('Çalışan Makineler');
RetroVM.on('komut', goster);
RetroVM.on('panel', async (o) => {
  try {
    if (o.komut === 'baslat') await RetroVM.vmBaslat(o.deger);
    if (o.komut === 'kapat') await RetroVM.vmKapat(o.deger);
  } catch (e) { await RetroVM.bildirim('Çalışan Makineler', e.message); }
  setTimeout(goster, 800);
});
