// 以真實擊球分布單獨測守備/跑壘
import { Play, alignment, POS } from '../src/engine/play.js'; import { makeRng } from '../src/engine/match.js'; import { gauss } from '../src/engine/ai.js';
const rng = makeRng(7), N = +(process.argv[2] || 3000), r = { con: 70, pow: 70, eye: 70, spd: 60, fld: 68, arm: 66 };
const F = Object.fromEntries(POS.map(p => [p, { pid: p, throws: 'R', r: { ...r, spd: ['1B', 'C'].includes(p) ? 42 : 64 } }])), c = {}; let fair = 0, hits = 0, bases = 0, gb = [0, 0], fb = [0, 0], ld = [0, 0], T = 0, foul = 0;
for (let i = 0; i < N; i++) {
  const ev = (142 + gauss(rng) * 22) / 3.6, la = Math.max(-60, Math.min(85, 13 + gauss(rng) * 25)) * Math.PI / 180, a = gauss(rng) * 27 * Math.PI / 180, h = ev * Math.cos(la);
  const p = new Play({ rng, fielders: F, spots: alignment({}, 'R'), runners: [{ pid: 'x', r, base: 0, delay: 0.42 }], outs: 0, opts: {} });
  p.hit({ x: 0, y: 0.8, z: 0 }, [h * Math.sin(a), ev * Math.sin(la), -h * Math.cos(a)]); while (!p.done) { p.step(); if (p.t > 60) throw Error('無限迴圈'); } T += p.t; if (p.log.foul) { foul++; continue; } fair++;
  const b = p.battery, k = p.log.hr ? 'HR' : p.log.caught ? '接殺' : b.out ? (b.s < 1 ? '滾地' : '跑壘死') : p.log.errors ? '失誤' : 'H' + Math.round(b.s); c[k] = (c[k] || 0) + 1; for (const g of p.log.gems) c['美技' + g.type] = (c['美技' + g.type] || 0) + 1;
  const L = la * 57.3, g = L < 10 ? gb : L < 25 ? ld : fb; g[1]++; if (/^H\d|跑壘死/.test(k)) { g[0]++; hits++; }
}
console.log('場內', fair, '界外', foul, 'BABIP', (hits / (fair - (c.HR || 0))).toFixed(3), '目標.300 | 滾地', (gb[0] / gb[1]).toFixed(3), '目標.24 平飛', (ld[0] / ld[1]).toFixed(3), '目標.62 高飛', (fb[0] / fb[1]).toFixed(3), '目標.12 | 平均秒', (T / N).toFixed(1)); console.log(Object.entries(c).map(([k, v]) => k + ':' + (100 * v / fair).toFixed(1) + '%').join(' '));
