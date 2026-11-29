// Korumalı alandaki eklentilere açılan RetroVM API'si (window.RetroVM). Node erişimi yoktur.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const listeners = {};
ipcRenderer.on('eklenti:olay', (e, type, payload) => (listeners[type] || []).forEach((fn) => { try { fn(payload); } catch (err) { console.error(err); } }));

contextBridge.exposeInMainWorld('RetroVM', {
  /** Eklentiler menüsüne komut ekler; tıklanınca on('komut') ile { id } gelir */
  menuEkle: (baslik) => ipcRenderer.invoke('eklenti:menu', baslik),
  /** Olay dinle: 'komut' (menü tıklaması), 'panel' (panelde data-komut tıklaması) */
  on: (type, fn) => { (listeners[type] ||= []).push(fn); },
  /** İzin: bildirim */
  bildirim: (baslik, metin) => ipcRenderer.invoke('eklenti:bildirim', baslik, metin),
  /** İzin: vm-oku */
  vmListe: () => ipcRenderer.invoke('eklenti:vmListe'),
  vmEkran: (id) => ipcRenderer.invoke('eklenti:vmEkran', id),
  /** İzin: vm-oku — her VM'in diskleri: { id, ad, diskler: [{ ad, bicim, sanal, gercek }], klasor } (bayt) */
  vmDiskler: () => ipcRenderer.invoke('eklenti:vmDiskler'),
  /** İzin: yedek — kullanıcıya klasör seçtirir (yol yalnızca gösterim içindir) */
  klasorSec: () => ipcRenderer.invoke('eklenti:klasorSec'),
  /** İzin: yedek — kapalı VM'i seçilen klasöre .retrovm olarak yedekler; dosya adını döner */
  vmYedekle: (id) => ipcRenderer.invoke('eklenti:vmYedekle', id),
  /** İzin: vm-kontrol */
  vmBaslat: (id) => ipcRenderer.invoke('eklenti:vm', 'baslat', id),
  vmKapat: (id) => ipcRenderer.invoke('eklenti:vm', 'kapat', id),
  vmDuraklat: (id) => ipcRenderer.invoke('eklenti:vm', 'duraklat', id),
  vmDevam: (id) => ipcRenderer.invoke('eklenti:vm', 'devam', id),
  /** Panel: güvenli (betiksiz) HTML gösterir; [data-komut] öğelerine tıklanınca on('panel') gelir. Aynı kimlikle çağrılırsa günceller. */
  panelAc: (kimlik, html, ayar) => ipcRenderer.invoke('eklenti:panel', kimlik, html, ayar),
  /** Eklentiye özel küçük ayar deposu */
  ayarOku: () => ipcRenderer.invoke('eklenti:ayarOku'),
  ayarYaz: (obj) => ipcRenderer.invoke('eklenti:ayarYaz', obj),
});
