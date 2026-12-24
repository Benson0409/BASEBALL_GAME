// 全程序化音效（WebAudio）
let ac, master, crowdG, crowdF, noiseBuf, vol = 0.7;
function init() {
  if (ac) return; ac = new (window.AudioContext || window.webkitAudioContext)(); const comp = ac.createDynamicsCompressor(); master = ac.createGain(); master.gain.value = vol; master.connect(comp).connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = b * 1.6; }
  const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true; crowdF = ac.createBiquadFilter(); crowdF.type = 'bandpass'; crowdF.frequency.value = 520; crowdF.Q.value = 0.55; crowdG = ac.createGain(); crowdG.gain.value = 0; n.connect(crowdF).connect(crowdG).connect(master); n.start();
}
const now = () => ac.currentTime;
function noise(t, dur, type, f, q, g, f2) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q; const a = ac.createGain(); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b).connect(a).connect(master); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02); }
function tone(t, f, dur, type, g, f2, atk = 0.004) { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + atk); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(a).connect(master); o.start(t); o.stop(t + dur + 0.02); }
const S = {
  hit(k = 0.6) { const t = now(); noise(t, 0.05, 'highpass', 1800, 0.7, 0.9 * k + 0.2); tone(t, 900 + 500 * k, 0.09, 'triangle', 0.7, 380); tone(t, 190, 0.13, 'sine', 0.8 * k + 0.2, 70); noise(t + 0.01, 0.22, 'bandpass', 2400, 1.2, 0.25 * k); },
  tip() { const t = now(); noise(t, 0.04, 'highpass', 2500, 0.7, 0.4); tone(t, 1500, 0.05, 'triangle', 0.25, 900); },
  whoosh() { noise(now(), 0.2, 'bandpass', 500, 1.4, 0.55, 1900); },
  mitt() { const t = now(); noise(t, 0.07, 'lowpass', 1500, 0.8, 1.0); tone(t, 230, 0.09, 'sine', 0.65, 85); }, glove() { const t = now(); noise(t, 0.05, 'lowpass', 1100, 0.8, 0.5); tone(t, 180, 0.06, 'sine', 0.35, 90); },
  bounce() { tone(now(), 120, 0.07, 'sine', 0.3, 60); }, wall() { const t = now(); tone(t, 95, 0.25, 'sine', 0.8, 45); noise(t, 0.12, 'lowpass', 500, 0.7, 0.6); },
  strike() { const t = now(); tone(t, 330, 0.12, 'sawtooth', 0.16, 250); tone(t + 0.09, 220, 0.2, 'sawtooth', 0.16, 150); }, ball() { tone(now(), 300, 0.14, 'triangle', 0.13, 240); }, out() { const t = now(); tone(t, 260, 0.1, 'square', 0.1); tone(t + 0.1, 195, 0.22, 'square', 0.1, 150); },
  ui() { tone(now(), 720, 0.05, 'triangle', 0.14, 900); }, move() { tone(now(), 520, 0.03, 'triangle', 0.08); }, confirm() { const t = now(); tone(t, 520, 0.08, 'triangle', 0.18); tone(t + 0.07, 780, 0.13, 'triangle', 0.18); }, back() { tone(now(), 460, 0.09, 'triangle', 0.14, 300); }, error() { tone(now(), 170, 0.18, 'square', 0.09, 120); }, meter() { tone(now(), 980, 0.04, 'square', 0.07); }, perfect() { const t = now(); [880, 1175, 1568].forEach((f, i) => tone(t + i * 0.05, f, 0.22, 'triangle', 0.17)); },
  run() { const t = now(); [523, 659, 784].forEach((f, i) => tone(t + i * 0.08, f, 0.25, 'square', 0.07)); },
  hr() { const t = now(); [392, 392, 392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => { const a = t + [0, 0.12, 0.24, 0.36, 0.52, 0.68, 0.84, 0.96, 1.1][i]; tone(a, f, i === 8 ? 0.9 : 0.16, 'square', 0.09); tone(a, f / 2, i === 8 ? 0.9 : 0.16, 'sawtooth', 0.06); }); },
  gem() { const t = now(); [659, 784, 988, 1319].forEach((f, i) => tone(t + i * 0.06, f, 0.3, 'triangle', 0.13)); }, firework() { const t = now(); noise(t, 0.5, 'lowpass', 700, 0.6, 0.7, 120); tone(t, 90, 0.3, 'sine', 0.5, 40); }, replay() { const t = now(); noise(t, 0.4, 'bandpass', 300, 1.5, 0.35, 3500); tone(t, 200, 0.35, 'sawtooth', 0.07, 900); },
  organ() { const t = now(); [[392, 0], [440, 0.17], [494, 0.34], [523, 0.51], [392, 0.8], [523, 0.97]].forEach(([f, d]) => { for (const m of [1, 2, 3]) tone(t + d, f * m, 0.18, 'sine', 0.09 / m, 0, 0.015); }); },
  // 特殊能力
  cast() { const t = now(); tone(t, 140, 0.5, 'sawtooth', 0.12, 900); noise(t, 0.5, 'bandpass', 300, 1.2, 0.4, 4200); for (const [i, f] of [523, 659, 784, 1047].entries()) tone(t + 0.12 + i * 0.05, f, 0.5, 'triangle', 0.12); tone(t + 0.14, 70, 0.5, 'sine', 0.8, 32); noise(t + 0.14, 0.45, 'lowpass', 900, 0.7, 0.8, 90); },
  sonic() { const t = now(); noise(t, 0.55, 'lowpass', 2600, 0.8, 1.1, 70); tone(t, 120, 0.4, 'sine', 0.9, 28); noise(t + 0.05, 0.3, 'highpass', 2500, 0.7, 0.4); },
  splat() { const t = now(); noise(t, 0.16, 'lowpass', 900, 1.4, 1.1, 200); tone(t, 180, 0.12, 'sine', 0.7, 60); noise(t + 0.1, 0.3, 'bandpass', 700, 2, 0.4, 260); },
  tick() { const t = now(); for (let i = 0; i < 4; i++) { tone(t + i * 0.22, i % 2 ? 900 : 1250, 0.05, 'square', 0.13); noise(t + i * 0.22, 0.02, 'highpass', 3000, 0.7, 0.3); } },
  spell() { const t = now(); [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => tone(t + i * 0.06, f, 0.6, 'sine', 0.09)); noise(t, 0.8, 'bandpass', 4200, 3, 0.16, 8000); },
  quake() { const t = now(); tone(t, 62, 0.7, 'sine', 1, 26); noise(t, 0.6, 'lowpass', 260, 0.8, 1.1, 50); },
  boom() { const t = now(); noise(t, 0.7, 'lowpass', 1500, 0.7, 1.2, 60); tone(t, 110, 0.5, 'sine', 1, 28); },
  warp() { const t = now(); tone(t, 220, 0.25, 'sine', 0.3, 2600); tone(t + 0.04, 330, 0.25, 'triangle', 0.18, 3200); noise(t + 0.18, 0.2, 'highpass', 3000, 0.8, 0.3); },
  gum() { const t = now(); for (let i = 0; i < 3; i++) tone(t + i * 0.11, 170 + i * 40, 0.12, 'sine', 0.5, 70 + i * 30); },
  rewind() { const t = now(); for (let i = 0; i < 12; i++) tone(t + i * 0.09, 1500 - i * 95, 0.07, 'sawtooth', 0.06, 500 + (i % 3) * 260); noise(t, 1.1, 'bandpass', 2600, 2.5, 0.25, 500); },
};
// 換局應援曲：鼓、拍手、貝斯與主旋律，13 拍組一段
let song = null;
S.cheer = () => {
  stopSong(); const out = master, g = ac.createGain(); g.gain.value = 0.85; g.connect(out); song = g; const t0 = now() + 0.05, b = 60 / 132, keep = master; master = g;
  try {
    const lead = [[0, 523], [0.5, 523], [1, 659], [1.5, 784], [2.5, 659], [3, 784], [4, 880], [4.5, 784], [5, 659], [6, 523], [6.5, 587], [7, 659], [8, 698], [8.5, 698], [9, 880], [9.5, 1047], [10.5, 880], [11, 784], [12, 988], [12.5, 880], [13, 784], [14, 1047]], bass = [131, 131, 175, 196];
    for (const [k, f] of lead) { tone(t0 + k * b, f, k === 14 ? 0.7 : b * 0.46, 'square', 0.055, 0, 0.008); tone(t0 + k * b, f * 1.5, b * 0.3, 'triangle', 0.035, 0, 0.008); }
    for (let i = 0; i < 16; i++) { const t = t0 + i * b; tone(t, bass[Math.floor(i / 4)], b * 0.8, 'triangle', 0.16, 0, 0.01); if (i % 2 === 0) tone(t, 150, 0.14, 'sine', 0.6, 45); else { noise(t, 0.1, 'bandpass', 1700, 0.9, 0.5); noise(t + 0.012, 0.09, 'bandpass', 1300, 0.9, 0.35); } noise(t + b / 2, 0.04, 'highpass', 6000, 0.7, 0.16); }
  } finally { master = keep; }
};
// 終結者登場：重低音心跳、失真和弦與急促鼓點
S.closer = () => {
  stopSong(); const g = ac.createGain(); g.gain.value = 0.9; g.connect(master); song = g; const t0 = now() + 0.05, b = 60 / 124, keep = master; master = g;
  try {
    for (let i = 0; i < 3; i++) { tone(t0 + i * 0.85, 62, 0.4, 'sine', 0.95, 34); tone(t0 + i * 0.85 + 0.2, 56, 0.35, 'sine', 0.7, 32); } noise(t0 + 1.2, 1.5, 'bandpass', 300, 1.2, 0.5, 4200);
    const s0 = t0 + 2.7, riff = [82.4, 82.4, 98, 82.4, 110, 98, 82.4, 73.4]; for (let i = 0; i < 14; i++) { const t = s0 + i * b; tone(t, 150, 0.16, 'sine', 0.75, 42); if (i % 2) noise(t, 0.14, 'bandpass', 1900, 0.8, 0.6); for (let k = 0; k < 2; k++) { const f = riff[(i * 2 + k) % 8]; for (const q of [1, 1.5, 2]) tone(t + k * b / 2, f * q, b * 0.44, 'sawtooth', 0.075, 0, 0.006); } for (let k = 0; k < 4; k++) noise(t + k * b / 4, 0.03, 'highpass', 7000, 0.7, 0.12); if (i >= 8) tone(t, [329.6, 392, 440, 493.9, 440, 659.3][i - 8], b * 0.95, 'square', 0.07, 0, 0.01); }
    tone(s0 + 14 * b, 82.4, 0.9, 'sawtooth', 0.16); tone(s0 + 14 * b, 55, 0.9, 'sine', 0.9, 30); noise(s0 + 14 * b, 0.9, 'lowpass', 3000, 0.7, 0.6, 200);
  } finally { master = keep; }
};
S.whistle = () => { const t = now(); for (const d of [0, 0.22]) { tone(t + d, 2350, 0.16, 'square', 0.05); tone(t + d, 2420, 0.16, 'square', 0.05); } };
// 打者應援曲：由球員編號產生固定旋律；中職日職走小號太鼓，美職走風琴搖滾
let band = null;
function compose(id) {
  let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const R = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; }; for (let i = 0; i < 4; i++) R();
  const mlb = /^(mlb|m\d|m-)/.test(id), scale = R() < 0.6 ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10], root = 392 * 2 ** ((Math.floor(R() * 7) - 4) / 12), F = d => root * 2 ** ((scale[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5)) / 12);
  const beats = [[1, 0, 1, 0, 1, 1, 1, 0], [1, 1, 0, 1, 1, 0, 1, 0], [1, 0, 0, 1, 1, 0, 1, 1], [1, 0, 1, 1, 0, 1, 1, 0]], A = beats[Math.floor(R() * 4)], B = beats[Math.floor(R() * 4)], line = (r, d) => r.map(on => { if (!on) return null; d = Math.max(-2, Math.min(7, d + Math.floor(R() * 5) - 2)); return d; }); const a1 = line(A, 2), a2 = line(B, 3), b1 = line(B, 5), end = [5, null, 5, null, 4, 2, 0, null], steps = [...a1, ...a2, ...a1, ...b1, ...a1, ...a2, ...b1, ...end]; return { id, mlb, steps: steps.map(d => (d === null ? null : F(d))), bass: [0, 0, 3, 2, 0, 0, 3, 0].map(d => F(d) / 4), dt: 60 / (mlb ? 116 + R() * 12 : 132 + R() * 20) / 2 };
}
function stopBand() { if (!band) return; const g = band.g; band = null; g.gain.cancelScheduledValues(now()); g.gain.setTargetAtTime(0, now(), 0.06); setTimeout(() => g.disconnect(), 500); }
function playBand() {
  const B = band, lim = now() + 0.18; if (B.t < now() - 0.3) B.t = now() + 0.05; const keep = master; master = B.g;
  try { while (B.t < lim) { const n = B.n % 64, bar = n >> 3, k = n % 8, t = B.t, f = B.s.steps[n], d = B.s.dt;
    if (f) { if (B.s.mlb) for (const m of [1, 2, 3, 4]) tone(t, f * m * 0.5, d * 0.95, 'sine', 0.13 / m, 0, 0.012); else { tone(t, f, d * 0.92, 'sawtooth', 0.06, 0, 0.014); tone(t, f * 1.004, d * 0.92, 'square', 0.035, 0, 0.014); } }
    if (k % 2 === 0) { tone(t, k === 0 ? 118 : 96, 0.2, 'sine', k === 0 ? 0.62 : 0.4, 48); noise(t, 0.05, 'lowpass', 500, 0.7, 0.3); } if (k === 2 || k === 6 || (bar === 7 && k > 3)) { noise(t, 0.08, 'bandpass', 1700, 0.9, 0.4); noise(t + 0.014, 0.07, 'bandpass', 1250, 0.9, 0.28); } if (k === 0) tone(t, B.s.bass[bar], d * 3.4, 'triangle', 0.17, 0, 0.01);
    if ((bar === 3 || bar === 7) && k === 6) for (const [q, w] of [[560, 0.7], [1050, 0.5]]) noise(t, 0.24, 'bandpass', q, 5, w); // 觀眾喊聲
    B.t += d; B.n++; } } finally { master = keep; }
}
function stopSong() { if (!song) return; const s = song; song = null; s.gain.setTargetAtTime(0, now(), 0.08); setTimeout(() => s.disconnect(), 600); }
let lvl = 0;
const SILENT = typeof location !== 'undefined' && /[?&]mute\b/.test(location.search); // 測試用：網址加 ?mute 就完全不出聲
export const audio = {
  ouen(key, id) { if (!ac || ac.state !== 'running') { if (!key) stopBand(); return; } if (!key) return stopBand(); if (band?.key !== key) { stopBand(); const g = ac.createGain(); g.gain.setValueAtTime(0, now()); g.gain.linearRampToValueAtTime(0.42, now() + 0.4); g.connect(master); band = { key, g, n: 0, t: now() + 0.25, s: compose(id) }; } playBand(); },
  stopSong,
  unlock() { if (SILENT) return; init(); if (ac.state === 'suspended') ac.resume(); }, play(n, a) { if (!ac || ac.state !== 'running' || !S[n]) return; try { S[n](a); } catch { /* 音效失敗不影響遊戲 */ } },
  setVolume(v) { vol = v; if (master) master.gain.value = v; }, get volume() { return vol; }, cheer(x) { lvl = Math.max(lvl, x); },
  update(dt, base) { if (!ac) return; lvl *= Math.exp(-0.55 * dt); crowdG.gain.setTargetAtTime(base + lvl * 0.42, now(), 0.12); crowdF.frequency.setTargetAtTime(480 + lvl * 700, now(), 0.15); }, mute(on) { if (ac) on ? ac.suspend() : ac.resume(); },
};
