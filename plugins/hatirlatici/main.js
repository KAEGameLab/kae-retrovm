// Hatırlatıcı (by KAE Labs): bir sanal makine uzun süredir açıksa bildirir.
// Korumalı alanda çalışır; yalnızca window.RetroVM API'sini kullanır.
let ayar = { sure: 120, tekrar: 'bir', sessiz: false };
const uyarildi = new Map(); // vmId → son uyarının dakikası
RetroVM.ayarOku().then((a) => { ayar = { ...ayar, ...a }; });
RetroVM.on('ayarlar', (a) => { ayar = { ...ayar, ...a }; });

const dk = (ms) => Math.floor(ms / 60000);
const sureYaz = (m) => (m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60 ? (m % 60) + ' dk' : ''}`.trim() : `${m} dk`);

async function denetle() {
  if (ayar.sessiz) return;
  let vms = []; try { vms = await RetroVM.vmListe(); } catch { return; }
  const simdi = Date.now(); const esik = Math.max(5, +ayar.sure || 120);
  for (const v of vms) {
    if (v.durum !== 'running' || !v.baslangic) { uyarildi.delete(v.id); continue; }
    const acik = dk(simdi - v.baslangic); if (acik < esik) continue;
    const son = uyarildi.get(v.id);
    const tekrarDk = ayar.tekrar === 'saat' ? 60 : ayar.tekrar === 'yarim' ? 30 : Infinity;
    if (son === undefined || acik - son >= tekrarDk) {
      uyarildi.set(v.id, acik);
      await RetroVM.bildirim('Hatırlatıcı', `“${v.ad}” ${sureYaz(acik)} süredir açık. Mola vermeye ne dersiniz?`);
    }
  }
}
setInterval(denetle, 60000); setTimeout(denetle, 5000);

RetroVM.menuEkle('Hatırlatıcı');
RetroVM.on('komut', async () => {
  const vms = (await RetroVM.vmListe()).filter((v) => v.durum === 'running' && v.baslangic);
  const satir = vms.map((v) => `<tr><td>${String(v.ad).replace(/[&<>"]/g, '')}</td><td>${sureYaz(dk(Date.now() - v.baslangic))}</td></tr>`).join('');
  await RetroVM.panelAc('hatirlatici', `<p class="hint">Bir makine ${sureYaz(+ayar.sure || 120)} açık kalınca haber verilir. Süreyi Eklentiler → Hatırlatıcı Ayarları'ndan değiştirebilirsiniz.</p>
    <table class="mini-table"><thead><tr><th>Sanal makine</th><th>Açık kalma süresi</th></tr></thead><tbody>${satir || '<tr><td colspan="2">Çalışan sanal makine yok.</td></tr>'}</tbody></table>`, { baslik: 'Hatırlatıcı', genislik: 380 });
});
