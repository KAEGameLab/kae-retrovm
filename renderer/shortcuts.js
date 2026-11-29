// Klavye kısayolları (Q151): varsayılanlar, kullanıcı atamaları (settings.shortcuts) ve eşleştirme.
// Kısayol biçimi: "Ctrl+Shift+N", "Delete", "F1"; VM "ana tuşu" bir tuş kodudur (ör. "ControlRight").
(() => {
  const ACTIONS = [
    { id: 'yeni', label: 'Yeni sanal makine', def: 'Ctrl+N', where: 'main' },
    { id: 'baslat', label: 'Seçili makineyi başlat', def: 'Ctrl+B', where: 'main' },
    { id: 'ayarlar', label: 'Seçili makinenin ayarları', def: 'Ctrl+S', where: 'main' },
    { id: 'bilgi', label: 'Bilgi al', def: 'Ctrl+I', where: 'main' },
    { id: 'etkinlik', label: 'Etkinlik Monitörü', def: 'Ctrl+M', where: 'main' },
    { id: 'ara', label: 'Makinelerde ara', def: 'Ctrl+F', where: 'main' },
    { id: 'tercihler', label: 'Tercihler', def: 'Ctrl+,', where: 'main' },
    { id: 'ostore', label: 'OStore', def: 'Ctrl+O', where: 'main' },
    { id: 'sil', label: 'Çöp kutusuna at', def: 'Delete', where: 'main' },
    { id: 'yardim', label: 'Yardım', def: 'F1', where: 'main' },
    { id: 'kisayollar', label: 'Klavye kısayolları', def: 'Ctrl+/', where: 'main' },
    { id: 'birak', label: 'Klavye ve fareyi bırak (ana tuş)', def: 'ControlRight', where: 'vm', host: true },
    { id: 'tamekran', label: 'Tam ekran (ana tuş ile)', def: 'Ana tuş+F', where: 'vm', fixed: true },
    { id: 'zoom', label: 'Yakınlaştır / uzaklaştır', def: 'Ctrl+tekerlek', where: 'vm', fixed: true },
  ];
  const HOST_KEYS = [['ControlRight', 'Sağ Ctrl'], ['AltRight', 'Sağ Alt'], ['ControlLeft', 'Sol Ctrl'], ['MetaRight', 'Sağ Windows'], ['ScrollLock', 'Scroll Lock'], ['Pause', 'Pause']];
  let custom = {};
  const get = (id) => custom[id] || (ACTIONS.find((a) => a.id === id) || {}).def || '';
  const hostName = (code) => (HOST_KEYS.find((k) => k[0] === code) || [code, code])[1];
  function label(id) {
    const a = ACTIONS.find((x) => x.id === id); if (!a) return '';
    return a.host ? hostName(get(id)) : get(id);
  }
  /** Olaydan kısayol metni üret; yalnızca değiştirici tuşa basıldıysa null */
  function fromEvent(e) {
    if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return null;
    let k = e.key;
    if (k === ' ') k = 'Space';
    else if (k === 'ı') k = 'ı'; // Türkçe noktasız ı, I'dan ayrı tuştur
    else if (k.length === 1) k = k.toLocaleUpperCase('en');
    if (k === 'İ') k = 'I';
    // Shift yalnızca harf ve adlı tuşlarda sayılır (simgelerde Shift zaten karakteri değiştirir)
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && (k.length > 1 || /^[A-Z]$/.test(k)) && 'Shift', e.metaKey && 'Meta'].filter(Boolean);
    return [...mods, k].join('+');
  }
  /** Bu olay hangi eyleme karşılık geliyor (where: 'main' | 'vm') */
  function match(e, where = 'main') {
    const combo = fromEvent(e); if (!combo) return null;
    const a = ACTIONS.find((x) => x.where === where && !x.host && !x.fixed && get(x.id) === combo);
    return a ? a.id : null;
  }
  const isHostKey = (e) => e.code === get('birak');
  function set(map) { custom = { ...(map || {}) }; }
  /** Çakışma: aynı yerde aynı kısayolu kullanan başka eylem */
  function conflict(id, combo) {
    const a = ACTIONS.find((x) => x.id === id);
    const o = ACTIONS.find((x) => x.id !== id && x.where === a.where && !x.fixed && get(x.id) === combo);
    return o ? o.label : null;
  }
  window.RVKeys = { ACTIONS, HOST_KEYS, get, label, fromEvent, match, isHostKey, set, conflict, hostName };
})();
