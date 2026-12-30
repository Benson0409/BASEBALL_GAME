import { makeBand, compose, songStep, songLen, songStyle, TRACKS, trackStep, anthemOf, anthemStep } from './music.js'; import { voice, load, ready, hasVoice } from './voice.js'; import * as own from './mysongs.js';
// 全程序化音效（WebAudio）
// 混音：音效分成手感、短旋律、爆炸、介面四軌，和音樂、觀眾一起進總線，最後用限幅器收尾。
// 爆炸類同時只留一個主角，短旋律不互疊並對齊音樂的拍點與調性，大聲的瞬間音樂自動讓開。
let ac, dst, sum, master, mus, duckG, mvol = 0.8, crowdG, crowdF, noiseBuf, vol = 0.7, at = 0, tr = 1; const bus = {};
const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
const comp = (th, knee, ratio, atk, rel) => { const c = ac.createDynamicsCompressor(); for (const [k, v] of Object.entries({ threshold: th, knee, ratio, attack: atk, release: rel })) c[k].value = v; return c; };
function init() {
  if (ac) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* 只有 iPhone 有：側邊切到靜音時也照樣出聲 */ } ac = new (window.AudioContext || window.webkitAudioContext)(); const me = ac; ac.onstatechange = () => { if (ac === me) wake(); }; const soft0 = ac.createWaveShaper(); soft0.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i / 1024 - 1) * 2, a = Math.abs(x); return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }); soft0.connect(ac.destination); master = gain(vol, gain(0.5, soft0)); // 最後一關柔和收住峰值，開到最大聲也不破音
 
  const limit = comp(-5, 0, 20, 0.002, 0.09), glue = comp(-18, 14, 2.4, 0.012, 0.22), mid = gain(0.56, limit); limit.connect(gain(1.2, master)); glue.connect(mid); sum = gain(1, glue); // 兩段壓縮都會自動補大音量，這裡扣回來
  for (const [k, v] of Object.entries({ foley: 0.8, sting: 1.15, ui: 1.35, vox: 1 })) bus[k] = gain(v, sum); bus.hits = gain(1.15, limit); /* 擊球與接球不經過整體壓縮，才會清脆 */ const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 5200; soft.connect(sum); bus.heavy = gain(0.46, soft); // 爆炸軌削掉刺耳的高頻
  duckG = gain(1, sum); mus = gain(mvol / 0.8, duckG); dst = bus.foley;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = b * 1.6; }
  // 觀眾聲：很多人同時聊天的錄音循環，兩份錯開速度才不會聽出重複；情緒高時變亮變大聲
  crowdG = gain(0, sum); crowdF = ac.createBiquadFilter(); crowdF.type = 'lowpass'; crowdF.frequency.value = 1500; crowdF.connect(crowdG); load(ac, 'walla', true).then(b => { if (b) for (const [r, v, o] of [[1, 0.8, 0], [0.91, 0.6, 3.7]]) { const n = ac.createBufferSource(); n.buffer = b; n.loop = true; n.playbackRate.value = r; n.connect(gain(v, crowdF)); n.start(0, o); } }); for (const k of ['roar', 'aww', 'ann1', 'ann2', 'ann3', 'ann4', 'oh', 'hey', 'anda', 'hrz', 'jy', 'kat', 'go']) load(ac, k);
}
const now = () => at || ac.currentTime;
function noise(t, dur, type, f, q, g, f2) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q; const a = ac.createGain(); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b).connect(a).connect(dst); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02); }
function tone(t, f, dur, type, g, f2, atk = 0.004) { f *= tr; if (f2) f2 *= tr; const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + atk); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(a).connect(dst); o.start(t); o.stop(t + dur + 0.02); }
const S = {
  // 擊球：瞬間的「鏘」＋木棒共鳴＋低頻力道，再加球場回聲；打得越扎實越亮、回聲越長
  hit(k = 0.6) {
    const t = now(); noise(t, 0.012, 'highpass', 3200, 0.7, 1.3 * k + 0.5); noise(t, 0.075, 'bandpass', 2300, 0.7, 2.6 * k + 0.6); for (const [f, d, g] of [[640, 0.09, 0.42], [1240, 0.14, 0.8], [2050, 0.11, 0.6], [3350, 0.07, 0.34]]) tone(t, f * (0.94 + k * 0.1), d, 'sine', g * (0.5 + k * 0.6), 0, 0.001);
    tone(t, 210, 0.1, 'sine', 0.35 * k + 0.2, 76, 0.002); for (const [d, g] of [[0.11, 0.2], [0.21, 0.11], [0.34, 0.055]]) { noise(t + d, 0.07, 'bandpass', 1700, 0.9, g * k * 1.6); tone(t + d, 1180, 0.06, 'sine', g * k * 0.6, 0, 0.002); }
  },
  tip() { const t = now(); noise(t, 0.03, 'highpass', 2600, 0.7, 0.55); tone(t, 1500, 0.045, 'sine', 0.32, 1100, 0.001); },
  whoosh() { noise(now(), 0.2, 'bandpass', 500, 1.4, 0.55, 1900); },
  // 進捕手手套：皮革的「啪」；k 依球速，快速球更響
  mitt(k = 0.7) { const t = now(); noise(t, 0.016, 'highpass', 1800, 0.7, 0.75 + k * 0.5); noise(t, 0.085, 'bandpass', 1350, 0.7, 2.6 + k * 1.6); noise(t + 0.004, 0.08, 'lowpass', 620, 0.8, 0.5); tone(t, 260, 0.09, 'sine', 0.5, 86, 0.002); for (const [d, g] of [[0.1, 0.26], [0.2, 0.12]]) noise(t + d, 0.06, 'bandpass', 950, 0.9, g * (0.5 + k)); }, glove() { const t = now(); noise(t, 0.014, 'highpass', 1700, 0.7, 0.5); noise(t, 0.05, 'bandpass', 950, 0.9, 1.0); tone(t, 220, 0.07, 'sine', 0.45, 88, 0.002); },
  bounce() { tone(now(), 120, 0.07, 'sine', 0.3, 60); }, wall() { const t = now(); tone(t, 95, 0.25, 'sine', 0.8, 45); noise(t, 0.12, 'lowpass', 500, 0.7, 0.6); },
  strike() { const t = now(); tone(t, 330, 0.12, 'sawtooth', 0.16, 250); tone(t + 0.09, 220, 0.2, 'sawtooth', 0.16, 150); }, ball() { tone(now(), 300, 0.14, 'triangle', 0.13, 240); }, out() { const t = now(); tone(t, 260, 0.1, 'square', 0.1); tone(t + 0.1, 195, 0.22, 'square', 0.1, 150); },
  // 按鈕：木頭輕敲加一點亮音，短而清楚
  tap() { const t = now(); tone(t, 660, 0.055, 'triangle', 0.34, 880, 0.002); tone(t, 1760, 0.03, 'sine', 0.12, 0, 0.001); noise(t, 0.012, 'highpass', 3000, 0.7, 0.16); },
  slide() { tone(now(), 990, 0.028, 'triangle', 0.13, 1100, 0.002); },
  ui() { tone(now(), 720, 0.05, 'triangle', 0.14, 900); }, move() { tone(now(), 520, 0.03, 'triangle', 0.08); }, confirm() { const t = now(); tone(t, 520, 0.08, 'triangle', 0.18); tone(t + 0.07, 780, 0.13, 'triangle', 0.18); }, back() { tone(now(), 460, 0.09, 'triangle', 0.14, 300); }, error() { tone(now(), 170, 0.18, 'square', 0.09, 120); }, meter() { tone(now(), 980, 0.04, 'square', 0.07); }, perfect() { const t = now(); [880, 1175, 1568].forEach((f, i) => tone(t + i * 0.05, f, 0.22, 'triangle', 0.17)); },
  run() { const t = now(); [523, 659, 784].forEach((f, i) => tone(t + i * 0.08, f, 0.25, 'square', 0.07)); },
  hr() { const t = now(); [392, 392, 392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => { const a = t + [0, 0.12, 0.24, 0.36, 0.52, 0.68, 0.84, 0.96, 1.1][i]; tone(a, f, i === 8 ? 0.9 : 0.16, 'square', 0.09); tone(a, f / 2, i === 8 ? 0.9 : 0.16, 'sawtooth', 0.06); }); },
  gem() { const t = now(); [659, 784, 988, 1319].forEach((f, i) => tone(t + i * 0.06, f, 0.3, 'triangle', 0.13)); }, firework() { const t = now(), k = 0.8 + Math.random() * 0.45; tone(t, 105 * k, 0.26, 'sine', 0.42, 46); noise(t, 0.3, 'lowpass', 620 * k, 0.6, 0.3, 140); for (let i = 0; i < 5; i++) noise(t + 0.2 + i * 0.07 + Math.random() * 0.03, 0.035, 'bandpass', 3000 * k, 1.5, 0.07); }, replay() { const t = now(); noise(t, 0.4, 'bandpass', 300, 1.5, 0.35, 3500); tone(t, 200, 0.35, 'sawtooth', 0.07, 900); },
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
  stopSong(); const g = ac.createGain(); g.gain.value = 0.85; g.connect(mus); song = g; const t0 = now() + 0.05, b = 60 / 132, keep = dst; dst = g;
  try {
    const lead = [[0, 523], [0.5, 523], [1, 659], [1.5, 784], [2.5, 659], [3, 784], [4, 880], [4.5, 784], [5, 659], [6, 523], [6.5, 587], [7, 659], [8, 698], [8.5, 698], [9, 880], [9.5, 1047], [10.5, 880], [11, 784], [12, 988], [12.5, 880], [13, 784], [14, 1047]], bass = [131, 131, 175, 196];
    for (const [k, f] of lead) { tone(t0 + k * b, f, k === 14 ? 0.7 : b * 0.46, 'square', 0.055, 0, 0.008); tone(t0 + k * b, f * 1.5, b * 0.3, 'triangle', 0.035, 0, 0.008); }
    for (let i = 0; i < 16; i++) { const t = t0 + i * b; tone(t, bass[Math.floor(i / 4)], b * 0.8, 'triangle', 0.16, 0, 0.01); if (i % 2 === 0) tone(t, 150, 0.14, 'sine', 0.6, 45); else { noise(t, 0.1, 'bandpass', 1700, 0.9, 0.5); noise(t + 0.012, 0.09, 'bandpass', 1300, 0.9, 0.35); } noise(t + b / 2, 0.04, 'highpass', 6000, 0.7, 0.16); }
  } finally { dst = keep; }
};
// 終結者登場：重低音心跳、失真和弦與急促鼓點
S.closer = () => {
  stopSong(); const g = ac.createGain(); g.gain.value = 0.9; g.connect(mus); song = g; const t0 = now() + 0.05, b = 60 / 124, keep = dst; dst = g;
  try {
    for (let i = 0; i < 3; i++) { tone(t0 + i * 0.85, 62, 0.4, 'sine', 0.95, 34); tone(t0 + i * 0.85 + 0.2, 56, 0.35, 'sine', 0.7, 32); } noise(t0 + 1.2, 1.5, 'bandpass', 300, 1.2, 0.5, 4200);
    const s0 = t0 + 2.7, riff = [82.4, 82.4, 98, 82.4, 110, 98, 82.4, 73.4]; for (let i = 0; i < 14; i++) { const t = s0 + i * b; tone(t, 150, 0.16, 'sine', 0.75, 42); if (i % 2) noise(t, 0.14, 'bandpass', 1900, 0.8, 0.6); for (let k = 0; k < 2; k++) { const f = riff[(i * 2 + k) % 8]; for (const q of [1, 1.5, 2]) tone(t + k * b / 2, f * q, b * 0.44, 'sawtooth', 0.075, 0, 0.006); } for (let k = 0; k < 4; k++) noise(t + k * b / 4, 0.03, 'highpass', 7000, 0.7, 0.12); if (i >= 8) tone(t, [329.6, 392, 440, 493.9, 440, 659.3][i - 8], b * 0.95, 'square', 0.07, 0, 0.01); }
    tone(s0 + 14 * b, 82.4, 0.9, 'sawtooth', 0.16); tone(s0 + 14 * b, 55, 0.9, 'sine', 0.9, 30); noise(s0 + 14 * b, 0.9, 'lowpass', 3000, 0.7, 0.6, 200);
  } finally { dst = keep; }
};
// 播報員：k＝1 一般、2 加長、3 滿貫、4 再見
S.ann = (k = 1) => { voice(ac, 'ann' + k, now(), dst, 1); };
S.roar = (g = 1) => { voice(ac, 'roar', now(), dst, g, 0.94 + Math.random() * 0.12); }; S.aww = () => { voice(ac, 'aww', now(), dst, 0.8); };
S.whistle = () => { const t = now(); for (const d of [0, 0.22]) { tone(t + d, 2350, 0.16, 'square', 0.05); tone(t + d, 2420, 0.16, 'square', 0.05); } };
// ---------- 音效排程 ----------
// b 軌道、g 音量、len 佔用秒數、p 重要性、gap 同一種聲音的最短間隔、q 對齊拍點（1＝八分音符、2＝十六分音符）、duck 播放時音樂剩幾成
const MIX = {
  hit: { b: 'hits', duck: 0.42, len: 0.4 }, ann: { b: 'vox', g: 1.1, duck: 0.3, len: 1.9, gap: 3 }, roar: { b: 'vox', g: 0.6, gap: 1.6 }, aww: { b: 'vox', g: 0.5, gap: 2 }, tip: { b: 'hits', g: 0.8 }, whoosh: { g: 0.7, gap: 0.12 }, mitt: { b: 'hits', g: 1, duck: 0.6, len: 0.14 }, glove: { b: 'hits', g: 0.72 }, bounce: { gap: 0.09 }, tick: { g: 0.7 }, warp: { g: 0.7 }, gum: { g: 0.8 }, replay: { g: 0.7 }, rewind: { g: 0.8, duck: 0.4, len: 1.1 }, whistle: {},
  wall: { b: 'heavy', p: 2, len: 0.25, g: 1.2 }, splat: { b: 'heavy', p: 2, len: 0.3 }, sonic: { b: 'heavy', p: 3, len: 0.45, duck: 0.55 }, quake: { b: 'heavy', p: 4, len: 0.6, duck: 0.5 }, boom: { b: 'heavy', p: 3, len: 0.55, duck: 0.55 }, cast: { b: 'heavy', p: 4, len: 0.42, g: 1.15, duck: 0.45 }, firework: { b: 'heavy', p: 1, len: 0.4, gap: 0.62, g: 0.8 },
  hr: { b: 'sting', p: 5, len: 2, q: 1, duck: 0.3 }, organ: { b: 'sting', p: 2, len: 1.15, q: 1, duck: 0.4 }, gem: { b: 'sting', p: 3, len: 0.45, q: 2, duck: 0.6 }, spell: { b: 'sting', p: 3, len: 0.8, q: 2, duck: 0.6, g: 0.8 }, run: { b: 'sting', p: 2, len: 0.4, q: 2, duck: 0.65 }, perfect: { b: 'sting', p: 2, len: 0.25, q: 2, duck: 0.75 }, out: { b: 'sting', p: 1, len: 0.3 }, strike: { b: 'sting', p: 1, len: 0.28 }, ball: { b: 'sting', p: 0, len: 0.14 },
  tap: { b: 'ui', g: 1.45, gap: 0.03 }, slide: { b: 'ui', gap: 0.06 }, ui: { b: 'ui' }, move: { b: 'ui' }, confirm: { b: 'ui' }, back: { b: 'ui', g: 1.6 }, error: { b: 'ui' }, meter: { b: 'ui' }, cheer: { p: 4, len: 7.6, song: 1 }, closer: { p: 4, len: 10.4, song: 1 },
};
const lane = {}, last = {}; let duckEnd = 0;
const fade = (g, t, k = 0.03, v = 0) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, k); };
// 音樂讓開一下再回來；連續幾個大聲音只壓一次，不會忽大忽小
function duck(t, len, v) { const e = Math.max(duckEnd, t + len); duckG.gain.cancelScheduledValues(t); duckG.gain.setTargetAtTime(v, t, 0.02); duckG.gain.setTargetAtTime(1, e, 0.28); duckEnd = e; }
function cue(name, a, wait = 0) {
  const M = MIX[name] || {}, b = M.b || 'foley', beat = band || thm || pre || ant; let t = ac.currentTime + wait, g = M.g ?? 1; tr = 1;
  if (M.gap && t - (last[name] ?? -9) < M.gap) return; if (b === 'sting' && lane.song && t < lane.song.end && (M.p || 0) < 5) return; // 應援曲正在演奏，不插進別的旋律
  if (M.q && beat && beat.g) { const d = beat.s.dt / M.q; t = beat.t - Math.floor((beat.t - t) / d) * d; tr = 2 ** (((((beat.s.pc ?? 0) + 6) % 12) - 6) / 12); }
  if (b === 'heavy' || b === 'sting') { const L = lane[b]; if (L && t < L.end) { if (b === 'sting' ? M.p < L.p : M.p <= L.p && t - L.t < 0.14) return; if (b === 'sting' || M.p > L.p) fade(L.g, t, 0.04, b === 'sting' ? 0 : 0.35); else g *= 0.5; } }
  last[name] = t; const n = gain(g, bus[b]), keep = dst; if (b === 'heavy' || b === 'sting') lane[b] = { t, end: t + M.len, p: M.p || 0, g: n }; if (M.song) lane.song = { end: t + M.len }; if (M.duck) duck(t, M.len, M.duck);
  dst = n; at = t; try { S[name](a); } finally { dst = keep; at = 0; tr = 1; }
}
// ---------- 樂曲排程：主題曲、應援曲、典禮共用 ----------
let ant = null, amb = null, band = null, want = null, tune = null, thm = null, pre = null, held = null;
const start = (vol, s, len, step, t = 0, n = 0) => { const T = Math.max(t, ac.currentTime + 0.12), g = ac.createGain(); g.gain.setValueAtTime(0, ac.currentTime); g.gain.setValueAtTime(vol, Math.max(ac.currentTime, T - 0.01)); g.connect(mus); return { g, B: makeBand(ac, g, noiseBuf, s.dt, (t, k, v, r, to) => { for (const q of [].concat(k)) if (q && ready(q)) return void voice(ac, q, t, to, v, r); }), n, t: T, s, len, step }; };
const stop = (q, t = 0, k = t ? 0.02 : 0.07) => { if (!q) return; const T = Math.max(t, ac.currentTime); if (q.src) { fade(q.g, T, k); q.src.stop(T + k * 7); setTimeout(() => q.g.disconnect(), (T - ac.currentTime + k * 7) * 1000 + 200); return; } fade(q.g, T, k); setTimeout(() => q.g.disconnect(), (T - ac.currentTime + k * 7) * 1000 + 200); };
// 提早排好 0.3 秒；畫面卡頓時跳過錯過的拍子、維持原本的節拍，不會把漏掉的音一次全倒出來
const run = q => { if (q.src) return; const n = ac.currentTime; if (q.t < n + 0.005) { const k = Math.ceil((n + 0.02 - q.t) / q.s.dt); q.n += k; q.t += k * q.s.dt; } while (q.t < n + 0.3) { q.step(q.B, q.n % q.len, q.t); q.t += q.s.dt; q.n++; } };
// 玩家自己放進來的音檔（只存在這台裝置）
const ownSong = (b, id, v, t = 0, from = 0) => { const T = Math.max(t, ac.currentTime + 0.05), g = gain(0, mus), n = ac.createBufferSource(); g.gain.setTargetAtTime(v, T, 0.05); n.buffer = b; n.loop = true; n.connect(g); n.start(T, from % b.duration); return { g, src: n, id, n: 0, t: T, from, s: { dt: 0.25 }, len: 1e9 }; };
const song4 = (p, v, t = 0, n = 0) => { const b = own.get(ac, p); if (b) return ownSong(b, p.id, v * 1.5, t, typeof n === 'number' ? n * 0.2 : 0); const s = compose(p); for (const k of [s.Q.name, s.Q.team]) if (k && hasVoice(k)) load(ac, k); return { ...start(v, s, songLen(s), (B, k, x) => songStep(B, s, k, x), t, n), id: p.id }; };
// 下一個整拍的時間：換歌時舊的停在拍上、新的從同一拍接上
const nextBeat = q => { let n = q.n, t = q.t; while (t - q.s.dt > ac.currentTime + 0.08) { t -= q.s.dt; n--; } while (n % 2) { t += q.s.dt; n++; } return t; };
const BGMV = { theme: 0.36, menu: 0.42, park: 0.4 }, left = {};
function bgmStep() {
  const id = want && !(lane.song && ac.currentTime < lane.song.end + 0.4) && !(want === 'park' && band) ? want : null; if (thm && tune === id) return;
  if (thm) { left[tune] = Math.floor(thm.n / 32) * 32 % thm.len; stop(thm, 0, id ? 0.25 : 0.14); thm = null; } if (!id) { tune = null; return; }
  tune = id; const T = TRACKS[id]; thm = start(BGMV[id], T, T.len, trackStep(id), ac.currentTime + 0.35, left[id] || 0);
}
function stopBand(k = 0.32) { if (band) held = { key: band.key, n: Math.ceil(band.n / 16) * 16 }; stop(band, 0, k); band = null; } // 慢慢收掉，不會突然沒聲音
let bandLv = 1; const BV = 0.42;
function stopSong() { lane.song = null; if (!song) return; const s = song; song = null; fade(s, ac.currentTime, 0.08); setTimeout(() => s.disconnect(), 600); }
let lvl = 0, plays = 0;
// 手機的聲音會被來電、鎖屏、切換 App 暫停，回來時要重新開啟，而且常常要等玩家碰一下螢幕才准。
// 狀態可能是 suspended，也可能是 iPhone 特有的 interrupted；偶爾還會顯示播放中、時間卻不走（frozen）
let seenT = 0, seenAt = 0, frozen = 0;
const hidden = () => typeof document !== 'undefined' && document.hidden;
function wake() { if (ac && !hidden() && ac.state !== 'running' && ac.state !== 'closed') ac.resume()?.catch?.(() => {}); }
function rebuild() { const old = ac; ac = null; ant = amb = band = thm = tune = pre = song = null; for (const o of [lane, last]) for (const k of Object.keys(o)) delete o[k]; duckEnd = seenT = seenAt = frozen = 0; try { old.close()?.catch?.(() => {}); } catch { /* 已經關閉 */ } init(); }
function watch() { const T = performance.now(); if (hidden() || ac.state !== 'running' || ac.currentTime !== seenT) { seenT = ac.currentTime; seenAt = T; frozen = 0; } else if (T - seenAt > 1500) frozen = 1; }
const SILENT = typeof location !== 'undefined' && /[?&]mute\b/.test(location.search); // 測試用：網址加 ?mute 就完全不出聲
export const audio = {
  // 打席應援曲；key 變了就換一首，lv 是音量（球打出去後繼續演奏，只是小聲一點）
  ouen(key, p, lv = 1) {
    if (!ac || ac.state !== 'running') { if (!key) band = null; return; } if (!key || !p) return stopBand();
    if (band?.key !== key) { const t = band ? nextBeat(band) : 0, was = !!band; stop(band, t, 0.16); band = song4(p, BV * lv, t ? t + 0.25 : 0, held?.key === key ? held.n % 80 : 0); band.key = key; bandLv = lv; if (was) held = null; }
    if (lv !== bandLv) { bandLv = lv; band.g.gain.cancelScheduledValues(ac.currentTime); band.g.gain.setTargetAtTime(BV * lv * (band.src ? 1.5 : 1), ac.currentTime, 0.28); } run(band);
  }, // 同一位打者會從剛才的段落接著唱
  // 典禮奏樂；傳 null 就停
  anthem(id) { stop(ant); ant = null; if (!id || SILENT || !ac) return; const A = anthemOf(id); ant = start(0.62, A, 1e9, (B, n, t) => anthemStep(B, A, n, t)); },
  // 雨聲與風聲
  ambient(kind, v = 0) { if (amb) { const a = amb; amb = null; a.g.gain.setTargetAtTime(0, ac.currentTime, 0.3); setTimeout(() => { a.s.stop(); a.g.disconnect(); }, 1500); } if (!ac || !['rain', 'gale'].includes(kind)) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = kind === 'rain' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'rain' ? 1500 : 330; f.Q.value = 0.5; g.gain.setValueAtTime(0, now()); g.gain.linearRampToValueAtTime(kind === 'rain' ? 0.05 : 0.1 + v * 0.004, now() + 1.2); if (kind === 'gale') { const o = ac.createOscillator(), k = ac.createGain(); o.frequency.value = 0.17; k.gain.value = 0.05; o.connect(k).connect(g.gain); o.start(); } s.connect(f).connect(g).connect(sum); s.start(); amb = { s, g }; },
  // 背景音樂：theme 主題曲、menu 選單、park 比賽空檔；換曲時舊的淡出、新的從上次停下的小節接著播
  bgm(id) { want = id; if (!this.menuOn && pre) { stop(pre); pre = null; } }, menuOn: true,
  // 名鑑試聽：再按一次停止，播完一遍自動停
  preview(p) { if (SILENT || !ac) return false; const same = pre?.id === p?.id; stop(pre); pre = null; if (!p || same) return false; pre = song4(p, 0.6); return true; }, get previewing() { return pre?.id || null; }, songStyle: p => { const s = compose(p); return own.name(p) ? `自己的音樂：${own.name(p)}` : `${songStyle(s)}　每分鐘 ${s.bpm} 拍`; }, own,
  stopSong, context: () => (SILENT ? null : ac),
  // 按鈕聲：這次點擊沒有別的音效時才補上；第一次點擊時聲音還在開啟，等它開好再播
  get count() { return plays; }, press(name) { const n = plays, t0 = performance.now(), go = () => { if (plays !== n || SILENT) return; if (ac?.state === 'running') this.play(name); else if (performance.now() - t0 < 500) setTimeout(go, 30); }; setTimeout(go, 0); },
  unlock() { if (SILENT) return; if (ac && (frozen || ac.state === 'closed')) rebuild(); else init(); wake(); }, play(n, a, wait) { if (!ac || ac.state !== 'running' || !S[n]) return; plays++; try { cue(n, a, wait); } catch { /* 音效失敗不影響遊戲 */ } },
  setMusic(v) { mvol = v; if (mus) mus.gain.value = v / 0.8; }, setVolume(v) { vol = v; if (master) master.gain.value = v; }, get volume() { return vol; }, cheer(x) { lvl = Math.max(lvl, Math.min(1, x)); if (x >= 0.65) this.play('roar', Math.min(1.25, x)); },
  update(dt, base) { if (!ac) return; watch(); if (ac.state === 'running') { if (ant) run(ant); if (pre) { run(pre); if (pre.n >= pre.len + 1) { stop(pre); pre = null; } } bgmStep(); if (thm) { if (thm.off !== !!pre) { thm.off = !!pre; thm.g.gain.setTargetAtTime(pre ? 0.0001 : BGMV[tune], now() + (pre ? 0 : 0.2), 0.12); }; run(thm); } } lvl *= Math.exp(-0.55 * dt); crowdG.gain.setTargetAtTime(base * 1.7 + lvl * 0.34, now(), lvl > 0.6 ? 0.16 : 0.25); crowdF.frequency.setTargetAtTime(1500 + lvl * 2600, now(), 0.2); }, mute(on) { if (!ac) return; if (on) ac.suspend()?.catch?.(() => {}); else { seenAt = performance.now(); wake(); } },
};
