// 1.3 新功能回歸測試：飛撲選擇、界外球守備、單獨指揮跑者
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { Match, makeRng } from '../src/engine/match.js'; import { autoLineup } from '../src/ui/lineup.js';
const teams = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams, [away, home] = teams.slice(0, 2).map(autoLineup);
const go = (m, ok, n = 4000) => { for (let i = 0; i < n && !ok(); i++) m.step(); assert(ok(), '逾時：' + m.phase); };
// 打出指定初速、仰角、方向的球；on = 壘上有人
function hit({ human = 1, ev, la, deg, on = [], seed = 1, ask = true }) {
  const m = new Match({ away, home, innings: 9, human, rng: makeRng(seed), askDive: ask }), T = m.T[0]; m.bases = [null, ...[1, 2, 3].map(b => on.includes(b) ? { pid: T.order[(T.idx + 3 + b) % 9].pid, rp: m.pitcher().id } : null)];
  assert.equal(m.phase, 'set'); assert(m.throwPitch({ x: 0, y: 0.85 })); go(m, () => m.phase === 'flight'); const v = ev / 3.6, a = la * Math.PI / 180, d = deg * Math.PI / 180;
  const ks = []; m.on(e => ks.push(e.k)); m.launch({ at: m.pitch.T, type: 'normal', ev, la, v0: [Math.sin(d) * Math.cos(a) * v, Math.sin(a) * v, -Math.cos(d) * Math.cos(a) * v] }); return { m, p: m.play, ks };
}
const swings = []; for (let ev = 98; ev <= 134; ev += 3) for (const la of [14, 18, 22, 26]) for (const deg of [-27, -18, -9, 7, 16, 25]) swings.push({ ev, la, deg });
const cases = {
  '飛撲與穩穩接'() {
    let asked = 0, caught = 0, exp = 0, safeCaught = 0;
    for (const s of swings) for (let seed = 1; seed <= 2; seed++) {
      const a = hit({ ...s, seed }); if (a.p.dive1?.st !== 'ask') continue; asked++; exp += a.p.dive1.pr; const b = hit({ ...s, seed });
      assert(a.p.gamble(true)); assert.equal(a.p.gamble(true), false, '不能選兩次'); assert(b.p.gamble(false)); for (const q of [a, b]) go(q.m, () => q.m.phase !== 'live');
      if (a.p.log.caught) caught++; if (b.p.log.caught) safeCaught++; assert(a.ks.includes('divepick'));
    }
    assert(asked > 60, `提示太少：${asked}`); assert(Math.abs(caught / asked - exp / asked) < 0.16, `顯示 ${(exp / asked).toFixed(2)}，實際 ${(caught / asked).toFixed(2)}`); assert.equal(safeCaught, 0, '穩穩接不該變成接殺');
  },
  '沒選就穩穩接，電腦守備不詢問'() {
    const s = swings.find(q => hit(q).p.dive1?.st === 'ask'); assert(s); const a = hit(s); go(a.m, () => a.m.phase !== 'live'); assert.equal(a.p.dive1.st, 'no'); assert.equal(hit({ ...s, human: 0 }).p.dive1, null); assert.equal(hit({ ...s, ask: false }).p.dive1, null);
  },
  '接不到的界外球大家不用跑'() {
    let n = 0; for (const [ev, la, deg] of [[120, 38, 62], [130, 30, -58], [110, 50, 150], [125, 25, 75], [118, 42, -70]]) {
      const { m, p } = hit({ ev, la, deg, on: [1] }); if (!p.foulOut) continue; n++; const at0 = p.F.map(f => [f.x, f.z]); go(m, () => m.phase !== 'live'); const w = p.F.map((f, i) => Math.hypot(f.x - at0[i][0], f.z - at0[i][1]));
      assert(Math.max(...w) <= 3.6, `跑太遠 ${Math.max(...w).toFixed(1)}`); assert(w.filter(x => x > 0.6).length <= 1, '只有一個人走過去'); go(m, () => m.phase === 'set'); assert.equal(m.strikes, 1); assert(m.bases[1], '跑者要留在一壘');
    } assert(n >= 3, `界外球樣本太少：${n}`);
  },
  '只指揮一位跑者'() {
    const { m, p } = hit({ human: 0, ev: 150, la: 20, deg: -30, on: [1, 3] }); while (p.t < 0.6) m.step(); const R = p.runners(), one = R.find(r => r.start === 3); p.order = 'go'; p.orderT = 0.9; p.orderPid = one.pid; for (let i = 0; i < 8; i++) m.step();
    const now = p.runners(); assert.equal(now.find(r => r.start === 3).st, 'go'); assert.notEqual(now.find(r => r.start === 1).st, 'go', '其他跑者不該跟著跑');
  },
};
for (const [n, f] of Object.entries(cases)) { f(); console.log('ok', n); }
