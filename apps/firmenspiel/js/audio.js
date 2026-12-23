// Alle Töne entstehen im Browser, es gibt keine Tondateien.
{
  let ac, out, sea;
  const start = () => { if (ac) { ac.state === 'suspended' && ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    out = ac.createGain(); out.gain.value = V.S.set.mute ? 0 : .5; out.connect(ac.destination);
    const len = ac.sampleRate * 4, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < len; i++) { l = l * .985 + (Math.random() * 2 - 1) * .015; d[i] = l * 6 * Math.min(1, i / 4e3, (len - i) / 4e3); }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), lfo = ac.createOscillator(), lg = ac.createGain(); sea = ac.createGain(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 620; sea.gain.value = .05; lfo.frequency.value = .11; lg.gain.value = .025; lfo.connect(lg).connect(sea.gain); s.connect(f).connect(sea).connect(out); s.start(); lfo.start(); };
  const tone = (f, t = 0, d = .18, v = .16, type = 'triangle', to) => { if (!ac || V.S.set.mute) return; const o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, a); to && o.frequency.exponentialRampToValueAtTime(to, a + d); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(v, a + .012); g.gain.exponentialRampToValueAtTime(.0008, a + d); o.connect(g).connect(out); o.start(a); o.stop(a + d + .03); };
  V.sfx = {
    start, mute(m) { if (out) out.gain.linearRampToValueAtTime(m ? 0 : .5, ac.currentTime + .1); }, sleep(z) { ac && (z ? ac.suspend() : ac.resume()); },
    tap: () => tone(420, 0, .07, .09), ok: () => { tone(660, 0, .1, .12); tone(880, .06, .14, .12); }, no: () => { tone(210, 0, .16, .12, 'sawtooth', 150); },
    pop: () => tone(520 + Math.random() * 260, 0, .09, .13, 'sine', 1100), win: s => [523, 659, 784, 1047].slice(0, 1 + s).forEach((f, i) => tone(f, i * .09, .34, .15)),
    coin: () => { tone(1250, 0, .06, .07); tone(1660, .05, .16, .07); }, build: () => [130, 164, 196, 262, 330].forEach((f, i) => { tone(f, i * .12, .3, .16, 'square', f * 1.01); tone(90, i * .12, .08, .2, 'sine', 50); }),
    big: () => [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * .11, 1.1, .12)), step: () => tone(150, 0, .04, .03, 'sine'),
  };
}
