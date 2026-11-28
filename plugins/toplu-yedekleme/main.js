// Toplu Yedekleme: seçilen (kapalı) sanal makineleri tek seferde .retrovm olarak bir klasöre yedekler.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let klasor = null; let calisiyor = false; let gunluk = [];

async function goster() {
  const vms = await RetroVM.vmListe();
  const satir = (v) => {
    const engel = v.sifreli ? 'Şifreli' : v.durum !== 'off' ? 'Önce kapatın' : '';
    return `<tr><td><label style="width:auto"><input type="checkbox" name="vm-${esc(v.id)}" ${engel || calisiyor ? 'disabled' : 'checked'}> ${esc(v.ad)}</label></td><td class="hint">${esc(v.sistem || '')}</td><td class="hint">${engel ? `<span>${engel}</span>` : ''}</td></tr>`;
  };
  await RetroVM.panelAc('yedek', `<p><span>Yedek klasörü:</span> <b>${klasor ? esc(klasor) : '—'}</b> <button class="btn" data-komut="klasor" ${calisiyor ? 'disabled' : ''}>Klasör seç…</button></p>
    <table class="mini-table"><thead><tr><th>Sanal makine</th><th>Sistem</th><th></th></tr></thead><tbody>${vms.map(satir).join('') || '<tr><td colspan="3">Henüz sanal makine yok.</td></tr>'}</tbody></table>
    <p class="hint">Çalışan ve şifreli makineler yedeklenemez. Her makine ayrı bir .retrovm dosyası olur.</p>
    <p><button class="btn default" data-komut="yedekle" ${calisiyor || !klasor ? 'disabled' : ''}>Yedekle</button></p>
    ${gunluk.length ? `<div class="hint">${gunluk.map((g) => `<div>${g}</div>`).join('')}</div>` : ''}`, { baslik: 'Toplu Yedekleme', genislik: 520 });
}

RetroVM.menuEkle('Toplu Yedekleme');
RetroVM.on('komut', () => { gunluk = []; goster(); });
RetroVM.on('panel', async (o) => {
  if (o.komut === 'klasor') { const k = await RetroVM.klasorSec(); if (k) klasor = k; return goster(); }
  if (o.komut !== 'yedekle' || calisiyor) return;
  const vms = await RetroVM.vmListe();
  const secili = vms.filter((v) => o.degerler && o.degerler[`vm-${v.id}`] === true);
  if (!secili.length) { gunluk = ['<span>Hiçbir makine seçilmedi.</span>']; return goster(); }
  calisiyor = true; gunluk = [];
  let tamam = 0;
  for (const v of secili) {
    gunluk.push(`⏳ ${esc(v.ad)}`); await goster();
    try { const dosya = await RetroVM.vmYedekle(v.id); gunluk[gunluk.length - 1] = `✓ ${esc(v.ad)} → ${esc(dosya)}`; tamam++; }
    catch (e) { gunluk[gunluk.length - 1] = `✗ ${esc(v.ad)}: ${esc(e.message)}`; }
  }
  calisiyor = false; await goster();
  await RetroVM.bildirim('Toplu Yedekleme', `${tamam} / ${secili.length}`);
});
