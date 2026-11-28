// Renderer'a güvenli API köprüsü (contextIsolation açık)
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

async function call(ch, ...args) {
  const r = await ipcRenderer.invoke(ch, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
}
const on = (ch) => (fn) => { const l = (e, p) => fn(p); ipcRenderer.on(ch, l); return () => ipcRenderer.removeListener(ch, l); };

contextBridge.exposeInMainWorld('retrovm', {
  hostInfo: () => call('host:info'),
  profiles: () => call('profiles'),
  getSettings: () => call('settings:get'),
  setSettings: (s) => call('settings:set', s),
  listVMs: () => call('vm:list'),
  getVM: (id) => call('vm:get', id),
  createVM: (cfg) => call('vm:create', cfg),
  updateVM: (id, patch) => call('vm:update', id, patch),
  deleteVM: (id, opts) => call('vm:delete', id, opts),
  cloneVM: (id, name) => call('vm:clone', id, name),
  qemuCommand: (id) => call('vm:command', id),
  openVM: (id) => call('vm:open', id),
  startVM: (id, password) => call('vm:start', id, password),
  runInfo: (id) => call('vm:runinfo', id),
  pauseVM: (id) => call('vm:pause', id),
  resumeVM: (id) => call('vm:resume', id),
  resetVM: (id) => call('vm:reset', id),
  acpiShutdown: (id) => call('vm:acpi', id),
  powerOff: (id) => call('vm:poweroff', id),
  saveState: (id) => call('vm:savestate', id),
  usbAttach: (id, dev) => call('vm:usb', id, dev, true),
  usbDetach: (id, dev) => call('vm:usb', id, dev, false),
  changeIso: (id, file) => call('vm:iso', id, file),
  insertGuestAdditions: (id) => call('vm:guestAdditions', id),
  dropFiles: (id, files) => call('vm:drop', id, files),
  osCatalog: () => call('os:catalog'),
  downloadOS: (id) => call('os:download', id),
  cancelDownload: (id) => call('os:cancel', id),
  onDownload: on('os:progress'),
  scanVBox: () => call('vbox:scan'),
  importVBox: (proposal) => call('vbox:import', proposal),
  exportVM: (id, kind) => call('vm:export', id, kind),
  importVM: (file) => call('vm:import', file),
  onJob: on('job:progress'),
  onOpenFile: on('app:openFile'),
  onStats: on('vm:stats'),
  installCli: () => call('cli:install'),
  saveMedia: (id, ext, buf) => call('media:save', id, ext, buf),
  showMedia: (file) => call('media:show', file),
  setLoginItem: (on) => call('app:loginItem', on),
  onNotice: on('app:notice'),
  onUpdate: (fn) => { const offs = ['update:available', 'update:ready'].map((ch) => on(ch)((p) => fn(ch.split(':')[1], p))); return () => offs.forEach((o) => o()); },
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openReleases: () => ipcRenderer.invoke('update:openPage'),
  snapshot: (id, name, parent) => call('vm:snapshot', id, name, parent),
  sendThumb: (id, dataUrl) => call('vm:thumb', id, dataUrl),
  pickFile: (kind) => call('dialog:open', kind),
  openHelp: (topic) => call('shell:help', topic),
  win: (action) => ipcRenderer.send('win', action),
  quit: (mode) => call('app:quit', mode),
  onConfirmQuit: on('app:confirmQuit'),
  onRequestClose: on('vm:requestClose'),
  onState: on('vm:state'),
  onChanged: on('vm:changed'),
  onThumb: on('vm:thumb'),
  onSettings: on('settings'),
});
