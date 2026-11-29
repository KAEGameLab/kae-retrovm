// Güncelleme: GitHub Releases (KAEGameLab/kae-retrovm).
// Q150: kurulumlu sürüm yeni sürümü haber verir; kullanıcı "İndir ve yeniden başlat" derse
// electron-updater indirir ve kurar. Taşınabilir sürüm kendini güncelleyemez: indirme sayfasını açar.
'use strict';
const { app, ipcMain, shell } = require('electron');

const REPO = 'KAEGameLab/kae-retrovm';
const isPortable = () => !!process.env.PORTABLE_EXECUTABLE_DIR;

function newer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number); const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}
const wrap = (fn) => async (...a) => { try { return { ok: true, data: await fn(...a) }; } catch (e) { return { ok: false, error: e.message }; } };

/** GitHub'daki son sürümü oku: { version, name, notes } */
async function latestRelease() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const rel = await r.json();
  return { version: String(rel.tag_name || '').replace(/^v/, ''), name: rel.name || null, notes: rel.body || '' };
}

function init(mainWin, broadcast) {
  ipcMain.handle('update:openPage', () => shell.openExternal(`https://github.com/${REPO}/releases/latest`));
  if (!app.isPackaged) { // geliştirme: denetim yok
    ipcMain.handle('update:check', wrap(() => ({ dev: true })));
    ipcMain.handle('update:download', wrap(() => { throw new Error('Geliştirme sürümü'); }));
    return;
  }

  if (isPortable()) {
    const check = async () => { const rel = await latestRelease(); return newer(rel.version, app.getVersion()) ? { ...rel, portable: true } : {}; };
    ipcMain.handle('update:check', wrap(check));
    ipcMain.handle('update:download', wrap(() => shell.openExternal(`https://github.com/${REPO}/releases/latest`)));
    setTimeout(async () => { try { const r = await check(); if (r.version) broadcast('update:available', r); } catch { /* çevrimdışı */ } }, 8000);
    return;
  }

  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false; // Q150: kullanıcı onaylayınca indir
  autoUpdater.autoInstallOnAppQuit = true;
  let announced = null;
  autoUpdater.on('update-available', (info) => {
    if (announced === info.version) return; announced = info.version;
    broadcast('update:available', { version: info.version, name: info.releaseName || null, portable: false });
  });
  autoUpdater.on('download-progress', (p) => broadcast('update:progress', { percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => broadcast('update:ready', { version: info.version }));
  autoUpdater.on('error', () => { /* çevrimdışı veya sürüm yok: sessiz geç */ });
  ipcMain.handle('update:check', wrap(async () => {
    const r = await autoUpdater.checkForUpdates();
    const v = r && r.updateInfo && r.updateInfo.version;
    if (v && newer(v, app.getVersion())) { announced = v; return { version: v, name: r.updateInfo.releaseName || null, portable: false }; }
    return {};
  }));
  ipcMain.handle('update:download', wrap(async () => { await autoUpdater.downloadUpdate(); return true; }));
  ipcMain.handle('update:install', () => { autoUpdater.quitAndInstall(false, true); return true; });
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 8000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 6 * 3600 * 1000);
}

module.exports = { init, newer };
