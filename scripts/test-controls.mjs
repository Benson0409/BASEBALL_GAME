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

// 瞄準輔助只給手機：電腦不受影響；開啟後球越近才越靠過去，手指的位置（raw）不變
{
  view.plate = () => ({ x: 0, y: 0.5 });
  const at = (aid, part) => {
    game.start({ away, home, pregame: '', innings: 3, difficulty: 'pro', userSide: 'away' }); game.introT = 0; game.set.autoBat = ''; game.aid = aid;
    const m = game.m; m.autoBat = false; m.hold = true; m.rng = () => 0.5; assert(m.throwPitch({ x: 0.2, y: 1 })); for (let i = 0; i < 100 && m.phase === 'windup'; i++) game.tick();
    m.pt = m.pitch.T * part; game.syncAim(); return { aim: { ...game.aim }, raw: { ...game.raw }, loc: m.pitch.loc };
  };
  const off = at(0, 0.9), near = at(0.6, 0.9), far = at(0.6, 0.1), d = r => Math.hypot(r.aim.x - r.loc.x, r.aim.y - r.loc.y);
  assert.deepEqual(off.aim, { x: 0, y: 0.5 }); assert.deepEqual(near.raw, off.raw); assert(d(near) < d(far) && d(far) < d(off) && d(near) > d(off) * 0.4);
  const { settingsHTML, DEFAULTS } = await import('../src/ui/settings.js');
  assert(settingsHTML(DEFAULTS, 0, { touch: true }).includes('放開就揮') && !settingsHTML(DEFAULTS, 0).includes('放開就揮'), '手機專用設定只在觸控裝置出現');
  console.log('phone-aim-assist OK');
}
