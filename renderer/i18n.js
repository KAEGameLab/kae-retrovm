// RetroVM çok dil desteği.
// Kaynak dil Türkçe: arayüzdeki Türkçe metinler anahtar olarak kullanılır, renderer/i18n/<dil>.json çevirileri içerir.
// Değişkenli cümleler "{ad}" yer tutucularıyla yazılır: "“{ad}” kapatılsın mı?" → "Shut down “{ad}”?"
// DOM'a eklenen her metin (pencere, diyalog, menü) MutationObserver ile otomatik çevrilir.
(() => {
  const LANGS = [
    ['tr', 'Türkçe'], ['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['pt-BR', 'Português (Brasil)'],
    ['it', 'Italiano'], ['nl', 'Nederlands'], ['pl', 'Polski'], ['ru', 'Русский'], ['uk', 'Українська'], ['cs', 'Čeština'],
    ['ro', 'Română'], ['hu', 'Magyar'], ['el', 'Ελληνικά'], ['sv', 'Svenska'], ['nb', 'Norsk'], ['da', 'Dansk'], ['fi', 'Suomi'],
    ['ar', 'العربية'], ['fa', 'فارسی'], ['az', 'Azərbaycanca'], ['hi', 'हिन्दी'], ['id', 'Bahasa Indonesia'], ['vi', 'Tiếng Việt'],
    ['th', 'ไทย'], ['ja', '日本語'], ['ko', '한국어'], ['zh-CN', '简体中文'], ['zh-TW', '繁體中文'],
  ];
  const RTL = new Set(['ar', 'fa']);
  let lang = 'tr';
  let exact = new Map();
  let patterns = []; // [{ re, keys, out }]
  const extra = {}; // eklenti dil paketleri: { dil: { kaynak: çeviri } }
  const originals = new WeakMap(); // metin düğümü → Türkçe asıl metin
  const attrOriginals = new WeakMap();
  const missing = new Set();

  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function compile(dict) {
    exact = new Map(); patterns = [];
    for (const [src, dst] of Object.entries(dict)) {
      if (src.startsWith('_') || typeof dst !== 'string' || !dst) continue;
      if (/\{\w+\}/.test(src)) {
        const keys = []; const re = new RegExp('^' + escRe(src).replace(/\\\{(\w+)\\\}/g, (m, k) => { keys.push(k); return '([\\s\\S]+?)'; }) + '$');
        patterns.push({ re, keys, out: dst, len: src.length });
      } else exact.set(src, dst);
    }
    patterns.sort((a, b) => b.len - a.len);
  }
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] !== undefined ? vars[k] : m));

  /** Tek bir metni çevir (bilinmiyorsa olduğu gibi döner) */
  function tr(text) {
    if (!text || (lang === 'tr' && !exact.size && !patterns.length)) return text;
    const lead = text.match(/^\s*/)[0]; const trail = text.match(/\s*$/)[0];
    const core = text.trim(); if (!core) return text;
    let out = exact.get(core);
    if (out === undefined) {
      for (const p of patterns) {
        const m = core.match(p.re);
        if (m) { const vars = {}; p.keys.forEach((k, i) => { vars[k] = tr(m[i + 1]); }); out = fill(p.out, vars); break; }
      }
    }
    if (out === undefined) { if (lang !== 'tr' && /[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(core)) missing.add(core); return text; }
    return lead + out + trail;
  }
  /** Kod içinden: t('“{ad}” kapatılsın mı?', { ad }) */
  function t(src, vars) {
    if (lang === 'tr' && !exact.size) return fill(src, vars);
    const d = exact.get(src);
    if (d !== undefined) return fill(d, vars);
    return tr(fill(src, vars));
  }

  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
  const ATTRS = ['title', 'placeholder', 'aria-label'];
  const applied = new WeakMap(); // düğüm → bizim yazdığımız son metin (kendi değişikliğimizi uygulamanınkinden ayırmak için)
  const appliedAttr = new WeakMap();
  function translateNode(node) {
    if (node.nodeType === 3) {
      const p = node.parentNode; if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest('[data-notr], .holder, .cmd-box'))) return;
      const cur = node.nodeValue;
      if (applied.get(node) !== cur) originals.set(node, cur); // ilk kez ya da uygulama metni değiştirdi
      const want = tr(originals.get(node));
      if (cur !== want) node.nodeValue = want;
      applied.set(node, want);
      return;
    }
    if (node.nodeType !== 1 || SKIP.has(node.nodeName) || node.hasAttribute('data-notr') || node.classList.contains('holder')) return;
    for (const at of ATTRS) {
      if (!node.hasAttribute(at)) continue;
      let a = attrOriginals.get(node); if (!a) { a = {}; attrOriginals.set(node, a); }
      let ap = appliedAttr.get(node); if (!ap) { ap = {}; appliedAttr.set(node, ap); }
      const cur = node.getAttribute(at);
      if (ap[at] !== cur) a[at] = cur;
      const want = tr(a[at]); if (cur !== want) node.setAttribute(at, want);
      ap[at] = want;
    }
    for (const c of node.childNodes) translateNode(c);
  }
  let observer = null;
  function observe() {
    if (observer) return;
    observer = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'childList') m.addedNodes.forEach(translateNode);
        else translateNode(m.target); // characterData / attributes: kendi yazdığımız değer ise translateNode hiçbir şey yapmaz
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  async function load(code) {
    if (code === 'tr') return {};
    try { const r = await fetch(`i18n/${code}.json`); if (r.ok) return r.json(); } catch { /* yoksa İngilizce */ }
    return {};
  }
  /** Dil seç; tüm DOM'u yeniden çevirir. code: 'auto' → sistem dili */
  async function setLang(code, systemLocale) {
    if (!code || code === 'auto') code = pick(systemLocale || navigator.language);
    lang = code;
    const dict = { ...(code === 'tr' ? {} : await load(code)), ...(extra[code] || {}) };
    compile(dict);
    document.documentElement.lang = code;
    document.documentElement.dir = RTL.has(code) ? 'rtl' : 'ltr';
    document.body && document.body.classList.toggle('rtl', RTL.has(code));
    translateNode(document.body);
    observe();
    return code;
  }
  /** Sistem dilinden en yakın desteklenen dili seç */
  function pick(locale = 'tr') {
    const l = String(locale).replace('_', '-');
    const codes = LANGS.map(([c]) => c);
    if (codes.includes(l)) return l;
    if (/^zh-(TW|HK|MO|Hant)/i.test(l)) return 'zh-TW';
    if (/^zh/i.test(l)) return 'zh-CN';
    if (/^pt/i.test(l)) return 'pt-BR';
    if (/^(nb|nn|no)\b/i.test(l)) return 'nb';
    const base = l.split('-')[0].toLowerCase();
    return codes.includes(base) ? base : 'en';
  }
  function addPack(code, dict) { extra[code] = { ...(extra[code] || {}), ...dict }; if (code === lang) setLang(lang); }

  window.RVI18N = { LANGS, RTL, t, tr, setLang, pick, addPack, get lang() { return lang; }, missing: () => [...missing] };
  window.t = t;
})();
