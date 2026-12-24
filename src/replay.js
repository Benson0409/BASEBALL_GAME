// 重播：循環影格緩衝 + 導演（依事件自動剪接機位與慢動作）
import { Vector3 } from 'three';
const V = (x, y, z) => new Vector3(x, y, z), cl = (v, a, b) => Math.max(a, Math.min(b, v));
export class Recorder {
  constructor(sec = 24) { this.max = sec * 60; this.f = []; this.base = 0; this.marks = {}; }
  push(F) { this.f.push(F); if (this.f.length > this.max) { const n = 240; this.f.splice(0, n); this.base += n; for (const k in this.marks) this.marks[k] = this.marks[k].filter(m => m.i >= this.base); } }
  mark(k, d) { (this.marks[k] ||= []).push({ i: this.base + this.f.length, ...d }); } reset() { this.f = []; this.base = 0; this.marks = {}; }
  clip(label, kind, info) { const c = this.marks.contact?.at(-1), s = this.base; if (!c || !this.f.length) return null; const from = Math.max(0, c.i - s - 50); const rel = m => m && m.i >= s + from && { ...m, i: cl(m.i - s - from, 0, 1e9) }; return { label, kind, info, frames: this.f.slice(from), contact: rel(c), gem: rel(this.marks.gem?.at(-1)), out: rel(this.marks.out?.at(-1)), hr: rel(this.marks.hr?.at(-1)), scores: (this.marks.score || []).filter(m => m.i >= c.i).map(m => m.i - s - from), fxs: Object.entries(this.marks).flatMap(([k, a]) => a.filter(m => m.i >= s + from).map(m => ({ k, ...rel(m) }))) }; }
}
export class ReplayDirector {
  constructor(clip, view) {
    this.c = clip; this.v = view; const n = clip.frames.length - 1, k = clip.contact.i, S = (this.segs = []); const side = clip.contact.side === 'L' ? 1 : -1;
    S.push({ a: Math.max(0, k - 26), b: k + 2, sp: 0.42, cam: 'swing' }, { a: k + 2, b: Math.min(n, k + 20), sp: 0.26, cam: 'swing' }); this.side = side;
    if (clip.kind === 'hr') { const h = Math.min(n, (clip.hr?.i ?? k + 240) + 30); S.push({ a: k + 6, b: h, sp: 1.05, cam: 'chase' }); }
    else if (clip.kind === 'gem' && clip.gem) { const g = clip.gem.i; if (g - 62 > k + 24) S.push({ a: Math.max(k + 8, g - 130), b: g - 48, sp: 1.2, cam: 'track' }); S.push({ a: Math.max(k + 4, g - 48), b: Math.min(n, g + 24), sp: 0.38, cam: 'close' }, { a: Math.min(n, g + 24), b: Math.min(n, g + 75), sp: 0.9, cam: 'close' }); }
    else if (n - k < 330) S.push({ a: k + 8, b: n, sp: 1.35, cam: 'track' }); else S.push({ a: k + 8, b: k + 150, sp: 1.35, cam: 'track' });
    // 鏡頭還沒演到的得分，逐一補上本壘鏡頭
    if (clip.kind !== 'hr') { let end = S.at(-1).b, late = 0; for (const i of clip.scores || []) if (i >= end - 6) { const b = Math.min(n, i + 34), L = S.at(-1); late++; if (L.cam === 'home' && i - 62 <= L.b) L.b = b; else S.push({ a: Math.max(end, i - 62), b, sp: 1, cam: 'home', jump: true }); end = b; } if (clip.kind === 'hit' && !late && end < n - 30) S.push({ a: Math.max(end, n - 170), b: n, sp: 1.3, cam: 'track', jump: true }); }
    this.si = 0; this.i = S[0].a; this.cut = true; this.done = false; this.fired = new Set(); this.t = 0;
  }
  step(dt) {
    const s = this.segs[this.si]; this.i += dt * 60 * s.sp; this.t += dt; if (this.i >= s.b) { this.si++; if (this.si >= this.segs.length) { this.done = true; this.i = s.b; } else { this.i = Math.max(this.segs[this.si].a, this.segs[this.si].cam === s.cam && !this.segs[this.si].jump ? s.b : this.segs[this.si].a); this.cut = this.segs[this.si].cam !== s.cam || !!this.segs[this.si].jump; if (this.cut) { this.v.fx.clear(); for (const m of this.c.fxs) if (m.i >= this.i) this.fired.delete(m); } } }
    const F = this.c.frames, i0 = cl(Math.floor(this.i), 0, F.length - 1), i1 = Math.min(F.length - 1, i0 + 1), u = this.i - i0, A = F[i0], Bf = F[i1], b = A.hold || Bf.hold ? A.b : { x: A.b.x + (Bf.b.x - A.b.x) * u, y: A.b.y + (Bf.b.y - A.b.y) * u, z: A.b.z + (Bf.b.z - A.b.z) * u }; const e = A.e.map(p => { const q = Bf.e.find(o => o.k === p.k && o.role === p.role); return q && q.a === p.a ? { ...p, x: p.x + (q.x - p.x) * u, z: p.z + (q.z - p.z) * u, t: p.t + (q.t - p.t) * u } : p; });
    const fire = this.c.fxs.filter(m => !this.fired.has(m) && m.i <= this.i && m.i > this.i - 8); fire.forEach(m => this.fired.add(m)); const cam = this.segs[Math.min(this.si, this.segs.length - 1)].cam; this.camera(cam, { ...A, b }, dt, this.cut); this.cut = false; return { F: { ...A, b, e }, fire, slow: s.sp < 0.6 };
  }
  camera(k, F, dt, cut) {
    const v = this.v, b = F.b, w = this.t;
    if (k === 'swing') v.setCam(V(-this.side * (3.6 - w * 0.25), 1.15 + w * 0.05, -3.1 + w * 0.3), V(this.side * 0.45, 1.12, 0), 36, cut ? 0 : 8, dt);
    else if (k === 'chase') { const d = Math.hypot(b.x, b.z) || 1, x = b.x / d, z = b.z / d; v.setCam(V(b.x - x * 11, Math.max(2.2, b.y * 0.82 + 2.2), b.z - z * 11), V(b.x + x * 4, b.y * 0.95 + 0.4, b.z + z * 4), 46, cut ? 0 : 7, dt); }
    else if (k === 'close') { const g = this.c.gem, f = F.e.find(q => q.pid === g.pid) || b, a = Math.atan2(f.x, -f.z) + 0.5, r = 5.4; let cx = f.x - Math.sin(a) * r, cz = f.z + Math.cos(a) * r; v.setCam(V(cx, 1.35, cz), V(f.x, 1.15 + (g.type !== 'dive' ? 0.7 : -0.1), f.z), 42, cut ? 0 : 6, dt); }
    else if (k === 'home') v.setCam(V(5.2, 1.9, 4.4), V(-2.4, 1.1, -2.6), 42, cut ? 0 : 6, dt);
    else v.camPlay(F, dt, cut);
  }
}
