// Disk Alanı Raporu: her sanal makinenin diskte kapladığı yer (anlık görüntüler ve kayıtlı durum dahil), grafikli.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ayar = { birim: 'oto', sirala: 'boyut', anlik: true };
RetroVM.ayarOku().then((a) => { ayar = { ...ayar, ...a }; });
const boyut = (b) => {
  if (ayar.birim === 'mb') return `${Math.max(1, Math.round(b / 1048576))} MB`;
  if (ayar.birim === 'gb') return `${(b / 1073741824).toFixed(2)} GB`;
  return b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1048576))} MB`;
};

async function goster() {
  await RetroVM.panelAc('rapor', '<p class="hint">Hesaplanıyor…</p>', { baslik: 'Disk Alanı Raporu', genislik: 500 });
  const liste = (await RetroVM.vmDiskler()).sort((a, b) => (ayar.sirala === 'ad' ? String(a.ad).localeCompare(b.ad) : b.klasor - a.klasor));
  const toplam = liste.reduce((t, v) => t + v.klasor, 0);
  const enBuyuk = Math.max(1, ...liste.map((v) => v.klasor));
  const satirlar = liste.map((v) => {
    const yuzde = Math.round((v.klasor / enBuyuk) * 100);
    const diskler = !ayar.anlik ? '' : v.diskler.map((d) => `${esc(d.ad)} · ${esc(d.bicim)} · ${boyut(d.gercek)} / ${boyut(d.sanal)}`).join('<br>');
    return `<tr><td><b>${esc(v.ad)}</b><div class="hint">${diskler || '—'}</div></td>
      <td style="width:170px"><div style="height:10px;border:1px solid #000;background:#fff"><div style="height:100%;width:${yuzde}%;background:#3355aa"></div></div></td>
      <td style="text-align:right;white-space:nowrap">${boyut(v.klasor)}</td></tr>`;
  }).join('');
  await RetroVM.panelAc('rapor', `<p><span>Toplam:</span> <b>${boyut(toplam)}</b> · <span>${liste.length}</span> <span>sanal makine</span></p>
    <table class="mini-table"><thead><tr><th>Sanal makine</th><th>Kapladığı yer</th><th></th></tr></thead><tbody>${satirlar || '<tr><td colspan="3">Henüz sanal makine yok.</td></tr>'}</tbody></table>
    <p class="hint">Disk satırları: dosyada kaplanan / sanal boyut.</p><p><button class="btn" data-komut="yenile">Yenile</button></p>`, { baslik: 'Disk Alanı Raporu', genislik: 500 });
}

RetroVM.menuEkle('Disk Alanı Raporu');
RetroVM.on('komut', goster);
RetroVM.on('panel', (o) => { if (o.komut === 'yenile') goster(); });
// Ayarlar penceresinde değişince rapor açıksa yenilenir
RetroVM.on('ayarlar', (a) => { ayar = { ...ayar, ...a }; if (acik) goster(); });
let acik = false; RetroVM.on('komut', () => { acik = true; });
