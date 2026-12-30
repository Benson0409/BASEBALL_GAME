// 樂團：主題曲與每位球員的應援曲。旋律全部由程式原創，不含任何現有歌曲
import { cheerOf, CALL, DRUM, VBPM } from './cheers.js';
const mid = m => 440 * 2 ** ((m - 69) / 12);
let curve; const dist = () => (curve ||= Float32Array.from({ length: 1024 }, (_, i) => Math.tanh((i / 511.5 - 1) * 5)));
// 一組樂器。out 是輸出節點，nb 是雜訊緩衝
export function makeBand(ac, out, nb, step = 0.19, vox = () => {}) {
  const bus = (g, to = out) => { const n = ac.createGain(); n.gain.value = g; n.connect(to); return n; };
  const gtr = ac.createWaveShaper(); gtr.curve = dist(); const cab = ac.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3400; const gG = bus(0.2); gtr.connect(cab).connect(gG);
  const dl = ac.createDelay(0.5), fb = bus(0.24, dl), wet = bus(0.15); dl.delayTime.value = Math.min(0.49, step); // 回音剛好落在下一個八分音符
  dl.connect(fb); dl.connect(wet); const lead = bus(1); lead.connect(dl); // 主旋律帶一點球場回音
  const env = (t, d, g, a = 0.008, r = 0.05) => { const n = ac.createGain(); n.gain.setValueAtTime(0.0001, t); n.gain.linearRampToValueAtTime(g, t + a); n.gain.setValueAtTime(g * 0.82, t + Math.max(a, d - r)); n.gain.linearRampToValueAtTime(0.0001, t + d); return n; };
  const osc = (t, f, d, type, to, det = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(t + d + 0.03); return o; };
  const nz = (t, d, type, f, q, g, to = out) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const b = ac.createBiquadFilter(), a = ac.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(b).connect(a).connect(to); s.start(t, (t * 7.3) % 2); s.stop(t + d + 0.02); };
  const drop = (t, f, f2, d, g) => { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d * 0.7); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(a).connect(out); o.start(t); o.stop(t + d + 0.02); };
  return {
    brass(t, m, d, g = 0.1) { const f = mid(m), lp = ac.createBiquadFilter(), a = env(t, d, g, 0.009, 0.06); lp.type = 'lowpass'; lp.Q.value = 1.1; lp.frequency.setValueAtTime(f * 1.4, t); lp.frequency.linearRampToValueAtTime(Math.min(9000, f * 6.5), t + 0.05); lp.frequency.linearRampToValueAtTime(f * 3.6, t + d); lp.connect(a).connect(lead); const o = [osc(t, f, d, 'sawtooth', lp, -7), osc(t, f, d, 'sawtooth', lp, 6)]; if (d > 0.26) { const v = ac.createOscillator(), k = ac.createGain(); v.frequency.value = 5.6; k.gain.setValueAtTime(0, t + 0.14); k.gain.linearRampToValueAtTime(16, t + 0.3); v.connect(k); for (const x of o) k.connect(x.detune); v.start(t); v.stop(t + d + 0.03); } },
    organ(t, m, d, g = 0.1) { const a = env(t, d, g, 0.01, 0.03); a.connect(lead); for (const [k, v] of [[0, 0], [12, 0], [19, 0], [24, 0]]) { const q = ac.createGain(); q.gain.value = [0.5, 0.45, 0.2, 0.18][[0, 12, 19, 24].indexOf(k)]; q.connect(a); osc(t, mid(m + k), d, 'sine', q, v); } },
    synth(t, m, d, g = 0.08) { const a = env(t, d, g, 0.005, 0.04); a.connect(lead); osc(t, mid(m), d, 'square', a, 5); osc(t, mid(m), d, 'sawtooth', a, -8); osc(t, mid(m + 12), d, 'square', a, 3); },
    power(t, m, d, g = 0.5, mute = false) { const a = env(t, mute ? Math.min(d, 0.09) : d, g, 0.004, 0.03); a.connect(gtr); for (const k of [0, 7, 12]) { osc(t, mid(m + k), d, 'sawtooth', a, k ? 5 : -4); } },
    bass(t, m, d, g = 0.2) { const lp = ac.createBiquadFilter(), a = env(t, d, g, 0.006, 0.04); lp.type = 'lowpass'; lp.frequency.value = 620; lp.connect(a).connect(out); osc(t, mid(m), d, 'sawtooth', lp); osc(t, mid(m), d, 'sine', a); },
    kick(t, g = 0.75) { drop(t, 160, 44, 0.2, g); }, taiko(t, g = 0.7, f = 118) { drop(t, f, 46, 0.36, g); nz(t, 0.06, 'lowpass', 480, 0.7, g * 0.5); },
    snare(t, g = 0.45) { nz(t, 0.15, 'highpass', 1500, 0.7, g); drop(t, 220, 120, 0.1, g * 0.6); }, clap(t, g = 0.4) { for (const d of [0, 0.012, 0.026]) nz(t + d, 0.085, 'bandpass', 1500, 0.9, g * (d ? 0.6 : 1)); },
    hat(t, g = 0.1) { nz(t, 0.035, 'highpass', 7200, 0.7, g); }, crash(t, g = 0.3) { nz(t, 1.1, 'highpass', 4200, 0.6, g); },
    // 觀眾齊喊：用真的人聲片段，不再用合成音
    vox: (t, k, g = 1, rate = 1) => vox(t, k, g, rate, out), shout(t, m, d, vowel = 'o', g = 0.16) { vox(t, vowel === 'e' ? 'hey' : 'oh', g * 3.4, 1, out); },
  };
}
// ---------- 主題曲：E 小調、每分鐘 168 拍、32 小節循環 ----------
const N = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }, note = s => N[s.slice(0, -1)] + 12 * (+s.at(-1) + 1);
const VERSE = ['E4 G4 - A4 - B4 - -', 'B4 - A4 G4 - D4 - .', 'F#4 A4 - B4 - D5 - -', 'C#5 - B4 A4 - E4 - .', 'E4 G4 - B4 - E5 - -', 'D5 - B4 G4 - B4 - .', 'C5 - B4 C5 - E5 - -', 'D#5 - - B4 - D#5 F#5 -'];
const BUILD = ['A4 A4 A4 C5 - C5 - E5', 'B4 B4 B4 D5 - D5 - F#5', 'C5 C5 C5 E5 - E5 - G5', 'D5 - F#5 - A5 - - .'];
const CHORUS = ['E5 - D5 E5 - G5 - E5', 'D5 - A4 D5 - F#5 - -', 'D5 - B4 D5 - F#5 - D5', 'B4 - - . . E5 F#5 G5', 'G5 - F#5 G5 - A5 - G5', 'F#5 - D5 A4 - D5 - F#5', 'G5 - - D5 - B4 - D5', 'D#5 - - F#5 B5 - - -', 'E5 - D5 E5 - G5 - E5', 'A5 - F#5 D5 - F#5 - A5', 'B5 - A5 F#5 - D5 - F#5', 'G5 - - - . G5 A5 B5', 'C6 - B5 A5 - E5 - A5', 'B5 - A5 F#5 - D#5 - F#5', 'E5 - - - - - - .', 'E5 . E5 E5 . E5 . .'];
const INTRO = ['. . . . . . . .', '. . . . . . . .', 'E5 . E5 D5 . E5 . .', 'G5 . G5 F#5 . D5 . .'], TH = 'E E C D E G D A E G C B A B C D C D B E C D G B C D B E A B E E'.split(' '), MAJ = new Set(['C', 'D', 'G', 'A']);
export const THEME = { pc: 7, len: 256, dt: 60 / 168 / 2, mel: [...INTRO, ...VERSE, ...BUILD, ...CHORUS].flatMap(b => b.split(' ')), roots: TH };
export function themeStep(B, n, t) {
  const d = THEME.dt, bar = n >> 3, k = n % 8, sec = bar < 4 ? 'i' : bar < 12 ? 'v' : bar < 16 ? 'b' : 'c', R = TH[bar], root = N[R] + 36 + (N[R] < 4 ? 12 : 0), x = THEME.mel[n], last = bar === 31;
  if (x !== '.' && x !== '-') { let L = 1; while (n + L < 256 && THEME.mel[n + L] === '-') L++; const m = note(x), q = L * d * 0.96; if (sec === 'v') B.synth(t, m, q, 0.075); else { B.brass(t, m, q, sec === 'c' ? 0.125 : 0.11); if (sec === 'c') { B.synth(t, m, q, 0.03); B.brass(t, m - (MAJ.has(R) ? 5 : 4) - ((m - N[R]) % 12 === 0 ? 0 : -1), q, 0.04); } } }
  if (last) { if (k === 0 || k === 2 || k === 3 || k === 5) { B.power(t, root, d * 0.9, 0.55); B.kick(t, 0.8); B.crash(t, 0.16); } if (k > 5) { B.snare(t, 0.45); B.snare(t + d / 2, 0.5); } return; }
  if (sec === 'i' && bar < 2) { if ([0, 3, 6].includes(k)) B.taiko(t, 0.85, 105); if (k === 0) B.power(t, root, d * 7.6, 0.4); if (bar === 1 && k > 3) B.taiko(t + d / 2, 0.6, 140); return; }
  B.power(t, root, sec === 'v' ? d * 0.6 : d * 0.92, k % 4 === 0 ? 0.55 : 0.4, sec === 'v' && k % 4 !== 0); B.bass(t, root - (root > 43 ? 12 : 0) + (k === 7 ? 7 : 0), d * 0.9, 0.2);
  const rush = sec === 'b' && bar === 15; if (sec === 'c' ? k % 2 === 0 || k === 5 : k === 0 || k === 3 || k === 4) B.kick(t, 0.75); if (k === 2 || k === 6 || (sec === 'b' && k % 2) || rush) B.snare(t, rush ? 0.25 + k * 0.035 : 0.42); if (rush) B.snare(t + d / 2, 0.25 + k * 0.035); B.hat(t, k % 2 ? 0.07 : 0.11); if (sec === 'c') B.hat(t + d / 2, 0.05);
  if (k === 0 && (bar === 2 || bar === 4 || bar === 16 || bar === 24)) B.crash(t, 0.32); if (sec === 'c' && bar % 4 === 3 && (k === 4 || k === 6) && bar !== 27) B.shout(t, 57, d * 1.6, 'o', 0.15); if (sec === 'i' && k === 6) B.shout(t, 57, d * 1.7, 'e', 0.13);
}
// ---------- 背景音樂：選單曲與球場曲，都是原創 ----------
const bars = a => a.flatMap(b => b.split(' '));
export const TRACKS = {
  theme: THEME,
  // 選單：C 大調、每分鐘 112 拍，輕快
  menu: { pc: 0, len: 128, dt: 60 / 112 / 2, min: new Set(['A', 'E', 'D']), lead: 'synth', roots: 'C A F G C A F G F G E A F G C C'.split(' '), mel: bars(['E5 - G5 - A5 G5 E5 -', 'C5 - E5 - D5 C5 A4 -', 'A4 - C5 - F5 - E5 D5', 'D5 - - B4 D5 - G4 -', 'E5 - G5 - A5 G5 E5 -', 'C5 - E5 - A5 - G5 E5', 'F5 - A5 - G5 F5 E5 D5', 'D5 E5 D5 B4 G4 - - .', 'A5 - - G5 F5 - E5 F5', 'G5 - - F5 D5 - B4 -', 'G5 - - D5 E5 - D5 E5', 'E5 - - D5 C5 - A4 -', 'A4 C5 F5 A5 - G5 F5 -', 'G5 F5 D5 B4 - D5 F5 -', 'E5 - C5 E5 G5 - C6 -', 'C6 - - - . . G4 B4']) },
  // 球場：G 大調、每分鐘 124 拍，風琴加跺腳拍手
  park: { pc: 7, len: 128, dt: 60 / 124 / 2, min: new Set(['A', 'E', 'B']), lead: 'organ', roots: 'G G C D G E C D C D B E C D G G'.split(' '), mel: bars(['G4 B4 D5 - B4 - D5 -', 'G5 - D5 - B4 - - .', 'C5 E5 G5 - E5 - G5 -', 'F#5 - D5 - A4 - - .', 'G4 B4 D5 - B4 - D5 -', 'E5 - G5 - B5 - - .', 'A5 G5 E5 - C5 - E5 -', 'D5 - D5 E5 F#5 - - .', 'E5 - C5 E5 G5 - - .', 'F#5 - D5 F#5 A5 - - .', 'B5 - F#5 - D5 - - .', 'B5 A5 G5 - E5 - - .', 'C5 E5 G5 - C6 - B5 A5', 'A5 F#5 D5 - A4 - C5 -', 'B4 - D5 - G5 - B5 -', 'G5 - . . . . . .']) },
};
export const trackStep = id => (id === 'theme' ? themeStep : (B, n, t) => grooveStep(B, TRACKS[id], n, t));
function grooveStep(B, S, n, t) {
  const d = S.dt, bar = n >> 3, k = n % 8, R = S.roots[bar], root = N[R] + 36 + (N[R] < 4 ? 12 : 0), x = S.mel[n], org = S.lead === 'organ', mid3 = root + 24 - (root > 43 ? 12 : 0);
  if (x !== '.' && x !== '-') { let L = 1; while (n + L < S.len && S.mel[n + L] === '-') L++; const m = note(x), q = L * d * 0.9; if (org) B.organ(t, m, q, 0.13); else { B.synth(t, m, q, 0.05); B.organ(t, m - 12, q, 0.05); } }
  if (k === 2 || k === 6 || (!org && k === 5)) for (const c of [0, S.min.has(R) ? 3 : 4, 7]) B.organ(t, mid3 + c, d * 0.55, 0.035); // 反拍和弦
  if (k === 0 || k === 4 || (!org && k === 3) || k === 7) B.bass(t, root + (k === 4 && org ? 7 : k === 7 ? 12 : 0), d * (k === 0 ? 1.6 : 0.8), 0.17);
  if (org) { if (k === 0 || k === 1) B.taiko(t, k ? 0.3 : 0.4, 118); if (k === 4) B.clap(t, 0.26); if (bar % 4 === 3 && k === 6) B.clap(t, 0.2); }
  else { if (k === 0 || k === 5) B.kick(t, 0.42); if (k === 2 || k === 6) B.clap(t, 0.2); B.hat(t, k % 2 ? 0.05 : 0.03); }
}
// ---------- 球員應援曲 ----------
const PROG = [[5, 7, 4, 9], [9, 5, 7, 0], [0, 7, 9, 5], [5, 7, 9, 9], [0, 5, 7, 7], [9, 7, 5, 7], [0, 9, 5, 7], [2, 7, 0, 9]], MINOR = new Set([2, 4, 9]), SC = [0, 2, 4, 5, 7, 9, 11];
const RH = ['x-x-x-xx', 'x--x--x-', 'xx-xx-x-', 'x-xxx-x-', 'x--xx-xx', 'x-x-xx-x', '-xx-x-x-', 'x-x--xx-', 'xxx-x-x-', 'x---x-x-', 'x--x-xx-', '-x-xx-x-'];
export function compose(p) {
  const id = String(p.id); let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const R = () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pick = a => a[Math.floor(R() * a.length)];
  const Q = cheerOf(p), r = p.r || {}, pow = r.pow ?? 60, spd = r.spd ?? 60, key = 57 + Math.floor(R() * 8), PG = Q.mi ? PROG.filter(q => MINOR.has(q[0])) : PROG, prog = [pick(PG), pick(PG)], bpm = Q.b + Math.round((spd - 60) * 0.1 + R() * 6 - 3), cr = [pick(RH), pick(RH), pick(RH)];
  const near = (m, set) => { let b = m, bd = 99; for (let q = m - 6; q <= m + 6; q++) if (set.has((((q - key) % 12) + 12) % 12) && Math.abs(q - m) < bd) { b = q; bd = Math.abs(q - m); } return b; }, all = new Set(SC), hi = key + 21, lo = key + 5;
  let m = key + 12 + pick([0, 4, 7]); const bar = (c, rh, up) => { const ch = new Set([c, (c + (MINOR.has(c) ? 3 : 4)) % 12, (c + 7) % 12]); return [...rh].map((x, k) => { if (x !== 'x') return 0; m += pick([-4, -2, -2, 0, 2, 2, 3, 5]) + up; if (m > hi) m -= 7; if (m < lo) m += 7; m = near(m, k % 4 === 0 ? ch : all); return m; }); };
  const A = [bar(prog[0][0], cr[0], 0), bar(prog[0][1], cr[1], 0)], A2 = [bar(prog[0][2], cr[0], 1), bar(prog[0][3], cr[2], 0)]; const C = [bar(prog[1][0], cr[1], 1), bar(prog[1][1], cr[0], 1), bar(prog[1][2], cr[2], 0)]; m = near(m, new Set([0, 4, 7])); const E = [m, 0, near(m + 2, all), 0, key + 12, 0, 0, 0];
  return { id, Q, bpm, dt: 60 / bpm / 2, key, pc: key % 12, steps: [...A, ...A2, ...A, ...C.slice(0, 1), C[1], ...[C[2]], E].flat(), roots: [prog[0][0], prog[0][1], prog[0][2], prog[0][3], prog[0][0], prog[0][1], prog[1][0], prog[1][1], prog[1][2], 0], pow, big: (p.ovr ?? 60) >= 78 };
}
export const songLen = s => s.steps.length + 32; // 10 小節旋律＋4 小節齊喊
export const songStyle = s => s.Q.zh;
export function songStep(B, s, n, t) {
  const d = s.dt, L = s.steps.length, bar = n >> 3, k = n % 8, call = n >= L, heavy = Math.min(1, Math.max(0, (s.pow - 45) / 45)), root = s.key + (call ? 0 : s.roots[bar]) - 24, { i, d: dr, L: lg } = s.Q;
  if (!call && s.steps[n]) {
    let e = 1; while (n + e < L && !s.steps[n + e] && (n + e) % 8 !== 0 && e < 4) e++; const m = s.steps[n], q = e * d * 0.94;
    if (i === 'brass') { B.brass(t, m, q, 0.13); if (s.big || dr === 'npb2') B.brass(t, m - 12, q, 0.06); } else if (i === 'both') { B.brass(t, m, q, 0.1); B.synth(t, m, q, 0.04); } else if (i === 'synth') { B.synth(t, m, q, 0.07); if (s.big) B.brass(t, m, q, 0.05); } else if (i === 'organ') { B.organ(t, m, q, 0.15); if (s.big) B.brass(t, m, q, 0.05); } else { B.synth(t, m - 12, q, 0.045); B.organ(t, m, q, 0.09); }
  }
  // 鼓點：齊喊時只留大鼓與拍手，讓人聲清楚
  const G = 0.5 + heavy * 0.25, D = DRUM[dr][k]; for (const c of D) {
    if (c === 'k') B.kick(t, G); else if (c === 't') B.taiko(t, G, k === 0 ? 112 : 132); else if (call && lg !== 'm' && c !== 'c') continue; else if (c === 's') B.snare(t, dr === 'march' && k % 2 ? 0.14 : 0.32); else if (c === 'c') { if (!call) B.clap(t, 0.34); } else if (c === 'h') B.hat(t, k % 2 ? 0.09 : 0.06);
  }
  if (!call) { if (i === 'power' || dr === 'rock') B.power(t, root + (root < s.key - 20 ? 12 : 0), d * (k % 4 === 0 ? 1.7 : 0.8), 0.24 + heavy * 0.14, k % 4 !== 0 && heavy < 0.5); else if (lg === 'c' || dr === 'hip') B.bass(t, root + (k % 2 ? 12 : 0), d * 0.8, 0.18); else if (k === 0) B.bass(t, root, d * 3.4, 0.17); return; }
  const q = n - L, v = s.bpm / VBPM[lg]; if (k === 0 && lg === 'c') B.bass(t, root, d * 1.6, 0.16);
  for (const [at, w, g = 1] of CALL[s.Q.c]) if (at === q) { if (w === 'k') B.clap(t, 0.75); else B.vox(t, w === 'N' ? [s.Q.name, s.Q.team] : w === 'T' ? s.Q.team : w, 1.05 * g, v); }
  if (q === 31) B.crash(t, 0.1);
}

// ---------- 典禮：國旗歌與各國國歌，原作皆已進入公有領域，這裡自行編配演奏 ----------
// 國旗歌（黃自，1938 年歿）、君が代（1880）、星條旗（1773 前後的曲調）、O Canada（1880）；較長的只取其中幾段
export const ANTHEM = {
  tw: { zh: '國旗歌', bpm: 90, k: 0, n: [64,1,60,0.75,64,0.25,67,1,67,1,72,1,71,0.75,69,0.25,69,1,67,1,69,1,67,1,67,1,64,0.75,60,0.25,65,0.75,65,0.25,64,1,62,2,76,1.5,76,0.5,74,0.75,72,0.25,71,1,74,1.5,72,0.5,71,0.75,69,0.25,67,1,72,1,72,0.5,67,0.5,69,0.5,67,0.5,65,0.5,64,0.5,62,1,64,0.75,65,0.25,64,1,0,1,76,1.5,76,0.5,74,0.75,72,0.25,71,1,74,1.5,72,0.5,71,0.75,69,0.25,67,1,72,1,72,0.5,67,0.5,71,0.5,69,0.5,67,0.5,65,0.5,64,1,65,0.75,62,0.25,60,2] },
  jp: { zh: '君が代', bpm: 72, k: null, n: [62,1,60,1,62,1,64,1,67,1,64,1,62,2,64,1,67,1,69,1,67,0.5,69,0.5,74,1,71,1,69,1,67,1,64,1,67,1,69,2,74,1,72,1,74,1,0,1,64,1,67,1,69,1,67,1,64,1.5,67,0.5,62,1,0,1,69,1,72,1,74,2,72,1,74,1,69,1,67,1,69,1,67,0.5,64,0.5,62,2] },
  us: { zh: '星條旗', bpm: 96, k: 10, p: 1, b: 3, n: [74,0.75,74,0.25,74,1,75,1,77,1,77,2,75,0.5,74,0.5,72,1,74,1,75,1,75,2,75,1,74,1.5,72,0.5,70,1,69,2,67,0.5,69,0.5,70,1,62,1,64,1,65,2,65,1,70,1,70,1,70,0.5,69,0.5,67,1,67,1,67,1,72,1,75,0.5,74,0.5,72,0.5,70,0.5,70,1,69,1,65,0.75,65,0.25,70,1.5,72,0.5,74,0.5,75,0.5,77,2,70,0.5,72,0.5,74,1.5,75,0.5,72,1,70,3] },
  ca: { zh: 'O Canada', bpm: 100, k: 5, n: [69,2,72,1.5,72,0.5,65,3,67,1,69,1,70,1,72,1,74,1,67,4,69,2,72,1.5,72,0.5,65,4,70,2,74,1.5,74,0.5,67,4,72,2,77,1.5,77,0.5,74,1,70,1,69,1,67,1,72,2,64,2,65,4] },
};
export function anthemOf(id) {
  const A = ANTHEM[id] || ANTHEM.tw, ev = []; let at = 0; for (let i = 0; i < A.n.length; i += 2) { if (A.n[i]) ev.push([Math.round(at * 4), A.n[i], A.n[i + 1]]); at += A.n[i + 1]; } const len = Math.round(at * 4), on = new Map(ev.map(e => [e[0], e])), bar = (A.b || 4) * 4, off = (A.p ? A.b - A.p : 0) * 4, ch = [];
  // 每兩拍選一個最合的和弦
  if (A.k !== null) for (let t = 0; t < len + bar; t += 8) { let best = 0, bs = -1; for (const [r, w] of [[0, 1.2], [5, 1], [7, 1.1], [9, 0.7]]) { const set = r === 9 ? [9, 0, 4] : [r, (r + 4) % 12, (r + 7) % 12]; let s = 0; for (const [a, m, d] of ev) { const ov = Math.min(t + 8, a + d * 4) - Math.max(t, a); if (ov > 0 && set.includes((((m - A.k) % 12) + 12) % 12)) s += ov; } if (s * w > bs) { bs = s * w; best = r; } } ch.push(best); }
  return { zh: A.zh, pc: A.k ?? 0, dt: 60 / A.bpm / 4, len, on, ch, bar, off, k: A.k, sec: (len * 60) / A.bpm / 4 };
}
export function anthemStep(B, A, n, t) {
  if (n >= A.len) return; const e = A.on.get(n), end = n > A.len - 34; if (e) { const [, m, d] = e, q = d * 4 * A.dt * 0.97; B.brass(t, m, q, 0.15); B.brass(t, m - 12, q, 0.08); B.organ(t, m - 12, q, 0.05); }
  if (A.k !== null && n % 8 === 0) { const r = A.ch[n >> 3], b = A.k + 36 + r + (A.k + r < 4 ? 12 : 0), q = 8 * A.dt * 0.95; B.bass(t, b, q, 0.2); for (const x of r === 9 ? [0, 3, 7] : [0, 4, 7]) B.organ(t, b + 12 + x, q, 0.045); }
  if ((n + A.off) % A.bar === 0) { B.taiko(t, end ? 0.6 : 0.4, 96); if (end) B.crash(t, 0.12); } if (end && n % 2 === 0) B.snare(t, 0.06 + (n % 8 === 0 ? 0.08 : 0));
}
