import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Match, makeRng } from '../src/engine/match.js';
import { autoLineup, validateLineup } from '../src/ui/lineup.js';
import { POS } from '../src/engine/play.js';
import { BASES } from '../src/engine/field.js';

const teams = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams;
const lineups = teams.map(autoLineup);
for (const lineup of lineups) {
  assert.deepEqual(validateLineup(lineup), []);
  const match = new Match({ away: lineup, home: lineup, rng: makeRng(0) });
  assert.deepEqual(match.play.F.map(fielder => fielder.pos), POS);
  assert.equal(new Set(match.play.F.map(fielder => fielder.pid)).size, 9);
}

const first = new Map();
let appealPlay;
function log(key, details) {
  if (!first.has(key)) {
    first.set(key, details);
    console.log(key, JSON.stringify(details));
  }
}

for (let seed = 0; seed < 400; seed++) {
  const match = new Match({ away: lineups[seed % lineups.length], home: lineups[(seed + 7) % lineups.length], rng: makeRng(seed), innings: 3 });
  let stateAtBat, missedAppeal, uncreditedHome, catchAt, outsAtCatch, reachedHome;
  match.on(e => {
    const p = match.play;
    const id = { seed, pitch: match.pitchNo, inning: match.innText(), t: p.t };
    if (e.k === 'contact') {
      stateAtBat = { outs: match.outs, bases: match.bases.map(x => x?.pid), score: [...match.score] };
      missedAppeal = uncreditedHome = catchAt = outsAtCatch = reachedHome = null;
    }
    if (e.k === 'catch') {
      catchAt = p.t;
      outsAtCatch = p.outs;
    }
    if (e.k === 'score' && !p.log.hr) {
      const r = p.R.find(r => r.pid === e.pid);
      if (r.tag) missedAppeal = { pid: r.pid, catchAt, outsAtCatch, runAt: p.t, start: r.start, predictedHR: p.path.hr, ball: p.ball.mode };
      for (const lead of p.live()) if (lead.start > r.start) {
        if (lead.s === 4) uncreditedHome = { pid: lead.pid, start: lead.start, s: lead.s };
      }
    }
    if (e.k === 'result') {
      if (match.half === 1 && match.inning >= 3 && stateAtBat?.score[1] === stateAtBat?.score[0] && e.r.runs > 1 && !p.log.hr) log('walk-off', { ...id, pre: stateAtBat, result: e.r, score: match.score });
      if (uncreditedHome && p.live().some(r => r.pid === uncreditedHome.pid && r.s === 4)) log('runner-at-home-never-scored', { ...id, pre: stateAtBat, uncreditedHome, reachedHome, result: e.r, bases: match.bases });
      if (missedAppeal && e.r.runs) {
        if (!appealPlay) appealPlay = { play: p, runner: p.R.find(r => r.pid === missedAppeal.pid) };
        log('score-with-pending-retouch', { ...id, pre: stateAtBat, missedAppeal, result: e.r, outs: p.log.outsBy });
      }
      if (p.batted && p.log.outsBy.length === 1 && p.log.outsBy[0].how === '觸殺' && p.log.outsBy[0].pid !== p.battery.pid && e.r.type === 'hit') log('tag-credited-hit', { ...id, pre: stateAtBat, result: e.r, out: p.log.outsBy[0], runners: p.R.map(r => [r.start, r.s, r.out]), firstField: p.log.firstField });
    }
  });
  for (let tick = 0; !match.over && tick < 100000; tick++) {
    const probe = match.phase === 'live' && seed === 0 && match.pitchNo === 127 && match.play.R.find(r => r.start === 3);
    const before = probe && { s: probe.s, goal: probe.goal, v: probe.v };
    match.step();
    if (probe && before.s < 4 && probe.s === 4 && !probe.scored) reachedHome = { before, t: match.play.t };
  }
  assert(match.over, `seed ${seed} failed to finish`);
}
for (const k of ['runner-at-home-never-scored', 'tag-credited-hit', 'score-with-pending-retouch', 'walk-off']) assert(!first.has(k), k);
console.log('seeds ok');
