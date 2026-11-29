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
  const gizli = await ensure('Gizli Kasa', 'Alpine', { iso, disk: { size: 1, format: 'qcow2', password: 'kae-labs-42' } });
  const all = store.list();
  const set = (n, patch) => { const v = all.find((x) => x.name === n); if (v) store.update(v.id, patch); };
  set('Alpine Linux', { label: 'turuncu', sharing: { folders: [{ path: require('os').homedir() + '/Belgeler', tag: 'Belgelerim', readonly: false }, { path: '/home/user/vm-images', tag: 'ISO Arşivi', readonly: true }], clipboard: true, dragDrop: true } }); set('Windows 11', { label: 'mavi', group: 'İş' }); set('FreeDOS', { label: 'yesil', group: 'Oyun' }); set('Windows 98 SE', { label: 'kirmizi', group: 'Oyun' }); set('Mac OS 9.2', { label: 'mor' });
  fs.writeFileSync(path.join(app.getPath('userData'), 'ayarlar.json'), JSON.stringify({ groups: ['İş', 'Oyun'], sounds: false, desktop: { kind: 'pattern', color: '#5f6b9c', pattern: 'dots' } }));

  const main = ctx.mainWin();
  const shot = async (win, name) => { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(out, name), img.toPNG()); console.log('SHOT', name); };
  const js = (win, code) => win.webContents.executeJavaScript(code).catch((e) => console.log('JS-HATA', e.message));
  if (main.webContents.isLoading()) await new Promise((r) => main.webContents.once('did-finish-load', r));
  await js(main, 'location.reload()'); await sleep(2500);

  if (plan.includes('welcome')) {
    await js(main, `__rv.chooseFirstTheme(); setTimeout(() => { const r = document.querySelector('input[name=dlgc][value=dark]'); r.checked = true; r.dispatchEvent(new Event('change')); }, 300); 0`);
    await sleep(1200); await shot(main, '45-ilk-acilis-tema.png');
    await js(main, `document.querySelector('.modal-backdrop [data-v=ok]').click(); window.retrovm.setSettings({ theme: 'platinum' }); 0`); await sleep(600);
  }
  if (plan.includes('hazir')) {
    const w11 = store.list().find((v) => v.name === 'Windows 11'); const fd = store.list().find((v) => v.name === 'FreeDOS'); const alp2 = store.list().find((v) => v.name === 'Alpine Linux');
    store.update(w11.id, { net: { mode: 'nat', model: 'e1000e', forwards: [{ proto: 'tcp', host: '3389', guest: '3389' }, { proto: 'tcp', host: '8080', guest: '80' }] } });
    store.update(alp2.id, { net: { mode: 'nat', model: 'virtio', forwards: [{ proto: 'tcp', host: '2222', guest: '22' }, { proto: 'tcp', host: '8080', guest: '8080' }] } });
    store.update(fd.id, { net: { mode: 'nat', model: 'ne2k_pci', forwards: [] } });
    console.log('KURULU', JSON.stringify((await js(main, `window.retrovm.pluginList()`) || []).map((p) => `${p.id}@${p.surum}:${p.source}`)));
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); window.RVPlugins.openStore(); 0`); await sleep(2500);
    await shot(main, '62-magaza-hazir.png');
    const runCmd = async (label, file) => {
      await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); window.retrovm.pluginMenus().then(ms => { const m = ms.find(x => x.label === ${JSON.stringify(label)}); if (m) window.retrovm.pluginCommand(m.pluginId, m.cmdId); }); 0`);
      await sleep(3000); await shot(main, file);
    };
    await runCmd('Disk Alanı Raporu', '63-disk-alani.png');
    await runCmd('Port Listesi', '64-port-listesi.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openDesktopPrefs(); 0`); await sleep(900);
    await js(main, `(() => { const r = document.querySelector('input[name=pat][value^="eklenti:"][value$="#1"]'); if (r) { r.checked = true; r.dispatchEvent(new Event('change')); } })(); 0`); await sleep(900);
    await shot(main, '65-retro-arkaplanlar.png');
  }
  if (plan.includes('yenitema')) {
    const dir = path.join(__dirname, '..', 'dist', 'hazir-eklentiler');
    for (const [id, file] of [['gece-mavisi', '66-tema-gece-mavisi.png'], ['pastel', '67-tema-pastel.png'], ['kum-bej', '68-tema-kum-bej.png']]) {
      const pkg = fs.readdirSync(dir).find((f) => f.startsWith(`kaelabs.${id}-`));
      await js(main, `window.retrovm.pluginInstall(${JSON.stringify(path.join(dir, pkg))}, [], 'hazir').then(() => window.retrovm.setSettings({ theme: 'eklenti-kaelabs-${id}', desktop: { kind: 'pattern', color: '#5f6b9c', pattern: 'dots' } })); 0`);
      await sleep(1500);
      await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); __rv.openWizard(0); 0`); await sleep(1200);
      await shot(main, file);
    }
    await js(main, `window.retrovm.setSettings({ theme: 'platinum' }); 0`); await sleep(500);
  }
  if (plan.includes('kolibri')) {
    const dir = path.join(__dirname, '..', 'dist', 'hazir-eklentiler');
    const pkg = fs.readdirSync(dir).find((f) => f.startsWith('kaelabs.alternatif-sistemler-'));
    await js(main, `window.retrovm.pluginInstall(${JSON.stringify(path.join(dir, pkg))}, ['indirme'], 'hazir'); 0`); await sleep(1500);
    const kv = store.list().find((v) => v.name === 'KolibriOS') || await store.create({ name: 'KolibriOS', version: 'KolibriOS', iso: process.env.RETROVM_KOLIBRI, disk: { size: 1, format: 'qcow2' } });
    console.log('KOLIBRI', JSON.stringify({ arch: kv.arch, machine: kv.machine, ram: kv.ram, vga: (kv.display || {}).vga, nic: (kv.net || {}).model }));
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openWizard(0); 0`); await sleep(800);
    await js(main, `(() => { const w = document.querySelector('.window'); const b = [...w.querySelectorAll('.os-pick')].find(x => /Kendi/.test(x.textContent)); if (b) b.click(); setTimeout(() => { const s = [...w.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'KolibriOS')); if (s) { s.value = 'KolibriOS'; s.dispatchEvent(new Event('change', { bubbles: true })); } }, 400); })(); 0`);
    await sleep(1000); await shot(main, '69-sihirbaz-kolibri-not.png');
    ctx.openVmWindow(kv.id); await sleep(+(process.env.RETROVM_BOOTWAIT || 30000));
    const vw = ctx.vmWindows.get(kv.id); vw.setSize(860, 640); await sleep(800); await shot(vw, '70-kolibrios.png');
  }
  if (plan.includes('ostore')) {
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openOStore(); 0`); await sleep(1500);
    await shot(main, '71-ostore.png');
    await js(main, `document.querySelector('#ostore [data-kat=hafif]').click(); setTimeout(() => document.querySelector('#ostore .os-item[data-id=slitaz] [data-a=get]').click(), 300); 0`);
    await sleep(2500); await shot(main, '72-ostore-indiriliyor.png');
    for (let i = 0; i < 90 && !(await js(main, `!!document.querySelector('.modal-backdrop input[name=dlgc]')`)); i++) await sleep(1000);
    await shot(main, '73-ostore-ne-yapilsin.png');
    await js(main, `document.querySelector('.modal-backdrop input[value=vm]').click(); document.querySelector('.modal-backdrop [data-v=ok]').click(); 0`); await sleep(2500);
    await shot(main, '74-ostore-vm-hazir.png');
    await js(main, `(document.querySelector('.modal-backdrop [data-v=no]')||{click(){}}).click(); 0`); await sleep(300);
    console.log('SLITAZ', JSON.stringify(store.list().filter((v) => v.name === 'SliTaz').map((v) => ({ arch: v.arch, ram: v.ram, iso: v.iso && require('path').basename(v.iso) }))));
  }
  if (plan.includes('zoom')) {
    const kv = store.list().find((v) => v.name === 'KolibriOS');
    ctx.openVmWindow(kv.id); await sleep(30000);
    const vw = ctx.vmWindows.get(kv.id); vw.setSize(860, 640); await sleep(800);
    await js(vw, `window.__vm.setZoom(2.5); 0`); await sleep(1200); await shot(vw, '75-vm-buyutec.png');
    console.log('ZOOM', JSON.stringify(await js(vw, `[document.querySelector('#screen canvas').style.zoom, document.querySelector('#screen').className, document.querySelector('.tbtn[data-t=scale] span').textContent]`)));
  }
  if (plan.includes('plset')) {
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openWizard(0); 0`); await sleep(900);
    await shot(main, '76-sihirbaz-ornek-makine.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); window.RVPlugins.openPluginSettings('kaelabs.disk-alani'); setTimeout(() => { const s = document.querySelector('[id^=plset] select[data-k=birim]'); s.value = 'gb'; }, 500); 0`);
    await sleep(1200); await shot(main, '77-eklenti-ayarlari.png');
    await js(main, `document.querySelector('[id^=plset] [data-a=ok]').click(); 0`); await sleep(800);
    await js(main, `window.retrovm.pluginMenus().then(ms => { const m = ms.find(x => x.label === 'Disk Alanı Raporu'); window.retrovm.pluginCommand(m.pluginId, m.cmdId); }); 0`); await sleep(3000);
    await shot(main, '78-disk-alani-gb.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); document.querySelector('#menubar .menu[data-menu=eklentiler]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); 0`); await sleep(700);
    await shot(main, '79-eklentiler-menusu-ayarlar.png');
  }
  if (plan.includes('osdetay')) {
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openOStore(); 0`);
    for (let i = 0; i < 40 && !(await js(main, `!!document.querySelector('#ostore .os-box-ver')`)); i++) await sleep(1000);
    await sleep(800); await shot(main, '80-ostore-surumler.png');
    await js(main, `document.querySelector('#ostore [data-kat=alternatif]').click(); setTimeout(() => document.querySelector('#ostore .os-item[data-id=haiku] [data-a=detail]').click(), 300); 0`);
    await sleep(1200); await shot(main, '81-ostore-ayrinti.png');
  }
  if (plan.includes('onkontrol')) {
    const net = require('net'); const busy = net.createServer(); await new Promise((r) => busy.listen(0, '127.0.0.1', r));
    const w11 = store.list().find((v) => v.name === 'Windows 11');
    store.update(w11.id, { iso: 'C:\\Users\\Ayse\\Downloads\\Win11_24H2_Turkish_x64.iso', net: { mode: 'nat', model: 'e1000e', forwards: [{ proto: 'tcp', host: String(busy.address().port), guest: '3389' }] } });
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); location.reload(); 0`); await sleep(2500);
    await js(main, `__rv.startVM(__rv.vms.find(v => v.name === 'Windows 11')); 0`); await sleep(1200);
    if (await js(main, `/hızlandırma/i.test((document.querySelector('.modal-backdrop h3')||{}).textContent||'')`)) { await js(main, `document.querySelector('.modal-backdrop .btn.default').click(); 0`); await sleep(1500); }
    await shot(main, '82-on-kontrol.png');
    await js(main, `document.querySelector('.modal-backdrop [data-v=fix]').click(); 0`); await sleep(1500);
    console.log('DUZELTILDI', JSON.stringify((({ iso, net: n }) => ({ iso, port: n.forwards[0].host }))(store.get(w11.id))));
    busy.close();
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); setTimeout(() => __rv.openManager(), 50); 0`); await sleep(110);
    await shot(main, '83-yakinlasan-cerceve.png');
  }
  if (plan.includes('search')) {
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.setIconSize('kucuk').then(() => __rv.openManager()).then(() => { const s = document.querySelector('.vm-search'); s.value = 'win'; s.dispatchEvent(new Event('input')); }); 0`);
    await sleep(1200); await shot(main, '57-arama-kucuk-simge.png');
    await js(main, `__rv.setIconSize('orta'); __rv.showTip(true); 0`); await sleep(800);
    await shot(main, '58-gunun-ipucu.png');
    await js(main, `(document.querySelector('.modal-backdrop [data-v=ok]')||{click(){}}).click(); document.querySelectorAll('.window').forEach(w=>w.remove()); 0`);
  }
  if (plan.includes('lock')) {
    await js(main, `__rv.lockScreen(); setTimeout(() => { document.querySelector('#lockPw').value = 'yanlis'; }, 200); 0`); await sleep(500);
    await shot(main, '53-kilit-ekrani.png');
    await js(main, `(document.querySelector('#lockscreen')||{remove(){}}).remove(); 0`); await sleep(200);
  }
  if (plan.includes('snaps')) {
    const w11 = store.list().find((v) => v.name === 'Windows 11');
    store.update(w11.id, { notes: 'Ofis bilgisayarı. Her cuma yedek al.' });
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSnapshots(__rv.vms.find(v=>v.name==='Windows 11')).then(async (w) => { for (let i = 0; i < 2; i++) { w.querySelector('[data-sa=take]').click(); await new Promise(r => setTimeout(r, 1500)); } setTimeout(() => { const n = w.querySelector('.snap-node'); if (n) n.click(); }, 300); }); 0`);
    await sleep(5000); await shot(main, '54-anlik-goruntu-agaci.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); location.reload(); 0`); await sleep(2500);
    await js(main, `__rv.openInfo(__rv.vms.find(v=>v.name==='Windows 11')); 0`); await sleep(700);
    await shot(main, '55-bilgi-notlar.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 11'), 8).then(w => { w.querySelector('[data-act=addrule]').click(); setTimeout(() => { const sel = w.querySelector('select[data-k$=action]'); sel.value='snapshot'; sel.dispatchEvent(new Event('change',{bubbles:true})); }, 300); }); 0`);
    await sleep(1200); await shot(main, '56-zamanlama-anlik.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); 0`);
  }
  if (plan.includes('grow')) {
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 11'), 4).then(() => setTimeout(() => document.querySelector('[data-act=growdisk]').click(), 400)); 0`);
    await sleep(1800); await shot(main, '51-disk-buyut.png');
    await js(main, `(document.querySelector('.modal-backdrop [data-v=no]')||{click(){}}).click(); 0`); await sleep(300);
  }
  if (plan.includes('multi')) {
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); 0`); await sleep(600);
    await js(main, `__rv.multi = new Set(__rv.vms.filter(v => ['Windows 11','FreeDOS','Windows 98 SE'].includes(v.name)).map(v => v.id)); setTimeout(() => { const el = document.querySelector('.window .vm-icon.selected'); const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.left + 40, clientY: r.top + 40 })); }, 300); 0`);
    await sleep(900); await shot(main, '49-coklu-secim.png');
    await js(main, `document.dispatchEvent(new MouseEvent('mousedown')); __rv.multi = new Set(); 0`); await sleep(300);
  }
  if (plan.includes('shortcut')) {
    await js(main, `__rv.createShortcut(__rv.vms.find(v => v.name === 'Windows 98 SE')); 0`); await sleep(1500);
    await shot(main, '50-kisayol-olusturuldu.png');
    await js(main, `(document.querySelector('.modal-backdrop [data-v=ok]')||{click(){}}).click(); 0`);
    console.log('KISAYOL', JSON.stringify(fs.readdirSync(app.getPath('desktop')).filter((f) => f.startsWith('retrovm-'))));
  }
  if (plan.includes('trayhide')) {
    const v = store.list().find((x) => x.name === 'Alpine Linux'); await ctx.runner.start(v); await sleep(1500);
    main.close(); await sleep(800);
    console.log('TEPSI', JSON.stringify({ gorunur: main.isVisible(), yokEdildi: main.isDestroyed(), calisan: ctx.runner.running.size }));
    main.show(); await ctx.runner.powerOff(v.id);
  }
  if (plan.includes('ramw')) {
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openWizard(1); 0`); await sleep(900);
    await shot(main, '48-sihirbaz-ram.png');
  }
  if (plan.includes('q145')) {
    // Kurulum ipuçları, sağ tık hızlı menü, kurulum diski sorusu, simge varyantları
    const tv = store.list().find((v) => v.name === 'İpucu Alpine') || await store.create({ name: 'İpucu Alpine', version: 'Alpine', iso, disk: { size: 1, format: 'qcow2' } });
    store.update(tv.id, { tipsDone: false, isoAskFor: null, iso });
    require('child_process').execFileSync('qemu-io', ['-f', 'qcow2', '-c', 'write -P 7 0 200M', tv.disks[0].path]);
    ctx.openVmWindow(tv.id); await sleep(+(process.env.RETROVM_BOOTWAIT || 25000));
    const vw = ctx.vmWindows.get(tv.id); vw.setSize(860, 640); await sleep(800);
    await shot(vw, '84-kurulum-ipucu.png');
    await js(vw, `document.querySelector('#status').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 600 })); 0`); await sleep(500);
    await shot(vw, '85-hizli-menu.png');
    await js(vw, `document.querySelectorAll('.dropdown.show').forEach(d => d.remove()); window.__vm.askEject(); 0`); await sleep(1200);
    await shot(vw, '86-kurulum-diski-sorusu.png');
    await js(vw, `[...document.querySelectorAll('.modal-backdrop .btn')].find(b => /çıkar|Eject/i.test(b.textContent)).click(); 0`); await sleep(1200);
    console.log('EJECT', JSON.stringify(store.get(tv.id).iso || '(boş)'), store.get(tv.id).isoAskFor ? 'hatırlandı' : 'hatırlanmadı');
    main.focus(); await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openDesktopPrefs(); 0`); await sleep(800);
    await js(main, `document.querySelector('input[name=appicon][value=fosfor]').click(); 0`); await sleep(1500);
    await shot(main, '87-uygulama-simgesi.png');
    console.log('ICON', JSON.stringify(require('fs').existsSync(require('path').join(app.getPath('userData'), 'uygulama-simgesi.png'))), JSON.stringify((await js(main, 'window.retrovm.getSettings()')).appIcon));
  }
  if (plan.includes('q149')) {
    // Güncelleme bildirimi + Neler yeni, kısayol penceresi (yeniden atama + çakışma), VM önceliği
    await js(main, `window.retrovm.setSettings({ lastVersion: '0.9.0' }).then(() => location.reload()); 0`); await sleep(4500);
    await shot(main, '88-guncellendi-bildirimi.png');
    await js(main, `document.querySelector('.notice-bubble [data-a=open]').click(); 0`); await sleep(700);
    await shot(main, '89-neler-yeni.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true })); 0`); await sleep(700);
    await js(main, `document.querySelector('#shortcuts .sc-row[data-id=ostore] [data-edit]').click(); 0`); await sleep(200);
    await js(main, `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })); 0`); await sleep(300);
    await shot(main, '90-kisayol-cakisma.png');
    await js(main, `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, shiftKey: true })); 0`); await sleep(600);
    await shot(main, '91-kisayollar.png');
    console.log('SC', JSON.stringify((await js(main, 'window.retrovm.getSettings()')).shortcuts), JSON.stringify(await js(main, `[...document.querySelectorAll('#dropdowns .key[data-sc=ostore]')].map(k=>k.textContent)`)));
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'K', ctrlKey: true, shiftKey: true })); 0`); await sleep(900);
    console.log('OSTORE-ACILDI', await js(main, `!!document.querySelector('#ostore')`));
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 11'), 1); 0`); await sleep(700);
    await js(main, `const s = document.querySelector('select[data-k=priority]'); s.value = 'yuksek'; s.dispatchEvent(new Event('change', { bubbles: true })); s.scrollIntoView(); 0`); await sleep(400);
    await shot(main, '92-vm-onceligi.png');
    await js(main, `window.retrovm.setSettings({ shortcuts: {} }); 0`);
  }
  if (plan.includes('g1')) {
    // Q153 zamanlama, Q154 disk sınırı/uyarısı, Q156 önizleme, Q176 disk boyutu
    const w11 = store.list().find((v) => v.name === 'Windows 11');
    store.update(w11.id, { schedule: { autostart: false, rules: [{ time: '20:00', days: [6, 7], action: 'start', then: 'save', after: 90 }, { time: '09:00', days: [1, 2, 3, 4, 5], action: 'snapshot', keep: 5 }] } });
    await js(main, `location.reload()`); await sleep(3000);
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 11'), 8); 0`); await sleep(800);
    await shot(main, '93-zamanlama-sonra-kaydet.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); 0`); await sleep(1200);
    await js(main, `const el = document.querySelector('.vm-icon[data-id="' + __rv.vms.find(v=>v.name==='İpucu Alpine' || v.name==='Alpine Linux').id + '"]'); el.dispatchEvent(new MouseEvent('mouseenter')); 0`); await sleep(1200);
    await shot(main, '94-vm-onizleme.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); document.querySelectorAll('#vmPeek').forEach(x=>x.remove()); __rv.openDesktopPrefs(); 0`); await sleep(500);
    await js(main, `const i = document.querySelector('#dlim'); i.value = 1; i.dispatchEvent(new Event('change')); i.scrollIntoView(); 0`); await sleep(1500);
    await shot(main, '95-disk-siniri.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); window.retrovm.setSettings({ diskLimitGB: 0.1 }).then(() => __rv.startVM(__rv.vms.find(v=>v.name==='FreeDOS'))); 0`); await sleep(2500);
    await shot(main, '96-disk-uyarisi.png');
    await js(main, `document.querySelectorAll('.modal-backdrop').forEach(b=>b.remove()); window.retrovm.setSettings({ diskLimitGB: 0 }); 0`); await sleep(300);
  }
  if (plan.includes('g2')) {
    // Q165 son açılanlar, Q159 masaüstü kısayolu + ISO bırakma vurgusu
    const ids = ['Windows 98 SE', 'FreeDOS', 'Alpine Linux'].map((n) => (store.list().find((v) => v.name === n) || {}).id).filter(Boolean);
    await js(main, `window.retrovm.setSettings({ recent: ${JSON.stringify(ids)}, desktopAliases: [{ id: ${JSON.stringify(ids[0])}, x: 700, y: 520 }, { id: ${JSON.stringify(ids[1])}, x: 800, y: 520 }] }).then(() => location.reload()); 0`); await sleep(3500);
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); document.querySelector('#menubar .menu[data-menu=dosya]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); 0`); await sleep(600);
    await shot(main, '97-son-acilanlar.png');
    await js(main, `document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); document.querySelectorAll('.dropdown.show').forEach(d=>d.classList.remove('show')); __rv.openManager(); 0`); await sleep(900);
    await js(main, `[...document.querySelectorAll('.vm-icon')].find(e => e.querySelector('.label').textContent === 'Alpine Linux').classList.add('drop-iso'); 0`); await sleep(300);
    await shot(main, '98-iso-birak-ve-kisayol.png');
  }
  if (plan.includes('g3')) {
    // Q164 renkli/iç içe klasörler, Q187 filtreler, Q177 çöp kutusu, Q166 ayar geçmişi
    const byName = (n) => store.list().find((v) => v.name === n);
    store.update(byName('FreeDOS').id, { group: 'Oyun/DOS' });
    await js(main, `window.retrovm.setSettings({ groups: ['İş', 'Oyun', 'Oyun/DOS', 'Oyun/Windows 9x'], groupColors: { 'Oyun': '#e07a3f', 'Oyun/DOS': '#4cae4c', 'İş': '#4a8fe0' }, desktopAliases: [] }).then(() => location.reload()); 0`); await sleep(3500);
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager('Oyun'); 0`); await sleep(900);
    await shot(main, '99-renkli-ic-ice-klasorler.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); 0`); await sleep(700);
    await js(main, `const f = document.querySelector('.vm-filter[data-f=os]'); f.value = 'linux'; f.dispatchEvent(new Event('change')); 0`); await sleep(500);
    await shot(main, '100-filtreler.png');
    // Ayar geçmişi: iki değişiklik kaydet
    const w98 = byName('Windows 98 SE');
    await js(main, `(async () => { const id = ${JSON.stringify(w98.id)}; await window.retrovm.updateVM(id, { ram: 128 }, { history: true }); await window.retrovm.updateVM(id, { ram: 256, cpus: 1, audio: 'sb16' }, { history: true }); })(); 0`); await sleep(800);
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); location.reload(); 0`); await sleep(3000);
    await js(main, `__rv.openSettings(__rv.vms.find(v=>v.name==='Windows 98 SE'), 1); setTimeout(() => document.querySelector('[data-hist-open]').click(), 600); 0`); await sleep(1500);
    await shot(main, '101-ayar-gecmisi.png');
    await js(main, `document.querySelectorAll('.modal-backdrop').forEach(b=>b.remove()); document.querySelectorAll('.window').forEach(w=>w.remove()); 0`);
    // Çöp kutusu: bir klon oluşturup çöpe at
    const cl = await store.clone(byName('Mac OS 9.2').id, 'Eski Deneme');
    await js(main, `location.reload(); 0`); await sleep(3000);
    await js(main, `window.retrovm.deleteVM(${JSON.stringify(cl.id)}, { trash: true }).then(() => { document.querySelector('#trashIcon').dispatchEvent(new MouseEvent('dblclick')); }); 0`); await sleep(1500);
    await shot(main, '102-cop-kutusu.png');
    console.log('TRASH', JSON.stringify(store.trashList().map((x) => x.name)));
  }
  if (plan.includes('g4')) {
    // Q158 tuş gönder, Q185 ses, Q175 ağ kablosu, Q186 çözünürlük, Q157 saat
    const tv = store.list().find((v) => v.name === 'İpucu Alpine');
    store.update(tv.id, { audio: 'hda', volume: 60, tipsDone: true, isoAskFor: tv.iso });
    await js(main, `window.retrovm.setSettings({ customKeys: [{ label: 'Ctrl+Alt+F3', keys: ['ctrl', 'alt', 'f3'] }] }); 0`);
    ctx.openVmWindow(tv.id); await sleep(+(process.env.RETROVM_BOOTWAIT || 15000));
    const vw = ctx.vmWindows.get(tv.id); vw.setSize(860, 640); await sleep(800);
    await js(vw, `document.querySelector('.tbtn[data-t=cad]').click(); 0`); await sleep(500);
    await shot(vw, '103-tus-gonder.png');
    await js(vw, `document.querySelectorAll('.dropdown.show').forEach(d=>d.remove()); document.querySelector('#led-snd').click(); 0`); await sleep(500);
    await shot(vw, '104-ses-duzeyi.png');
    await js(vw, `document.querySelectorAll('.vol-panel').forEach(d=>d.remove()); document.querySelector('#led-net').click(); 0`); await sleep(400);
    await js(vw, `[...document.querySelectorAll('.dropdown.show .item')].find(i => /kablo/i.test(i.textContent)).dispatchEvent(new MouseEvent('mouseup')); 0`); await sleep(1200);
    await js(vw, `document.querySelector('#led-net').click(); 0`); await sleep(400);
    await shot(vw, '105-ag-kablosu.png');
    console.log('LINK', JSON.stringify(ctx.runner ? ctx.runner.info(tv.id) : null));
    await js(vw, `document.querySelectorAll('.dropdown.show').forEach(d=>d.remove()); document.querySelector('#status').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 600 })); 0`); await sleep(300);
    await js(vw, `[...document.querySelectorAll('.dropdown.show .item')].find(i => /Çözünürlük/.test(i.textContent)).dispatchEvent(new MouseEvent('mouseup')); 0`); await sleep(500);
    await shot(vw, '106-cozunurluk.png');
    await js(vw, `document.querySelectorAll('.dropdown.show').forEach(d=>d.remove()); 0`);
    main.focus(); await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 98 SE'), 1); 0`); await sleep(600);
    await js(main, `const d = document.querySelector('input[data-k=clockDate]'); d.value = '1999-12-31'; d.dispatchEvent(new Event('change', { bubbles: true })); 0`); await sleep(400);
    await shot(main, '107-saat-tarih.png');
  }
  if (plan.includes('g5')) {
    // Q180 açılış logosu, Q179 filtreler, Q183 grafikler
    const w98 = store.list().find((v) => v.name === 'Windows 98 SE');
    store.update(w98.id, { iso: '', floppy: null, bootFloppy: false, display: { ...(w98.display || {}), filter: '' } });
    ctx.openVmWindow(w98.id); const vw0 = () => ctx.vmWindows.get(w98.id);
    for (let i = 0; i < 40; i++) { await sleep(250); const st = ctx.runner.info(w98.id); if (st && st.state === 'running') break; }
    vw0().setSize(860, 640); await sleep(1700);
    await shot(vw0(), '108-acilis-logosu.png');
    await sleep(6000);
    const vw = vw0();
    await js(vw, `document.querySelector('.tbtn[data-t=crt]').click(); 0`); await sleep(400);
    await shot(vw, '109-filtre-menusu.png');
    await js(vw, `[...document.querySelectorAll('.dropdown.show .item')].find(i => /gelişmiş/.test(i.textContent)).dispatchEvent(new MouseEvent('mouseup')); 0`); await sleep(700);
    await shot(vw, '110-crt-gelismis.png');
    await js(vw, `document.querySelector('.tbtn[data-t=crt]').click(); setTimeout(() => [...document.querySelectorAll('.dropdown.show .item')].find(i => /Game Boy/.test(i.textContent)).dispatchEvent(new MouseEvent('mouseup')), 300); 0`); await sleep(900);
    await shot(vw, '111-gameboy.png');
    main.focus(); await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openActivityMonitor(); 0`); await sleep(+(process.env.RETROVM_AMWAIT || 45000));
    await shot(main, '112-etkinlik-grafikleri.png');
    await js(vw, `document.querySelector('.tbtn[data-t=crt]').click(); setTimeout(() => [...document.querySelectorAll('.dropdown.show .item')][0].dispatchEvent(new MouseEvent('mouseup')), 300); 0`); await sleep(600);
  }
  if (plan.includes('g6')) {
    // Q190 hızlı sihirbaz + ISO tanıma, Q167 şablonlar, Q184 tur, Q195 menü çubuğu, Q196 otomatik tema
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.startTour(); 0`); await sleep(900);
    await shot(main, '113-tanitim-turu.png');
    await js(main, `document.querySelector('.tour [data-t=next]').click(); 0`); await sleep(700);
    await shot(main, '114-tanitim-turu-2.png');
    await js(main, `document.querySelector('.tour [data-t=skip]').click(); __rv.openQuickWizard({ iso: ${JSON.stringify(process.env.RETROVM_ISO || '')} }); 0`); await sleep(1500);
    await js(main, `const s = document.querySelector('#qTpl'); s.value = 'oyun98'; s.dispatchEvent(new Event('change')); 0`); await sleep(300);
    await shot(main, '115-hizli-sihirbaz.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openWizard(0, { full: true }); setTimeout(() => { const s = document.querySelector('#wTpl'); s.focus(); }, 300); 0`); await sleep(900);
    await shot(main, '116-sihirbaz-sablon.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); 0`); await sleep(4000);
    const ib = await js(main, `[document.querySelector('#mbRun').textContent, document.querySelector('#mbCpu').style.height, document.querySelector('#mbNet').className]`);
    console.log('MENUBAR', JSON.stringify(ib));
    await shot(main, '117-menu-cubugu.png');
  }
  if (plan.includes('g7')) {
    // Q173 USB sorusu, Q174 gamepad, Q172 pano, Q188 notlar, Q192 yedek
    const tv = store.list().find((v) => v.name === 'İpucu Alpine');
    ctx.openVmWindow(tv.id); await sleep(+(process.env.RETROVM_BOOTWAIT || 8000));
    const vw = ctx.vmWindows.get(tv.id); vw.setSize(860, 640); await sleep(600);
    vw.webContents.send('usb:new', { vendorId: '0781', productId: '5567', name: 'SanDisk Cruzer Blade' }); await sleep(800);
    await shot(vw, '118-usb-sorusu.png');
    await js(vw, `document.querySelectorAll('.modal-backdrop').forEach(b=>b.remove()); 0`);
    await js(vw, `document.querySelector('#status').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 600 })); setTimeout(() => [...document.querySelectorAll('.dropdown.show .item')].find(i => /Gamepad/.test(i.textContent)).dispatchEvent(new MouseEvent('mouseup')), 300); 0`); await sleep(1000);
    await shot(vw, '119-gamepad.png');
    await js(vw, `document.querySelectorAll('.modal-backdrop').forEach(b=>b.remove()); 0`);
    vw.webContents.send('pano:in', { type: 'dosya', files: ['rapor.docx', 'ekran.png', 'notlar.txt'] }); await sleep(700);
    await shot(vw, '120-pano-dosya.png');
    await js(vw, `document.querySelectorAll('.modal-backdrop').forEach(b=>b.remove()); 0`);
    main.focus();
    store.update(tv.id, { notesHtml: '<b>Kurulum notları</b><ul><li>root parolası: kasada</li><li>setup-alpine → <i>sys</i></li></ul>', notes: 'Kurulum notları' });
    await js(main, `location.reload(); 0`); await sleep(3000);
    await js(main, `__rv.openInfo(__rv.vms.find(v=>v.name==='İpucu Alpine')); setTimeout(() => document.querySelector('.note-tools [data-shot]').click(), 500); 0`); await sleep(1800);
    await shot(main, '121-bicimli-notlar.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); window.retrovm.setSettings({ autoBackup: { enabled: true, folder: '/home/kullanici/RetroVM Yedekleri', day: 7, time: '20:00', keep: 3, vms: 'all' } }).then(() => { location.reload(); }); 0`); await sleep(3000);
    await js(main, `__rv.openDesktopPrefs(); setTimeout(() => document.querySelector('#abOn').scrollIntoView(), 300); 0`); await sleep(900);
    await shot(main, '122-otomatik-yedek.png');
    await js(main, `window.retrovm.setSettings({ autoBackup: { enabled: false } }); 0`);
  }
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
    if (plan.includes('dbg')) { console.log('DBG', JSON.stringify(await js(vw, `[RVI18N.lang, document.documentElement.lang, document.querySelector('[data-t=pause] span').textContent, RVI18N.tr('Duraklat'), RVI18N.missing().slice(0,8)]`))); }
    if (plan.includes('pip')) {
      vw.webContents.send('vm:pip', true); vw.setAlwaysOnTop(true); vw.setBounds({ x: 860, y: 470, width: 400, height: 300 }); await sleep(800);
      const disp = require('electron').screen.getPrimaryDisplay().bounds;
      main.setBounds({ x: 0, y: 0, width: disp.width, height: disp.height }); main.focus(); vw.showInactive(); vw.moveTop(); await sleep(600);
      const img = await main.webContents.capturePage(); const pipImg = await vw.webContents.capturePage();
      fs.writeFileSync(path.join(out, '52a-pip-pencere.png'), pipImg.toPNG()); fs.writeFileSync(path.join(out, '52b-pip-arka.png'), img.toPNG()); console.log('SHOT 52 pip');
      vw.webContents.send('vm:pip', false); vw.setAlwaysOnTop(false); vw.setSize(860, 640); await sleep(400);
    }
    if (plan.includes('leds')) { vw.focus(); await js(vw, `document.querySelector('#led-cd').click(); 0`); await sleep(500); await shot(vw, '46-durum-cubugu-led.png');
      await js(vw, `document.dispatchEvent(new MouseEvent('mousedown')); window.__vm.showCrash('qemu-system-x86_64: terminating on signal 11', () => {}); 0`); await sleep(600); await shot(vw, '47-cokme-ekrani.png');
      await js(vw, `document.querySelector('#msgOverlay').classList.remove('show'); 0`); }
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
  if (plan.includes('media')) {
    const vw = ctx.vmWindows.get(alp.id); vw.focus();
    const menu = async (label) => { await js(vw, `document.querySelector('.tbtn[data-t=rec]').click()`); await sleep(300); await js(vw, `[...document.querySelectorAll('.dropdown .item')].find(i=>i.textContent.includes(${JSON.stringify(label)})).dispatchEvent(new MouseEvent('mouseup')); 0`); };
    await js(vw, `document.querySelector('.tbtn[data-t=rec]').click()`); await sleep(400); await shot(vw, '24-kayit-menusu.png');
    await js(vw, `document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`); await sleep(200);
    await menu('Ekran görüntüsü'); await sleep(1500); await shot(vw, '25-ekran-goruntusu-kaydedildi.png');
    await js(vw, `document.querySelector('.modal-backdrop [data-v=ok]').click()`); await sleep(300);
    await menu('Video kaydını'); await sleep(3500); await shot(vw, '26-video-kaydediliyor.png');
    await menu('durdur'); await sleep(2500); await js(vw, `(document.querySelector('.modal-backdrop [data-v=ok]')||{click(){}}).click()`); await sleep(300);
    await menu('GIF kaydını'); await sleep(2500); await menu('durdur'); await sleep(6000);
    await js(vw, `(document.querySelector('.modal-backdrop [data-v=ok]')||{click(){}}).click()`); await sleep(300);
  }
  if (plan.includes('enc')) {
    ctx.openVmWindow(gizli.id); await sleep(1500);
    const gw = ctx.vmWindows.get(gizli.id); gw.setSize(860, 640); await sleep(500);
    await shot(gw, '27-sifreli-parola.png');
    await js(gw, `document.querySelector('[data-in=pw]').value='kae-labs-42'; document.querySelector('.modal-backdrop [data-v=ok]').click(); 0`);
    await sleep(12000); await shot(gw, '28-sifreli-acildi.png');
  }
  if (plan.includes('sched')) {
    main.focus();
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openSettings(__rv.vms.find(v=>v.name==='Windows 11'), 8).then(w => { w.querySelector('[data-act=addrule]').click(); setTimeout(() => { w.querySelector('[data-act=addrule]').click(); setTimeout(() => { const sel = w.querySelectorAll('select[data-k$=action]'); sel[1].value='acpi'; sel[1].dispatchEvent(new Event('change',{bubbles:true})); const t = w.querySelectorAll('input[type=time]'); t[1].value='18:00'; t[1].dispatchEvent(new Event('input',{bubbles:true})); }, 200); }, 200); }); 0`);
    await sleep(1500); await shot(main, '29-zamanlama.png');
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openWizard(2).then(w => { const c = w.querySelector('#wEnc'); c.checked = true; c.dispatchEvent(new Event('change',{bubbles:true})); w.querySelector('#wPw').value='parola123'; w.querySelector('#wPw2').value='parola123'; }); 0`);
    await sleep(1000); await shot(main, '30-sihirbaz-sifreleme.png');
  }
  if (plan.includes('lang')) {
    for (const [code, file] of (process.env.RETROVM_LANGS || 'en:40-dil-en.png').split(',').map((x) => x.split(':'))) {
      main.focus();
      await js(main, `window.retrovm.setSettings({ lang: '${code}' }).then(() => location.reload()); 0`); await sleep(3200);
      await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); __rv.openWizard(0); 0`); await sleep(900);
      await shot(main, file);
    }
    await js(main, `window.retrovm.setSettings({ lang: 'tr' }); 0`);
  }
  if (plan.includes('fp')) {
    main.focus();
    await js(main, `window.retrovm.setSettings({ lang: 'he' }); 0`); await sleep(1500);
    await shot(main, '41-ibranice-free-palestine.png');
    await js(main, `const s = document.querySelector('#free-palestine select'); s.value = 'tr'; s.dispatchEvent(new Event('change')); 0`); await sleep(1500);
    await js(main, `window.RVUI.freePalestine('bir-kez'); 0`); await sleep(800);
    await shot(main, '42-sistem-ibranice-bir-kez.png');
    await js(main, `document.querySelector('#free-palestine button').click(); 0`); await sleep(300);
  }
  if (plan.includes('collect')) await require('./collect-strings')(ctx, { main, js, alp, gizli });
  if (plan.includes('plugins')) {
    main.focus();
    const dist = path.join(__dirname, '..', 'dist', 'eklentiler');
    const okDialog = `(document.querySelector('.modal-backdrop [data-v=ok]')||{click(){}}).click(); 0`;
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); window.RVPlugins.installFile(${JSON.stringify(path.join(dist, 'kaelabs.calisan-makineler-1.0.0.rvplugin'))}); 0`);
    await sleep(1200); await shot(main, '31-eklenti-izin.png');
    await js(main, okDialog); await sleep(1500); await js(main, okDialog); await sleep(300);
    await js(main, `window.RVPlugins.installFile(${JSON.stringify(path.join(dist, 'kaelabs.amber-fosfor-1.0.0.rvplugin'))}); 0`);
    await sleep(800); await js(main, okDialog); await sleep(1500); await js(main, okDialog); await sleep(300);
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openStore(); 0`); await sleep(4000);
    await shot(main, '33-magaza.png');
    await js(main, `document.querySelector('#store [data-cat=yuklu]').click(); 0`); await sleep(800);
    await shot(main, '32-magaza-yuklu.png');
    await sleep(2500); // eklenti korumalı alanda başlasın
    await js(main, `document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); window.retrovm.pluginMenus().then(ms => { const m = ms.find(x => x.pluginId === 'kaelabs.calisan-makineler'); if (m) window.retrovm.pluginCommand(m.pluginId, m.cmdId); }); 0`);
    await sleep(2500); await shot(main, '34-eklenti-paneli.png');
    await js(main, `document.querySelector('[data-menu=eklentiler]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); 0`); await sleep(500);
    await shot(main, '34b-eklentiler-menusu.png');
    await js(main, `document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); window.retrovm.setSettings({ theme: 'eklenti-kaelabs-amber-fosfor' }).then(() => { document.querySelectorAll('.window').forEach(w=>w.remove()); __rv.openManager(); __rv.openWizard(0); }); 0`);
    await sleep(1800); await shot(main, '35-amber-tema.png');
    await js(main, `window.retrovm.setSettings({ theme: 'platinum' }); 0`); await sleep(300);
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
