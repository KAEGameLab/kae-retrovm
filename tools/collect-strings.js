// Geliştirme: arayüzü gezip çevrilmemiş metinleri toplar → tools/strings-runtime.json
// RETROVM_SHOTS ile çalışan çekim modunun bir parçası olarak shots.js tarafından çağrılır.
'use strict';
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function collect(ctx, { main, js, alp, gizli }) {
  const all = new Set();
  const grab = async (win) => { const m = await win.webContents.executeJavaScript('window.RVI18N ? RVI18N.missing() : []').catch(() => []); m.forEach((s) => all.add(s)); };
  const run = async (code, wait = 350) => { await js(main, `try { ${code} } catch (e) { console.log(e) } ; 0`); await sleep(wait); await grab(main); };
  const closeAll = `document.querySelectorAll('.window, .modal-backdrop, .dropdown.show').forEach(w => { if (w.classList.contains('dropdown')) w.classList.remove('show'); else w.remove(); });`;
  const dlgClose = `document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());`;

  await js(main, `window.retrovm.setSettings({ lang: 'en' }).then(() => location.reload()); 0`); await sleep(3500);
  await grab(main);
  const vmByName = (n) => `__rv.vms.find(v => v.name === ${JSON.stringify(n)})`;
  // Pencereler
  await run(`${closeAll} __rv.openManager(); __rv.openManager('Oyun');`);
  for (let s = 0; s < 5; s++) await run(`${closeAll} __rv.openWizard(${s});`);
  await run(`${closeAll} __rv.openWizard(2).then(w => { const c = w.querySelector('#wEnc'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });`, 600);
  for (const n of ['Windows 11', 'macOS Sonoma', 'Alpine Linux', 'Gizli Kasa']) for (let t = 0; t < 10; t++) await run(`${closeAll} __rv.openSettings(${vmByName(n)}, ${t});`, 450);
  await run(`${closeAll} __rv.openInfo(${vmByName('Windows 11')});`);
  await run(`${closeAll} __rv.openDesktopPrefs();`);
  await run(`${closeAll} __rv.openActivityMonitor();`);
  await run(`${closeAll} __rv.openSnapshots(${vmByName('Windows 11')});`);
  await run(`${closeAll} __rv.openHelp();`, 500);
  for (const id of window_help_ids()) await run(`document.querySelector('#help [data-id=${id}]').click();`, 120);
  await run(`${closeAll} __rv.openStore();`, 2500);
  await run(`document.querySelector('#store [data-cat=yuklu]').click();`, 600);
  await run(`document.querySelector('#store [data-a=dev]').click();`); await run(dlgClose);
  // Diyaloglar
  for (const code of [
    `__rv.exportVM(${vmByName('Windows 11')});`, `__rv.vboxImport(false);`, `__rv.trashVM(${vmByName('Windows 11')});`, `__rv.showAccelHelp(true);`,
    `document.querySelector('[data-menu=yardim]') && null;`,
  ]) { await run(`${closeAll} ${code}`, 900); await run(dlgClose); }
  // Menüler ve bağlam menüsü
  for (const m of ['dosya', 'duzen', 'makine', 'gorunum', 'eklentiler', 'yardim']) await run(`document.querySelector('[data-menu=${m}]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));`, 200);
  await run(`${closeAll} __rv.openManager(); const ic = document.querySelector('.vm-icon'); ic.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 100, clientY: 100 }));`);
  // Menü öğelerinden diyalog açanlar
  const menuClick = (label) => `[...document.querySelectorAll('.dropdown .item')].find(i => i.textContent.includes(${JSON.stringify(label)}))?.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));`;
  for (const [menu, label] of [['dosya', 'Yeni Klasör'], ['makine', 'Klonla'], ['makine', 'Etiket'], ['makine', 'Klasöre Taşı'], ['yardim', 'Sorun Bildir'], ['yardim', 'Komut Satırı'], ['yardim', 'Hakkında']]) {
    await run(`${closeAll} __rv.select(${vmByName('Windows 11')}.id);`, 100);
    await js(main, `window.retrovm.setSettings({ lang: 'tr' }).then(() => {}); 0`).catch(() => {}); // menü metinleri Türkçe eşleşsin
    await run(`window.RVI18N.setLang('tr').then(() => { document.querySelector('[data-menu=${menu}]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); ${menuClick(label)} setTimeout(() => window.RVI18N.setLang('en'), 300); });`, 1300);
    await run(dlgClose);
  }
  await js(main, `window.retrovm.setSettings({ lang: 'en' }); 0`);
  // OS indirme penceresi
  await run(`${closeAll} __rv.openWizard(3).then(w => w.querySelector('#wDownload').click());`, 1500); await run(dlgClose);

  // VM penceresi
  ctx.openVmWindow(alp.id); await sleep(2500);
  const vw = ctx.vmWindows.get(alp.id);
  const vjs = (c, w = 400) => vw.webContents.executeJavaScript(`try { ${c} } catch (e) {} ; 0`).then(() => sleep(w)).then(() => grab(vw));
  await sleep(12000); await grab(vw);
  for (const t of ['iso', 'usb', 'cad', 'rec']) { await vjs(`document.querySelector('.tbtn[data-t=${t}]').click();`); await vjs(`document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));`, 100); }
  await vjs(`document.querySelector('.tbtn[data-t=snap]').click();`, 500); await vjs(`document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());`);
  await vjs(`document.querySelector('.tbtn[data-t=reset]').click();`, 500); await vjs(`document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());`);
  await vjs(`document.querySelector('.titlebar .close').click();`, 600); await vjs(`document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());`);
  ctx.openVmWindow(gizli.id); await sleep(2500);
  const gw = ctx.vmWindows.get(gizli.id); await grab(gw);
  await gw.webContents.executeJavaScript(`document.querySelector('[data-in=pw]').value='yanlis'; document.querySelector('.modal-backdrop [data-v=ok]').click(); 0`).catch(() => {});
  await sleep(4000); await grab(gw);

  const out = path.join(__dirname, 'strings-runtime.json');
  fs.writeFileSync(out, JSON.stringify([...all].sort(), null, 1));
  console.log('TOPLANDI', all.size, out);
  await js(main, `window.retrovm.setSettings({ lang: 'tr' }); 0`);
};
function window_help_ids() { return ['baslarken', 'vm-pencere', 'kapatma', 'anlik', 'paylasim', 'hizlandirma', 'ozel', 'aktarma', 'zamanlama', 'sifreleme', 'kayit', 'komut', 'eklentiler', 'klavye']; }
