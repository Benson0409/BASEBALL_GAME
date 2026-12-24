// 多人連線可行性檢查：A 端照常比賽並記下操作指令，B 端只拿到「同一個種子＋指令紀錄」，逐格比對狀態是否完全相同
import fs from 'node:fs';
import { Match, makeRng } from '../src/engine/match.js';
import { autoLineup } from '../src/ui/lineup.js';
const teams = JSON.parse(fs.readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams, N = +(process.argv[2] || 12);
const sig = m => { const b = m.play.ball; return [m.phase, m.pt, m.outs, m.balls, m.strikes, ...m.score, b.x, b.y, b.z, ...m.play.F.flatMap(f => [f.x, f.z]), ...m.play.R.map(r => r.s)].join(); };
let ticks = 0, msgs = 0, bytes = 0, bad = 0, maxGap = 0;
for (let g = 0; g < N; g++) {
  const r = makeRng(50 + g), a = teams[Math.floor(r() * teams.length)], b = teams[(teams.indexOf(a) + 1 + Math.floor(r() * (teams.length - 1))) % teams.length], seed = 9000 + g;
  const mk = () => new Match({ away: autoLineup(a), home: autoLineup(b), innings: 9, rng: makeRng(seed), human: 0, difficulty: 'pro' }), A = mk(), B = mk(), log = []; let plan = null, t = 0;
  const send = (k, v) => { log.push({ t, k, v }); msgs++; bytes += JSON.stringify([t, k, v]).length; A[k](v); };
  const signs = []; while (!A.over) {
    if (A.humanPitches() && A.phase === 'set' && A.pt > 0.6) { const ps = A.pitcher().p.pitches; send('throwPitch', { type: ps[Math.floor(r() * ps.length)].t, x: (r() - 0.5) * 0.6, y: 0.5 + r() * 0.6, power: 1, acc: (r() - 0.5) * 0.8 }); }
    if (A.humanBats() && A.phase === 'flight') { plan ||= { go: r() < 0.6, at: A.pitch.T - A.LEAD + (r() - 0.5) * 0.12, p: { x: A.pitch.loc.x + (r() - 0.5) * 0.2, y: A.pitch.loc.y + (r() - 0.5) * 0.2 } }; if (plan.go && !A.swingIn && A.pt >= plan.at) send('swing', { type: 'normal', pci: plan.p }); } else plan = null;
    A.step(); t++; if (t % 30 === 0) signs.push(sig(A));
  }
  let i = 0, u = 0; while (!B.over) { while (i < log.length && log[i].t === u) { B[log[i].k](log[i].v); i++; } B.step(); u++; if (u % 30 === 0 && sig(B) !== signs[u / 30 - 1]) { bad++; console.log(`第 ${g} 場在第 ${u} 格不同步`); break; } }
  if (u !== t || A.score.join() !== B.score.join()) bad++; ticks += t;
}
console.log(`${N} 場、${ticks} 格：${bad ? `不同步 ${bad} 場` : '兩端狀態完全一致'}｜單方操作平均每場 ${Math.round(msgs / N)} 則、${(bytes / N / 1024).toFixed(1)} KB`); process.exitCode = bad ? 1 : 0;
