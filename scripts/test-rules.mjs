// 規則回歸測試（情境由 Codex 審查提供，預期值為修正後的正確行為）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Match, makeRng } from '../src/engine/match.js';
import { autoLineup } from '../src/ui/lineup.js';
import { BASES } from '../src/engine/field.js';

const teams = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams;
const away = autoLineup(teams[0]);
const home = autoLineup(teams[1]);
function create(options = {}) {
  return new Match({ away, home, innings: 3, human: 0, rng: makeRng(19), ...options });
}
function until(match, condition, max = 2400) {
  for (let i = 0; i < max && !condition(); i++) match.step();
  assert(condition(), 'condition was not reached within the fixed simulation limit');
}
function walk(match) {
  match.walkIntentional();
  until(match, () => match.phase === 'set');
}
function score(match, title, data) {
  console.log(title, JSON.stringify(data ?? match.score));
}

// Three old-pitcher runners, one of them replaced by a pinch-runner, then a walk.
{
  const m = create();
  for (let i = 0; i < 3; i++) walk(m);
  const original = m.fld().pitcher.pid;
  const reserve = m.T[0].bench[0];
  assert(m.pinchRun(0, 3, reserve));
  const relief = m.fld().bullpen[0];
  assert(m.changePitcher(1, relief));
  walk(m);
  assert.equal(m.T[0].bs(reserve).r, 1);
  const runs = [original, relief].map(pid => m.fld().pitStats.get(pid).r);
  assert.deepEqual(runs, [1, 0]);
  score(m, 'inherited-runner', { original, relief, reserve, runs, score: m.score });
}

// Replacing a batter when he already has two strikes, then taking strike three.
{
  const m = create({ rng: () => 0.5 });
  const old = m.batterPid();
  for (let i = 0; i < 2; i++) {
    assert(m.throwPitch({ x: 0, y: 0.82 }));
    until(m, () => m.phase === 'set');
  }
  assert.equal(m.strikes, 2);
  const reserve = m.T[0].bench[0];
  assert(m.pinchHit(0, reserve));
  assert(m.throwPitch({ x: 0, y: 0.82 }));
  until(m, () => m.phase === 'after');
  const stats = [old, reserve].map(pid => { const { ab, pa, so } = m.T[0].bs(pid); return { ab, pa, so }; });
  assert.deepEqual(stats, [{ ab: 1, pa: 1, so: 1 }, { ab: 0, pa: 0, so: 0 }]);
  score(m, 'inherited-two-strike-count', { old, reserve, stats });
}

// The fourth non-pitchout ball remains live while the unforced runner steals third.
{
  const m = create({ rng: () => 0.5 });
  const runner = m.T[0].order[8].pid;
  m.bases[2] = { pid: runner };
  m.setup();
  for (let i = 0; i < 3; i++) {
    assert(m.throwPitch({ x: 0, y: 1.60 }));
    until(m, () => m.phase === 'set');
  }
  assert.equal(m.balls, 3);
  m.steal(0, [2]);
  const phases = new Set(), events = [];
  m.on(e => events.push(e.k));
  assert(m.throwPitch({ x: 0, y: 1.60 }));
  until(m, () => { phases.add(m.phase); return m.phase === 'set'; });
  assert(events.includes('steal') && events.includes('walk'));
  assert(phases.has('live'));
  assert.equal(m.bases[2], null);
  assert(m.bases[3]?.pid === runner || m.outs === 1);
  assert.equal(m.bases[1].pid, m.T[0].order[0].pid);
  assert.equal(m.T[0].bs(m.T[0].order[0].pid).bb, 1);
  assert.equal(m.T[0].idx, 1);
  assert.equal(m.balls, 0);
  score(m, 'steal-on-ball-four', { phases: [...phases], events, bases: m.bases });
}

// Hit by pitch uses the same route as a walk, polluting the pitcher's BB column.
{
  const m = create({ rng: () => 0.5 });
  const id = m.batterPid();
  const notes = [];
  m.on(e => { if (e.k === 'call') notes.push(e.text); });
  assert.equal(m.batSide(), 'R');
  const x = -0.62;
  assert(m.throwPitch({ x, y: 0.95 }));
  until(m, () => m.phase === 'after');
  assert(notes.includes('觸身球'));
  assert.equal(m.bases[1].pid, id);
  assert.equal(m.T[0].bs(id).bb, 0);
  assert.equal(m.fld().ps().bb, 0);
  score(m, 'hbp-counts-as-pitcher-bb', { notes, batterBB: 0, pitcherBB: 0 });
}

// A fair pop with first and second occupied. Hold the trajectory fixed and test
// both an ordinary catch and a dropped ball.
for (const drop of [false, true]) {
  const m = create();
  walk(m);
  walk(m);
  const id = m.batterPid();
  const events = [];
  m.on(e => { if (['catch', 'out', 'result', 'call', 'error'].includes(e.k)) events.push(e); });
  assert(m.throwPitch({ x: 0, y: 0.82 }));
  until(m, () => m.phase === 'flight');
  const contact = { type: 'normal', ev: 125, la: 77, v0: [0, 33.8, -7.8], at: m.pitch.T };
  m.launch(contact);
  const p = m.play;
  const plan = p.primary.plan;
  const fielderAtStart = p.primary.pos;
  if (drop) {
    const rng = p.rng;
    let missed = false;
    p.rng = () => {
      if (!missed && p.inAir && p.pi >= plan.i - 3) {
        missed = true;
        return 0.99999;
      }
      return rng();
    };
  }
  until(m, () => m.phase === 'after');
  assert(plan.air && plan.mode === 'stand');
  assert(Math.hypot(plan.x, plan.z) < 40);
  if (drop) {
    assert(events.some(e => e.k === 'error'));
    assert(p.battery.out && p.log.outsBy[0].how === '內野高飛');
    assert.notEqual(m.bases[1]?.pid, id);
    assert(!p.log.outsBy.some(o => o.how === '封殺'));
  } else {
    assert.equal(events.filter(e => e.k === 'out' && e.pid === id).length, 1);
  }
  score(m, drop ? 'infield-pop-dropped-batter-safe' : 'no-infield-fly', { fielderAtStart, plan, events, bases: m.bases });
}

// The inning starts with two outs. The runner scores before the trailing forced
// runner is tagged, while the latter is still on his way toward second base.
{
  const m = create();
  const top = m.T[0].order;
  m.outs = 2;
  m.bases[1] = { pid: top[8].pid };
  m.bases[3] = { pid: top[7].pid };
  m.setup();
  assert(m.throwPitch({ x: 0, y: 0.82 }));
  until(m, () => m.phase === 'flight');
  m.launch({ at: m.pitch.T, type: 'normal', ev: 120, la: -4, v0: [12, -2, -31] });
  const p = m.play;
  const [lead, forced, batter] = p.R;
  // Position the live ball and runners at the decisive frames of this rule case.
  // Play.step still runs the real touch/tag logic and Match.endLive records it.
  lead.s = 3.997;
  lead.goal = 4;
  forced.s = 1.58;
  forced.goal = 2;
  batter.s = 1;
  batter.goal = 1;
  for (const runner of p.R) { runner.v = 8; runner.delay = 0; p.placeRunner(runner); }
  const fielder = p.f('2B');
  p.take(fielder, true);
  Object.assign(fielder, { x: forced.x, z: forced.z, heldT: 0.035, busy: 1 });
  assert(Math.hypot(fielder.x - BASES[2].x, fielder.z - BASES[2].z) > 5);
  assert(p.forced(forced));
  until(m, () => m.phase === 'after');
  assert.equal(p.log.outsBy[0]?.how, '觸殺');
  assert(p.runs[0].t < p.log.outsBy[0].t);
  assert.equal(p.log.outsBy[0].force, true);
  assert.equal(m.score[0], 0);
  score(m, 'forced-runner-tag-counts-run', { runAt: p.runs[0].t, thirdOut: p.log.outsBy[0], score: m.score });
}
