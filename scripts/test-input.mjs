// 輸入回歸測試
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DT } from '../src/engine/match.js';
import { autoLineup } from '../src/ui/lineup.js';
import { Game } from '../src/game.js';
import { audio } from '../src/audio.js';

const events = new EventTarget();
globalThis.innerWidth = 1000;
globalThis.innerHeight = 700;
globalThis.addEventListener = events.addEventListener.bind(events);
audio.unlock = () => {};
const teams = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams;
const [away, home] = teams.slice(0, 2).map(autoLineup);
const noop = () => {};
const hud = { tactics(m) { this.tacticsOpen = !!m; }, pause(on) { this.pauseOpen = on; } };
for (const method of ['show', 'feedback', 'intro', 'toast', 'call', 'zoom', 'flash', 'replay']) hud[method] = noop;
const view = {
  plate: (x, y) => ({ x: (x - 500) / 1000, y: 0.82 }),
  setTeams: noop, setStadium: noop, warm: noop, stad: { cheer: noop },
  fx: { clear: noop, ring: noop, impact: noop, burst: noop },
};
const game = new Game(view, hud, noop);
function start(userSide) {
  game.start({ away, home, pregame: '', innings: 3, difficulty: 'pro', userSide });
  game.introT = 0;
  game.m.hold = false;
  return game.m;
}
function dispatch(type, props) {
  const event = Object.assign(new Event(type), props);
  events.dispatchEvent(event);
}
function until(m, phase) {
  for (let i = 0; i < 250 && m.phase !== phase; i++) m.step();
  assert.equal(m.phase, phase);
}

{
  const m = start('away');
  assert(m.throwPitch({ x: 0, y: 0.82 }));
  until(m, 'flight');
  game.mouse.x = 200;
  game.input(DT);
  dispatch('mousedown', { button: 0, clientX: 800, clientY: 350 });
  assert.equal(game.mouse.x, 800);
  assert.equal(m.swingIn.pci.x, 0.3);
  game.input(DT);
  assert.equal(game.aim.x, 0.3);
  console.log('stale-click-aim', JSON.stringify({ clickAim: game.aim.x, sampledAim: m.swingIn.pci.x }));
}

{
  const m = start('away');
  assert(m.throwPitch({ x: 0, y: 0.82 }));
  until(m, 'flight');
  m.launch({ at: m.pitch.T, type: 'normal', ev: 140, la: 12, v0: [0, 8, -38] });
  game.act('pause');
  assert.equal(game.mode, 'paused');
  assert.equal(m.play.order, null);
  dispatch('wheel', { deltaY: -120 });
  assert.equal(m.play.order, null);
  game.act('pause');
  assert.equal(game.mode, 'play');
  assert.equal(m.play.order, null);
  console.log('wheel-orders-during-pause', JSON.stringify({ order: m.play.order, resumesWith: m.play.orderT }));
}

{
  const m = start('home');
  game.act('tactics');
  assert(hud.tacticsOpen && m.hold);
  game.act('pause');
  assert(!game.board && !hud.tacticsOpen && hud.pauseOpen);
  const count = m.T[0].idx;
  game.act('ibb');
  assert.equal(game.mode, 'paused');
  assert.equal(m.phase, 'set');
  assert.equal(m.bases[1], null);
  console.log('tactics-active-under-pause', JSON.stringify({ mode: game.mode, phase: m.phase, runner: null, count }));
}

{
  const m = start('away');
  m.rng = () => 0.5;
  game.act('pause');
  game.act('s:autoBat', '1');
  game.act('pause');
  m.setTactic(0, 'bunt'); // Schedule a CPU swing without a probabilistic swing decision.
  assert(m.throwPitch({ x: 0, y: 0.82 }));
  until(m, 'flight');
  const scheduled = m.cpuS;
  assert.equal(scheduled.type, 'bunt');
  game.act('pause');
  game.act('s:autoBat', '');
  game.act('pause');
  assert(m.humanBats());
  while (m.pt < scheduled.tPress - 2 * DT && m.phase === 'flight') m.step();
  game.primary('power');
  assert.equal(m.swingIn.type, 'power');
  while (m.pt < scheduled.tPress && m.phase === 'flight') m.step();
  assert.equal(m.swingIn.type, 'power');
  assert.equal(m.cpuS, null);
  console.log('scheduled-auto-swing-overrides-manual', JSON.stringify({ entered: 'power', actuallySwung: m.swingIn.type }));
}
