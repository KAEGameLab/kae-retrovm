// Hesap modülü: Supabase uç noktalarını taklit eden küçük bir sunucuyla uçtan uca test
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { Account } = require('../src/account');

function fakeSupabase() {
  const st = { codes: {}, pkce: {}, sync: {}, ratings: [], profiles: {}, otp: {} };
  const user = (id, email, name) => ({ id, email, user_metadata: { full_name: name, avatar_url: 'https://example.com/a.png' }, app_metadata: { provider: email ? 'email' : 'google' } });
  const sess = (u) => ({ access_token: 'at-' + u.id + '-' + Date.now(), refresh_token: 'rt-' + u.id, expires_in: 3600, user: u });
  const tokens = {};
  const srv = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c; const j = body ? JSON.parse(body) : {};
    const u = new URL(req.url, 'http://x');
    const send = (code, obj, hdr = {}) => { res.writeHead(code, { 'Content-Type': 'application/json', ...hdr }); res.end(obj === undefined ? '' : JSON.stringify(obj)); };
    if (req.headers.apikey !== 'anon' && u.pathname !== '/auth/v1/authorize') return send(401, { message: 'no apikey' }); // tarayıcı anahtar göndermez
    const authUser = () => { const t = (req.headers.authorization || '').replace('Bearer ', ''); return tokens[t]; };
    const give = (u2) => { const s = sess(u2); tokens[s.access_token] = u2; return s; };
    if (u.pathname === '/auth/v1/authorize') {
      const code = crypto.randomBytes(8).toString('hex'); st.pkce[code] = u.searchParams.get('code_challenge');
      const to = new URL(u.searchParams.get('redirect_to')); to.searchParams.set('code', code);
      return send(302, undefined, { Location: to.toString() });
    }
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'pkce') {
      const want = st.pkce[j.auth_code]; const got = crypto.createHash('sha256').update(j.code_verifier).digest('base64url');
      if (!want || want !== got) return send(400, { error_description: 'bad verifier' });
      return send(200, give(user('u-google', '', 'Ayşe Yılmaz')));
    }
    if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'refresh_token') return send(200, give(user('u-google', '', 'Ayşe Yılmaz')));
    if (u.pathname === '/auth/v1/otp') { st.otp[j.email] = '123456'; return send(200, {}); }
    if (u.pathname === '/auth/v1/verify') { if (st.otp[j.email] !== j.token) return send(400, { msg: 'Token has expired or is invalid' }); return send(200, give(user('u-mail', j.email, ''))); }
    if (u.pathname === '/auth/v1/logout') return send(204);
    if (u.pathname === '/auth/v1/user' && req.method === 'PUT') { const au = authUser(); au.user_metadata = { ...au.user_metadata, ...j.data }; return send(200, au); }
    if (u.pathname === '/rest/v1/profiles') { const au = authUser(); if (!au || au.id !== j.id) return send(403, { message: 'RLS' }); st.profiles[j.id] = j; return send(201); }
    if (u.pathname === '/rest/v1/retrovm_sync' && req.method === 'POST') { const au = authUser(); if (!au || au.id !== j.user_id) return send(403, { message: 'RLS' }); st.sync[j.user_id] = j; return send(201); }
    if (u.pathname === '/rest/v1/retrovm_sync') { const au = authUser(); const id = u.searchParams.get('user_id').slice(3); return send(200, au && au.id === id && st.sync[id] ? [{ data: st.sync[id].data, updated_at: st.sync[id].updated_at }] : []); }
    if (u.pathname === '/rest/v1/plugin_ratings' && req.method === 'POST') { const au = authUser(); if (!au || au.id !== j.user_id) return send(403, { message: 'RLS' }); st.ratings = st.ratings.filter((r) => !(r.plugin_id === j.plugin_id && r.user_id === j.user_id)).concat(j); return send(201); }
    if (u.pathname === '/rest/v1/plugin_ratings') { const ids = (u.searchParams.get('plugin_id') || '').replace(/^in\.\(|\)$/g, '').split(',').map((x) => x.replace(/"/g, '')); return send(200, st.ratings.filter((r) => ids.includes(r.plugin_id))); }
    send(404, { message: 'yok ' + u.pathname });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, st, url: `http://127.0.0.1:${srv.address().port}` })));
}

test('hesap: Google (PKCE), e-posta kodu, eşitleme, puan, çıkış', async () => {
  const { srv, url } = await fakeSupabase();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rvhesap-'));
  const changes = [];
  // Tarayıcı yerine: yetkilendirme adresine git, yönlendirmeyi takip et (loopback'e kod gelir)
  const openExternal = async (u) => { const r = await fetch(u, { redirect: 'manual' }); await fetch(r.headers.get('location')); };
  const acc = new Account({ dir, config: { url, anonKey: 'anon' }, safeStorage: null, openExternal, onChange: (i) => changes.push(i) });
  try {
    assert.equal(acc.publicInfo().signedIn, false);
    const info = await acc.signInWithProvider('google');
    assert.equal(info.signedIn, true); assert.equal(info.name, 'Ayşe Yılmaz'); assert.equal(info.provider, 'google');
    assert.ok(!('access_token' in info), 'arayüze anahtar verilmez');
    // oturum diske yazıldı, yeniden yüklenince geri gelir
    assert.equal(new Account({ dir, config: { url, anonKey: 'anon' } }).publicInfo().signedIn, true);
    // eşitleme
    await acc.pushSync({ v: 1, settings: { theme: 'dark' }, vms: [] });
    const row = await acc.pullSync(); assert.equal(row.data.settings.theme, 'dark');
    // puan
    await acc.rate('kaelabs.amber-fosfor', 4, 'Güzel');
    const rt = await acc.ratings(['kaelabs.amber-fosfor', 'yok.eklenti']); assert.deepEqual(rt['kaelabs.amber-fosfor'], { avg: 4, count: 1 });
    await assert.rejects(acc.rate('kaelabs.amber-fosfor', 9), /1 ile 5/);
    // profil adı
    assert.equal((await acc.updateProfile({ name: 'Ayşe Y.', github: 'ayse-y' })).name, 'Ayşe Y.');
    await assert.rejects(acc.updateProfile({ name: 'x', github: 'kötü ad' }), /GitHub/);
    // çıkış
    assert.equal((await acc.signOut()).signedIn, false);
    assert.ok(!fs.existsSync(path.join(dir, 'hesap.json')));
    // e-posta: yanlış kod reddedilir, doğru kod girer
    await assert.rejects(acc.emailSendCode('gecersiz'), /e-posta/);
    await acc.emailSendCode('ali@example.com');
    await assert.rejects(acc.emailVerify('ali@example.com', '000000'), /invalid/);
    const m = await acc.emailVerify('ali@example.com', '123456');
    assert.equal(m.email, 'ali@example.com'); assert.equal(m.name, 'ali');
    assert.ok(changes.length >= 3);
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('hesap: sunucu ayarlanmamışsa açık hata', async () => {
  const acc = new Account({ dir: os.tmpdir(), config: {} });
  assert.equal(acc.publicInfo().configured, false);
  await assert.rejects(acc.signInWithProvider('google'), /ayarlanmamış/);
  assert.deepEqual(await acc.ratings(['a.b.c']), {});
});
