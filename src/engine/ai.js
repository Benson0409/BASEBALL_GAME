// 電腦的投球、打擊與調度
import { PITCH, ZONE, inZone } from './pitches.js';
import { heatAt } from './heat.js';
export const gauss = rng => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(6.2832 * rng());
const pickW = (rng, arr, w) => { const t = arr.reduce((s, a) => s + w(a), 0); let r = rng() * t; for (const a of arr) { r -= w(a); if (r <= 0) return a; } return arr[arr.length - 1]; };

export function cpuPitch(m) {
  const { rng } = m, p = m.pitcher(), b = m.balls, s = m.strikes, side = m.batSide() === 'L' ? 1 : -1, arm = p.throws === 'L' ? 1 : -1;
  const last = m.lastPitch, pt = pickW(rng, p.p.pitches, x => (20 + Math.max(0, x.q - 35)) * (PITCH[x.t].spd > 0.92 ? (b > s ? 1.8 : 1.15) : s === 2 ? 1.5 : 1) * (last && last.type === x.t ? 0.6 : 1));
  const P = PITCH[pt.t], waste = s === 2 && b < 2 ? 0.66 : b >= 3 ? 0.16 : b > s ? 0.32 : 0.46;
  let x, y;
  if (rng() < waste) { // 引誘球：順著球路往外掉
    x = Math.sign(P.h * arm || (rng() - 0.5)) * (ZONE.x + 0.04 + rng() * 0.17); y = P.v < -0.8 ? ZONE.lo - 0.05 - rng() * 0.16 : pt.t === 'FF' ? ZONE.hi + rng() * 0.12 : ZONE.midY + (rng() - 0.5) * 0.5;
  } else {
    const k = b >= 3 ? 0.62 : 0.85; x = (rng() < 0.62 ? -side : side) * ZONE.x * k * (0.45 + rng() * 0.55); y = ZONE.midY + (P.v < -0.7 ? -1 : rng() < 0.45 ? 1 : -1) * 0.3 * k * (0.3 + rng() * 0.7);
    // 越強的電腦越會避開打者熱區：熱區球有機會改往對角投
    if (rng() < m.opts.cpuSkill * 0.5 && heatAt(m.batter(), m.batSide(), x, y) > 0.45) { if (heatAt(m.batter(), m.batSide(), -x, y) < heatAt(m.batter(), m.batSide(), x, 2 * ZONE.midY - y)) x = -x; else y = 2 * ZONE.midY - y; }
  }
  const sk = m.opts.cpuSkill;
  return { type: pt.t, x, y, power: 0.9 + rng() * 0.12, acc: gauss(rng) * (0.42 - sk * 0.12) };
}

// 於出手時決定；tPress 為相對出手的秒數
export function cpuSwing(m, pt) {
  if (pt.sk === 'clock') return null; if (m.sk.b === 'magic') return { type: 'normal', tPress: pt.T - m.LEAD, pci: { x: pt.loc.x, y: pt.loc.y } };
  const { rng } = m, bt = m.batter(), r = bt.r, off = m.bat(), fool = T => 1 + ((T[pt.sk] || 1) - 1) * (pt.pw || 1), foolT = fool({ sonic: 1.9, shadow: 1.35, lost: 1.3, domain: 1.3, rubber: 1.75, spiral: 1.15, almost: 2 }), foolP = fool({ sonic: 1.3, shadow: 2.1, lost: 2.2, domain: 1.4, rubber: 1.25, spiral: 1.8, almost: 1.1 }), W = m.opts.timeW, sk = m.isCpu(m.half) ? m.opts.cpuSkill : 0.5, P = PITCH[pt.type];
  if (off.order === 'bunt' || off.order === 'squeeze') {
    if (off.order === 'bunt' && !inZone(pt.loc.x, pt.loc.y) && Math.hypot(pt.loc.x, pt.loc.y - ZONE.midY) > 0.5) return null;
    return { type: 'bunt', tPress: pt.T - m.LEAD + gauss(rng) * 0.02, pci: { x: pt.loc.x + gauss(rng) * 0.05, y: pt.loc.y + gauss(rng) * 0.055 } };
  }
  if (off.order === 'take') return null;
  const brk = Math.min(1.6, Math.abs(P.h) + Math.max(0, -P.v - 0.35)), noise = 0.125 - r.eye * 0.0009 + brk * 0.035 * (pt.q / 75);
  const ex = Math.max(0, Math.abs(pt.loc.x + gauss(rng) * noise) - ZONE.x), py = pt.loc.y + gauss(rng) * noise, ey = Math.max(0, ZONE.lo - py, py - ZONE.hi), out = Math.hypot(ex, ey);
  let pr = out === 0 ? 0.7 : 0.6 * Math.exp(-out / 0.085); if (m.strikes === 2) pr = Math.min(0.96, pr * 1.28 + 0.05); if (m.balls === 3 && m.strikes < 2) pr *= m.strikes === 0 ? 0.25 : 0.75; if (m.balls === 0 && m.strikes === 0) pr *= 0.62;
  if (off.order === 'hitrun') pr = Math.max(pr, 0.88); if (pt.sk === 'cousin') pr = Math.max(pr, 0.55); if (pt.sk === 'shadow' || pt.sk === 'lost') pr = pr * 0.6 + 0.24;
  if (rng() > pr) return null;
  const last = m.lastPitch, dv = last ? Math.min(30, Math.abs(last.velo - pt.velo)) : 10;
  const st = W * (0.54 - r.con * 0.0016 + (pt.q - 60) * 0.0022 + dv * 0.0035 + (pt.velo - 145) * 0.002 - (sk - 0.5) * 0.14);
  const sp = 0.122 - r.con * 0.00042 + (pt.q - 60) * 0.0005 + brk * 0.012 - (sk - 0.5) * 0.03;
  const type = off.order === 'hitrun' || (m.strikes === 2 && r.pow < 72) ? 'contact' : r.pow > 72 && m.balls > m.strikes && rng() < 0.5 ? 'power' : 'normal';
  return { type, tPress: pt.T - m.LEAD + gauss(rng) * st * foolT + (P.spd < 0.9 ? -0.12 : 0.08) * W, pci: { x: pt.loc.x + gauss(rng) * sp * 1.15 * foolP, y: pt.loc.y - 0.012 + gauss(rng) * sp * foolP } };
}

export function cpuManage(m) {
  const { rng } = m, D = m.fld(), O = m.bat(), dSide = 1 - m.half, late = m.inning >= m.innings - 1, lead = m.score[dSide] - m.score[m.half], on = m.bases;
  for (const s of [0, 1]) if (m.isCpu(s) && m.mo[s] >= 100 && rng() < (on[2] || on[3] || m.strikes === 2 ? 0.35 : 0.1)) m.activate(s);
  if (m.isCpu(dSide) && m.balls + m.strikes === 0) {
    const st = D.pitcher, left = D.bullpen.filter(id => !D.used.has(id));
    if (left.length && (st.energy < 0.1 || (st.energy < 0.3 && (st.inRuns >= 3 || on[1] || on[2])) || st.inRuns >= 5 || (late && lead > 0 && lead <= 3 && m.inning >= m.innings && m.outs === 0 && !on[1] && !st.closer && D.players[st.pid].p.role !== 'CL'))) {
      const score = id => { const q = D.players[id]; return q.ovr + (q.p.role === 'CL' ? (m.inning >= m.innings && lead > 0 ? 25 : -25) : 0) - (q.p.role === 'SP' ? 30 : 0); };
      left.sort((a, b) => score(b) - score(a)); const id = Math.abs(lead) <= 3 ? left[0] : left[Math.min(left.length - 1, 1 + Math.floor(rng() * 3))]; if (m.changePitcher(dSide, id)) D.pitcher.closer = D.players[id].p.role === 'CL';
    }
    else if ((st.inRuns >= 2 || (on[2] && (on[1] || on[3]))) && Math.abs(lead) <= 4 && m.outs < 3 && rng() < 0.4) m.moundVisit(dSide);
    D.def.infield = on[3] && m.outs < 2 && late && Math.abs(lead) <= 1 ? 'in' : on[1] && m.outs < 2 ? 'dp' : 'normal';
    D.def.shift = m.batter().r.pow > 78 ? 'pull' : 'none'; D.def.outfield = m.batter().r.pow > 84 ? 'deep' : 'normal';
  }
  if (m.isCpu(m.half)) {
    O.order = 'none'; O.steal = [];
    const b = m.batter(), r1 = on[1] && O.players[on[1].pid], arm = D.players[D.posOf('C')]?.r.arm ?? 60;
    if (r1 && !on[2] && m.outs < 3 && m.strikes < 2) { const s = r1.r.spd; if (s > 66 && rng() < (s - 64) * 0.0075 * (1.3 - arm / 150)) O.steal = [1]; else if (m.balls > m.strikes && b.r.con > 70 && m.outs === 1 && rng() < 0.04) { O.order = 'hitrun'; O.steal = [1]; } }
    if (!O.steal.length && m.outs === 0 && (on[1] || on[2]) && !on[3] && m.strikes < 2 && b.r.pow < 62 && b.r.con < 66 && late && Math.abs(lead) <= 1 && rng() < 0.55) O.order = 'bunt';
    if (late && m.balls + m.strikes === 0 && lead > 0 && lead <= 3 && b.ovr < 64 && O.bench.length > 2 && (on[1] || on[2] || on[3]) && rng() < 0.5) { const c = [...O.bench].sort((x, y) => O.players[y].r.con + O.players[y].r.pow - O.players[x].r.con - O.players[x].r.pow)[0]; if (O.players[c].ovr > b.ovr + 4) m.pinchHit(m.half, c); }
  }
}
