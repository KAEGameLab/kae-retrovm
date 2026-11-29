// Ekran Görüntüsü Galerisi (by KAE Labs): tüm sanal makinelerin son ekran görüntülerini tek panelde gösterir.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let acik = false;
async function goster() {
  acik = true;
  const vms = await RetroVM.vmListe();
  const kartlar = [];
  for (const v of vms) {
    let e = null; try { e = await RetroVM.vmEkran(v.id); } catch { e = null; }
    kartlar.push(`<div class="gal-kart" style="display:inline-block;width:200px;margin:6px;vertical-align:top;text-align:center">
      ${e ? `<img src="${e.veri}" alt="" style="width:200px;height:140px;object-fit:contain;background:#000;border:1px solid #000;image-rendering:pixelated">` : '<div style="width:200px;height:140px;background:#ddd;border:1px solid #000;display:flex;align-items:center;justify-content:center">Ekran görüntüsü yok</div>'}
      <div><b>${esc(v.ad)}</b></div><div class="hint">${e ? new Date(e.tarih).toLocaleString() : '—'}</div></div>`);
  }
  await RetroVM.panelAc('galeri', `<p class="hint">Her makinenin en son ekranı. Bir makine çalışırken birkaç saniyede bir güncellenir.</p>
    <div>${kartlar.join('') || 'Henüz sanal makine yok.'}</div><p><button class="btn" data-komut="yenile">Yenile</button></p>`, { baslik: 'Ekran Görüntüsü Galerisi', genislik: 700 });
}
RetroVM.menuEkle('Ekran Görüntüsü Galerisi');
RetroVM.on('komut', goster);
RetroVM.on('panel', (o) => { if (o.komut === 'yenile') goster(); });
