// RetroVM hesabı (Q113–Q115): Supabase ile Google / Microsoft / Apple / e-posta girişi, ayar eşitleme,
// eklenti mağazası profili (puan ve yorum) ve profil (ad + resim). Giriş isteğe bağlıdır.
//
// Güvenlik:
//  • Tarayıcıyla giriş: OAuth 2.0 PKCE + 127.0.0.1 üzerinde tek seferlik geri dönüş adresi (state denetimi, 5 dk zaman aşımı).
//  • E-posta: adrese 6 haneli tek kullanımlık kod gönderilir, uygulamada girilir (parola yok).
//  • Oturum anahtarları yalnızca ana süreçte durur; diske Electron safeStorage ile şifreli yazılır, arayüze hiç verilmez.
//  • Sunucu yapılandırması: anon anahtarı herkese açık bir anahtardır (Supabase tasarımı); veriler satır düzeyi güvenlik (RLS) ile korunur.
'use strict';
const crypto = require('crypto');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PROVIDERS = { google: 'google', microsoft: 'azure', apple: 'apple' };
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

class Account {
  /** opts: { dir, config: { url, anonKey }, safeStorage, openExternal, onChange } */
  constructor(opts) {
    this.o = opts;
    this.file = path.join(opts.dir, 'hesap.json');
    this.session = null; // { access_token, refresh_token, expires_at, user }
    this.load();
  }
  get configured() { const c = this.o.config || {}; return !!(c.url && c.anonKey); }
  base() { return String(this.o.config.url).replace(/\/+$/, ''); }

  // ---------- Oturum saklama ----------
  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      const ss = this.o.safeStorage;
      const txt = raw.enc && ss && ss.isEncryptionAvailable() ? ss.decryptString(Buffer.from(raw.enc, 'base64')) : raw.plain;
      this.session = txt ? JSON.parse(txt) : null;
    } catch { this.session = null; }
  }
  persist() {
    try {
      if (!this.session) { fs.rmSync(this.file, { force: true }); return; }
      const txt = JSON.stringify(this.session); const ss = this.o.safeStorage;
      const data = ss && ss.isEncryptionAvailable() ? { enc: ss.encryptString(txt).toString('base64') } : { plain: txt }; // şifreleme yoksa (bazı Linux masaüstleri) düz
      fs.writeFileSync(this.file, JSON.stringify(data), { mode: 0o600 });
    } catch { /* yazılamadıysa oturum yalnızca bellekte kalır */ }
  }
  setSession(s) {
    this.session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600), user: s.user } : null;
    this.persist();
    if (this.o.onChange) this.o.onChange(this.publicInfo());
  }

  /** Arayüze verilen bilgi: anahtar yok, yalnızca profil */
  publicInfo() {
    if (!this.session || !this.session.user) return { configured: this.configured, signedIn: false };
    const u = this.session.user; const m = u.user_metadata || {};
    return {
      configured: this.configured, signedIn: true, id: u.id, email: u.email || '',
      name: m.full_name || m.name || (u.email || '').split('@')[0] || 'RetroVM',
      avatar: /^https:\/\//.test(m.avatar_url || m.picture || '') ? (m.avatar_url || m.picture) : '',
      provider: (u.app_metadata && u.app_metadata.provider) || 'email',
    };
  }

  // ---------- HTTP ----------
  async req(method, p, { body, auth = false, headers = {}, query } = {}) {
    if (!this.configured) throw new Error('Hesap sunucusu ayarlanmamış.');
    if (auth) await this.ensureFresh();
    const url = new URL(this.base() + p); if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const r = await fetch(url, {
      method,
      headers: { apikey: this.o.config.anonKey, 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${this.session.access_token}` } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch { j = { message: txt }; }
    if (!r.ok) throw new Error((j && (j.error_description || j.msg || j.message || j.error)) || `HTTP ${r.status}`);
    return j;
  }
  async ensureFresh() {
    if (!this.session) throw new Error('Giriş yapılmamış.');
    if (this.session.expires_at - 60 > Date.now() / 1000) return;
    try { this.setSession(await this.req('POST', '/auth/v1/token', { query: { grant_type: 'refresh_token' }, body: { refresh_token: this.session.refresh_token } })); }
    catch (e) { this.setSession(null); throw new Error('Oturumun süresi doldu; yeniden giriş yapın.'); }
  }

  // ---------- Giriş: Google / Microsoft / Apple (tarayıcı + PKCE) ----------
  async signInWithProvider(name) {
    const provider = PROVIDERS[name]; if (!provider) throw new Error('Bilinmeyen giriş yöntemi');
    if (!this.configured) throw new Error('Hesap sunucusu ayarlanmamış.');
    const verifier = b64url(crypto.randomBytes(32));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const state = b64url(crypto.randomBytes(16));
    const { port, wait, close } = await this.loopback(state);
    try {
      const redirect = `http://127.0.0.1:${port}/auth/callback?st=${state}`;
      const u = new URL(this.base() + '/auth/v1/authorize');
      u.searchParams.set('provider', provider); u.searchParams.set('redirect_to', redirect);
      u.searchParams.set('code_challenge', challenge); u.searchParams.set('code_challenge_method', 's256');
      if (provider === 'azure') u.searchParams.set('scopes', 'email');
      await this.o.openExternal(u.toString());
      const code = await wait;
      this.setSession(await this.req('POST', '/auth/v1/token', { query: { grant_type: 'pkce' }, body: { auth_code: code, code_verifier: verifier } }));
      await this.ensureProfile();
      return this.publicInfo();
    } finally { close(); }
  }
  /** Tek seferlik yerel geri dönüş sunucusu (yalnızca 127.0.0.1) */
  loopback(state) {
    return new Promise((resolve, reject) => {
      let done; let fail;
      const wait = new Promise((a, b) => { done = a; fail = b; });
      const page = (title, text) => `<!doctype html><meta charset="utf-8"><title>RetroVM</title><body style="font:14px sans-serif;background:#5f6b9c;display:flex;height:100vh;margin:0;align-items:center;justify-content:center"><div style="background:#ddd;border:1px solid #000;box-shadow:3px 3px 0 #000;padding:24px 32px;text-align:center"><b>${title}</b><p>${text}</p></div>`;
      const srv = http.createServer((req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname !== '/auth/callback') { res.writeHead(404); res.end(); return; }
        const err = u.searchParams.get('error_description') || u.searchParams.get('error');
        const code = u.searchParams.get('code');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        if (u.searchParams.get('st') !== state) { res.end(page('Giriş reddedildi', 'Güvenlik denetimi başarısız oldu.')); fail(new Error('Güvenlik denetimi başarısız oldu (state).')); return; }
        if (err || !code) { res.end(page('Giriş yapılamadı', String(err || 'Kod gelmedi').replace(/[<>&]/g, ''))); fail(new Error(err || 'Giriş yapılamadı')); return; }
        res.end(page('Giriş tamamlandı', 'Bu sekmeyi kapatıp RetroVM’e dönebilirsiniz.'));
        done(code);
      });
      const timer = setTimeout(() => fail(new Error('Giriş zaman aşımına uğradı.')), 5 * 60 * 1000);
      const close = () => { clearTimeout(timer); try { srv.close(); } catch { /* yoksay */ } };
      srv.on('error', reject);
      srv.listen(0, '127.0.0.1', () => resolve({ port: srv.address().port, wait, close }));
    });
  }

  // ---------- Giriş: e-posta (tek kullanımlık kod) ----------
  async emailSendCode(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) throw new Error('Geçerli bir e-posta adresi girin.');
    await this.req('POST', '/auth/v1/otp', { body: { email, create_user: true } });
    return true;
  }
  async emailVerify(email, code) {
    if (!/^\d{6,8}$/.test(String(code || '').trim())) throw new Error('Kod 6 haneli olmalı.');
    this.setSession(await this.req('POST', '/auth/v1/verify', { body: { type: 'email', email, token: String(code).trim() } }));
    await this.ensureProfile();
    return this.publicInfo();
  }

  async signOut() {
    if (this.session) { try { await this.req('POST', '/auth/v1/logout', { auth: true }); } catch { /* yerelde yine de çık */ } }
    this.setSession(null);
    return this.publicInfo();
  }

  // ---------- Profil ----------
  async ensureProfile() {
    const p = this.publicInfo(); if (!p.signedIn) return;
    try { await this.req('POST', '/rest/v1/profiles', { auth: true, headers: { Prefer: 'resolution=merge-duplicates' }, body: { id: p.id, name: p.name, avatar_url: p.avatar || null } }); } catch { /* tablo yoksa profil yalnızca yerel */ }
  }
  async updateProfile({ name, github }) {
    const p = this.publicInfo(); if (!p.signedIn) throw new Error('Giriş yapılmamış.');
    const clean = String(name || '').trim().slice(0, 60);
    if (!clean) throw new Error('Ad boş olamaz.');
    const gh = String(github || '').trim();
    if (gh && !/^[A-Za-z0-9-]{1,39}$/.test(gh)) throw new Error('Geçersiz GitHub kullanıcı adı');
    await this.req('PUT', '/auth/v1/user', { auth: true, body: { data: { full_name: clean, github: gh || null } } }).then((u) => { this.session.user = u; this.persist(); });
    await this.req('POST', '/rest/v1/profiles', { auth: true, headers: { Prefer: 'resolution=merge-duplicates' }, body: { id: p.id, name: clean, github: gh || null, avatar_url: p.avatar || null } });
    if (this.o.onChange) this.o.onChange(this.publicInfo());
    return this.publicInfo();
  }

  // ---------- Ayar eşitleme ----------
  async pushSync(data) {
    const p = this.publicInfo(); if (!p.signedIn) throw new Error('Giriş yapılmamış.');
    await this.req('POST', '/rest/v1/retrovm_sync', { auth: true, headers: { Prefer: 'resolution=merge-duplicates' }, body: { user_id: p.id, data, updated_at: new Date().toISOString() } });
    return true;
  }
  async pullSync() {
    const p = this.publicInfo(); if (!p.signedIn) throw new Error('Giriş yapılmamış.');
    const rows = await this.req('GET', '/rest/v1/retrovm_sync', { auth: true, query: { user_id: `eq.${p.id}`, select: 'data,updated_at' } });
    return rows && rows[0] ? rows[0] : null;
  }

  // ---------- Eklenti mağazası: puan ve yorum ----------
  async ratings(pluginIds) {
    if (!this.configured || !pluginIds.length) return {};
    const ids = pluginIds.filter((x) => /^[a-z0-9][a-z0-9.-]{2,63}$/.test(x)).map((x) => `"${x}"`).join(',');
    if (!ids) return {};
    const rows = await this.req('GET', '/rest/v1/plugin_ratings', { query: { plugin_id: `in.(${ids})`, select: 'plugin_id,stars' } });
    const out = {};
    for (const r of rows || []) { const o = (out[r.plugin_id] ||= { sum: 0, n: 0 }); o.sum += r.stars; o.n++; }
    for (const k of Object.keys(out)) out[k] = { avg: Math.round((out[k].sum / out[k].n) * 10) / 10, count: out[k].n };
    return out;
  }
  async reviews(pluginId) {
    if (!this.configured) return [];
    return this.req('GET', '/rest/v1/plugin_ratings', { query: { plugin_id: `eq.${pluginId}`, select: 'stars,comment,created_at,profiles(name)', order: 'created_at.desc', limit: '50' } });
  }
  async rate(pluginId, stars, comment) {
    const p = this.publicInfo(); if (!p.signedIn) throw new Error('Puan vermek için giriş yapın.');
    const s = Math.round(Number(stars)); if (!(s >= 1 && s <= 5)) throw new Error('Puan 1 ile 5 arasında olmalı.');
    await this.req('POST', '/rest/v1/plugin_ratings', { auth: true, headers: { Prefer: 'resolution=merge-duplicates' }, body: { plugin_id: pluginId, user_id: p.id, stars: s, comment: String(comment || '').slice(0, 1000) || null } });
    return true;
  }
}

module.exports = { Account, PROVIDERS };
