// 重播回歸測試：每段安打／美技重播都要演到最後一分得分；影格淘汰時標記同步清除
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Match, DT, makeRng } from '../src/engine/match.js'; import { autoLineup } from '../src/ui/lineup.js'; import { capture } from '../src/render/view.js'; import { Recorder, ReplayDirector } from '../src/replay.js';
const T = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams, view = { fx: { clear() {} }, setCam() {}, camPlay() {}, cam: { position: {} } };
let n = 0, max = 0, sum = 0;
for (let seed = 0; seed < 14; seed++) {
  const m = new Match({ away: autoLineup(T[seed]), home: autoLineup(T[seed + 7]), rng: makeRng(seed), innings: 5 }), rec = new Recorder(), st = { swingT: -1 }; let score = 0, clip = null;
  m.on(e => { if (e.k === 'swing') st.swingT = m.time; if (e.k === 'next' || e.k === 'half') st.swingT = -1; if (e.k === 'contact') { rec.mark('contact', { side: m.batSide() }); score = 0; } if (['out', 'catch', 'hr'].includes(e.k)) rec.mark(e.k === 'catch' ? 'out' : e.k, {}); if (e.k === 'gem') rec.mark('gem', { pid: e.pid, type: e.type, p: {} }); if (e.k === 'score') score = m.time; if (e.k === 'result' && ['hit', 'gem', 'hr'].includes(e.r.type)) clip = rec.clip(e.r.label, e.r.type, e.r); });
  while (!m.over) { m.step(); rec.push(capture(m, st)); if (clip) { const d = new ReplayDirector(clip, view); let F, i = 0; while (!d.done && i++ < 2400) F = d.step(DT).F; assert(d.done, clip.label); if (clip.kind === 'hit' && score) assert(F.t >= score, `${clip.label} 重播沒演到得分 ${F.t} ${score}`); n++; max = Math.max(max, i / 60); sum += i / 60; clip = null; } }
  for (const a of Object.values(rec.marks)) assert(a.every(x => x.i >= rec.base));
}
console.log(`replay ok ${n} 段，平均 ${(sum / n).toFixed(1)} 秒，最長 ${max.toFixed(1)} 秒`);
