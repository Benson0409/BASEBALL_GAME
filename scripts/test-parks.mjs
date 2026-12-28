// 球場外野、二軍／3A／明星賽名單：距離連續、牆高生效、每隊都排得出先發、每座球場都打得完
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { setPark, fenceDist, fenceH, fenceNormal, parkInfo, isFair } from '../src/engine/field.js'; import { flyPath } from '../src/engine/flight.js'; import { Match, makeRng } from '../src/engine/match.js'; import { autoLineup, validateLineup } from '../src/ui/lineup.js'; import { STADIUM_THEMES } from '../src/render/stadium.js'; import { initSignatures, signature } from '../src/engine/signature.js';
const data = JSON.parse(fs.readFileSync(new URL('../src/data/teams.json', import.meta.url))), rad = Math.PI / 180;
for (const { id, info } of STADIUM_THEMES) {
  setPark(id); let p = fenceDist(-45 * rad); for (let g = -45; g <= 45; g += 0.25) { const d = fenceDist(g * rad), h = fenceH(g * rad), n = fenceNormal(g * rad); assert(d > 92 && d < 128 && Math.abs(d - p) < 1.6, `${id} ${g} 度 ${d}`); assert(h >= 1.8 && h <= 11); assert(Math.abs(Math.hypot(n.x, n.z) - 1) < 1e-6 && n.x * Math.sin(g * rad) - n.z * Math.cos(g * rad) > 0.6, `${id} ${g} 牆面方向`); p = d; }
  assert(info.l && info.c > info.l && info.c > info.r); assert.equal(info.line.length, 37);
  for (let i = 0; i < 260; i++) { const a = (-44 + (i % 45) * 2) * rad, v = 38 + (i % 13) * 2.2, u = (4 + (i % 9) * 4.5) * rad, r = flyPath({ x: 0, y: 1, z: 0 }, [Math.sin(a) * v * Math.cos(u), v * Math.sin(u), -Math.cos(a) * v * Math.cos(u)], { spin: 0.4, batted: true }); for (let k = 0; k < r.n; k++) { const x = r.pts[k * 3], y = r.pts[k * 3 + 1], z = r.pts[k * 3 + 2]; assert(Number.isFinite(x + y + z)); if (r.hr < 0 && z < 0 && isFair(x, z)) assert(Math.hypot(x, z) < fenceDist(Math.atan2(x, -z)) + 0.05, `${id} 球穿牆`); } if (r.hr >= 0 && !r.grd) assert(r.hrY > fenceH(a) - 0.6, `${id} 低於牆頂卻算全壘打`); }
}
// 高牆會擋下在一般球場出牆的平飛球
const drive = [Math.sin(-0.6) * 50, 17, -Math.cos(-0.6) * 50], fly = id => (setPark(id), flyPath({ x: 0, y: 1, z: 0 }, drive, { spin: 0.4, batted: true })); assert(fly('classic').hr >= 0); assert(fly('monster').hr < 0 && fly('monster').wall > 0); assert.equal(parkInfo('monster').hl, 11);
setPark('mountain'); const thin = flyPath({ x: 0, y: 1, z: 0 }, [0, 17, -30], { batted: true }).dist; setPark('classic'); assert(thin > flyPath({ x: 0, y: 1, z: 0 }, [0, 17, -30], { batted: true }).dist);
// 名單
const by = new Map(data.teams.flatMap(t => t.players).map(p => [p.id, p])), size = data.teams.reduce((n, t) => n + t.players.length, 0); assert.equal(by.size, size); assert.deepEqual(Object.fromEntries(['CPBL', 'NPB', 'MLB', 'CPBL2', 'NPB2', 'AAA'].map(l => [l, data.teams.filter(t => t.league === l).length])), { CPBL: 6, NPB: 12, MLB: 30, CPBL2: 6, NPB2: 14, AAA: 30 }); assert.equal(data.stars.length, 6);
const stars = data.stars.map(s => ({ ...s, players: s.refs.map(id => by.get(id)) })); for (const t of [...data.teams, ...stars]) { assert(t.players.every(Boolean), t.name); assert.deepEqual(validateLineup(autoLineup(t)), [], t.name); }
initSignatures(data.teams); const names = new Map(); for (const p of by.values()) for (const s of Object.values(signature(p))) { assert(!names.has(s.zh), `招式重名 ${s.zh}`); names.set(s.zh, p.id); }
for (const [i, { id }] of STADIUM_THEMES.entries()) { const L = [...stars, ...data.teams.slice(48)], m = new Match({ away: autoLineup(L[(i * 7) % L.length]), home: autoLineup(L[(i * 7 + 3) % L.length]), innings: 3, rng: makeRng(500 + i), park: id, skills: i % 2 === 0 }); let n = 0; while (!m.over && n++ < 9e5) m.step(); assert(m.over, id + ' 沒打完'); }
console.log(`球場 ${STADIUM_THEMES.length} 座、${size} 名球員、明星隊 ${stars.length} 支　通過`);
