// 場上活球模擬：守備、跑壘、傳球、判定。純邏輯，60Hz。
import { BASES, MOUND, BASE_LEN, fenceH, fenceDist, angOf } from './field.js';
import { isFair } from './field.js';
const GAMBLE = { min: 0.9, max: 3, boost: 1.1, late: 24 }; // 飛撲選擇：最少思考秒數、最多缺幾公尺、拚命衝刺倍率、最晚幾格前決定
import { flyPath, at, DT, HZ } from './flight.js';

export const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const HOME = { P: [0, -17.6], C: [0, 1.5], '1B': [15.5, -26], '2B': [9.5, -40], '3B': [-16.5, -26.5], SS: [-10, -40], LF: [-35, -77], CF: [0, -96], RF: [35, -77] };
const OF = { LF: 1, CF: 1, RF: 1 };
const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const baseXZ = b => BASES[b % 4];

export function alignment(def, batterSide) {
  const o = {}; // batterSide: 'R' 拉打方向為左(-x)
  const pull = batterSide === 'L' ? 1 : -1;
  for (const p of POS) {
    let [x, z] = HOME[p];
    if (!OF[p] && p !== 'P' && p !== 'C') {
      if (def.infield === 'in') { z += p === '2B' || p === 'SS' ? 11 : 6; x *= 0.92; }
      if (def.infield === 'corners' && (p === '1B' || p === '3B')) { z += 8; x *= 0.9; }
      if (def.infield === 'dp') { if (p === '2B' || p === 'SS') { x *= 0.72; z += 2.5; } }
      const s = def.shift === 'pull' ? pull : def.shift === 'left' ? -1 : def.shift === 'right' ? 1 : 0;
      if (s) x += s * (p === '1B' || p === '3B' ? 1.5 : 5);
    }
    if (OF[p]) {
      const k = def.outfield === 'in' ? 0.84 : def.outfield === 'deep' ? 1.1 : 1; x *= k; z *= k;
      const s = def.shift === 'pull' ? pull : def.shift === 'left' ? -1 : def.shift === 'right' ? 1 : 0; x += s * 7;
    }
    o[p] = [x, z];
  }
  return o;
}

// 大範圍接球技：半徑、能接的最高高度（公尺）
const BIG = { glove: [8, 9], stretch: [13, 7], pile: [6, 15] };
const REACH_Y = 1.78; // 站著舉手套接得到的高度，再高就要跳
export class Play {
  // fielders: {pos:{pid,r,throws}}, runners:[{pid,r,base}] base 0=打者
  constructor({ rng, fielders, spots, runners, outs, opts, emit }) {
    this.rng = rng; this.outs0 = outs; this.outs = outs; this.opts = opts; this.grab = opts?.grab || 0; this.golem = opts?.golem ? { ...opts.golem } : null; this.emit = emit || (() => {});
    this.t = 0; this.done = false; this.F = POS.map(p => {
      const f = fielders[p], [x, z] = spots[p];
      return { pos: p, pid: f.pid, r: f.r, lefty: f.throws === 'L', x, z, y: 0, vx: 0, vz: 0, rot: Math.atan2(-x, -z), anim: OF[p] ? 'idle' : 'ready', at: 0, busy: 0, plan: null, cover: -1, react: 0, spd: (OF[p] ? 5.45 : 4.7) + f.r.spd * 0.022, arm: 33 + f.r.arm * 0.14 };
    });
    this.R = runners.map(r => ({ rp: r.rp, safe: false, pid: r.pid, r: r.r, start: r.base, s: r.base + (r.lead || 0), goal: r.base, v: r.v || 0, max: 6.95 + r.r.spd * 0.0245, delay: r.delay || 0, out: false, scored: false, tag: false, anim: 'run', at: 0, wait: 0, over: 0, go: !!r.go, x: 0, z: 0, rot: 0 }));
    this.ball = { x: 0, y: 1, z: 0, mode: 'dead' }; this.holder = null; this.thr = null; this.path = null; this.pi = 0;
    this.runs = []; this.log = { gems: [], errors: 0, caught: false, outsBy: [], firstField: null, dist: 0, hr: false, foul: false, throwsTo: [] };
    this.battery = this.R.find(r => r.start === 0) || null; this.quiet = 0; this.inAir = false; this.cmdThrow = -1; this.move = null; this.order = null; this.orderT = 0; this.orderPid = null; this.dive1 = null; this.foulOut = false;
    this.R.forEach(r => this.placeRunner(r));
  }
  f(p) { return this.F.find(f => f.pos === p); }
  setAnim(o, a) { if (o.anim !== a) { o.anim = a; o.at = 0; } }

  // ---- 擊球進場 ----
  hit(p0, v0, { bunt = false } = {}) {
    this.path = flyPath(p0, v0, { spin: bunt ? 0 : 1, batted: true, env: this.opts.env }); this.pi = 0; this.batted = true; this.bunt = bunt;
    this.ball.mode = 'free'; this.inAir = true; this.log.dist = this.path.dist; this.log.path = this.path;
    for (const f of this.F) f.react = (OF[f.pos] ? 0.5 : f.pos === 'P' ? 0.5 : f.pos === 'C' ? 0.6 : 0.42) - f.r.fld * 0.0014 + this.rng() * 0.08 + (f.pos === 'C' ? 0 : this.opts.lag || 0);
    if (this.opts.confuse) this.scatter(p0, this.opts.confuse);
    if (this.opts.scare) this.scare(this.opts.scare);
    if (bunt) for (const p of ['1B', '3B', 'P', 'C']) this.f(p).react *= 0.6;
    this.assign(); if (this.opts.askDive && !bunt) this.offerDive();
    const P = this.path, q = this.primary, on = b => this.R.some(r => r.start === b); // 內野高飛必死球：到最高點時宣告
    if (!bunt && this.outs < 2 && on(1) && on(2) && P.bounce * DT > 2.1 && P.fair === true && P.foulAt < 0 && q && !OF[q.pos] && q.plan?.air && q.plan.mode === 'stand' && q.plan.slack > 0.8) { let i = 0; while (i < P.n - 1 && P.pts[i * 3 + 1] < P.apex) i++; this.iflyAt = i; }
  }
  // 老大氣場：內野手腿軟；召喚大青蛙：落點附近的人被震倒
  scare({ id, pw }) {
    if (id === 'boss') for (const f of this.F) if (!OF[f.pos] && f.pos !== 'C') { f.react += 1.5 * pw + this.rng() * 0.3; f.stun = f.react; }
    if (id === 'frog') { const L = this.path.land || { x: 0, z: -40 }, a = clamp(angOf(L.x, L.z), -0.7, 0.7), r = clamp(hyp(L.x, L.z), 34, fenceDist(a) - 9); this.frog = { x: Math.sin(a) * r, z: -Math.cos(a) * r }; for (const f of this.F) if (f.pos !== 'C' && f.pos !== 'P' && hyp(f.x - this.frog.x, f.z - this.frog.z) < 26 * pw) { f.react += 1.6 * pw; f.stun = f.react; } }
  }
  // 一球變五球：四顆假球往旁邊飛，每個守備員先追錯
  scatter(p0, v) {
    this.fakes = [-0.42, -0.2, 0.22, 0.45].map((a, i) => { const k = 0.82 + this.rng() * 0.3, c = Math.cos(a), s = Math.sin(a), P = flyPath(p0, [(v[0] * c - v[2] * s) * k, v[1] * (0.8 + this.rng() * 0.5) + 1.5 + i, (v[0] * s + v[2] * c) * k], { sec: 5 }); return { P, x: P.land?.x ?? 0, z: P.land?.z ?? -30 }; });
    for (const f of this.F) { f.react += (0.8 + this.rng() * 0.45) * (this.opts.scare?.pw || 1); f.deco = [...this.fakes].sort((a, b) => hyp(a.x - f.x, a.z - f.z) - hyp(b.x - f.x, b.z - f.z))[0]; }
  }
  // ---- 守備特殊能力 ----
  skillNo(id, S) {
    const b = this.ball, free = b.mode === 'free', L = this.live(); if (this.done || this.endT || this.outs >= 3) return '這球已經結束'; if (id === 'undo') return this.t < 0.35 ? '等球飛出去' : this.log.hr && this.hrT && this.t > this.hrT + 2.8 ? '太晚了' : ''; if (this.log.hr) return '已經飛出場了'; if (this.foulOut) return '這是界外球';
    if (id === 'swap' && L.some(r => r.goal > r.s + 0.02 && r.s > Math.floor(r.s) + 0.08)) return ''; if (id === 'swap') return '沒有人在跑'; if (id === 'gum') return L.some(r => r.goal > r.s + 0.02 || r.delay > 0) ? '' : '沒有人在跑'; if (id === 'express') return ''; if (!free) return '球已經被接住'; if (this.t < 0.2) return '等球飛出去';
    if (id === 'golem') return this.golemSpot() ? '' : '球不會經過那裡'; if (id === 'warp') return !this.inAir && !isFair(b.x, b.z) ? '這是界外球' : ''; if (id === 'heavy' || id === 'wall') return id === 'wall' && !isFair(b.x, b.z) ? '這是界外球' : this.inAir && b.y > 2.2 ? '' : '球已經落地'; if (BIG[id]) return this.bigPlan(id, S?.pw) ? '' : '離球太遠'; return '';
  }
  skill(id, S) {
    const b = this.ball, pw = S?.pw || 1; this.S = S; let who = this.holder || this.primary || this.f('P'); this.sk = id; if (this.dive1?.st === 'ask') { this.dive1.st = 'no'; this.emit({ k: 'divepick', yes: false, pid: this.dive1.f.pid }); }
    if (id === 'undo') { this.undone = true; this.log.foul = true; this.log.caught = this.log.hr = false; this.done = true; this.emit({ k: 'undo' }); }
    else if (id === 'gum') { for (const r of this.live()) { r.delay = Math.max(r.delay, 2.3 * pw); r.v = 0; r.over = 0; } this.gumT = this.t + 2.3 * pw; }
    else if (id === 'swap') { this.swapped = []; for (const r of this.live()) { const n = Math.floor(r.s + 1e-3), k = r.s - n; if (r.goal > r.s && k > 0.05) { this.swapped.push({ pid: r.pid, x: r.x, z: r.z }); r.s = n + Math.min(k, 0.06); r.v = 0; r.delay = Math.max(r.delay, 0.35 * pw); r.over = 0; this.placeRunner(r); } } this.swapT = this.t; }
    else if (id === 'wall') { const P = this.path, i = Math.min(this.pi, P.n - 2), a = at(P, i, {}), c = at(P, i + 1, {}), vx = (c.x - a.x) * HZ, vz = (c.z - a.z) * HZ, l = hyp(vx, vz) || 1; this.wall = { x: b.x + (vx / l) * 1.2, z: b.z + (vz / l) * 1.2, r: Math.atan2(vx, vz), h: Math.max(10, b.y + 3), t: this.t }; this.path = flyPath({ x: b.x, y: b.y, z: b.z }, [-vx * 0.22, -2, -vz * 0.22], { batted: true, sec: 8 }); this.pi = 0; this.iflyAt = undefined; this.log.dist = this.path.dist; this.assign(); }
    else if (id === 'express') { this.fast = true; for (const f of this.F) { f.arm *= 1 + 2 * pw; f.spd *= 1 + 0.5 * pw; f.react = Math.min(f.react, 0.05); f.busy = Math.min(f.busy, 0.12); } if (b.mode === 'free') this.assign(); }
    else if (id === 'heavy') { const P = this.path, i = Math.min(this.pi, P.n - 2), a = at(P, i, {}), c = at(P, i + 1, {}); this.path = flyPath({ x: b.x, y: b.y, z: b.z }, [(c.x - a.x) * HZ * 0.14, -11, (c.z - a.z) * HZ * 0.14], { batted: true, sec: 8 }); this.pi = 0; this.iflyAt = undefined; this.log.dist = this.path.dist; for (const r of this.live()) r.max *= 0.5 / pw; this.heavyT = this.t; this.assign(); }
    else if (id === 'golem') { this.golem = { ...this.golemSpot(), R: 3.1 + 0.6 * pw, t: this.t }; this.assign(); }
    else if (BIG[id]) { this.big = this.bigPlan(id, pw); this.assign(); who = this.big.f; this.gloveF = who.pid; }
    else if (id === 'warp') {
      let f = S?.sig ? this.F.find(q => q.pid === S.pid) : null, bd = 1e9; if (!f) for (const q of this.F) { const d = hyp(q.x - b.x, q.z - b.z); if (d < bd) { bd = d; f = q; } } who = f; const air = this.inAir && !this.log.caught; this.from = { x: f.x, z: f.z }; this.warper = f.pid; f.x = b.x; f.z = b.z; const m = f.z < 0 ? fenceDist(angOf(f.x, f.z)) - 0.8 : 99, r = hyp(f.x, f.z); if (r > m) { f.x *= m / r; f.z *= m / r; } f.react = 0; f.lift = Math.max(0, b.y - 1.5); f.fall = 0; f.rot = Math.atan2(-f.x, -f.z);
      this.path.hr = -1; if (!air) this.path.fair = true; this.log.gems.push({ type: 'warp', pid: f.pid, pos: f.pos, air, t: this.t }); this.emit({ k: 'gem', type: 'warp', pid: f.pid }); this.take(f, false); this.setAnim(f, 'catch'); if (air && this.batted) this.catchOut(f); f.busy = 0.6 / pw;
    }
    return who.pid;
  }
  // 石巨人站的位置：球接下來會經過、又還在全壘打牆內的地方
  golemSpot() {
    const P = this.path, o = {}; if (!P || this.ball.mode !== 'free' || P.foulAt >= 0) return null; let best = null;
    for (let i = this.pi + 24; i < (P.hr >= 0 ? P.hr : P.n); i += 2) { at(P, i, o); const r = hyp(o.x, o.z), lim = fenceDist(angOf(o.x, o.z)) - 5; if (o.y > 8.2 || r < 42 || o.z > -20) continue; const k = Math.min(1, lim / r); best = { x: o.x * k, z: o.z * k }; if (P.hr < 0) break; }
    return best;
  }
  // 打到石巨人：球被拍落在牠腳邊
  bonk() {
    const g = this.golem, b = this.ball; if (!g || g.hit || !this.batted || this.log.hr || b.y > 9.2 || hyp(b.x - g.x, b.z - g.z) > g.R || this.log.firstField != null) return false; g.hit = this.t; g.hy = b.y; const l = hyp(g.x, g.z) || 1; this.path.fair = true; this.iflyAt = undefined; this.emit({ k: 'golem', x: b.x, y: b.y, z: b.z });
    this.log.dist = hyp(b.x, b.z); this.free({ x: g.x - (g.x / l) * (g.R + 0.3), y: Math.max(0.4, Math.min(b.y, 3)), z: g.z - (g.z / l) * (g.R + 0.3) }, [(-g.x / l) * 4, 1, (-g.z / l) * 4]); this.path.fair = true; return true;
  }
  // 放這招的會是哪位守備員
  skillBy(id, S) {
    if (BIG[id]) return this.bigPlan(id, S?.pw)?.f || this.primary || this.f('P'); if (id !== 'warp') return this.holder || this.primary || this.f('P');
    const b = this.ball; return (S?.sig && this.F.find(q => q.pid === S.pid)) || this.F.reduce((a, q) => (hyp(q.x - b.x, q.z - b.z) < hyp(a.x - b.x, a.z - b.z) ? q : a));
  }
  // 對決輸了：招式失效，去接球的人被轟飛，其他人頓一下
  skillLost(id, S, knock) {
    const f = this.skillBy(id, S); if (this.dive1?.st === 'ask') { this.dive1.st = 'no'; this.emit({ k: 'divepick', yes: false, pid: this.dive1.f.pid }); }
    if (knock && this.ball.mode === 'free') this.knock(f); else f.busy = Math.max(f.busy, 0.5); return f.pid;
  }
  knock(f) { const P = this.path, a = at(P, this.pi, {}), c = at(P, Math.min(P.n - 1, this.pi + 3), {}), l = hyp(c.x - a.x, c.z - a.z) || 1; f.dvx = ((c.x - a.x) / l) * 15; f.dvz = ((c.z - a.z) / l) * 15; f.rot = Math.atan2(-f.dvx, -f.dvz); this.setAnim(f, 'dive'); f.at = 0; f.blown = this.t; f.busy = 1.5; f.plan = null; this.replan(); }
  // 巨無霸手套、伸縮神手、分身疊羅漢：找最早能用大範圍撈到球的人
  bigPlan(id = 'glove', pw = 1) {
    const P = this.path, o = {}, [R0, top] = BIG[id], R = R0 * pw, end = P.hr >= 0 ? P.hr : P.n, bounce = P.bounce < 0 ? P.n : P.bounce;
    for (let i = this.pi + 8; i < end; i += 3) { at(P, i, o); if (P.foulAt >= 0 && i >= P.foulAt) break; if (o.y > top || Math.abs(o.x) - Math.abs(o.z) > 17 || o.z > 14) continue; let q = null, bd = 1e9; for (const f of this.F) { const d = hyp(o.x - f.x, o.z - f.z) - R - Math.max(0, (i - this.pi) * DT - f.react) * f.spd * 0.94; if (d < bd) { bd = d; q = f; } } if (bd <= 0) return { f: q, plan: { i, x: o.x, z: o.z, y: o.y, mode: 'big', air: this.inAir && i < bounce, slack: 1 } }; }
    return null;
  }
  // 捕手持球開始（盜壘、牽制）
  holdStart(pos) { const f = this.f(pos); this.take(f, true); f.busy = 0.51 - f.r.arm * 0.0012; this.coverAll(); }

  // 飛球落在「不飛撲就接不到」的距離時，讓玩家決定要不要賭
  offerDive() {
    const P = this.path, o = {}, cur = this.primary?.plan; if (P.hr >= 0 || (cur?.air && cur.mode !== 'dive')) return; const end = P.bounce < 0 ? P.n : P.bounce; let best = null;
    for (const f of this.F) {
      if (f.pos === 'P' || f.pos === 'C') continue;
      for (let i = this.pi + Math.round((f.react + GAMBLE.min) * HZ); i < end; i += 2) {
        at(P, i, o); if (o.y > 1.3 || (P.foulAt >= 0 && i >= P.foulAt)) continue; if (Math.abs(o.x) - Math.abs(o.z) > 17 || o.z > 14) break;
        const s = Math.max(0, hyp(o.x - f.x, o.z - f.z) - 0.75 - Math.max(0, (i - this.pi) * DT - f.react) * f.spd * GAMBLE.boost * 0.94); if (s <= GAMBLE.max && (!best || s < best.s)) best = { f, s, plan: { i, x: o.x, z: o.z, y: o.y, mode: 'dive', air: true, slack: -s } };
      }
    }
    if (!best || best.s < 0.12) return; const k = best.f.r.fld / 99; this.dive1 = { f: best.f, plan: best.plan, pr: clamp(0.7 + 0.2 * k - 0.26 * best.s, 0.12, 0.88), st: 'ask', end: best.plan.i - GAMBLE.late }; this.assign(); this.emit({ k: 'diveask', pid: best.f.pid, pr: this.dive1.pr });
  }
  // yes=飛撲賭一把；no=放慢等彈跳，確實擋下
  gamble(yes) { const D = this.dive1; if (D?.st !== 'ask' || this.ball.mode !== 'free') return false; D.st = yes ? 'go' : 'no'; this.assign(); this.emit({ k: 'divepick', yes, pid: D.f.pid }); return true; }

  free(p0, v0) { this.path = flyPath(p0, v0, { sec: 6, env: this.opts.env }); this.pi = 0; this.ball.mode = 'free'; this.holder = null; this.inAir = false; this.thr = null; this.assign(); }

  // ---- 守備分派 ----
  // 球正從高處掉下來：不必跳，等它落下或飛撲就好
  dropping(i) { const a = at(this.path, i, {}), b = at(this.path, i + 2, {}); return a.y - b.y > 0.6 * hyp(b.x - a.x, b.z - a.z); }
  bestPlan(f) {
    const P = this.path, o = {}; let best = null, dive = null;
    const airEnd = P.bounce < 0 ? P.n : P.bounce, limit = P.hr >= 0 ? P.hr : P.n;
    const avail = Math.max(f.react, f.busy);
    for (let i = this.pi + 1; i < limit; i += 2) {
      at(P, i, o); const t = (i - this.pi) * DT; if (o.y > 3.4) continue;
      if (P.foulAt >= 0 && (i >= P.foulAt || !this.inAir)) break;
      if (Math.abs(o.x) - Math.abs(o.z) > 17 || o.z > 14) break;
      const d = hyp(o.x - f.x, o.z - f.z), run = Math.max(0, t - avail) * f.spd * 0.94, air = i < airEnd && this.inAir;
      if (o.y < 2.35 && d - 0.75 - this.grab <= run) { if (!best || o.y < best.y) best = { i, x: o.x, z: o.z, y: o.y, mode: 'stand', air, slack: best ? best.slack : run - d }; if (o.y <= REACH_Y || i - (best.i0 ??= i) > 14) break; continue; } if (best) break;
      if (!dive && t > avail + 0.12) {
        if (o.y < 1.3 && d - 2.1 - this.grab <= run) dive = { i, x: o.x, z: o.z, y: o.y, mode: 'dive', air, slack: run - d };
        else if (o.y >= 2.35 && o.y < 3.35 && d - 0.7 <= run && !this.dropping(i)) dive = { i, x: o.x, z: o.z, y: o.y, mode: 'jump', air, slack: run - d };
      }
    }
    if (P.hr > this.pi && !P.grd && OF[f.pos] && (at(P, P.hr - 1, o), P.hrY < Math.min(4.35, fenceH(angOf(o.x, o.z)) + 1.15))) { // 沒收全壘打；高牆跳不到
      const i = P.hr - 1; const t = (i - this.pi) * DT, d = hyp(o.x - f.x, o.z - f.z);
      if (d - 1.4 <= Math.max(0, t - avail) * f.spd) return { i, x: o.x * 0.99, z: o.z * 0.99, y: o.y, mode: 'rob', air: true, slack: 0 };
    }
    if (dive?.mode === 'dive' && dive.air && this.dive1?.st === 'no') dive = null;
    if (dive && (!best || (dive.air && !best.air) || best.i - dive.i > 40)) {
      if (dive.mode === 'dive' && OF[f.pos] && dive.air && best && dive.slack < -2.2 && this.outs < 2 && this.rng() < 0.5) return best;
      return dive;
    }
    return best;
  }
  assign() {
    const c = [];
    for (const f of this.F) { f.plan = null; f.cover = -1; f.chase = false; const p = this.bestPlan(f); if (p) c.push([f, p]); }
    const key = ([f, p]) => Math.round(p.i / 10) * 10 - clamp(p.slack, -3, 6) * 0.6 + (p.air && (f.pos === 'P' || f.pos === 'C') && p.i > 90 ? 25 : 0) + (p.air && !OF[f.pos] && p.i > 150 ? 6 : 0) + (p.mode !== 'stand' ? 4 : 0);
    c.sort((a, b) => key(a) - key(b));
    this.primary = null; if (this.big) { this.foulOut = false; this.primary = this.big.f; this.primary.plan = this.big.plan; this.coverAll(); return; }
    const D = this.dive1 && this.inAir && ['ask', 'go'].includes(this.dive1.st) ? this.dive1 : null;
    if (D) { this.primary = D.f; D.f.plan = D.plan; }
    else if (!c.length && this.path.foulAt >= 0 && this.batted) { this.foulOut = true; this.foulPlan(); return; }
    else if (c.length) { this.primary = c[0][0]; this.primary.plan = c[0][1]; }
    else { // 追到最後
      const P = this.path, e = at(P, P.hr >= 0 ? P.hr : P.rest, {}); let bd = 1e9;
      for (const f of this.F) { const d = hyp(e.x - f.x, e.z - f.z); if (d < bd) { bd = d; this.primary = f; } }
      const lim = P.hr >= 0 ? 0.965 : 1; this.primary.plan = { i: P.rest, x: e.x * lim, z: e.z * lim, y: 0.1, mode: P.hr >= 0 ? 'watch' : 'stand', air: false, slack: 0 };
      if (P.hr >= 0) { const o = at(P, P.hr, {}); this.primary.plan.x = o.x * 0.97; this.primary.plan.z = o.z * 0.97; }
    }
    const b = c.find(([f]) => f !== this.primary && OF[f.pos]);
    if (b && OF[this.primary.pos]) { b[0].chase = true; b[0].tx = b[1].x * 1.04; b[0].tz = b[1].z * 1.04; }
    else if (!OF[this.primary.pos]) { // 內野處理，最近外野手補位
      const L = this.primary.plan; let bf = null, bd = 1e9; for (const f of this.F) if (OF[f.pos]) { const d = Math.abs(angOf(f.x, f.z) - angOf(L.x, L.z)); if (d < bd) { bd = d; bf = f; } }
      const a = angOf(L.x, L.z); bf.chase = true; bf.tx = Math.sin(a) * 58; bf.tz = -Math.cos(a) * 58;
    }
    this.coverAll();
  }
  // 接不到的界外球：大家目送，只有最近的人走幾步
  foulPlan() {
    const P = this.path, e = P.land || at(P, P.rest, {}); let bd = 1e9; for (const f of this.F) { const d = hyp(e.x - f.x, e.z - f.z); if (d < bd) { bd = d; this.primary = f; } }
    const f = this.primary, k = Math.min(3.5, bd * 0.4) / (bd || 1); f.plan = { i: P.rest, x: f.x + (e.x - f.x) * k, z: f.z + (e.z - f.z) * k, y: 0.1, mode: 'watch', air: false, slack: 0 };
  }
  coverAll() {
    const free = this.ball.mode === 'free', h = this.primary, off = b => { const B = baseXZ(b); return hyp(h.x - B.x, h.z - B.z); }, busy = (f, b) => f === h && (free || off(b) > 2.4), right = this.path ? at(this.path, Math.min(this.path.n - 1, 60), {}).x > 0 : this.stealSide === 'R';
    const pick = (b, list) => { if (!free && h && h.cover < 0 && off(b) < 1.6) { h.cover = b; return; } for (const p of list) { const f = this.f(p); if (!busy(f, b) && f.cover < 0) { f.cover = b; return; } } };
    for (const f of this.F) f.cover = -1; // 去追球的人離開壘包，就由下一位補位：一壘手接球時投手跑一壘
    pick(0, ['C', 'P', '1B']); pick(1, ['1B', 'P', '2B']); pick(2, right ? ['SS', '2B', 'P'] : ['2B', 'SS', 'P']); pick(3, ['3B', 'SS', 'P']);
    const p = this.f('P'); this.dash = this.batted && p.cover === 1; if (this.dash && free) p.react = Math.min(p.react, 0.2); // 球往一壘方向，投手馬上起跑
  }
  pace(f) { return this.dash && f.pos === 'P' && f.cover === 1 ? Math.max(6.3, f.spd * 1.12) : f.spd; } // 補一壘的投手全力衝
  coverer(b) { return this.F.find(f => f.cover === b % 4); }

  // ---- 時間估計 ----
  runTime(r, goal) { const d = Math.abs(goal - r.s) * BASE_LEN; return r.delay + d / r.max + Math.max(0, r.max - r.v) * 0.075; }
  throwT(f, b) { const B = baseXZ(b), d = hyp(B.x - f.x, B.z - f.z); return d / f.arm + (d > 55 ? (d - 55) * 0.02 : 0) + 0.04; }
  ballTime(b) {
    const h = this.holder;
    if (h) { const B = baseXZ(b), d = hyp(B.x - h.x, B.z - h.z); return Math.min(Math.max(h.busy, 0.12) + 0.26 + this.throwT(h, b), d / h.spd + h.busy); }
    if (this.thr) { const T = this.thr, left = T.T - T.t; return T.base === b % 4 ? left : left + 0.7 + this.throwT(T.to, b); }
    const f = this.primary; if (!f || !f.plan) return 9;
    const p = f.plan; if (p.mode === 'watch') return 99;
    const B = baseXZ(b), d = hyp(B.x - p.x, B.z - p.z);
    return Math.max(0, (p.i - this.pi) * DT) + (OF[f.pos] ? 1.1 : 0.84) + (p.mode === 'stand' ? 0 : 0.8) + this.throwT({ x: p.x, z: p.z, arm: f.arm }, b);
  }
  live() { return this.R.filter(r => !r.out && !r.scored); }
  forced(r) {
    if (r.start === 0) return true; if (!this.battery || this.battery.out || this.log.caught || !this.batted) return false;
    for (let b = 1; b < r.start; b++) { const q = this.R.find(k => k.start === b); if (!q || q.out) return false; }
    return true;
  }

  // ---- 跑壘決策 ----
  think(r, ahead) {
    if (r.over > 0) return;
    if (r.safe) { r.goal = r.start + 1; return; }
    const agg = this.opts.aggr ?? 0, eps = 1e-3, on = Math.abs(r.s - Math.round(r.s)) < eps, cap = ahead ? Math.ceil(ahead.goal) - (ahead.goal >= 4 ? 0 : 1) : 4;
    if (this.path && this.path.hr >= 0 && !this.robbing()) { r.goal = 4; return; }
    if (r.go && !this.batted && r.s < r.start + 1 - eps && !(this.order === 'back' && this.orderT > 0)) { r.goal = r.start + 1; return; }
    if (r.tag) { r.goal = r.start; if (on && Math.round(r.s) === r.start) r.tag = false; else return; }
    if (this.foulOut) { r.goal = r.start ? r.start : r.s; return; }
    if (this.order && this.orderT > 0 && (!this.orderPid || this.orderPid === r.pid)) {
      if (this.order === 'go') r.goal = Math.min(cap, Math.floor(r.s + 0.02) + 1);
      else r.goal = this.inAir || !this.forced(r) ? Math.max(r.start, Math.floor(r.s + eps)) : Math.max(r.start + 1, Math.floor(r.s + eps));
      return;
    }
    if (this.inAir && this.batted) {
      const p = this.primary?.plan, caught = p && p.air && !(this.path.foulAt >= 0 && !p);
      if ((this.outs >= 2 && !this.log.ifly) || r.start === 0) { if (r.goal < r.start + 1) r.goal = r.start + 1; return; }
      if (r.go && this.path.apex < 6) { r.goal = r.start + 1; return; }
      if (caught) {
        const deep = hyp(p.x, p.z), hold = this.log.ifly || (p.mode === 'stand' && deep < 48) ? 0.09 : p.mode !== 'stand' ? 0.34 : 0.2; // 內野高飛只離壘幾步
        r.goal = r.start === 3 || (r.start === 2 && deep > 82) ? r.start : r.start + hold; return;
      }
      r.goal = Math.min(cap, r.start + (this.path.bounce - this.pi < 25 ? 1 : 0.45)); return;
    }
    const must = this.forced(r) && r.s < r.start + 1 - eps ? r.start + 1 : -1;
    if (must > 0) { r.goal = must; if (r.s > must - 0.45) { const nx = must + 1; if (nx <= cap && this.safeTo(r, nx, agg + 0.25)) r.goal = nx; } return; }
    const cur = Math.floor(r.s + eps), frac = r.s - cur;
    if (r.goal > r.s + eps && frac > 0.55) { if (r.s > r.goal - 0.35 && r.goal < Math.min(4, cap) && this.safeTo(r, r.goal + 1, agg)) r.goal++; return; }
    const nx = cur + 1;
    if (nx <= Math.min(4, cap) && this.safeTo(r, nx, frac > 0.2 ? agg - 0.25 : agg)) r.goal = nx; else r.goal = cur;
  }
  safeTo(r, b, agg) {
    let m = 0.42 - agg * 0.38; if (b === 4 && this.outs === 2) m -= 0.3; if (b === 3 && this.outs === 2) m += 0.15; if (b === 3 && this.outs === 0) m += 0.15;
    if (this.opts.squeeze && b === 4) m -= 1.2;
    return this.runTime(r, b) + m < this.ballTime(b);
  }
  robbing() { return this.primary?.plan?.mode === 'rob'; }

  // ---- 每格 ----
  step() {
    if (this.done) return; this.t += DT; const n = Math.round(this.t * HZ);
    if (this.orderT > 0) this.orderT -= DT; else this.order = null;
    if (this.dive1?.st === 'ask' && this.pi >= this.dive1.end) this.gamble(false);
    if (this.foulOut && !this.inAir && this.t > 1 && this.ball.mode === 'free' && !isFair(this.ball.x, this.ball.z)) { this.log.foul = true; this.done = true; this.emit({ k: 'foul' }); return; }
    // 跑者
    const L = this.live().sort((a, b) => b.s - a.s || b.start - a.start);
    if (n % 4 === 0) L.forEach((r, i) => this.think(r, L[i - 1]));
    for (const r of L) this.moveRunner(r); for (const r of this.R) if (r.out) { r.at += DT; this.coastOut(r); }
    // 球
    if (this.ball.mode === 'free') this.stepFree(); else if (this.ball.mode === 'throw') this.stepThrow();
    // 守備員
    for (const f of this.F) this.moveFielder(f);
    if (this.holder) { this.carry(); if (this.holder) this.checkOuts(); }
    if (this.outs >= 3 && !this.endT) this.endT = this.t + 0.8;
    this.checkEnd();
  }
  // 出局後順著衝勁減速，滑壘的人滑完再站起來（只影響畫面，不改壘位）
  coastOut(r) {
    r.outT = (r.outT || 0) + DT; if (r.v > 0) { r.v = Math.max(0, r.v - (r.anim === 'slide' ? 36 : 20) * DT); const back = r.goal < r.s ? -1 : 1, b = Math.min(3, Math.max(0, Math.floor(r.s + 1e-6))), A = BASES[b], B = BASES[(b + 1) % 4], k = (back * r.v * DT) / BASE_LEN; r.x += (B.x - A.x) * k; r.z += (B.z - A.z) * k; }
    if (r.anim === 'slide' && r.outT > 0.7) this.setAnim(r, 'out');
  }
  moveRunner(r) {
    r.at += DT; if (r.delay > 0) { r.delay -= DT; return; }
    if (r.over > 0) { r.over -= DT; if (r.over <= 0) r.v = 0; this.placeRunner(r); return; }
    const d = r.goal - r.s;
    if (Math.abs(d) < 1e-3) { r.s = r.goal; r.v = 0; if (r.s >= 4) this.touchHome(r); else this.setAnim(r, 'lead'); this.placeRunner(r); return; }
    r.v = Math.min(r.max, r.v + 13 * DT); const step = (r.v * DT) / BASE_LEN;
    if (Math.abs(d) <= step) {
      const fwd = d > 0; r.s = r.goal; const b = Math.round(r.s); if (fwd && b > r.start) (this.arr ||= []).push({ r, b, t: this.t });
      if (b >= 4) this.touchHome(r);
      else if (b === 1 && r.start === 0 && r.v > 5) r.over = 1.0;
      else r.v = 0;
    } else r.s += Math.sign(d) * step;
    if (d < 0) r.v = Math.min(r.v, r.max * 0.85);
    // 滑壘
    const left = (r.goal - r.s) * BASE_LEN, tight = r.goal >= 2 && left < 3.6 && left > 0 && this.ballTime(Math.round(r.goal)) < 0.8 && !(this.path?.hr >= 0);
    this.setAnim(r, tight || (r.anim === 'slide' && left > 0) ? 'slide' : r.scored ? 'cheer' : 'run'); this.placeRunner(r);
  }
  touchHome(r) { if (r.scored || r.tag) return; r.scored = true; this.runs.push({ r, t: this.t }); this.emit({ k: 'score', pid: r.pid }); this.setAnim(r, 'cheer'); }
  placeRunner(r) {
    const i = Math.min(3, Math.floor(r.s + 1e-6)), f = clamp(r.s - i, 0, 1), a = BASES[i], b = BASES[(i + 1) % 4];
    let x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f; const bow = r.goal - r.start > 1.05 ? Math.sin(f * Math.PI) * 1.6 : 0;
    const nx = -(b.z - a.z) / BASE_LEN, nz = (b.x - a.x) / BASE_LEN; x += nx * bow; z += nz * bow;
    if (r.over > 0) { const k = Math.sin((1 - r.over) * Math.PI) * 3.4; x += 0.707 * k; z -= 0.707 * k; }
    const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 1e-5) r.rot = Math.atan2(dx, dz); r.x = x; r.z = z;
  }
  stepFree() {
    this.pi++; const P = this.path; at(P, this.pi, this.ball); if (this.golem && this.bonk()) return;
    if (this.inAir && P.bounce >= 0 && this.pi >= P.bounce) { this.inAir = false; this.emit({ k: 'bounce' }); }
    if (P.hr >= 0 && this.pi === P.hr && !this.log.hr) {
      if (P.grd) { this.groundRule(); return; }
      this.log.hr = true; this.emit({ k: 'hr' });
    }
    if (this.batted && this.inAir && this.pi === this.iflyAt && this.battery && !this.battery.out) { this.log.ifly = true; this.emit({ k: 'ifly' }); this.out(this.battery, '內野高飛', null); }
    if (this.pi === P.wall) this.emit({ k: 'wall' });
    if (this.batted && P.foulAt >= 0 && this.pi >= P.foulAt && !this.log.hr) { this.log.foul = true; this.done = true; this.emit({ k: 'foul' }); return; }
    for (const f of this.F) this.tryField(f);
  }
  groundRule() { for (const r of this.live()) { r.goal = Math.min(4, r.start + 2); r.s = r.goal; if (r.goal === 4) { r.scored = true; this.runs.push({ r, t: this.t }); } } this.log.grd = true; this.done = true; }

  tryField(f) {
    if (this.ball.mode !== 'free' || f.busy > 0 || f.react > 0) return;
    const b = this.ball, d = hyp(b.x - f.x, b.z - f.z), p = f.plan, manual = this.move && f === this.primary;
    const spd = this.path.spd[Math.min(this.pi, this.path.n - 1)];
    let mode = null;
    if (f.diveT > 0) { if (d < 2.3 && b.y < 1.7) mode = 'dive'; }
    else if (manual) { if (d < 1.15 && b.y < 2.4 && (b.y <= REACH_Y || this.leaving(f))) mode = 'stand'; }
    else if (p) {
      const left = (p.i - this.pi) * DT;
      if (p.mode === 'big') { if (left > 0) return; mode = 'big'; }
      else if (p.mode === 'stand') { if (d < 1.0 + this.grab && b.y < 2.4 && (left <= 0.02 || b.y <= REACH_Y)) mode = 'stand'; else if (left < -0.35) return this.replan(); }
      else if (p.mode !== 'watch') {
        if (p.mode === 'dive' && left < 0.3 && left > 0 && f.anim !== 'dive') { this.setAnim(f, 'dive'); f.rot = Math.atan2(p.x - f.x, p.z - f.z); f.dvx = (p.x - f.x) / 0.36; f.dvz = (p.z - f.z) / 0.36; const H = clamp(p.y - 0.4, 0, 1.15); if (H > 0.12) f.leap = { tc: this.t + left, up: 0.3, dn: 0.24 + H * 0.14, H }; }
        if (left <= 0) { if (p.mode === 'rob' && this.pi >= this.path.hr) { p.mode = 'watch'; return; } mode = p.mode; }
      }
      if (p.mode !== 'dive' && p.mode !== 'watch' && p.mode !== 'big' && p.y > REACH_Y + 0.12 && !f.hop && left > 0 && d < 5) { const H = clamp(p.y - 2.12, 0, 2), U = 0.3 + 0.13 * H; if (left <= U) this.jumpAt(f, left, H, p); }
    } else if (d < 0.8 && b.y < 2 && spd < 34) mode = 'stand';
    if (!mode) return;
    if (this.batted && !this.inAir && this.path.fair !== true && this.log.firstField == null && !isFair(b.x, b.z)) { this.log.foul = true; this.done = true; this.emit({ k: 'foul' }); return; }
    if (this.burn > 0 && this.batted && f.pos !== 'C') { // 隕石打擊：來接的人被轟飛
      this.burn--; this.emit({ k: 'blown', pid: f.pid, x: f.x, z: f.z }); this.knock(f); return;
    }
    const air = this.inAir, k = f.r.fld / 99; let pr;
    if (mode === 'big') pr = 1; else if (mode === 'stand') pr = 0.955 + 0.044 * k - Math.max(0, spd - 32) * 0.009 - (air ? 0 : 0.004) - (f.pen || 0);
    else if (mode === 'dive' && this.dive1?.st === 'go' && this.dive1.f === f && air) pr = this.dive1.pr;
    else if (mode === 'dive') pr = 0.36 + 0.46 * k - Math.max(0, spd - 34) * 0.01; else if (mode === 'jump') pr = 0.5 + 0.4 * k; else pr = 0.25 + 0.4 * k;
    if (this.rng() < pr) {
      this.path.hr = -1;
      if (mode !== 'stand') { this.log.gems.push({ type: mode, pid: f.pid, pos: f.pos, air, t: this.t }); this.emit({ k: 'gem', type: mode === 'big' ? this.sk : mode, pid: f.pid }); }
      if (mode === 'big') { this.pull = { t: 0.4, x: b.x, y: b.y, z: b.z }; this.big = null; this.path.fair ??= true; this.log.gems.at(-1).type = this.sk; }
      if (this.grab && d > 1.1 && mode === 'stand') { this.pull = { t: 0.3, x: b.x, y: b.y, z: b.z }; this.vine = { t: this.t, x: b.x, y: b.y, z: b.z, pid: f.pid }; }
      this.take(f, false, mode === 'big' ? 'stand' : mode); if (air && this.batted) this.catchOut(f);
      f.busy = mode === 'dive' ? 0.75 : mode === 'stand' ? (OF[f.pos] ? 0.72 : 0.48) : 0.65;
    } else if (mode === 'stand') {
      this.log.errors++; this.emit({ k: 'error', pid: f.pid, pos: f.pos }); this.log.errPid = f.pid; f.busy = 0.75; this.setAnim(f, 'field');
      const a = this.rng() * 6.28, q = 1.5 + this.rng() * 3; this.batted && (this.path.fair = true); this.free({ x: b.x, y: Math.max(0.3, b.y), z: b.z }, [Math.cos(a) * q, 2.2, Math.sin(a) * q]);
    } else { f.busy = mode === 'dive' ? 1.0 : 0.6; f.plan = null; if (this.dive1?.st === 'go' && this.dive1.f === f) { this.dive1.st = 'no'; this.emit({ k: 'divemiss', pid: f.pid }); } this.replan(); }
  }
  // 起跳：在最高點剛好碰到球。H=身體離地的高度，跳起後一路往接球點飄過去
  jumpAt(f, left, H, p) { this.setAnim(f, 'jump'); f.at = Math.max(0, 0.3 - left); f.hop = { tc: this.t + left, U: Math.max(left, 0.3 + 0.13 * H), H, x: p.x, z: p.z }; f.rot = Math.atan2(this.ball.x - f.x, this.ball.z - f.z); }
  // 球下一刻就要離開手套範圍
  leaving(f) { const o = at(this.path, Math.min(this.pi + 2, this.path.n - 1), {}); return hyp(o.x - f.x, o.z - f.z) > 1.05; }
  replan() { const hr = this.path.hr; if (hr >= 0 && this.robbing()) { this.primary.plan = { ...this.primary.plan, mode: 'watch' }; return; } this.assign(); }
  take(f, quiet, mode) {
    this.holder = f; this.ball.mode = 'held'; this.thr = null; f.heldT = 0; f.goBase = -1; f.decided = false; if (this.log.firstField == null) this.log.firstField = f.pos;
    if (!quiet) { if ((!mode || mode === 'stand') && !f.hop) { if (this.ball.y > REACH_Y + 0.12 && this.ball.y < 2.5 && !f.lift) this.jumpAt(f, 0.02, Math.max(0, this.ball.y - 2.12), f); else this.setAnim(f, this.ball.y > 1.3 ? 'catch' : 'field'); } this.emit({ k: 'glove', pid: f.pid }); }
    this.primary = f; f.plan = null; const c = f.cover; this.coverAll(); if (c >= 0 && this.coverer(c) === undefined) f.cover = c;
  }
  catchOut(f) {
    this.log.caught = true; this.inAir = false; this.emit({ k: 'catch', pid: f.pid }); this.log.catchPid = f.pid;
    if (this.battery && !this.battery.out) this.out(this.battery, '接殺', f);
    for (const r of this.R) if (r.scored) { r.scored = false; this.runs = this.runs.filter(x => x.r !== r); }
    for (const r of this.live()) if (r.s !== r.start) { r.tag = true; r.goal = r.start; r.over = 0; }
  }
  out(r, how, f) {
    if (r.out || this.outs >= 3) return; const force = how === '一壘刺殺' || how === '封殺' || (how === '觸殺' && r.start > 0 && !r.tag && r.s < r.start + 1 && this.forced(r)); r.out = true; r.outT = 0; this.outs++; if (r.anim !== 'slide') this.setAnim(r, 'out');
    this.log.outsBy.push({ pid: r.pid, how, pos: f?.pos, rp: r.rp, force, batterBefore1: r.start === 0 && r.s < 1, t: this.t }); this.emit({ k: 'out', pid: r.pid, how }); if (how !== '接殺') { const back = how === '回壘不及' || r.goal < r.s, b = back ? Math.max(1, Math.floor(r.s + 1e-6)) : Math.min(4, Math.floor(r.s + 1e-6) + 1); this.emit({ k: 'near', out: true, base: b, pid: r.pid, d: (Math.abs(b - r.s) * BASE_LEN) / Math.max(4, r.v || 0) }); }
  }
  checkOuts() {
    const h = this.holder; h.heldT += DT; this.nearSafe(h);
    for (const r of this.live()) {
      if (this.outs >= 3) return;
      const near = Math.round(r.s), onBase = Math.abs(r.s - near) < 1e-3 && (near > 0 || r.start === 0);
      if (r.over > 0 || r.safe) continue;
      if (r.tag && h.heldT > 0.03) { const B = baseXZ(r.start); if (hyp(h.x - B.x, h.z - B.z) < 1.15) { this.out(r, '回壘不及', h); continue; } }
      if (!onBase && r.goal >= r.s && r.s < r.start + 1 && this.forced(r) && h.heldT > 0.02) { const b = r.start + 1, B = baseXZ(b); if (hyp(h.x - B.x, h.z - B.z) < 1.15 && !(r.start === 0 && this.log.caught)) { this.out(r, r.start === 0 ? '一壘刺殺' : '封殺', h); continue; } }
      if (!onBase && h.heldT > 0.07 && hyp(h.x - r.x, h.z - r.z) < 0.95) { this.setAnim(h, 'tag'); h.tagP = r.pid; h.rot = Math.atan2(r.x - h.x, r.z - h.z); h.busy = Math.max(h.busy, 0.34); this.out(r, '觸殺', h); }
    }
  }
  // 觸殺：跑者靠近時面向他、迎上半步，把手套裡的球伸過去；守壘的人不離開壘包太遠
  tagStep(f) {
    if (this.thrPend || f.heldT < 0.05 || f.lift > 0 || f.anim === 'dive' || (f.anim === 'tag' && f.at < 0.6)) { const q = f.anim === 'tag' && f.at < 0.6 && !this.thrPend; if (q) { const r = this.R.find(r => r.pid === f.tagP); if (r && hyp(r.x - f.x, r.z - f.z) > 0.2) f.rot = Math.atan2(r.x - f.x, r.z - f.z); } return q; }
    let r = null, d = 3.4; if (this.outs < 3) for (const q of this.live()) {
      const k = Math.round(q.s); if (q.safe || q.over > 0 || (Math.abs(q.s - k) < 1e-3 && (k > 0 || q.start === 0)) || Math.abs(q.goal - q.s) < 1e-3) continue;
      const b = q.goal > q.s ? Math.ceil(q.s) : Math.floor(q.s), B = baseXZ(b), e = hyp(q.x - f.x, q.z - f.z); if (q.goal > q.s && q.s < q.start + 1 && this.forced(q) && hyp(B.x - f.x, B.z - f.z) < 1.5) continue; // 封殺踩壘就好
      const near = hyp(B.x - f.x, B.z - f.z) < hyp(B.x - q.x, B.z - q.z) + 0.6; if (e < (near ? d : Math.min(d, 1.5))) { d = e; r = q; }
    }
    if (!r) { if (f.anim === 'tagset') this.setAnim(f, 'hold'); return false; }
    f.tagP = r.pid; f.rot = Math.atan2(r.x - f.x, r.z - f.z); this.setAnim(f, 'tagset');
    if (d > 0.8) { const v = Math.min(2.6 * DT, d - 0.8), nx = f.x + ((r.x - f.x) / d) * v, nz = f.z + ((r.z - f.z) / d) * v; let ok = true; for (let b = 0; b < 4; b++) { const B = baseXZ(b), a = hyp(f.x - B.x, f.z - B.z), c = hyp(nx - B.x, nz - B.z); if (a < 1.3 && c > 0.95 && c > a) ok = false; } if (ok) { f.x = nx; f.z = nz; } }
    return true;
  }
  // 跑者剛踩到壘包，球就到了：給裁判比安全用
  nearSafe(h) {
    if (!this.arr?.length || h.heldT < 0.02) return; for (const a of this.arr) { if (a.used || a.r.out || this.t - a.t > 1.1) continue; const B = baseXZ(a.b); if (hyp(h.x - B.x, h.z - B.z) < 1.15) { a.used = true; this.emit({ k: 'near', out: false, base: a.b, pid: a.r.pid, d: Math.max(0.01, this.t - a.t - 0.02) }); } }
  }
  // 持球者決策
  carry() {
    const h = this.holder; this.ball.x = h.x + Math.sin(h.rot) * 0.35; this.ball.z = h.z + Math.cos(h.rot) * 0.35; this.ball.y = 1.15 + (h.lift || 0); if (this.pull) { const k = 1 - (this.pull.t -= DT) / 0.4, u = k * k * (3 - 2 * k), q = this.pull; if (k >= 1) this.pull = null; else { this.ball.x = q.x + (this.ball.x - q.x) * u; this.ball.y = q.y + (this.ball.y - q.y) * u; this.ball.z = q.z + (this.ball.z - q.z) * u; } }
    if (h.busy > 0 || this.thrPend) { if (this.thrPend) { this.thrPend.t -= DT; if (this.thrPend.t <= 0.24) this.setAnim(h, 'throw'); if (this.thrPend.t <= 0) this.release(); } return; }
    if (this.outs >= 3) return;
    const L = this.live().filter(r => !r.safe && (r.goal > r.s + 1e-3 || r.tag)), manual = this.opts.manualThrow;
    if (this.cmdThrow >= 0) { const b = this.cmdThrow; this.cmdThrow = -1; if (this.coverer(b) !== h) return this.throwTo(b); h.goBase = b; }
    if (manual && h.heldT < 1.6 && L.length) return;
    let best = null;
    for (const r of L) {
      const b = r.tag ? r.start : Math.ceil(r.s + 1e-3), tr = this.runTime(r, b), B = baseXZ(b), d = hyp(B.x - h.x, B.z - h.z);
      const walk = d < 1.1 ? 0 : d / h.spd, c = this.coverer(b); let th = 0.26 + this.throwT(h, b);
      if (c && c !== h) { const cd = hyp(B.x - c.x, B.z - c.z); th = Math.max(th, cd / this.pace(c)); } else if (c === h || !c) th = 99;
      const self = d < 9 && (d < 5.5 || r.tag || tr - th < 0.25 ? walk < th + 0.25 : false), tb = self ? walk : th, force = r.tag || this.forced(r), m = tr - tb - (force ? 0.03 : 0.2);
      if (m <= 0) continue;
      let v = b === 4 ? 6 : 1 + b * 0.35; if (this.outs === 2) v = 2 + Math.min(m, 1.2) * 2; else { if (m < 0.18) v -= 1.6; if (force && b === 2 && m > 0.25) v += 1.2; if (r.start === 0) v += 0.4; }
      if (!best || v > best.v) best = { v, b, self };
    }
    if (best) { if (best.self) { h.goBase = best.b % 4; return; } return this.throwTo(best.b); }
    h.goBase = -1;
    // 沒有出局機會：外野手回傳內野
    if (OF[h.pos] || hyp(h.x, h.z) > 48) {
      const lead = this.live().sort((a, b) => b.s - a.s)[0]; let b = lead ? Math.min(4, Math.max(2, Math.floor(lead.s + 0.3) + 1)) : 2; if (b === 4 && lead && lead.s < 3.2 && lead.goal <= 3) b = 2;
      return this.throwTo(b);
    }
  }
  throwTo(b) {
    const h = this.holder, to = this.coverer(b); if (!to || to === h) { h.busy = 0.1; return; }
    const B = baseXZ(b); h.rot = Math.atan2(B.x - h.x, B.z - h.z); const late = clamp(hyp(B.x - to.x, B.z - to.z) / this.pace(to) - this.throwT(h, b) - 0.24, 0, this.dash && b === 1 ? 1.7 : 0.7); this.setAnim(h, late > 0.02 ? 'hold' : 'throw'); this.thrPend = { b: b % 4, t: (this.fast ? 0.12 : 0.24) + late, to }; // 補位還沒到就先握著球，不丟高吊球
    this.log.throwsTo.push(b);
  }
  release() {
    const { b, to } = this.thrPend, h = this.holder; this.thrPend = null; const B = baseXZ(b), d = hyp(B.x - h.x, B.z - h.z); let T = this.throwT(h, b);
    const need = hyp(B.x - to.x, B.z - to.z) / this.pace(to); if (need > T) T = Math.min(need, T + 0.15);
    const pe = (0.007 + (1 - h.r.fld / 99) * 0.022) * (d > 25 ? 1.4 : 1) * (this.log.gems.length ? 1.6 : 1), wild = this.rng() < pe && !this.fast;
    this.thr = { from: { x: h.x, y: 1.7, z: h.z }, x: B.x * 0.985, z: B.z + (b === 0 ? -0.35 : 0.2), T, t: 0, to, base: b, wild, arc: Math.min(1.9, 0.08 + d * 0.0125 + Math.max(0, d - 45) * 0.012), hop: d > 66 ? 0.82 : 0 }; // 平射；外野長傳一彈跳進壘
    h.busy = 0.35; this.holder = null; this.ball.mode = 'throw'; this.emit({ k: 'throw', base: b });
  }
  stepThrow() {
    const T = this.thr; T.t += DT; const s = Math.min(1, T.t / T.T), b = this.ball;
    b.x = T.from.x + (T.x - T.from.x) * s; b.z = T.from.z + (T.z - T.from.z) * s; 
    if (T.hop) { const k = T.hop, q = s < k ? s / k : (s - k) / (1 - k); b.y = s < k ? T.from.y * (1 - q) + 0.06 + 4 * T.arc * q * (1 - q) : 0.06 + 0.95 * q + 1.1 * q * (1 - q); if (s >= k && !T.hopped) { T.hopped = true; this.emit({ k: 'bounce' }); } }
    else b.y = T.from.y + (1.1 - T.from.y) * s + 4 * T.arc * s * (1 - s);
    if (s < 1) return;
    const f = T.to, d = hyp(f.x - T.x, f.z - T.z);
    if (T.wild || d > 2.2) {
      if (T.wild) { this.log.errors++; this.emit({ k: 'error', wild: true }); }
      const dx = T.x - T.from.x, dz = T.z - T.from.z, l = hyp(dx, dz) || 1; f.busy = 0.3; this.free({ x: b.x, y: 0.8, z: b.z }, [(dx / l) * 9, 1, (dz / l) * 9]); return;
    }
    f.x += (T.x - f.x) * 0.5; f.z += (T.z - f.z) * 0.5; this.take(f, false); f.busy = 0.46 - f.r.fld * 0.0012; this.setAnim(f, 'stretch');
  }
  moveFielder(f) {
    f.at += DT; if (f.hop) { // 空中：只照跳躍的弧線移動，落地前不換動作
      const h = f.hop, q = (this.t - h.tc) / h.U; if (this.holder !== f && q < 0) { const n = Math.max(DT, h.tc - this.t), dx = h.x - f.x, dz = h.z - f.z, d = hyp(dx, dz), v = Math.min(f.spd * 0.8, Math.max(0, d - 0.12) / n) * DT; if (d > 0.01) { f.x += (dx / d) * v; f.z += (dz / d) * v; } } f.lift = Math.min(Math.max(0, h.H * (1 - q * q)), (f.lift || 0) + 9 * DT); f.fall = 0; if (f.react > 0) f.react -= DT; if (f.busy > 0) f.busy -= DT; if (q < 1 || f.at < 0.56) return; f.hop = null; f.lift = 0; }
    if (f.leap) { const h = f.leap, d = this.t - h.tc, q = d / (d < 0 ? h.up : h.dn); f.fall = 0; if (f.anim !== 'dive' || q >= 1) f.leap = null; else f.lift = Math.max(0, h.H * (1 - q * q)); } // 飛撲接高球：身體騰空，在接球那一刻最高
    else if (f.lift > 0) { f.fall += 26 * DT; f.lift = Math.max(0, f.lift - f.fall * DT); }
    if (f.react > 0) { f.react -= DT; if (f.deco && f.react > 0.1 && f.react < 1.05 && this.ball.mode === 'free') { const dx = f.deco.x - f.x, dz = f.deco.z - f.z, d = hyp(dx, dz); if (d > 1) { f.x += (dx / d) * f.spd * 0.7 * DT; f.z += (dz / d) * f.spd * 0.7 * DT; f.rot = Math.atan2(dx, dz); this.setAnim(f, 'run'); } } if (f.react <= 0 && f.deco && this.ball.mode === 'free') { f.deco = null; this.assign(); } return; }
    if (f.diveT > 0) f.diveT -= DT;
    if (f.anim === 'dive' && f.at < 0.36 && f.dvx !== undefined) { f.x += f.dvx * DT * 0.8; f.z += f.dvz * DT * 0.8; if (f.busy > 0) f.busy -= DT; return; }
    if (this.holder === f && this.tagStep(f)) { if (f.busy > 0) f.busy -= DT; return; }
    if (f.busy > 0) { f.busy -= DT; return; }
    if (this.thrPend && this.holder === f) return;
    let tx = f.x, tz = f.z, lookBall = true;
    if (this.move && f === this.primary && this.ball.mode === 'free') { const l = hyp(this.move.x, this.move.z); if (l > 0.1) { tx = f.x + (this.move.x / l) * 5; tz = f.z + (this.move.z / l) * 5; } }
    else if (this.holder === f) { if (f.goBase >= 0) { const B = baseXZ(f.goBase); tx = B.x; tz = B.z; } }
    else if (f.plan && this.ball.mode === 'free') { tx = f.plan.x; tz = f.plan.z; }
    else if (f.chase && this.ball.mode === 'free') { tx = f.tx; tz = f.tz; }
    else if (this.log.hr && f.cover >= 0) { const B = baseXZ(f.cover); tx = f.cover === 0 ? -2.6 : B.x * 1.22; tz = f.cover === 0 ? 1.8 : f.cover === 2 ? B.z - 4 : B.z; } // 讓出跑道給繞壘的打者
    else if (f.cover >= 0) { const B = baseXZ(f.cover); tx = B.x * 0.97; tz = f.cover === 0 ? -0.5 : f.cover === 2 ? B.z + 0.4 : B.z; if (this.holder?.goBase === f.cover && f.cover) { tx *= 0.9; tz *= 0.92; } }
    const dx = tx - f.x, dz = tz - f.z, d = hyp(dx, dz);
    if (d > 0.15) {
      const v = Math.min(this.foulOut ? 2.2 : this.dive1?.st === 'go' && this.dive1.f === f && this.inAir ? f.spd * GAMBLE.boost : this.pace(f), d / DT); f.x += (dx / d) * v * DT; f.z += (dz / d) * v * DT; f.rot = Math.atan2(dx, dz); this.setAnim(f, 'run');
      const r = hyp(f.x, f.z), m = f.z < 0 ? fenceDist(angOf(f.x, f.z)) - 0.8 : 99; if (r > m) { f.x *= m / r; f.z *= m / r; }
      const g = this.golem; if (g) { let ax = f.x - g.x, az = f.z - g.z, q = hyp(ax, az); if (q < 2.3) { if (q < 0.05) { ax = 1; az = 0; q = 1; } const s = ax * dz - az * dx > 0 ? 1 : -1; ax /= q; az /= q; f.x = g.x + ax * 2.3 - az * s * f.spd * DT * 0.8; f.z = g.z + az * 2.3 + ax * s * f.spd * DT * 0.8; } } // 繞過石巨人的腳
    } else {
      f.rot = Math.atan2(this.ball.x - f.x, this.ball.z - f.z);
      if (!['throw', 'catch', 'field', 'stretch', 'tag', 'cheer'].includes(f.anim) || f.at > 0.7) this.setAnim(f, this.holder === f ? 'hold' : 'ready');
    }
  }
  dive() { const f = this.primary; if (!f || f.busy > 0 || this.ball.mode !== 'free') return; this.setAnim(f, 'dive'); f.diveT = 0.36; const l = this.move && hyp(this.move.x, this.move.z) > 0.1 ? Math.atan2(this.move.x, this.move.z) : Math.atan2(this.ball.x - f.x, this.ball.z - f.z); f.rot = l; f.dvx = Math.sin(l) * 7; f.dvz = Math.cos(l) * 7; f.miss = true; }
  checkEnd() {
    if (this.endT && this.t >= this.endT) { this.done = true; return; }
    const L = this.live();
    if (this.log.hr && this.t < 40) { if (!L.length) this.done = true; return; }
    const still = L.every(r => Math.abs(r.goal - r.s) < 1e-3 && Math.abs(r.s - Math.round(r.s)) < 1e-3 && r.over <= 0);
    if (this.holder && still && !this.thrPend && (!OF[this.holder.pos] || this.holder.heldT > 2)) { this.quiet += DT; if (this.quiet > 0.55) this.done = true; } else this.quiet = 0;
    if (this.t > 26) { if (this.log.hr) for (const r of L) r.s = 4; for (const r of L) { r.s = clamp(Math.round(r.s), Math.max(1, r.start), 4); if (r.s >= 4) { r.scored = true; this.runs.push({ r, t: this.t }); } } this.log.timeout = true; this.done = true; }
  }
  // 跑者小視窗：每位跑者的位置、目標與把握（go 上壘中、can 可以推進、stay 站住）
  runners() {
    return this.R.map(r => {
      if (r.out) return { pid: r.pid, start: r.start, s: r.s, st: 'out', at: r.at }; if (r.scored) return { pid: r.pid, start: r.start, s: 4, st: 'home', at: r.at };
      const on = Math.abs(r.s - Math.round(r.s)) < 0.03 && Math.abs(r.goal - r.s) < 0.03, back = r.tag || r.goal < r.s - 0.02, b = Math.min(4, back ? Math.floor(r.s) : Math.floor(r.s + (on ? 0.05 : 1e-3)) + 1), m = this.ballTime(b) - this.runTime(r, b), lv = m > 0.42 ? 2 : m > 0 ? 1 : 0;
      return { pid: r.pid, start: r.start, s: r.s, to: b, back, lv, st: on || Math.abs(r.goal - r.s) < 1e-3 ? (this.inAir && this.batted ? 'wait' : 'stay') : 'go' };
    });
  }
  // 界外球判定後，球繼續飛完
  coast() { if (this.path && this.pi < this.path.n - 1) { this.pi++; at(this.path, this.pi, this.ball); } }
  // 第三出局若為封殺/打者未上一壘，得分不算
  validRuns() {
    const o = this.log.outsBy; if (this.outs >= 3 && o.length) { const last = o[o.length - 1]; if (last.batterBefore1 || last.force) return []; return this.runs.filter(r => r.t <= last.t); }
    return this.runs;
  }
}
