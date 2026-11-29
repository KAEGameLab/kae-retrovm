// Sistem tepsisi (Q98): ana pencere VM'ler çalışırken kapatılınca RetroVM tepside çalışmaya devam eder.
// Tepsi menüsünden pencere geri açılır, VM'ler başlatılır / kapatılır, uygulamadan çıkılır.
'use strict';
const { Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

/** Ana süreç için küçük çevirmen: arayüzle aynı renderer/i18n/<dil>.json dosyaları */
function makeT(lang) {
  let dict = {};
  if (lang && lang !== 'tr') {
    try { dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'i18n', `${lang}.json`), 'utf8')); } catch { /* yoksa İngilizce */
      try { dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'i18n', 'en.json'), 'utf8')); } catch { dict = {}; }
    }
  }
  const pats = Object.keys(dict).filter((k) => /\{\w+\}/.test(k)).map((k) => {
    const keys = []; const re = new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{(\w+)\\\}/g, (m, x) => { keys.push(x); return '([\\s\\S]+?)'; }) + '$');
    return { re, keys, v: dict[k] };
  });
  return (src, vars) => {
    const fill = (s) => s.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));
    if (dict[src] !== undefined) return fill(dict[src]);
    return fill(src);
  };
}

/** settings.lang + sistem dili → dil kodu (İbranice → İngilizce) */
function resolveLang(settingLang, locale) {
  const codes = ['tr', 'en', 'de', 'fr', 'es', 'pt-BR', 'it', 'nl', 'az', 'ar'];
  let l = settingLang && settingLang !== 'auto' ? settingLang : String(locale || 'en').replace('_', '-');
  if (/^(he|iw)\b/i.test(l)) return 'en';
  if (codes.includes(l)) return l;
  if (/^pt/i.test(l)) return 'pt-BR';
  const b = l.split('-')[0].toLowerCase();
  return codes.includes(b) ? b : 'en';
}

class RetroTray {
  /** opts: { iconPath, getLang(), listVMs() → [{id,name,state}], show(), openVM(id), acpi(id), save(id), quit() } */
  constructor(opts) {
    this.o = opts; this.tray = null; this.noticeShown = false;
  }
  create() {
    try {
      const img = nativeImage.createFromPath(this.o.iconPath).resize({ width: 16, height: 16 });
      this.tray = new Tray(img);
      this.tray.setToolTip('RetroVM');
      this.tray.on('click', () => this.o.show());
      this.tray.on('double-click', () => this.o.show());
      this.refresh();
      return true;
    } catch { this.tray = null; return false; } // tepsisi olmayan masaüstleri
  }
  refresh() {
    if (!this.tray) return;
    const t = makeT(this.o.getLang());
    const STATE = { running: t('Çalışıyor'), paused: t('Duraklatıldı'), saved: t('Kaydedildi'), off: t('Kapalı') };
    const vms = this.o.listVMs();
    const vmItems = vms.map((vm) => {
      const on = vm.state === 'running' || vm.state === 'paused';
      return {
        label: `${vm.name} — ${STATE[vm.state] || vm.state}`,
        submenu: on
          ? [{ label: t('Pencereyi göster'), click: () => this.o.openVM(vm.id) },
            { label: t('Kapatma sinyali gönder'), click: () => this.o.acpi(vm.id) },
            { label: t('Durumu kaydet'), click: () => this.o.save(vm.id) }]
          : [{ label: t('Başlat'), click: () => this.o.openVM(vm.id) }],
      };
    });
    const running = vms.filter((v) => v.state === 'running' || v.state === 'paused').length;
    // Q189: son açılanlar, tümünü duraklat/sürdür, bellek özeti
    const recent = (this.o.recent ? this.o.recent() : []).map((vm) => ({ label: vm.name, click: () => this.o.openVM(vm.id) }));
    const mem = this.o.memSummary ? this.o.memSummary() : null;
    const anyRunning = vms.some((v) => v.state === 'running'); const anyPaused = vms.some((v) => v.state === 'paused');
    const extra = [
      ...(recent.length ? [{ label: t('Son Açılanlar'), submenu: recent }] : []),
      ...(running ? [{ label: t('Tümünü duraklat'), enabled: anyRunning, click: () => this.o.pauseAll() }, { label: t('Tümünü sürdür'), enabled: anyPaused, click: () => this.o.resumeAll() }] : []),
      ...(mem ? [{ label: t('Bellek: {a} / {b} MB sanal makinelerde', { a: mem.usedMB, b: mem.totalMB }), enabled: false }] : []),
    ];
    this.tray.setToolTip(running ? `RetroVM — ${t('{a} sanal makine çalışıyor', { a: running })}` : 'RetroVM');
    this.tray.setContextMenu(Menu.buildFromTemplate([
      { label: t('RetroVM’i göster'), click: () => this.o.show() },
      { type: 'separator' },
      ...(vmItems.length ? vmItems : [{ label: t('Henüz sanal makine yok'), enabled: false }]),
      { type: 'separator' },
      ...(extra.length ? [...extra, { type: 'separator' }] : []),
      { label: t('Çıkış'), click: () => this.o.quit() },
    ]));
  }
  /** Pencere tepsiye gizlendiğinde bir kez bilgi ver */
  notifyHidden() {
    if (!this.tray || this.noticeShown) return;
    this.noticeShown = true;
    const t = makeT(this.o.getLang());
    const title = 'RetroVM'; const content = t('Sanal makineler çalışmaya devam ediyor. RetroVM saatin yanındaki simgede.');
    try {
      if (process.platform === 'win32') this.tray.displayBalloon({ title, content, iconType: 'info' });
      else { const { Notification } = require('electron'); if (Notification.isSupported()) new Notification({ title, body: content }).show(); }
    } catch { /* bildirim desteklenmiyor */ }
  }
  destroy() { if (this.tray) { this.tray.destroy(); this.tray = null; } }
}

module.exports = { RetroTray, makeT, resolveLang };
