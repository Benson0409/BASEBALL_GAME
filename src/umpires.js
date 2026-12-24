// 裁判：四位裁判的站位、手勢，以及壘上接近判決的重播輔助判決
import { BASES } from './engine/field.js';
const BL = 27.43, S = Math.SQRT1_2, cl = (v, a, b) => Math.max(a, Math.min(b, v));
// 壘包座標與跑壘方向。b：1–3 壘，4 是本壘
export const baseAt = b => ({ x: BASES[b % 4].x, z: BASES[b % 4].z });
const DIR = [null, [S, -S], [-S, -S], [-S, S], [S, S]];
const HOME = [{ x: 0, z: 2.55 }, { x: 22.7, z: -18.1 }, { x: 4.4, z: -42.2 }, { x: -22.7, z: -18.1 }];
const face = (u, x, z) => Math.atan2(x - u.x, z - u.z);
// 每格更新：打出去後看球、主審讓開本壘；做完手勢回到預備姿勢
export function stepUmps(U, m, dt) {
  const live = m.phase === 'live' || (m.phase === 'after' && !!m.contact), p = m.play, b = p?.ball, pre = ['set', 'windup', 'flight'].includes(m.phase), c = p?.F.find(f => f.pos === 'C');
  U.forEach((u, i) => {
    u.t += dt; if (u.busy > 0) u.busy -= dt; let x = HOME[i].x, z = HOME[i].z; if (i === 0) { if (live) { x = -2.9; z = 2.3; } else { x = m.batSide() === 'L' ? -0.72 : 0.72; z = Math.max(2.1, (c?.z ?? 1.6) + 0.75); } }
    if (i === 2 && live && b && b.z < -36 && Math.abs(b.x) < 16) x = b.x > 2 ? -4.4 : 4.4; // 球往二壘審這邊來就讓開
    const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz), go = d > 0.06 && !(u.busy > 0); if (go) { const v = Math.min(d, 3.4 * dt); u.x += (dx / d) * v; u.z += (dz / d) * v; }
    if (u.busy > 0) return; const a = go && d > 0.35 ? 'run' : i === 0 && pre ? 'u_plate' : pre ? 'u_ready' : 'u_stand'; if (u.a !== a) { u.a = a; u.t = 0; }
    u.r = a === 'run' ? Math.atan2(dx, dz) : live && b ? face(u, b.x, b.z) : i === 0 ? Math.PI : face(u, 0, i === 2 ? -4 : 0);
  });
}
export const newUmps = () => HOME.map((h, i) => ({ x: h.x, z: h.z, r: i ? face(h, 0, 0) : Math.PI, a: 'u_stand', t: 0, busy: 0 }));
export const gesture = (u, a, sec = 1.5, r) => { if (!u) return; u.a = a; u.t = 0; u.busy = sec; if (r !== undefined) u.r = r; };
export const umpFrames = U => U.map((u, i) => ({ k: 'u' + i, s: 0, pid: 'ump' + i, role: 'u', x: u.x, z: u.z, r: u.r, a: u.a, t: u.t }));
export const BASE_ZH = ['', '一壘', '二壘', '三壘', '本壘'];
// ---------- 重播輔助判決 ----------
export const CLOSE = 0.2; // 相差不到這個秒數才算接近
// 引擎的結果永遠是真相；場上裁判偶爾看走眼，再由重播改回來
export function makeReview(e, half, i) { const wrong = Math.random() < (e.d < 0.05 ? 0.42 : e.d < 0.115 ? 0.26 : 0.1); return { ...e, half, i, wrong, call: wrong ? !e.out : e.out }; }
const T1 = 2.5, T2 = 2.9, FR = 1.7, VD = 2.6;
export class ReviewDirector {
  constructor(rv, frames, ni, umps) {
    this.rv = rv; this.f = frames; this.ni = ni; this.t = 0; this.done = false; this.umps = umps; const B = baseAt(rv.base), D = DIR[rv.base], out = rv.base === 4 ? [-S, S] : [-D[1], D[0]]; this.B = B; this.D = D; this.n = out;
    // 決定性的一格：出局看球進手套，安全看腳踩到壘包
    this.key = cl(rv.out ? ni + 2 : ni - Math.round(rv.d * 60) - 1, 0, frames.length - 1); this.a = Math.max(0, this.key - 58); this.stage = -1;
  }
  skip() { if (this.t < T1 + T2 + FR) this.t = T1 + T2 + FR; else if (this.t > T1 + T2 + FR + 0.9) this.done = true; }
  step(dt, v, lerp) {
    const t = this.t; this.t += dt; const q = t < T1 ? 0 : t < T1 + T2 ? 1 : t < T1 + T2 + FR ? 2 : 3, cut = q !== this.stage && q !== 2, stage = (this.stage = q), B = this.B, D = this.D, n = this.n, V = (x, y, z) => v.cam.position.clone().set(x, y, z); let i, slow = 0.4;
    if (q === 0) { const k = t / T1; i = this.a + (this.key + 5 - this.a) * k; v.foc.set(6, 26, 0.6, 0); v.setCam(V(B.x + n[0] * 5.4 - D[0] * (1.8 - k), 1.55, B.z + n[1] * 5.4 - D[1] * (1.8 - k)), V(B.x - D[0] * (1.6 - k * 1.4), 0.75, B.z - D[1] * (1.6 - k * 1.4)), 40, cut ? 0 : 9, dt); }
    else if (q < 3) { const k = cl((t - T1) / T2, 0, 1), w = cl((t - T1 - T2) / FR, 0, 1); i = Math.min(this.key, this.key - 15 + 15 * k); slow = q === 2 ? 0.3 : 0.4; const d = 3.9 - k * 0.5 - w * 0.25; v.foc.set(4, 20, 0.7, 0); v.setCam(V(B.x + n[0] * d * 0.72 + D[0] * d * 0.72, 0.72, B.z + n[1] * d * 0.72 + D[1] * d * 0.72), V(B.x - D[0] * 0.25, 0.62, B.z - D[1] * 0.25), 40, cut ? 0 : 9, dt); }
    else { i = this.f.length - 1; slow = 1; const u = this.umps[this.rv.base % 4], a = u.r, d = 4.1 - cl((t - T1 - T2 - FR) / VD, 0, 1) * 0.5; v.foc.set(5, 24, 0.6, 0); v.setCam(V(u.x + Math.sin(a + 0.25) * d, 1.25, u.z + Math.cos(a + 0.25) * d), V(u.x, 1.02, u.z), 38, cut ? 0 : 9, dt); }
    const i0 = cl(Math.floor(i), 0, this.f.length - 1), i1 = Math.min(this.f.length - 1, i0 + 1); let F = lerp(this.f[i0], this.f[i1], i - i0);
    if (q < 3) F = { ...F, e: F.e.filter(e => e.role !== 'u') }; else { const w = t - T1 - T2 - FR, k = this.rv.base % 4; F = { ...F, e: F.e.map(e => (e.role === 'u' && e.k === 'u' + k ? { ...e, x: this.umps[k].x, z: this.umps[k].z, r: this.umps[k].r, a: w < 0.75 ? 'u_head' : this.rv.out ? 'u_out' : 'u_safe', t: w < 0.75 ? w : w - 0.75 } : e)) }; if (w >= 0.75 && !this.told) { this.told = true; this.tell = true; } if (w >= VD) this.done = true; }
    return { F, cut, stage, slow: slow || 0.02 };
  }
}
