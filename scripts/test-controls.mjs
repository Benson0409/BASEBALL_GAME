// 飛行中切換自動打擊
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audio } from '../src/audio.js';
import { Game } from '../src/game.js';
import { autoLineup } from '../src/ui/lineup.js';

const teams = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams;
const [away, home] = teams.slice(0, 2).map(autoLineup);
const noop = () => {};
for (const method of ['unlock', 'play', 'cheer']) audio[method] = noop;
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720, addEventListener: noop });
const hud = new Proxy({}, { get: () => noop });
const view = {
  setTeams: noop, setStadium: noop, warm: noop, stad: { cheer: noop },
  fx: { clear: noop, ring: noop, impact: noop, dust: noop, burst: noop },
};
const game = new Game(view, hud, noop);

function makePitchWithAutoBat(enableDuringFlight) {
  game.start({ away, home, pregame: '', innings: 3, difficulty: 'pro', userSide: 'away' });
  game.introT = 0;
  const m = game.m;
  m.hold = true;
  m.rng = () => 0.5;
  function enableAutoBat() {
    game.act('pause');
    game.act('s:autoBat', '1');
    game.act('pause');
    assert.equal(m.humanBats(), false);
  }
  game.act('tactics');
  game.act('tac', 'bunt');
  game.act('tactics');
  if (!enableDuringFlight) enableAutoBat();
  assert(m.throwPitch({ x: 0, y: 0.82 }));
  for (let tick = 0; tick < 100 && m.phase === 'windup'; tick++) game.tick();
  assert.equal(m.phase, 'flight');
  assert.equal(m.pt, 0);
  if (enableDuringFlight) enableAutoBat();
  const events = [];
  m.on(e => events.push(e.k === 'swing' ? `${e.k}:${e.type}` : e.k));
  for (let tick = 0; tick < 100 && m.phase === 'flight'; tick++) game.tick();
  return { events, balls: m.balls, strikes: m.strikes, contact: m.contact?.type };
}

const before = makePitchWithAutoBat(false);
assert(before.events.includes('swing:bunt'));
const during = makePitchWithAutoBat(true);
assert(during.events.includes('swing:bunt'));
console.log('manual-to-auto-during-flight', { before, during });
