// RetroVM — WebAudio ile anında üretilen retro sesler (ses dosyası yok, telif sorunu yok)
(() => {
  let ctx = null; let enabled = true;
  const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

  function tone(freq, dur, { type = 'square', vol = 0.06, at = 0, slide = 0 } = {}) {
    const c = ac(); const t = c.currentTime + at;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.04) {
    const c = ac(); const len = Math.floor(c.sampleRate * dur);
    const b = c.createBuffer(1, len, c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); const g = c.createGain(); g.gain.value = vol;
    s.buffer = b; s.connect(g).connect(c.destination); s.start();
  }

  const SOUNDS = {
    // Açılış akoru: kendi bestemiz (majör yedili arpej)
    // Q160: kısa özgün açılış sesi — yükselen üç nota, ardından yumuşak akor (kendi bestemiz)
    startup() { [392, 523.3, 659.3].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.025, at: i * 0.07 })); [261.6, 329.6, 392, 493.9].forEach((f, i) => tone(f, 1.5 - i * 0.1, { type: 'triangle', vol: 0.045, at: 0.24 + i * 0.03 })); tone(130.8, 1.7, { type: 'sine', vol: 0.06, at: 0.24 }); },
    open() { tone(520, 0.06, { slide: 1.6 }); },
    close() { tone(780, 0.06, { slide: 0.5 }); },
    click() { noise(0.015, 0.08); },
    boot() { tone(440, 0.08); tone(880, 0.12, { at: 0.09 }); },
    error() { tone(196, 0.18, { type: 'sawtooth', vol: 0.05 }); tone(185, 0.22, { type: 'sawtooth', vol: 0.05, at: 0.2 }); },
    trash() { noise(0.25, 0.06); tone(300, 0.2, { slide: 0.3, vol: 0.03 }); },
    snapshot() { noise(0.04, 0.12); tone(1200, 0.05, { at: 0.05, vol: 0.03 }); },
  };
  // Q194: eklenti ses paketleri — yalnızca sentez notaları
  let pack = null;
  function playPack(notes) {
    for (const [f, d, type, vol, at, slide] of notes) { if (type === 'noise') noise(d, vol); else tone(f, d, { type, vol, at, slide }); }
  }
  window.RVSound = {
    play(name) { if (!enabled) return; try { if (pack && pack[name]) return playPack(pack[name]); SOUNDS[name] && SOUNDS[name](); } catch { /* ses yoksa sessiz devam */ } },
    setPack(p) { pack = p ? p.sesler : null; },
    setEnabled(v) { enabled = !!v; },
  };
})();
