// Uygulama kilidi (Q107): isteğe bağlı, RetroVM açılırken parola sorar.
// Parola saklanmaz; ayarlar.json'da yalnızca tuz + scrypt özeti durur. Diskleri korumak için disk şifrelemesi kullanılmalı.
'use strict';
const crypto = require('crypto');

const PARAMS = { N: 16384, r: 8, p: 1 };

/** Yeni kilit kaydı üret */
function makeLock(password) {
  if (typeof password !== 'string' || password.length < 4) throw new Error('Parola en az 4 karakter olmalı.');
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, PARAMS);
  return { v: 1, salt: salt.toString('base64'), hash: hash.toString('base64') };
}

/** Parola kilitle eşleşiyor mu (sabit süreli karşılaştırma) */
function checkLock(lock, password) {
  if (!lock || !lock.salt || !lock.hash) return true;
  if (typeof password !== 'string') return false;
  const want = Buffer.from(lock.hash, 'base64');
  const got = crypto.scryptSync(password, Buffer.from(lock.salt, 'base64'), want.length, PARAMS);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

module.exports = { makeLock, checkLock };
