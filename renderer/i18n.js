// RetroVM çok dil desteği.
// Kaynak dil Türkçe: arayüzdeki Türkçe metinler anahtar olarak kullanılır, renderer/i18n/<dil>.json çevirileri içerir.
// Değişkenli cümleler "{ad}" yer tutucularıyla yazılır: "“{ad}” kapatılsın mı?" → "Shut down “{ad}”?"
// DOM'a eklenen her metin (pencere, diyalog, menü) MutationObserver ile otomatik çevrilir.
(() => {
  // 10 dil (Q88). İbranice çeviri yok: listedeki 11. seçenek "Free Palestine" ekranını açar (Q89).
  const LANGS = [
    ['tr', 'Türkçe'], ['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'],
    ['pt-BR', 'Português (Brasil)'], ['it', 'Italiano'], ['nl', 'Nederlands'], ['az', 'Azərbaycanca'], ['ar', 'العربية'],
  ];
  const HEBREW = ['he', 'עברית'];
  const isHebrew = (l) => /^(he|iw)\b/i.test(String(l || '').replace('_', '-'));
  const RTL = new Set(['ar']);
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
    if (isHebrew(code)) code = 'en'; // ekranın arkasındaki arayüz İngilizce kalır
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
    const codes = LANGS.map(([c]) => c).concat(Object.keys(extra));
    if (isHebrew(l)) return 'en';
    if (codes.includes(l)) return l;
    if (/^pt/i.test(l)) return 'pt-BR';
    const base = l.split('-')[0].toLowerCase();
    return codes.includes(base) ? base : 'en';
  }
  /** Eklenti dil paketiyle gelen, listede olmayan diller de seçilebilir */
  function allLangs() {
    const known = new Set(LANGS.map(([c]) => c));
    const more = Object.keys(extra).filter((c) => !known.has(c) && !isHebrew(c)).map((c) => {
      let n = c; try { n = new Intl.DisplayNames([c], { type: 'language' }).of(c) || c; } catch { /* eski motor */ }
      return [c, n.charAt(0).toLocaleUpperCase(c) + n.slice(1)];
    });
    return [...LANGS, ...more];
  }
  function addPack(code, dict) { extra[code] = { ...(extra[code] || {}), ...dict }; if (code === lang) setLang(lang); }

  window.RVI18N = { LANGS, HEBREW, RTL, isHebrew, allLangs, t, tr, setLang, pick, addPack, get lang() { return lang; }, missing: () => [...missing] };
  window.t = t;
})();
