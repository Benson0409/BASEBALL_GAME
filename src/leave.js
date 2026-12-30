// 得分或出局的跑者走回休息室。只影響畫面，不影響比賽
const DT = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = (v, a, b) => Math.max(a, Math.min(b, v));
// 出局後走界外：先跨出最近的邊線，再沿著場邊走；要到對面的休息室就從本壘後方繞過去。s 是自己休息室那一側
const BACK = 15.4; // 本壘後方貼著護網的通道：不進打擊鏡頭，投球鏡頭裡也離捕手、裁判夠遠
export function outside(x, z, s, bat) {
  if (!bat && z < -23) { // 一、二壘間或二、三壘間：沿壘線外側繞，兩個方向選近的
    const P = [[13.5, -33.6], [24.6, -20.6]], side = g => P.map(([a, b]) => [g * a, b]).filter(([a, b]) => b > z + 1 || Math.abs(x) < 9), len = w => w.reduce((n, q, i) => { const p = i ? w[i - 1] : [x, z]; return n + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
    const g = Math.sign(x) || s, own = side(s); if (g === s || Math.abs(x) < 2) return own; const over = [...(Math.abs(x) > 9 ? [[g * 10, -36.5]] : []), [g * 3, -44], [s * 3, -44], ...P.map(([a, b]) => [s * a, b])], home = [...side(g), [g * 7.4, -2.2], [g * 4.2, BACK], [s * 4.2, BACK], [s * 7.4, -2.2]];
    return len(over) <= len(home) + 8 ? over : home;
  }
  const way = [], g = bat ? Math.sign(x) || s : Math.abs(x) < 6 ? s : Math.sign(x), u = (Math.abs(x) - z) / 2;
  if (bat) way.push([g * 3.3, 1.7]); else if (g * x <= 3.2 - z) { if (Math.abs(x) < 14 && z < -24) way.push([g * 13.5, -33.6]); way.push(z < -24 ? [g * 24.6, -20.6] : [g * (u + 2.4), 2.4 - u]); } // 二壘附近：從壘包外側繞出去
  if (g !== s) { if (!bat && u > 7) way.push([g * 7.4, -2.2]); way.push([g * 4.2, BACK], [s * 4.2, BACK], [s * 7.4, -2.2]); } return way;
}
export class Leave {
  constructor() { this.L = []; this.play = null; this.n = 0; }
  reset() { this.L = []; this.play = null; }
  has(r) { return this.L.some(w => w.r === r); }
  // 主隊休息室在一壘側（+x），客隊在三壘側（-x）
  add(r, half, home) {
    const s = half ? 1 : -1, i = this.n++ % 4, u = (i - 1.5) * 1.1, door = [s * (23.25 + u * 0.707), -14.45 - u * 0.707], at = [s * (22 + u * 0.707), -15.7 - u * 0.707], way = [];
    if (home) way.push([s > 0 ? 2.6 : 1, 2.5 + (i % 2) * 0.5], [s * 5, 2.3 + (i % 2) * 0.5]); // 先跑過本壘，從後面繞開打擊區
    else way.push(...outside(r.x, r.z, s, r.bat));
    way.push(at, door); this.L.push({ r, pid: r.pid, half, x: r.x, z: r.z, h: r.rot, v: cl(r.v || 0, 0, 7), t: 0, home, way, far: way.length > 3, k: 'r' + half + r.pid });
  }
  // 新的打席開始、鏡頭切回打擊區時，得分的人已經快走到休息室，不會從鏡頭前面走過
  clear() {
    this.L.filter(w => w.home && w.way.length > 1).forEach((w, i) => { const s = w.half ? 1 : -1; if (s * w.x > 12) return; w.way = w.way.slice(-2); w.x = s * (14.6 - i * 1.5); w.z = -8.3 + i * 1.1; w.h = Math.atan2(w.way[0][0] - w.x, w.way[0][1] - w.z); w.v = 3.4; w.t = Math.max(w.t, 2); });
  }
  step(m, st) {
    const p = m.play, after = m.phase === 'after' || m.phase === 'live';
    if (p !== this.play) { // 上一球留在場上的人（全壘打在本壘慶祝、剛被判出局）繼續走回去
      if (this.play && this.half === m.half) for (const r of this.play.R) if ((r.scored || r.out) && !this.play.undone && !this.has(r)) this.add(r, m.half, r.scored); this.play = p; this.half = m.half; this.clear(); }
    if (after && !p.undone) for (const r of p.R) if (!this.has(r) && st.rv?.pid !== r.pid && ((r.scored && !r.home) || (r.out && r.at > 1.1 && r.anim === 'out'))) this.add(r, m.half, r.scored);
    if (m.phase === 'after' && m.nextBatter && !p.battery && m.strikes >= 3 && m.pt > 0.8 && this.so !== m.pitchNo) { this.so = m.pitchNo; const L = m.batSide() === 'L'; this.add({ pid: m.batterPid(), x: L ? 1.08 : -1.08, z: 0.1, rot: L ? -Math.PI / 2 : Math.PI / 2, v: 0, out: true, bat: true }, m.half, false); } // 三振的打者自己走回去
    const now = new Set(p.R.map(r => r.pid)); this.L = this.L.filter(w => (w.r.scored || w.r.out) && !(p.undone && p.R.includes(w.r)) && (p.R.includes(w.r) || !now.has(w.pid)) && w.way.length);
    for (const w of this.L) {
      w.t += DT; if (st.cel?.pid === w.pid && m.phase === 'after') { w.v = Math.max(0, w.v - 14 * DT); w.x += Math.sin(w.h) * w.v * DT; w.z += Math.cos(w.h) * w.v * DT; continue; } // 專屬慶祝時先停下來
      const [tx, tz] = w.way[0], dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz), last = w.way.length === 1, V = last ? 2 : w.t < 0.5 ? 5 : w.home ? 3.7 : w.far ? 5.4 : 3.4; w.v += cl(V - w.v, -7 * DT, 6 * DT);
      const e = wrap(Math.atan2(dx, dz) - w.h); w.h += cl(e, -4.5 * DT, 4.5 * DT); const v = w.v * (Math.abs(e) > 1.3 && w.t > 0.4 ? 0.45 : 1); w.x += Math.sin(w.h) * v * DT; w.z += Math.cos(w.h) * v * DT;
      if (last) w.y = -cl((1.9 - d) / 1.7, 0, 1) * 1.7; if (d < (last ? 0.25 : 0.9) || w.t > 40) w.way.shift();
    }
  }
  frames() { return this.L.map(w => ({ k: w.k, s: w.half, pid: w.pid, role: 'r', x: w.x, z: w.z, y: w.y, r: w.h, a: w.home && w.t < 1.9 ? 'trot' : 'run', t: w.t, fist: w.home && w.t < 1.9, lv: true })); }
}
