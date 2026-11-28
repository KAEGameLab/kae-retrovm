// Uygulama simgesini (B varyantı: ekranda "VM") PNG olarak üretir: build/icon.png (512) + build/icons/<boyut>.png
// Kullanım: node tools/make-icons.js   (Playwright gerekir, yalnızca geliştirme makinesinde)
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const root = path.join(__dirname, '..');
  const icons = fs.readFileSync(path.join(root, 'renderer', 'icons.js'), 'utf8');
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent(`<html><body style="margin:0;background:transparent"><div id="i"></div><script>${icons}</script></body></html>`);
  const svg = await p.evaluate(() => RVIcons.logoMark('app', 'vm'));
  fs.mkdirSync(path.join(root, 'build', 'icons'), { recursive: true });
  for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`);
    const out = size === 512 ? path.join(root, 'build', 'icon.png') : path.join(root, 'build', 'icons', `${size}x${size}.png`);
    await p.screenshot({ path: out, omitBackground: true });
  }
  await b.close();
  console.log('Simgeler üretildi: build/icon.png ve build/icons/');
})();
