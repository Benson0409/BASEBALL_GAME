// 重播不漏得分
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Match, DT, makeRng } from '../src/engine/match.js';
import { capture } from '../src/render/view.js';
import { Recorder, ReplayDirector } from '../src/replay.js';
import { autoLineup } from '../src/ui/lineup.js';

const teams = JSON.parse(readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams;
const view = { fx: { clear() {} }, setCam() {}, camPlay() {} };

function replay(seed, targetPitch, expectedKind) {
  const m = new Match({ away: autoLineup(teams[seed % teams.length]),
    home: autoLineup(teams[(seed + 7) % teams.length]), rng: makeRng(seed), innings: 3 });
  const recorder = new Recorder();
  let clip, scored = [];
  const style = { swingT: -1 };
  m.on(e => {
    if (e.k === 'swing') style.swingT = m.time;
    if (e.k === 'next' || e.k === 'half') style.swingT = -1;
    if (e.k === 'contact') { recorder.mark('contact', { side: m.batSide() }); scored = []; }
    if (e.k === 'out' || e.k === 'catch') recorder.mark('out', {});
    if (e.k === 'gem') recorder.mark('gem', { pid: e.pid, type: e.type, p: {} });
    if (e.k === 'score') { recorder.mark('score', {}); scored.push(m.time); }
    if (e.k === 'result' && m.pitchNo === targetPitch) {
      assert.equal(e.r.type, expectedKind);
      clip = recorder.clip(e.r.label, e.r.type, e.r);
    }
  });
  for (let tick = 0; tick < 100000 && !clip && !m.over; tick++) {
    m.step();
    recorder.push(capture(m, style));
  }
  assert(clip);
  if (scored.length !== clip.info.runs) return { skipped: [], sec: 0 }; // 封殺不算分或再見截斷
  const director = new ReplayDirector(clip, view);
  const shown = [];
  for (let i = 0; !director.done && i < 2400; i++) shown.push(director.step(DT).F.t);
  assert(director.done);
  const contactTime = clip.frames[clip.contact.i].t;
  const elapsed = t => +(t - contactTime).toFixed(2);
  const last = shown.at(-1);
  const skipped = scored.filter(t => !shown.some(f => Math.abs(f - t) < DT * 2));
  assert(scored.every(t => clip.frames.some(f => Math.abs(f.t - t) < DT)));
  return { seed, pitch: targetPitch, label: clip.label, runs: scored.map(elapsed),
    skipped: skipped.map(elapsed), replayEnd: elapsed(last), sec: shown.length * DT,
    jumps: shown.flatMap((time, i) => i && time - shown[i - 1] > 0.5 ? [[elapsed(shown[i - 1]), elapsed(time)]] : []) };
}

// 掃過多場比賽：每一段安打／美技重播都不能漏掉得分
let n = 0, max = 0;
for (let seed = 0; seed < 30; seed++) {
  const list = []; const probe = new Match({ away: autoLineup(teams[seed % teams.length]), home: autoLineup(teams[(seed + 7) % teams.length]), rng: makeRng(seed), innings: 3 });
  probe.on(e => { if (e.k === 'result' && ['hit', 'gem'].includes(e.r.type) && e.r.runs && !probe.walkoff) list.push([probe.pitchNo, e.r.type]); });
  while (!probe.over) probe.step();
  for (const [pitch, kind] of list.slice(0, 3)) { const r = replay(seed, pitch, kind); assert.deepEqual(r.skipped, [], JSON.stringify(r)); n++; max = Math.max(max, r.sec); }
}
console.log(`得分重播 ok ${n} 段，最長 ${max.toFixed(1)} 秒`);
