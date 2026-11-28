// Paylaşılan klasörler için küçük, bağımlılıksız WebDAV sunucusu.
// Her çalışan VM için ayrı bir örnek açılır ve yalnızca 127.0.0.1'e bağlanır.
// QEMU "guestfwd" ile misafirdeki http://10.0.2.100/ adresini bu sunucuya yönlendirir;
// böylece her VM yalnızca kendi paylaşımlarını görür. Adres yapısı: /<paylaşımAdı>/<yol>
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const xmlEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

class WebDavServer {
  /** getShares() → [{ tag, path, readonly }] */
  constructor(getShares) { this.getShares = getShares; this.server = null; this.port = null; }

  async start(preferredPort = 0) {
    for (const port of [preferredPort, 0]) {
      try {
        await new Promise((resolve, reject) => {
          this.server = http.createServer((q, r) => this.handle(q, r).catch((e) => this.fail(r, 500, e.message)));
          this.server.once('error', reject);
          this.server.listen(port, '127.0.0.1', resolve);
        });
        this.port = this.server.address().port;
        return this.port;
      } catch { /* port doluysa rastgele port dene */ }
    }
    throw new Error('Paylaşım sunucusu başlatılamadı');
  }
  stop() { if (this.server) this.server.close(); }

  fail(res, code, msg = '') { if (!res.headersSent) { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); } res.end(msg); }

  /** URL'yi güvenli bir yerel yola çevir (dizin dışına çıkmayı engeller) */
  resolve(urlPath) {
    let parts;
    try { parts = decodeURIComponent(urlPath.split('?')[0]).split('/').filter(Boolean); } catch { return { level: 'forbidden' }; }
    if (parts.some((p) => p === '..' || p.includes('\\') || p.includes('\0'))) return { level: 'forbidden' };
    const [tag, ...rest] = parts;
    const shares = this.getShares() || [];
    if (!tag) return { level: 'root', shares };
    const share = shares.find((s) => s.tag === tag);
    if (!share) return { level: 'missing' };
    const base = path.resolve(share.path);
    const full = path.resolve(base, ...rest);
    if (full !== base && !full.startsWith(base + path.sep)) return { level: 'forbidden' };
    return { level: 'file', share, base, full, rel: rest.join('/'), prefix: `/${enc(tag)}` };
  }

  async handle(req, res) {
    res.setHeader('DAV', '1, 2');
    res.setHeader('MS-Author-Via', 'DAV');
    const t = this.resolve(req.url);
    const m = req.method;
    if (m === 'OPTIONS') { res.writeHead(200, { Allow: 'OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, PROPPATCH, MKCOL, COPY, MOVE, LOCK, UNLOCK' }); return res.end(); }
    if (t.level === 'forbidden') return this.fail(res, 403);
    if (t.level === 'missing') return this.fail(res, 404);
    if (t.level === 'root') {
      if (m === 'GET' || m === 'HEAD') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(m === 'HEAD' ? '' : t.shares.map((s) => s.tag).join('\n')); }
      if (m === 'LOCK' || m === 'UNLOCK') return this.fail(res, 405);
      if (m !== 'PROPFIND') return this.fail(res, 403, 'Kök klasör salt okunurdur');
      const entries = t.shares.map((s) => ({ href: `/${enc(s.tag)}/`, name: s.tag, dir: true, stat: null }));
      return this.multistatus(res, [{ href: '/', name: 'RetroVM', dir: true, stat: null }, ...(req.headers.depth === '0' ? [] : entries)]);
    }
    const ro = !!t.share.readonly;
    const writeOps = ['PUT', 'DELETE', 'MKCOL', 'MOVE', 'COPY', 'PROPPATCH'];
    if (ro && writeOps.includes(m)) return this.fail(res, 403, 'Salt okunur paylaşım');
    let st = null; try { st = await fs.promises.stat(t.full); } catch { /* yok */ }

    switch (m) {
      case 'PROPFIND': {
        if (!st) return this.fail(res, 404);
        const self = { href: t.prefix + (t.rel ? '/' + enc(t.rel) : '') + (st.isDirectory() ? '/' : ''), name: path.basename(t.full), dir: st.isDirectory(), stat: st };
        const list = [self];
        if (st.isDirectory() && req.headers.depth !== '0') {
          for (const name of await fs.promises.readdir(t.full)) {
            try {
              const s = await fs.promises.stat(path.join(t.full, name));
              list.push({ href: `${t.prefix}/${t.rel ? enc(t.rel) + '/' : ''}${encodeURIComponent(name)}${s.isDirectory() ? '/' : ''}`, name, dir: s.isDirectory(), stat: s });
            } catch { /* erişilemeyen dosyayı atla */ }
          }
        }
        return this.multistatus(res, list);
      }
      case 'GET': case 'HEAD': {
        if (!st) return this.fail(res, 404);
        if (st.isDirectory()) { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(m === 'HEAD' ? '' : (await fs.promises.readdir(t.full)).join('\n')); }
        res.writeHead(200, { 'Content-Length': st.size, 'Content-Type': 'application/octet-stream', 'Last-Modified': st.mtime.toUTCString() });
        if (m === 'HEAD') return res.end();
        return fs.createReadStream(t.full).pipe(res);
      }
      case 'PUT': {
        await fs.promises.mkdir(path.dirname(t.full), { recursive: true });
        await new Promise((resolve, reject) => { const w = fs.createWriteStream(t.full); req.pipe(w); w.on('finish', resolve); w.on('error', reject); });
        res.writeHead(st ? 204 : 201); return res.end();
      }
      case 'DELETE': {
        if (!st) return this.fail(res, 404);
        if (t.full === t.base) return this.fail(res, 403);
        await fs.promises.rm(t.full, { recursive: true, force: true });
        res.writeHead(204); return res.end();
      }
      case 'MKCOL': {
        if (st) return this.fail(res, 405);
        await fs.promises.mkdir(t.full);
        res.writeHead(201); return res.end();
      }
      case 'MOVE': case 'COPY': {
        if (!st) return this.fail(res, 404);
        const dest = req.headers.destination ? this.resolve(new URL(req.headers.destination, 'http://x').pathname) : null;
        if (!dest || dest.level !== 'file' || dest.share !== t.share) return this.fail(res, 502);
        const existed = fs.existsSync(dest.full);
        if (existed && req.headers.overwrite === 'F') return this.fail(res, 412);
        if (m === 'MOVE') await fs.promises.rename(t.full, dest.full);
        else await fs.promises.cp(t.full, dest.full, { recursive: true });
        res.writeHead(existed ? 204 : 201); return res.end();
      }
      case 'LOCK': {
        // Windows Gezgini yazmadan önce kilit ister; sahte ama geçerli bir kilit dönüyoruz.
        const token = 'opaquelocktoken:' + Date.now().toString(16) + '-' + Math.random().toString(16).slice(2);
        res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8', 'Lock-Token': `<${token}>` });
        return res.end(`<?xml version="1.0" encoding="utf-8"?><D:prop xmlns:D="DAV:"><D:lockdiscovery><D:activelock><D:locktype><D:write/></D:locktype><D:lockscope><D:exclusive/></D:lockscope><D:depth>0</D:depth><D:timeout>Second-3600</D:timeout><D:locktoken><D:href>${token}</D:href></D:locktoken></D:activelock></D:lockdiscovery></D:prop>`);
      }
      case 'UNLOCK': res.writeHead(204); return res.end();
      case 'PROPPATCH': return this.multistatus(res, [{ href: req.url, name: '', dir: false, stat: st }]);
      default: return this.fail(res, 405);
    }
  }

  multistatus(res, items) {
    const body = items.map((it) => {
      const s = it.stat;
      return `<D:response><D:href>${xmlEsc(it.href)}</D:href><D:propstat><D:prop>
<D:displayname>${xmlEsc(it.name)}</D:displayname>
<D:resourcetype>${it.dir ? '<D:collection/>' : ''}</D:resourcetype>
${!it.dir && s ? `<D:getcontentlength>${s.size}</D:getcontentlength><D:getcontenttype>application/octet-stream</D:getcontenttype>` : ''}
${s ? `<D:getlastmodified>${s.mtime.toUTCString()}</D:getlastmodified><D:creationdate>${s.birthtime.toISOString()}</D:creationdate>` : ''}
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
    }).join('');
    res.writeHead(207, { 'Content-Type': 'application/xml; charset=utf-8' });
    res.end(`<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">${body}</D:multistatus>`);
  }
}

module.exports = { WebDavServer };
