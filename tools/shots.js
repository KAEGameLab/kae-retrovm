// Geliştirme: otomatik prototip ekran görüntüleri (RETROVM_SHOTS=<klasör> ile çalışır)
'use strict';
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function shots(app, ctx) {
  const out = process.env.RETROVM_SHOTS; fs.mkdirSync(out, { recursive: true });
  const plan = (process.env.RETROVM_PLAN || 'main,vm,close,settings').split(',');
  const iso = process.env.RETROVM_ISO;
  const { store } = ctx;
  const ensure = async (name, version, extra = {}) => store.list().find((v) => v.name === name) || store.create({ name, version, disk: { size: 8, format: 'qcow2' }, ...extra });
  const alp = await ensure('Alpine Linux', 'Alpine', { iso });
  await ensure('Windows 11', 'Windows 11');
  await ensure('macOS Sonoma', 'macOS 14 Sonoma');
  await ensure('FreeDOS', 'FreeDOS');
  await ensure('Windows 98 SE', 'Windows 98');
  await ensure('Mac OS 9.2', 'Mac OS 9 (PowerPC)');
  const all = store.list();
  const set = (n, patch) => { const v = all.find((x) => x.name === n); if (v) store.update(v.id, patch); };
  set('Alpine Linux', { label: 'turuncu', sharing: { folders: [{ path: require('os').homedir() + '/Belgeler', tag: 'Belgelerim', readonly: false }, { path: '/home/user/vm-images', tag: 'ISO Arşivi', readonly: true }], clipboard: true, dragDrop: true } }); set('Windows 11', { label: 'mavi', group: 'İş' }); set('FreeDOS', { label: 'yesil', group: 'Oyun' }); set('Windows 98 SE', { label: 'kirmizi', group: 'Oyun' }); set('Mac OS 9.2', { label: 'mor' });
  fs.writeFileSync(path.join(app.getPath('userData'), 'ayarlar.json'), JSON.stringify({ groups: ['İş', 'Oyun'], sounds: false, desktop: { kind: 'pattern', color: '#5f6b9c', pattern: 'dots' } }));

  const main = ctx.mainWin();
  const shot = async (win, name) => { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(out, name), img.toPNG()); console.log('SHOT', name); };
  const js = (win, code) => win.webContents.executeJavaScript(code).catch((e) => console.log('JS-HATA', e.message));
  await new Promise((r) => main.webContents.once('did-finish-load', r));
  await js(main, 'location.reload()'); await sleep(2500);

  if (plan.includes('main')) { await js(main, `__rv.openManager('Oyun')`); await sleep(400); await shot(main, '03-electron-masaustu.png'); }
  if (plan.includes('settings')) { await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 11'), 1)`); await sleep(600); await shot(main, '06-ayarlar-sistem.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 11'), 8)`); await sleep(900); await shot(main, '07-ayarlar-gelismis.png'); }
  if (plan.includes('vm')) {
    ctx.openVmWindow(alp.id);
    await sleep(900);
    const vw = ctx.vmWindows.get(alp.id); vw.setSize(860, 640);
    await sleep(300); await shot(vw, '04a-vm-acilis.png');
    await sleep(+(process.env.RETROVM_BOOTWAIT || 40000));
    await shot(vw, '04-vm-alpine.png');
    main.focus(); await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager()`); await sleep(3000);
    await shot(main, '05-canli-simge.png'); vw.focus();
    if (plan.includes('isomenu')) { await js(vw, `document.querySelector('.tbtn[data-t=iso]').click()`); await sleep(500); await shot(vw, '11-eklenti-menusu.png');
      await js(vw, `[...document.querySelectorAll('.dropdown .item')].find(i=>i.textContent.includes('Misafir Eklentilerini')).dispatchEvent(new MouseEvent('mouseup'))`); await sleep(1200); await shot(vw, '12-eklenti-takildi.png');
      await js(vw, `document.querySelector('.modal-backdrop .btn').click()`); await sleep(300); }
    if (plan.includes('keys')) { vw.focus(); await js(vw, `document.querySelector('.tbtn[data-t=cad]').click()`); await sleep(500); await shot(vw, '17-tuslar-menusu.png');
      await js(vw, `document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`); await sleep(200); }
    if (plan.includes('close')) { await js(vw, `document.querySelector('.titlebar .close').click()`); await sleep(600); await shot(vw, '08-kapat-diyalog.png'); }
    if (plan.includes('quit')) { main.focus(); await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager()`); await sleep(500); main.close(); await sleep(900); await shot(main, '18-cikista-sor.png');
      await js(main, `document.querySelector('.modal-backdrop [data-v=cancel]').click()`); await sleep(300); }
  }
  if (plan.includes('portab')) {
    main.focus();
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); __rv.vboxImport(false); 0`); await sleep(1500);
    await shot(main, '15-virtualbox-aktar.png');
    await js(main, `document.querySelector('.modal-backdrop [data-v=no]').click()`); await sleep(300);
    await js(main, `__rv.exportVM(__rv.vms.find(v=>v.name==='Windows 11')); 0`); await sleep(800);
    await shot(main, '16-disa-aktar.png');
    await js(main, `document.querySelector('.modal-backdrop [data-v=no]').click()`); await sleep(300);
  }
  if (plan.includes('download')) {
    main.focus();
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openWizard(3)`); await sleep(700);
    await js(main, `document.querySelector('#wDownload').click()`); await sleep(1200); await shot(main, '10a-os-katalog.png');
    await js(main, `document.querySelector('input[name=osdl][value=ubuntu]').checked = true; document.querySelector('.modal-backdrop [data-v=go]').click()`);
    await sleep(+(process.env.RETROVM_DLWAIT || 4000)); await shot(main, '10b-os-indiriliyor.png');
    await js(main, `(document.querySelector('.modal-backdrop [data-v=cancel]')||{click(){}}).click()`).catch(() => {}); await sleep(500);
  }
  if (plan.includes('share')) {
    main.focus();
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Alpine Linux'), 7)`); await sleep(800);
    await shot(main, '13-ayarlar-paylasim.png');
  }
  if (plan.includes('actmon')) {
    const vw = ctx.vmWindows.get(alp.id) || (ctx.openVmWindow(alp.id), await sleep(25000), ctx.vmWindows.get(alp.id));
    vw.setSize(860, 640); await sleep(3500);
    await shot(vw, '19-vm-performans.png');
    main.focus();
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); __rv.openActivityMonitor(); 0`); await sleep(9000);
    await shot(main, '20-etkinlik-monitoru.png');
  }
  if (plan.includes('themes')) {
    main.focus();
    for (const [theme, accent, file] of [['dark', '', '21-tema-karanlik.png'], ['phosphor', '', '22-tema-fosfor.png'], ['platinum', '#7a3fb0', '23-tema-vurgu-mor.png']]) {
      await js(main, `window.retrovm.setSettings({ theme: '${theme}', accent: '${accent}' }).then(() => { document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); __rv.select(__rv.vms.find(v=>v.name==='Windows 11').id); __rv.openWizard(0); }); 0`);
      await sleep(1500); await shot(main, file);
    }
    await js(main, `window.retrovm.setSettings({ theme: 'platinum', accent: '' }); 0`);
  }
  await ctx.runner.stopAll(); await sleep(500);
  app.exit(0);
};
