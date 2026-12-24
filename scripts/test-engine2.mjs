// 第二輪審查回歸測試（預期值為修正後行為）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Match } from '../src/engine/match.js';
import { autoLineup } from '../src/ui/lineup.js';

const teams = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams;
const [away, home] = teams.slice(0, 2).map(autoLineup);
const newMatch = () => new Match({ away, home, innings: 3, human: 0, rng: () => 0.5 });
const advance = (m, ready) => {
  for (let tick = 0; tick < 3000 && !ready(); tick++) m.step();
  assert(ready(), `Time limit in ${m.phase}`);
};
function take(m, y) {
  assert.equal(m.phase, 'set');
  assert(m.throwPitch({ x: 0, y }));
  advance(m, () => m.phase === 'set' || m.over);
}
function hit(m, v0, { type = 'normal', prepare } = {}) {
  assert(m.throwPitch({ x: 0, y: 0.85 }));
  advance(m, () => m.phase === 'flight');
  m.launch({ at: m.pitch.T, type, ev: Math.hypot(...v0) * 3.6,
    la: Math.atan2(v0[1], Math.hypot(v0[0], v0[2])) * 180 / Math.PI, v0 });
  const p = m.play;
  prepare?.(p);
  advance(m, () => m.phase === 'set' || m.over);
  return p;
}
const walk = m => { m.walkIntentional(); advance(m, () => m.phase === 'set' || m.over); };
const book = (m, ...pids) => pids.map(pid => m.T[1].pitStats.get(pid));

const cases = {
  'mid-count-walk'() {
    const m = newMatch();
    for (let i = 0; i < 3; i++) take(m, 0.85); // First batter strikes out looking.
    for (let i = 0; i < 3; i++) take(m, 2.4);
    assert.deepEqual([m.balls, m.strikes], [3, 0]);
    const old = m.pitcher().id, next = m.fld().bullpen[0];
    assert(m.changePitcher(1, next));
    take(m, 2.4);
    const runner = { ...m.bases[1] };
    for (let i = 0; i < 3; i++) walk(m);
    const counts = book(m, old, next).map(({ bb, r }) => ({ bb, r }));
    assert.equal(runner.rp, old);
    assert.deepEqual(counts, [{ bb: 1, r: 1 }, { bb: 3, r: 0 }]);
    console.log('mid-count-walk', { old, next, runner, counts, score: m.score });
  },
  'walk-momentum'() {
    const m = newMatch();
    for (let i = 0; i < 3; i++) walk(m);
    const events = [];
    m.on(e => events.push(e.k));
    m.addMo(0, 95);
    for (let i = 0; i < 4; i++) take(m, 2.4);
    assert.equal(m.score[0], 1);
    assert.equal(m.mo[0], 100);
    assert(events.includes('run') && events.includes('full'));
    assert.equal(m.activate(0), true);
    console.log('walk-momentum', { score: m.score, momentum: m.mo[0], events });
  },
  'short-infield-fly'() {
    for (const drop of [false, true]) {
      const m = newMatch();
      walk(m); walk(m);
      let plan, droppedInAir = false;
      const batter = m.batterPid();
      const runner = m.bases[1].pid;
      m.on(e => { if (e.k === 'error' && m.play.inAir) droppedInAir = true; });
      const p = hit(m, [-9, 13, -16.5], { prepare(play) {
        assert.equal(play.primary.pos, '3B');
        plan = { ...play.primary.plan };
        if (!drop) return;
        let used = false;
        play.rng = () => {
          if (!used && play.inAir && play.pi > 75 && play.primary?.plan?.mode === 'stand') {
            used = true;
            return 0.99999;
          }
          return 0.5;
        };
      } });
      assert(p.log.path.fair && p.log.path.apex > 7 && p.log.path.apex < 9);
      assert(plan.air && plan.mode === 'stand' && plan.slack > 1);
      assert(p.log.ifly);
      if (drop) {
        assert(droppedInAir);
        assert.notEqual(m.bases[1]?.pid, batter);
        assert(!p.log.outsBy.some(out => out.pid === runner && out.force));
      } else {
        assert(p.log.caught && p.battery.out);
        assert.equal(p.log.firstField, '3B');
      }
      console.log('short-infield-fly', { drop, apex: p.log.path.apex, plan, label: m.lastResult.label,
        batterSafe: m.bases[1]?.pid === batter, outs: p.log.outsBy.map(out => out.how) });
    }
  },
  'ball-four-double-steal'() {
    const m = newMatch();
    walk(m); walk(m);
    hit(m, [-9, -2, -10], { type: 'bunt' });
    assert.equal(m.lastResult.label, '犧牲短打');
    assert.equal(m.bases[1], null);
    const second = m.bases[2].pid, third = m.bases[3].pid, batter = m.batterPid();
    for (let i = 0; i < 3; i++) take(m, 2.4);
    m.steal(0, [2, 3]);
    const atBat = m.play;
    take(m, 2.4);
    assert.equal(m.lastResult.type, 'cs');
    assert(atBat.log.outsBy.some(o => o.pid === third && o.how === '觸殺'));
    assert.equal(m.bases[3].pid, second);
    assert.equal(m.bases[1].pid, batter);
    const sb = m.T[0].bs(second).sb;
    assert.equal(sb, 0);
    console.log('ball-four-double-steal', { outAtHome: third, advancedToThird: second, awardedFirst: batter, sb });
  },
  'extra-innings-runner'() {
    const m = new Match({ away, home, innings: 3, human: 0, autoPitch: false, rng: () => 0.5 });
    m.hold = true;
    for (let pitch = 0; pitch < 54 && m.inning < 4; pitch++) { m.human = m.half; take(m, 0.85); }
    assert.deepEqual([m.inning, m.half, ...m.score], [4, 0, 0, 0]);
    const old = m.pitcher().id, next = m.fld().bullpen[0];
    const ghost = { ...m.bases[2] };
    assert.equal(ghost.pid, m.T[0].order[(m.T[0].idx + 8) % 9].pid);
    for (let i = 0; i < 3; i++) take(m, 0.85);
    assert(m.changePitcher(1, next));
    for (let i = 0; i < 3; i++) walk(m);
    const totals = book(m, old, next).map(({ r }) => r);
    assert.equal(m.T[0].bs(ghost.pid).r, 1);
    assert.deepEqual(totals, [1, 0]);
    console.log('extra-innings-runner', { ghost, old, next, totals, score: m.score });
  },
  'fielder-choice-inherited-runner'() {
    const m = newMatch();
    walk(m);
    const before = m.bases[1];
    const relief = m.fld().bullpen[0];
    assert(m.changePitcher(1, relief));
    const p = hit(m, [-14, -4, -20]);
    assert.equal(m.lastResult.label, '野手選擇');
    assert(p.log.outsBy.some(out => out.pid === before.pid && out.force));
    assert.equal(m.bases[1].pid, p.battery.pid);
    for (let i = 0; i < 3; i++) walk(m);
    const totals = book(m, before.rp, relief).map(({ r }) => r);
    assert.equal(m.T[0].bs(p.battery.pid).r, 1);
    assert.deepEqual(totals, [1, 0]);
    console.log('fielder-choice-inherited-runner', { retired: before, replacement: p.battery.pid, relief, totals, score: m.score });
  },
};

const selected = process.argv.slice(2);
for (const name of selected.length ? selected : Object.keys(cases)) cases[name]();
