// 特殊能力大亂鬥：30 招逐一發動、專屬技能規則、整場比賽不變量
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { Match, makeRng } from '../src/engine/match.js'; import { autoLineup } from '../src/ui/lineup.js';
import { SKILLS } from '../src/engine/skills.js'; import { initSignatures, signature } from '../src/engine/signature.js';
import { pitchPos } from '../src/engine/pitches.js';
const teams = JSON.parse(fs.readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams; initSignatures(teams);
const players = teams.flatMap(t => t.players), all = players.flatMap(p => Object.entries(signature(p)).map(([t, s]) => ({ t, s, p })));
// 專屬技能：人人都有、名稱不重複、能力越高越強且越省、每次結果相同
assert.equal(new Set(all.map(x => x.p.id)).size, players.length); assert.equal(new Set(all.map(x => x.s.zh)).size, all.length, '名稱重複');
for (const p of players) { const s = signature(p); assert.deepEqual(Object.keys(s), p.p ? ['p'] : ['b', 'f']); for (const [t, q] of Object.entries(s)) { assert.equal(q.t, t); assert.ok(q.pw >= 0.9 && q.pw <= 1.5 && q.lv >= 1 && q.lv <= 5 && q.cost > 0 && q.cost <= 100, q.zh); } }
const P = players.filter(p => p.p).sort((a, b) => a.ovr - b.ovr); for (let i = 1; i < P.length; i++) assert.ok(signature(P[i]).p.pw >= signature(P[i - 1]).p.pw, '能力高的人威力較低');
const byId = {}; for (const { s } of all) (byId[s.id] ||= []).push(s); for (const L of Object.values(byId)) { L.sort((a, b) => a.pw - b.pw); for (let i = 1; i < L.length; i++) assert.ok(L[i].cost <= L[i - 1].cost, '威力高的人消耗較多'); }
const names = JSON.stringify(all.map(x => x.s)); initSignatures(teams); assert.equal(JSON.stringify(players.flatMap(p => Object.entries(signature(p)).map(([, s]) => s))), names, '每次開啟結果不同');

const game = (seed, o = {}) => new Match({ away: autoLineup(teams[seed % teams.length]), home: autoLineup(teams[(seed * 7 + 3) % teams.length]), innings: 3, rng: makeRng(seed), difficulty: 'pro', skills: true, ...o });
const until = (m, f, n = 60 * 120) => { while (n-- > 0 && !f(m) && !m.over) m.step(); return f(m); };
const give = (m, side, id) => { const t = SKILLS[id].t; m.sig[side][t] = null; m.hand[side][t] = [id]; m.en[side] = 100; return m.useSkill(side, id); };
// 30 招都要能發動，發動後打完這球，資料要正常、技能要清乾淨
for (const [id, S] of Object.entries(SKILLS)) {
  let used = 0; for (let seed = 1; seed < 60 && used < 4; seed++) {
    const m = game(seed); m.isCpu = () => false; if (S.t === 'f') m.bases[1] = { pid: m.T[0].order[8].pid, rp: m.pitcher().id }, m.refresh();
    until(m, () => m.phase === 'set' && m.pt > 0.1); if (S.t !== 'f') { if (give(m, S.t === 'p' ? 1 : 0, id)) used++; else assert.fail(`${id} 不能發動：${m.skillNo(S.t === 'p' ? 1 : 0, id)}`); assert.ok(m.en[S.t === 'p' ? 1 : 0] === 100 - S.cost, '扣能量'); }
    else { let ok = false; for (let k = 0; k < 9000 && !ok && !m.over; k++) { m.step(); if (m.phase === 'live' && m.live === 'hit' && k % 5 === 0) { m.hand[1 - m.half].f = [id]; m.sig[1 - m.half].f = null; m.en[1 - m.half] = 100; if (!m.skillNo(1 - m.half, id)) ok = m.useSkill(1 - m.half, id); } } if (!ok) continue; used++; }
    const n = m.pitchNo; until(m, () => m.phase !== 'set'); until(m, () => { const o = m.ballPos(); assert.ok([o.x, o.y, o.z].every(Number.isFinite), id + ' 球座標'); for (const f of m.play.F) assert.ok(Number.isFinite(f.x + f.z), id + ' 守備員座標'); return m.phase === 'set' && m.pt > 0.1; });
    assert.ok(m.over || m.phase === 'set', id + ' 卡住'); assert.equal(m.sk.p, null, id + ' 投球技沒有清掉'); assert.equal(m.sk.f, null, id + ' 守備技沒有清掉'); assert.ok(m.outs < 3 && m.strikes < 3 && m.balls < 4 && n >= 0);
  } assert.ok(used >= 2, `${id} 只發動 ${used} 次`);
}
// 差一點就到球：越靠近本壘越慢，最後仍準時到
{ const e = { rel: { x: 0, y: 1.8 }, loc: { x: 0.1, y: 0.8 }, bx: 0, by: 0, ease: 2 }; const z = s => pitchPos(e, s).z; assert.ok(z(0.2) - z(0) > z(1) - z(0.8)); assert.ok(Math.abs(z(1)) < 1e-9 && Math.abs(pitchPos(e, 1).x - 0.1) < 1e-9); }
// 能量不夠、時機不對、對方的招都不能用
{ const m = game(5); m.isCpu = () => false; until(m, () => m.phase === 'set' && m.pt > 0.1); const id = m.hand[0].b[0]; assert.equal(m.info(0, id).sig, true, '第一張是專屬技能'); assert.equal(m.info(0, id).pid, m.batterPid()); assert.equal(m.info(1, m.hand[1].p[0]).pid, m.pitcher().id); m.en = [0, 0]; assert.equal(m.useSkill(0, id), false); m.en = [100, 100]; assert.equal(m.useSkill(1, id), false); assert.equal(m.useSkill(0, m.hand[1].p[0]), false); assert.equal(m.useSkill(0, id), true); assert.equal(m.en[0], 100 - m.info(0, id).cost); assert.equal(m.useSkill(0, m.hand[0].b[1]), false, '同一時間只能一招'); }
// 換投手、代打後要換成新上場球員的專屬技能；守備技跟著去追球的人
{ const m = game(9); m.isCpu = () => false; until(m, () => m.phase === 'set' && m.half === 0 && m.T[1].pitcher.faced > 0 && m.pt > 0.1); const q = m.T[1].bullpen[0]; assert.ok(m.changePitcher(1, q)); assert.equal(m.sig[1].p.pid, q); const h = m.T[0].bench.find(x => !m.T[0].players[x].p); if (h && m.pinchHit(0, h)) assert.equal(m.sig[0].b.pid, h); let seen = 0; m.on(e => { if (e.k === 'contact') seen = 1; }); if (until(m, () => m.phase === 'live' && m.live === 'hit' && !m.fld().players[m.play.primary?.pid]?.p, 60 * 900)) assert.ok(m.play.F.some(f => f.pid === m.sig[1 - m.half].f?.pid), '守備技不屬於場上球員'); assert.ok(seen); }
// 一般模式不受影響
{ const m = game(3, { skills: false }); until(m, () => m.over, 60 * 60 * 200); assert.ok(m.over); assert.equal(m.skillOn, false); assert.deepEqual(m.hand, [{ p: [], b: [], f: [] }, { p: [], b: [], f: [] }]); }
console.log(`30 招、${all.length} 個專屬技能通過`);
