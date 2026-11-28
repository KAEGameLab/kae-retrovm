// Otomatik güncelleme: GitHub Releases (KAEGameLab/kae-retrovm).
// Kurulumlu sürüm: electron-updater ile arka planda indirir, kullanıcıya "Yeniden başlat ve güncelle" sorar.
// Taşınabilir sürüm kendini güncelleyemez: yalnızca yeni sürümü haber verir ve indirme sayfasını açar.
'use strict';
const { app, ipcMain, shell } = require('electron');

const REPO = 'KAEGameLab/kae-retrovm';
const isPortable = () => !!process.env.PORTABLE_EXECUTABLE_DIR;

function newer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number); const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
}

function init(mainWin, broadcast) {
  if (!app.isPackaged) return; // geliştirme sırasında güncelleme kontrolü yok
  ipcMain.handle('update:openPage', () => shell.openExternal(`https://github.com/${REPO}/releases/latest`));

  if (isPortable()) {
    setTimeout(async () => {
      try {
        const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
        if (!r.ok) return;
        const rel = await r.json();
        if (newer(rel.tag_name, app.getVersion())) broadcast('update:available', { version: rel.tag_name.replace(/^v/, ''), portable: true, notes: rel.body || '' });
      } catch { /* çevrimdışı */ }
    }, 8000);
    return;
  }

  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (info) => broadcast('update:available', { version: info.version, portable: false }));
  autoUpdater.on('download-progress', (p) => broadcast('update:progress', { percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => broadcast('update:ready', { version: info.version }));
  autoUpdater.on('error', () => { /* çevrimdışı veya sürüm yok: sessiz geç */ });
  ipcMain.handle('update:install', () => { autoUpdater.quitAndInstall(false, true); return true; });
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 8000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 6 * 3600 * 1000);
}

module.exports = { init, newer };
