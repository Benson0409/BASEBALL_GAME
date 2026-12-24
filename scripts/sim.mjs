// 無畫面自動對戰：驗證規則不變量並統計平衡
import fs from 'node:fs';
import { Match, makeRng } from '../src/engine/match.js';
import { autoLineup } from '../src/ui/lineup.js'; import { SKILLS } from '../src/engine/skills.js'; import { initSignatures } from '../src/engine/signature.js';
const N = +(process.argv[2] || 40), seed0 = +(process.argv[3] || 1), inn = +(process.argv[4] || 9), diff = process.argv[5] || 'pro', skills = process.argv[6] === 'skills'; // 第六個參數 skills＝特殊能力大亂鬥
const teams = JSON.parse(fs.readFileSync(new URL('../src/data/teams.json', import.meta.url))).teams;
initSignatures(teams); const S = { g: 0, pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, bb: 0, so: 0, r: 0, sb: 0, cs: 0, dp: 0, gem: 0, err: 0, pitches: 0, timeouts: 0, hw: 0, tie: 0, labels: {}, foul: 0, sw: 0, miss: 0 }; const bad = [];
const K = {}, track = m => { let used = []; const end = (r, all = true) => { const hold = all ? [] : used.filter(id => SKILLS[id].t === 'b' && m.sk.b === id); for (const id of used.filter(id => !hold.includes(id))) { const q = K[id]; if (r?.type === 'hr') q.hr++; else if (r?.type === 'hit') q.h++; else if (r?.outs) q.o++; else q.x++; q.r += r?.runs || 0; } used = hold; }; m.on(e => { if (e.k === 'skill') { (K[e.id] ||= { n: 0, h: 0, hr: 0, o: 0, x: 0, r: 0 }).n++; used.push(e.id); } if (e.k === 'so') end({ outs: 1 }); if (e.k === 'result') end(e.r); if (e.k === 'next' || e.k === 'half') end(null, false); }); };
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const rng = makeRng(seed0 * 10007 + g), a = teams[Math.floor(rng() * teams.length)]; let b = a; while (b === a) b = teams[Math.floor(rng() * teams.length)];
  const m = new Match({ away: autoLineup(a), home: autoLineup(b), innings: inn, rng, difficulty: diff, skills }); let runs = 0; if (skills) track(m);
  m.on(e => { if (e.k === 'run') runs++; if (e.k === 'result') { S.labels[e.r.label] = (S.labels[e.r.label] || 0) + 1; if (e.r.type === 'cs') S.cs++; } if (e.k === 'swing') S.sw++; if (e.k === 'strike' && e.swung) S.miss++; if (e.k === 'foul') S.foul++; });
  // 帳目平衡：每半局 上場打者＋突破僵局跑者＝出局＋得分＋殘壘
  const H = { pa: 0, run: 0, inn: 1, half: 0, auto: 0 }; const paOf = h => [...m.T[h].batStats.values()].reduce((a, x) => a + x.pa, 0); let pa0 = 0, r0 = 0, lastB = 0, lastO = 0;
  const audit = () => { const h = H.half, pa = paOf(h) - pa0, r = m.score[h] - r0; if (pa + H.auto !== lastO + r + lastB && !m.walkoff) bad.push(`g${g} ${H.inn}局${h} 帳目不平 打者${pa}+${H.auto} 出局${lastO} 得分${r} 殘壘${lastB}`); };
  const next0 = m.next.bind(m); m.next = () => { lastO = m.outs; lastB = m.bases.filter(Boolean).length + (m.contact ? m.play.runs.length - m.play.validRuns().length : 0); /* 第三出局封殺而不算分的跑者視為殘壘 */ const before = `${m.inning}|${m.half}`; next0(); if (m.over || `${m.inning}|${m.half}` !== before) { audit(); H.half = m.half; H.inn = m.inning; pa0 = paOf(m.half); r0 = m.score[m.half]; H.auto = m.inning > m.innings ? 1 : 0; } };
  let n = 0; const lim = 60 * 60 * 200;
  try { while (!m.over && n++ < lim) { m.step(); if (n % 7 === 0) { const o = m.ballPos(); if (![o.x, o.y, o.z].every(Number.isFinite)) throw Error('球座標 NaN ' + m.phase); if (m.outs > 3 || m.balls > 4 || m.strikes > 3) throw Error(`計數異常 ${m.outs}/${m.balls}/${m.strikes}`); const on = m.bases.filter(Boolean).map(x => x.pid); if (new Set(on).size !== on.length) throw Error('同一跑者佔兩壘 ' + on); for (const f of m.play.F) if (!Number.isFinite(f.x + f.z)) throw Error('守備員 NaN'); } } if (!m.over) throw Error('比賽未結束 ' + m.phase + m.innText()); } catch (e) { bad.push(`g${g} ${a.name}-${b.name}: ${e.stack.split('\n').slice(0, 3).map(s => s.replace(/file:.*src/, 'src')).join(' | ')}`); continue; }
  const L = m.line.map(l => l.reduce((x, y) => x + (y || 0), 0)); if (L[0] !== m.score[0] || L[1] !== m.score[1] || runs !== m.score[0] + m.score[1]) bad.push(`g${g} 比分不符 ${L} ${m.score}`);
  const last = m.playLog.at(-1); if (m.walkoff && m.score[1] - m.score[0] > 1 && last?.type !== 'hr') bad.push(`g${g} 再見比分異常 ${m.score} ${last?.label}`); for (const i of [0, 1]) { const pr = [...m.T[1 - i].pitStats.values()].reduce((a, x) => a + x.r, 0); if (pr !== m.score[i]) bad.push(`g${g} 投手失分不符 ${pr}/${m.score[i]}`); }
  S.g++; S.r += runs; S.timeouts += m.timeouts || 0; if (m.score[1] > m.score[0]) S.hw++; if (m.score[0] === m.score[1]) S.tie++; S.err += m.errs[0] + m.errs[1];
  for (const s of m.T) { let br = 0; for (const x of s.batStats.values()) { for (const k of ['pa', 'ab', 'h', 'd', 't', 'hr', 'bb', 'so', 'sb', 'gem']) S[k] += x[k]; br += x.r; } for (const x of s.pitStats.values()) S.pitches += x.pitches; if (br !== m.score[m.T.indexOf(s)]) bad.push(`g${g} 個人得分不符`); }
}
const f = (x, n = 3) => (x || 0).toFixed(n);
console.log(`${S.g}場 ${Date.now() - t0}ms | AVG ${f(S.h / S.ab)} OBP ${f((S.h + S.bb) / S.pa)} SLG ${f((S.h + S.d + 2 * S.t + 3 * S.hr) / S.ab)} | K% ${f((100 * S.so) / S.pa, 1)} BB% ${f((100 * S.bb) / S.pa, 1)} HR% ${f((100 * S.hr) / S.pa, 1)} | 每隊每場 得分${f(S.r / S.g / 2, 2)} 安打${f(S.h / S.g / 2, 1)} 二安${f(S.d / S.g / 2, 1)} 三安${f(S.t / S.g / 2, 2)} 轟${f(S.hr / S.g / 2, 2)} 失誤${f(S.err / S.g / 2, 2)} 美技${f(S.gem / S.g / 2, 2)} 盜${f(S.sb / S.g / 2, 2)}/${f(S.cs / S.g / 2, 2)} 用球${f(S.pitches / S.g / 2, 0)} | 揮空率 ${f((100 * S.miss) / S.sw, 0)}% 界外率 ${f((100 * S.foul) / S.sw, 0)}% | 主勝${S.hw} 和${S.tie} 逾時${S.timeouts}`);
console.log(Object.entries(S.labels).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${f(v / S.g, 2)}`).join(' '));
if (skills) { console.log('技能　每場次數｜安打 全壘打 出局 其他（每次）'); for (const [k, q] of Object.entries(K).sort()) console.log(`${k.padEnd(8)} ${f(q.n / S.g, 2)}　${f(q.h / q.n, 2)} ${f(q.hr / q.n, 2)} ${f(q.o / q.n, 2)} ${f(q.x / q.n, 2)}`); }
if (bad.length) { console.log('錯誤', bad.length); console.log(bad.slice(0, 6).join('\n')); process.exitCode = 1; }
