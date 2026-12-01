/* Efeitos sonoros sintetizados com Web Audio (nenhum arquivo externo). */
(function () {
  let ctx = null;
  let enabled = true;
  let master = null;

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = "square", vol = 0.2, when = 0, slideTo = null) {
    const c = ac(); if (!c || !enabled) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol = 0.2, when = 0, filterFreq = 1200, type = "bandpass") {
    const c = ac(); if (!c || !enabled) return;
    const t = c.currentTime + when;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  const fx = {
    click() { tone(660, 0.05, "square", 0.08); },
    diceShake() {
      for (let i = 0; i < 9; i++) noise(0.04, 0.25, i * 0.06 + Math.random() * 0.02, 2500 + Math.random() * 2000);
    },
    diceLand() { noise(0.08, 0.35, 0, 1800); tone(220, 0.08, "triangle", 0.15); },
    crit() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, "square", 0.12, i * 0.08));
      tone(1568, 0.5, "triangle", 0.1, 0.32);
    },
    fumble() { tone(330, 0.25, "sawtooth", 0.15, 0, 110); tone(160, 0.4, "sawtooth", 0.12, 0.2, 60); },
    success() { tone(587, 0.1, "square", 0.1); tone(880, 0.18, "square", 0.1, 0.09); },
    fail() { tone(300, 0.15, "triangle", 0.15); tone(220, 0.25, "triangle", 0.15, 0.12); },
    swing() { noise(0.15, 0.3, 0, 900, "highpass"); },
    hit() { noise(0.12, 0.5, 0, 500, "lowpass"); tone(120, 0.12, "square", 0.2, 0, 60); },
    arrow() { tone(1400, 0.18, "sine", 0.08, 0, 500); noise(0.1, 0.15, 0, 3000, "highpass"); },
    magic() { tone(400, 0.35, "sine", 0.12, 0, 1600); tone(800, 0.35, "triangle", 0.06, 0.05, 2400); },
    hurt() { tone(200, 0.2, "sawtooth", 0.18, 0, 90); },
    heal() { [523, 659, 784, 988].forEach((f, i) => tone(f, 0.2, "sine", 0.1, i * 0.07)); },
    coin() { tone(988, 0.07, "square", 0.1); tone(1319, 0.2, "square", 0.1, 0.07); },
    item() { tone(660, 0.08, "triangle", 0.12); tone(990, 0.15, "triangle", 0.12, 0.08); },
    death() { tone(400, 0.6, "sawtooth", 0.12, 0, 50); noise(0.4, 0.2, 0.1, 400, "lowpass"); },
    levelup() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, "square", 0.1, i * 0.1)); },
    spawn() { tone(150, 0.3, "sawtooth", 0.1, 0, 300); },
    page() { noise(0.12, 0.12, 0, 4000, "highpass"); }
  };

  window.Sfx = {
    play(name) { try { if (enabled && fx[name]) fx[name](); } catch (e) { /* sem áudio */ } },
    unlock() { ac(); },
    setEnabled(v) { enabled = !!v; },
    get enabled() { return enabled; }
  };
})();
