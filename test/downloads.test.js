// İndirici: kaldığı yerden devam (Range), SHA256 doğrulaması, bozuk dosyanın reddi, sürüm etiketi — yerel sunucuyla
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { download, versionOf } = require('../src/downloads');

const DATA = crypto.randomBytes(3 * 1024 * 1024 + 123);
const GOOD = crypto.createHash('sha256').update(DATA).digest('hex');

function server({ bad = false, noRange = false } = {}) {
  const hits = [];
  const srv = http.createServer((req, res) => {
    hits.push({ url: req.url, range: req.headers.range || null });
    if (req.url === '/iso/test-1.2.3-amd64.iso') {
      const m = /bytes=(\d+)-/.exec(req.headers.range || '');
      if (m && !noRange) {
        const start = +m[1];
        res.writeHead(206, { 'Content-Length': DATA.length - start, 'Content-Range': `bytes ${start}-${DATA.length - 1}/${DATA.length}` });
        return res.end(DATA.subarray(start));
      }
      res.writeHead(200, { 'Content-Length': DATA.length }); return res.end(DATA);
    }
    if (req.url === '/iso/SHA256SUMS') { res.writeHead(200); return res.end(`${bad ? 'f'.repeat(64) : GOOD}  test-1.2.3-amd64.iso\nabcdef  baska.iso\n`); }
    if (req.url === '/iso/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<a href="test-1.2.3-amd64.iso">iso</a> <a href="SHA256SUMS">sums</a>'); }
    res.writeHead(404); res.end();
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, hits, base: `http://127.0.0.1:${srv.address().port}` })));
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rvdl-'));

test('yarım dosyadan devam eder ve SHA256 ile doğrular', async () => {
  const { srv, hits, base } = await server(); const dir = tmp();
  try {
    fs.writeFileSync(path.join(dir, 'test-1.2.3-amd64.iso.part'), DATA.subarray(0, 1000000)); // önceden yarım kalmış
    const r = await download({ id: 't', name: 'T', url: `${base}/iso/test-1.2.3-amd64.iso`, sizeGB: 0.003 }, dir, null);
    assert.equal(r.verified, 'SHA256');
    assert.equal(r.version, '1.2.3');
    assert.ok(hits.some((h) => h.range === 'bytes=1000000-'), 'Range isteği gönderilmeli');
    assert.deepEqual(fs.readFileSync(r.file), DATA);
    assert.ok(!fs.existsSync(path.join(dir, 'test-1.2.3-amd64.iso.part')));
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('sunucu Range desteklemiyorsa baştan indirir', async () => {
  const { srv, base } = await server({ noRange: true }); const dir = tmp();
  try {
    fs.writeFileSync(path.join(dir, 'test-1.2.3-amd64.iso.part'), Buffer.alloc(5000, 7)); // yanlış içerik
    const r = await download({ id: 't', name: 'T', url: `${base}/iso/test-1.2.3-amd64.iso`, sizeGB: 0.003 }, dir, null);
    assert.equal(r.verified, 'SHA256');
    assert.deepEqual(fs.readFileSync(r.file), DATA);
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('özet eşleşmezse dosyayı siler ve hata verir', async () => {
  const { srv, base } = await server({ bad: true }); const dir = tmp();
  try {
    await assert.rejects(download({ id: 't', name: 'T', url: `${base}/iso/test-1.2.3-amd64.iso`, sizeGB: 0.003 }, dir, null), /Doğrulama başarısız/);
    assert.ok(!fs.existsSync(path.join(dir, 'test-1.2.3-amd64.iso')));
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('sürüm etiketi dosya adından çıkarılır', () => {
  assert.equal(versionOf('https://x/ubuntu-24.04.3-desktop-amd64.iso'), '24.04.3');
  assert.equal(versionOf('https://x/OpenBSD/8.0/amd64/install80.iso'), '8.0');
  assert.equal(versionOf('https://x/haiku-r1beta6-x86_64-anyboot.iso'), 'R1/beta6');
  assert.equal(versionOf('https://x/Fedora-Workstation-Live-45-1.4.x86_64.iso'), '45');
  assert.equal(versionOf('https://x/antiX-26.1_x64-full.iso/download'), '26.1');
});
