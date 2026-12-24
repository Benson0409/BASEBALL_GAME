// 特殊能力大亂鬥：詢問與冷卻、30 招逐一發動、專屬技能規則
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { Match, makeRng } from '../src/engine/match.js'; import { autoLineup } from '../src/ui/lineup.js';
import { SKILLS, REST, ASK, force } from '../src/engine/skills.js'; import { initSignatures, signature } from '../src/engine/signature.js';
import { pitchPos } from '../src/engine/pitches.js';
const teams = JSON.parse(fs.readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams; initSignatures(teams);
const players = teams.flatMap(t => t.players), all = players.flatMap(p => Object.entries(signature(p)).map(([t, s]) => ({ t, s, p })));
// 專屬技能：人人都有、名稱不重複、能力越高越強且冷卻越短、每次結果相同
assert.equal(new Set(all.map(x => x.p.id)).size, players.length); assert.equal(new Set(all.map(x => x.s.zh)).size, all.length, '名稱重複');
for (const p of players) { const s = signature(p); assert.deepEqual(Object.keys(s), p.p ? ['p'] : ['b', 'f']); for (const [t, q] of Object.entries(s)) { assert.equal(q.t, t); assert.ok(q.pw >= 0.9 && q.pw <= 1.5 && q.lv >= 1 && q.lv <= 5 && q.cd >= 8 && q.cd <= 40, q.zh); } }
const P = players.filter(p => p.p).sort((a, b) => a.ovr - b.ovr); for (let i = 1; i < P.length; i++) assert.ok(signature(P[i]).p.pw >= signature(P[i - 1]).p.pw, '能力高的人威力較低');
const byId = {}; for (const { s } of all) (byId[s.id] ||= []).push(s); for (const L of Object.values(byId)) { L.sort((a, b) => a.pw - b.pw); for (let i = 1; i < L.length; i++) assert.ok(L[i].cd <= L[i - 1].cd, '威力高的人冷卻較久'); }
const names = JSON.stringify(all.map(x => x.s)); initSignatures(teams); assert.equal(JSON.stringify(players.flatMap(p => Object.entries(signature(p)).map(([, s]) => s))), names, '每次開啟結果不同');

const game = (seed, o = {}) => new Match({ away: autoLineup(teams[seed % teams.length]), home: autoLineup(teams[(seed * 7 + 3) % teams.length]), innings: 3, rng: makeRng(seed), difficulty: 'pro', skills: true, ...o });
const until = (m, f, n = 60 * 120) => { while (n-- > 0 && !f(m) && !m.over) m.step(); return f(m); };
// 只留這一招可抽，其他都在冷卻
const only = (m, side, id) => { const t = SKILLS[id].t; m.sig[side][t] = null; m.rest[side][t] = 0; m.cd[side] = new Map(Object.keys(SKILLS).filter(q => SKILLS[q].t === t && q !== id).map(q => [q, 1e9])); };
const aimed = (m, dy = 0.04) => { m.throwPitch({ type: m.pitcher().p.pitches[0].t, x: 0, y: 0.8 }); until(m, () => m.phase === 'flight' && m.pt >= m.pitch.T - m.LEAD); m.swing({ type: 'normal', pci: { x: m.pitch.loc.x, y: m.pitch.loc.y - dy } }); };
const human = (seed, side) => { const m = game(seed); m.noP = 1e9; until(m, () => m.phase === 'set' && m.half === 0 && m.pt > 0.1); m.human = side; m.sk = { p: null, b: null, f: null }; m.pitchNo += 999; return m; };
const finish = (m, id) => { until(m, () => { const o = m.ballPos(); assert.ok([o.x, o.y, o.z].every(Number.isFinite), id + ' 球座標'); for (const f of m.play.F) assert.ok(Number.isFinite(f.x + f.z), id + ' 守備員座標'); if (m.offer) m.answer(false); return m.phase === 'set' && m.pt > 0.1; }); assert.ok(m.over || m.phase === 'set', id + ' 卡住'); assert.equal(m.sk.b, null); assert.equal(m.sk.f, null); if (SKILLS[id].t === 'p' && m.half === 0) assert.equal(m.sk.p, null, id + ' 沒有清掉'); assert.ok(m.outs < 3 && m.strikes < 3 && m.balls < 4); };
// 30 招都要能發動，發動後打完這球，資料要正常、技能要清乾淨
for (const [id, S] of Object.entries(SKILLS)) {
  let used = 0; for (let seed = 1; seed < 80 && used < 4; seed++) {
    if (S.t === 'p') { const m = human(seed, 1); only(m, 1, id); assert.ok(m.useSkill(1, id), `${id} 不能發動：${m.skillNo(1, id)}`); assert.equal(m.cool(1, id), S.cd); m.throwPitch({ type: m.pitcher().p.pitches[0].t, x: 0, y: 0.8 }); assert.equal(m.sk.p, id); until(m, () => m.phase !== 'set'); finish(m, id); used++; }
    else if (S.t === 'b') { const m = human(seed, 0); only(m, 0, id); aimed(m); until(m, () => m.offer || m.phase !== 'flight', 300); if (!m.offer) continue; assert.equal(m.offer.id, id); assert.equal(m.res.kind, 'hit'); const n = m.pitchNo; m.answer(true); assert.equal(m.sk.b, id); assert.equal(m.res.kind, 'hit', id + ' 發動後沒打到'); assert.ok(Math.abs(m.res.ang) <= 0.69, id + ' 打到界外'); assert.ok(until(m, () => m.phase === 'live', 300), id + ' 沒有打出去'); assert.equal(m.pitchNo, n); assert.equal(m.cool(0, id), S.cd); finish(m, id); used++; }
    else { const m = game(seed); m.human = 1; m.noP = 1e9; let ok = false; for (let k = 0; k < 20000 && !ok && !m.over; k++) { only(m, 1 - m.half, id); if (m.phase === 'set' && m.pt > 0.1 && !m.bases[1]) { m.bases[1] = { pid: m.T[m.half].order[(m.T[m.half].idx + 7) % 9].pid, rp: m.pitcher().id }; m.refresh(); } if (m.phase === 'set' && m.pt > 0.2) m.throwPitch({ type: m.pitcher().p.pitches[0].t, x: 0, y: 0.8 }); m.step(); if (m.offer) { assert.equal(m.offer.id, id); const t = m.time; m.step(); assert.equal(m.time, t, '詢問時比賽要停住'); m.answer(true); assert.equal(m.sk.f, id); ok = true; } } if (!ok) continue; used++; finish(m, id); }
  } assert.ok(used >= 2, `${id} 只發動 ${used} 次`);
}
// 打到球才問；揮空時只有必中與補救類會問；不用或時間到都照原本結果
{ let hit = 0, magic = 0, bat = 0, lucky = 0; for (let seed = 1; seed < 40; seed++) {
  let m = human(seed, 0); only(m, 0, 'meteor'); aimed(m, 0.6); until(m, () => m.offer || m.phase !== 'flight', 300); assert.ok(!m.offer || m.res.kind === 'hit', '揮空不能用普通技能'); if (m.offer) lucky++;
  m = human(seed, 0); only(m, 0, 'magic'); aimed(m, 0.6); until(m, () => m.offer || m.phase !== 'flight', 300); if (m.offer && m.res.kind === 'miss') { m.answer(true); assert.equal(m.res.kind, 'hit'); magic++; }
  m = human(seed, 0); only(m, 0, 'bat'); aimed(m, 0.6); until(m, () => m.offer || m.phase !== 'flight', 300); if (m.offer && m.res.kind === 'miss') { m.answer(true); assert.equal(m.res.kind, 'hit'); bat++; }
  m = human(seed, 0); only(m, 0, 'meteor'); aimed(m); until(m, () => m.offer || m.phase !== 'flight', 300); if (m.offer) { const r = m.res; if (seed % 2) m.answer(false); else { for (let i = 0; i < 60 * ASK + 3; i++) m.step(); assert.equal(m.offer, null, '時間到要自動關閉'); } assert.equal(m.sk.b, null); assert.equal(m.res ?? r, r); assert.equal(m.cool(0, 'meteor'), 0, '沒用不該進冷卻'); assert.ok(until(m, () => m.phase === 'live', 300)); hit++; }
} assert.ok(lucky < 10, '離很遠還打到 ' + lucky); assert.ok(hit > 15 && magic > 8 && bat > 8, `${hit} ${magic} ${bat}`); }
// 打者與守備都放招：比力量，輸的一方招式失效；沒有打擊技時守備技一定有效
{ let n = 0, won = 0, lost = 0, burnt = 0; for (let seed = 1; seed < 260 && n < 90; seed++) {
  const m = game(seed); let v = null, bad = 0; m.on(e => { if (e.k !== 'skill' || e.t !== 'f') return; if (!m.contact?.sk) { assert.equal(e.vs, null, '沒有打擊技不該對決'); return; } v = e.vs; n++; assert.ok(Number.isInteger(v.b) && Number.isInteger(v.f)); assert.equal(v.win, v.f > v.b, '力量大的要贏'); if (v.win) { won++; assert.equal(m.play.sk, e.id); if (m.contact.sk === 'meteor') { burnt++; assert.equal(m.play.burn, 0); } } else { lost++; assert.equal(m.play.sk, undefined, '輸了招式要失效'); assert.ok(!m.play.log.gems.some(g => ['warp', 'glove', 'stretch', 'pile'].includes(g.type))); assert.ok(m.play.F.some(f => f.pid === e.pid && f.busy >= 0.5), '輸的人要頓住'); if (e.id === 'undo') assert.ok(!m.play.undone); } });
  for (let i = 0; i < 60 * 60 * 40 && !m.over; i++) { m.step(); const b = m.ballPos(); if (![b.x, b.y, b.z].every(Number.isFinite)) bad++; } assert.equal(bad, 0); assert.ok(m.over, '對決後卡住');
} assert.ok(n >= 90 && won > n * 0.3 && lost > n * 0.3, `對決 ${n}：守 ${won}、攻 ${lost}`); }
{ const F = (id, pw, s) => force(id, pw, s); assert.ok(F('giant', 1.4, 90) > F('glove', 1, 55) + 15, '強打者要明顯佔優勢'); assert.ok(F('warp', 1.4, 90) > F('bat', 1, 55) + 15, '好守備也要能佔優勢'); }
// 投手：定好準度後詢問；不用就照原本的球投出去
{ let asked = 0; for (let seed = 1; seed < 30; seed++) { const m = human(seed, 1); m.noP = 0; const type = m.pitcher().p.pitches[0].t; assert.ok(m.throwPitch({ type, x: 0.1, y: 0.7 })); if (!m.offer) { assert.equal(m.phase, 'windup'); continue; } asked++; assert.equal(m.phase, 'set'); assert.equal(m.throwPitch({ type, x: 0, y: 0.8 }), false, '詢問中不能再投'); const id = m.offer.id, yes = seed % 2 > 0; m.answer(yes); assert.equal(m.phase, 'windup'); assert.equal(m.pitch.type ?? type, type); assert.equal(m.cool(1, id) > 0, yes); } assert.ok(asked > 5, '投手詢問 ' + asked); }
// 冷卻：同類技能休息，過了球數才能再用
{ const m = human(5, 1); m.sig[1].p = null; assert.ok(m.useSkill(1, 'sonic')); assert.equal(m.useSkill(1, 'melon'), false, '同一時間只能一招'); m.sk.p = null; assert.match(m.skillNo(1, 'melon'), /冷卻/); assert.equal(m.resting(1, 'p'), REST); m.pitchNo += REST; assert.equal(m.skillNo(1, 'melon'), ''); assert.match(m.skillNo(1, 'sonic'), /冷卻/); m.pitchNo += SKILLS.sonic.cd - REST; assert.equal(m.skillNo(1, 'sonic'), ''); assert.ok(m.skillNo(0, 'sonic') && m.skillNo(0, 'meteor') && m.skillNo(1, 'warp'), '時機不對要擋下'); }
// 差一點就到球：越靠近本壘越慢，最後仍準時到
{ const e = { rel: { x: 0, y: 1.8 }, loc: { x: 0.1, y: 0.8 }, bx: 0, by: 0, ease: 2 }; const z = s => pitchPos(e, s).z; assert.ok(z(0.2) - z(0) > z(1) - z(0.8)); assert.ok(Math.abs(z(1)) < 1e-9 && Math.abs(pitchPos(e, 1).x - 0.1) < 1e-9); }
// 換投手、代打後要換成新上場球員的專屬技能；守備技跟著去追球的人
{ const m = game(9); m.isCpu = () => false; until(m, () => m.phase === 'set' && m.half === 0 && m.T[1].pitcher.faced > 0 && m.pt > 0.1); const q = m.T[1].bullpen[0]; assert.ok(m.changePitcher(1, q)); assert.equal(m.sig[1].p.pid, q); const h = m.T[0].bench.find(x => !m.T[0].players[x].p); if (h && m.pinchHit(0, h)) assert.equal(m.sig[0].b.pid, h); let seen = 0; m.on(e => { if (e.k === 'contact') seen = 1; }); if (until(m, () => m.phase === 'live' && m.live === 'hit' && !m.fld().players[m.play.primary?.pid]?.p, 60 * 900)) assert.ok(m.play.F.some(f => f.pid === m.sig[1 - m.half].f?.pid), '守備技不屬於場上球員'); assert.ok(seen); }
// 一般模式不受影響
{ const m = game(3, { skills: false }); until(m, () => m.over, 60 * 60 * 200); assert.ok(m.over); assert.equal(m.skillOn, false); assert.deepEqual(m.sk, { p: null, b: null, f: null }); }
console.log(`30 招、${all.length} 個專屬技能通過`);
