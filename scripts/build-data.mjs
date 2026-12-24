// 將三聯盟原始成績轉成遊戲能力值。輸出 src/data/teams.json
import fs from 'node:fs';
const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const nm = s => { const t = String(s).trim().replace(/\s+/g, ' '); return /[a-z]/i.test(t) ? t : t.replace(/ /g, ''); };
const clamp = (v, a = 20, b = 99) => Math.round(Math.max(a, Math.min(b, v)));
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))) || 1; };
// 依打席/局數向聯盟平均收縮，避免小樣本爆表
const shrink = (v, n, k, m) => (v == null || Number.isNaN(v) ? m : (v * n + m * k) / (n + k));
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };
// 聯盟強度：同樣的標準差位置，在不同聯盟對應不同基準
const LV = { MLB: { b: 70, s: 10 }, NPB: { b: 68, s: 10 }, CPBL: { b: 63, s: 10.5 } };
const POSF = { C: [58, 74], SS: [76, 74], '2B': [72, 60], '3B': [68, 74], CF: [76, 68], LF: [62, 60], RF: [66, 74], '1B': [62, 52], DH: [42, 48] };
const SPDP = { C: 42, SS: 68, '2B': 66, '3B': 54, CF: 76, LF: 62, RF: 62, '1B': 42, DH: 42 };

function buildLeague(league, teams) {
  const L = LV[league];
  const B = teams.flatMap(t => t.batters.filter(b => b.pa >= 60)), P = teams.flatMap(t => t.pitchers.filter(p => p.ip >= 15));
  const fB = { avg: b => b.avg, iso: b => (b.slg != null && b.avg != null ? b.slg - b.avg : null), hr: b => b.hr / b.pa, bb: b => (b.bb == null ? null : b.bb / b.pa), so: b => (b.so == null ? null : b.so / b.pa), sb: b => (b.sb == null ? null : b.sb / b.pa) };
  const fP = { k: p => (p.so == null ? null : p.so / p.ip), bb: p => (p.bb == null ? null : p.bb / p.ip), era: p => p.era, whip: p => p.whip };
  const norm = (arr, f) => { const v = arr.map(f).filter(x => x != null && Number.isFinite(x)); return v.length > 3 ? [mean(v), sd(v)] : [0, 1]; };
  const nB = Object.fromEntries(Object.entries(fB).map(([k, f]) => [k, norm(B, f)]));
  const nP = Object.fromEntries(Object.entries(fP).map(([k, f]) => [k, norm(P, f)]));
  const z = (o, k, F, N, n, kk) => { const v = F[k](o); return v == null || !Number.isFinite(v) ? 0 : (shrink(v, n, kk, N[k][0]) - N[k][0]) / N[k][1]; };
  return teams.map(t => {
    const id = i => `${t.id}-${i}`;
    const batters = t.batters.map((b, i) => {
      const n = b.pa || 0, zz = k => z(b, k, fB, nB, n, 120), pos = b.pos || 'DH', h = hash(b.name);
      const base = L.b;
      const con = clamp(base + L.s * (0.95 * zz('avg') - 0.4 * zz('so')));
      const pow = clamp(base - 4 + L.s * 1.15 * (0.6 * zz('iso') + 0.6 * zz('hr')));
      const eye = clamp(base + L.s * (1.0 * zz('bb') - 0.35 * zz('so')));
      const spd = b.sprint ? clamp(62 + (b.sprint - 27) * 12.5) : clamp(SPDP[pos] + 9 * zz('sb') + (h - 0.5) * 8);
      const adj = L.b - 68;
      const fld = clamp(POSF[pos][0] + adj + (h - 0.5) * 16 + (b.fldz || 0) * 6);
      const arm = clamp(POSF[pos][1] + adj + (hash(b.name + 'a') - 0.5) * 18);
      const prem = { C: 5, SS: 4, CF: 3, '2B': 2, '3B': 1 }[pos] || 0;
      const ovr = clamp(0.34 * con + 0.3 * pow + 0.14 * eye + 0.08 * spd + 0.14 * fld + prem + 2);
      const stat = n ? `${b.avg != null ? b.avg.toFixed(3).replace(/^0/, '') : '-'} ${b.hr ?? 0}轟 ${b.rbi ?? 0}打點` : '本季無一軍成績';
      return { id: b.id || id('b' + i), name: nm(b.name), en: b.en, num: b.num ?? 0, pos, alt: b.alt || [], bats: b.bats || 'R', throws: b.throws || 'R', ovr, r: { con, pow, eye, spd, fld, arm }, stat, pa: n };
    });
    const pitchers = t.pitchers.map((p, i) => {
      const n = p.ip || 0, zz = k => z(p, k, fP, nP, n, 25), h = hash(p.name);
      const velo = Math.round(p.veloMax || (league === 'CPBL' ? 146 : 150) + h * 5);
      const stf = clamp(L.b + L.s * (0.8 * zz('k') - 0.25 * zz('era')) + (velo - (league === 'CPBL' ? 149 : 154)) * 0.5);
      const ctl = clamp(L.b + L.s * (-0.9 * zz('bb') - 0.25 * zz('whip')));
      const sta = p.role === 'SP' ? clamp(72 + Math.min(18, n / 11) + (h - 0.5) * 6) : clamp(34 + h * 14);
      const run = clamp(L.b - L.s * 0.9 * zz('era'));
      const ovr = clamp(0.42 * stf + 0.33 * ctl + 0.25 * run + 3);
      let list = p.pitches?.length ? p.pitches : ['FF', 'SL', 'CH'];
      list = list.map(x => (typeof x === 'string' ? { t: x } : x)).slice(0, 5);
      const pitches = list.map((x, j) => ({ t: x.t, v: x.v, q: clamp(stf + 6 - j * 4 + (hash(p.name + x.t) - 0.5) * 10) }));
      const stat = n ? `防禦率 ${p.era != null ? p.era.toFixed(2) : '-'} ${Math.floor(n)}局 ${p.so ?? '-'}K${p.sv ? ` ${p.sv}救援` : ''}` : '本季無一軍成績';
      return { id: p.id || id('p' + i), name: nm(p.name), en: p.en, num: p.num ?? 0, pos: 'P', alt: [], bats: p.bats || 'R', throws: p.throws || 'R', ovr, r: { con: 22, pow: 22, eye: 25, spd: 45, fld: clamp(L.b - 6 + h * 12), arm: 72 }, stat, p: { role: p.role, velo, ctl, stf, sta, pitches } };
    });
    return { id: t.id, league, name: t.name, short: t.short, abbr: t.abbr, colors: t.colors, players: [...batters, ...pitchers] };
  });
}

// ---------- MLB：statsapi + Baseball Savant ----------
const MLBZH = { 108: ['洛杉磯天使', '天使', '#BA0021', '#003263', '#C4CED4'], 109: ['亞利桑那響尾蛇', '響尾蛇', '#A71930', '#000000', '#E3D4AD'], 110: ['巴爾的摩金鶯', '金鶯', '#DF4601', '#000000', '#FFFFFF'], 111: ['波士頓紅襪', '紅襪', '#BD3039', '#0C2340', '#FFFFFF'], 112: ['芝加哥小熊', '小熊', '#0E3386', '#CC3433', '#FFFFFF'], 113: ['辛辛那提紅人', '紅人', '#C6011F', '#000000', '#FFFFFF'], 114: ['克里夫蘭守護者', '守護者', '#00385D', '#E50022', '#FFFFFF'], 115: ['科羅拉多洛磯', '洛磯', '#333366', '#8A8D8F', '#C4CED4'], 116: ['底特律老虎', '老虎', '#0C2340', '#FA4616', '#FFFFFF'], 117: ['休士頓太空人', '太空人', '#002D62', '#EB6E1F', '#F4911E'], 118: ['堪薩斯市皇家', '皇家', '#004687', '#BD9B60', '#FFFFFF'], 119: ['洛杉磯道奇', '道奇', '#005A9C', '#EF3E42', '#FFFFFF'], 120: ['華盛頓國民', '國民', '#AB0003', '#14225A', '#FFFFFF'], 121: ['紐約大都會', '大都會', '#002D72', '#FF5910', '#FFFFFF'], 133: ['運動家', '運動家', '#003831', '#EFB21E', '#FFFFFF'], 134: ['匹茲堡海盜', '海盜', '#27251F', '#FDB827', '#FFFFFF'], 135: ['聖地牙哥教士', '教士', '#2F241D', '#FFC425', '#FFFFFF'], 136: ['西雅圖水手', '水手', '#0C2C56', '#005C5C', '#C4CED4'], 137: ['舊金山巨人', 'SF巨人', '#27251F', '#FD5A1E', '#EFD19F'], 138: ['聖路易紅雀', '紅雀', '#C41E3A', '#0C2340', '#FEDB00'], 139: ['坦帕灣光芒', '光芒', '#092C5C', '#8FBCE6', '#F5D130'], 140: ['德州遊騎兵', '遊騎兵', '#003278', '#C0111F', '#FFFFFF'], 141: ['多倫多藍鳥', '藍鳥', '#134A8E', '#1D2D5C', '#E8291C'], 142: ['明尼蘇達雙城', '雙城', '#002B5C', '#D31145', '#B9975B'], 143: ['費城費城人', '費城人', '#E81828', '#002D72', '#FFFFFF'], 144: ['亞特蘭大勇士', '勇士', '#CE1141', '#13274F', '#EAAA00'], 145: ['芝加哥白襪', '白襪', '#27251F', '#C4CED4', '#FFFFFF'], 146: ['邁阿密馬林魚', '馬林魚', '#00A3E0', '#EF3340', '#000000'], 147: ['紐約洋基', '洋基', '#132448', '#C4CED4', '#FFFFFF'], 158: ['密爾瓦基釀酒人', '釀酒人', '#12284B', '#FFC52F', '#FFFFFF'] };
function csv(f) {
  const [h, ...rows] = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(l => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m => m[2] ?? m[1]));
  return rows.map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
function mlb() {
  const d = 'scratch/mlb/', splits = f => J(d + f).stats[0].splits;
  const people = new Map(J(d + 'people.json').people.map(p => [p.id, p]));
  const sprint = new Map(csv(d + 'sprint.csv').map(r => [+r.player_id, +r.sprint_speed]));
  const spd = new Map(csv(d + 'spd.csv').map(r => [+r.pitcher, r])), use = new Map(csv(d + 'use.csv').map(r => [+r.pitcher, r]));
  const g = new Map();
  for (const s of splits('fld.json')) { const id = s.player.id, p = s.position?.abbreviation; if (!p || p === 'P') continue; if (!g.has(id)) g.set(id, {}); g.get(id)[p] = (g.get(id)[p] || 0) + (s.stat.gamesPlayed || 0); }
  let zhm = {}; try { zhm = J('data/raw/mlb-zh.json'); } catch {}
  Object.assign(zhm, { 'Pete Crow-Armstrong': '克羅阿姆斯壯' });
  const num = v => (v == null || isNaN(+v) ? null : +v);
  const teams = new Map(Object.entries(MLBZH).map(([id, m]) => [+id, { id: 'mlb-' + id, name: m[0], short: m[1], colors: { p: m[2], s: m[3], a: m[4] }, batters: [], pitchers: [] }]));
  for (const t of J(d + 'teams.json').teams) if (teams.has(t.id)) teams.get(t.id).abbr = t.abbreviation;
  const PM = { ff: 'FF', si: 'SI', fc: 'FC', sl: 'SL', ch: 'CH', cu: 'CU', fs: 'FS', kn: 'KN', st: 'ST', sv: 'CU' };
  for (const s of splits('hit.json')) {
    const pid = s.player.id, p = people.get(pid), t = teams.get(p?.currentTeam?.id) || teams.get(s.team?.id); if (!p || !t) continue;
    const isP = p.primaryPosition.abbreviation === 'P'; if (isP) continue;
    const gp = Object.entries(g.get(pid) || {}).filter(e => e[0] !== 'DH').sort((a, b) => b[1] - a[1]);
    const pos = gp[0]?.[0] && POSF[gp[0][0]] ? gp[0][0] : 'DH', x = s.stat;
    t.batters.push({ id: 'm' + pid, name: zhm[p.fullName] || p.fullName, en: p.fullName, num: num(p.primaryNumber), pos, alt: gp.slice(1).filter(e => e[1] >= 5 && POSF[e[0]]).map(e => e[0]), bats: p.batSide?.code, throws: p.pitchHand?.code, pa: x.plateAppearances, avg: num(x.avg), obp: num(x.obp), slg: num(x.slg), hr: x.homeRuns, rbi: x.rbi, sb: x.stolenBases, bb: x.baseOnBalls, so: x.strikeOuts, sprint: sprint.get(pid) });
  }
  for (const s of splits('pit.json')) {
    const pid = s.player.id, p = people.get(pid), t = teams.get(p?.currentTeam?.id) || teams.get(s.team?.id); if (!p || !t) continue;
    if (!['P', 'TWP'].includes(p.primaryPosition.abbreviation)) continue;
    const x = s.stat, ip = Math.floor(+x.inningsPitched) + ((+x.inningsPitched * 10) % 10) / 3, u = use.get(pid), v = spd.get(pid);
    const mix = {}; if (u && v) for (const k in PM) { const n = +u['n_' + k]; if (n > 3) { const c = PM[k]; if (!mix[c] || mix[c].n < n) mix[c] = { t: c, n, v: Math.round(+v[k + '_avg_speed'] * 1.609) }; } }
    const pitches = Object.values(mix).sort((a, b) => b.n - a.n);
    const top = pitches.length ? Math.max(...pitches.map(q => q.v || 0)) + 4 : null;
    t.pitchers.push({ two: p.primaryPosition.abbreviation === 'TWP', id: 'm' + pid + 'p', name: zhm[p.fullName] || p.fullName, en: p.fullName, num: num(p.primaryNumber), throws: p.pitchHand?.code, bats: p.batSide?.code === 'S' ? 'R' : p.batSide?.code, role: x.gamesStarted >= x.gamesPlayed * 0.5 ? 'SP' : x.saves >= 12 ? 'CL' : 'RP', ip, era: num(x.era), so: x.strikeOuts, bb: x.baseOnBalls, whip: num(x.whip), sv: x.saves, veloMax: top, pitches: pitches.length ? pitches : null });
  }
  for (const t of teams.values()) trim(t);
  return [...teams.values()];
}
// 每隊保留：每守位至少一人、總共 14 野手；6 先發 7 牛棚
function trim(t) {
  t.batters.sort((a, b) => b.pa - a.pa);
  const keep = new Set();
  for (const pos of ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) { const c = t.batters.find(b => b.pos === pos && !keep.has(b)) || t.batters.find(b => b.alt?.includes(pos) && !keep.has(b)); if (c) keep.add(c); }
  const c2 = t.batters.filter(b => b.pos === 'C')[1]; if (c2) keep.add(c2);
  for (const b of t.batters) if (keep.size < 15) keep.add(b);
  t.batters = [...keep].sort((a, b) => b.pa - a.pa);
  t.pitchers.sort((a, b) => b.ip - a.ip);
  const sp = [...new Set([...t.pitchers.filter(p => p.role === 'SP').slice(0, 6), ...t.pitchers.filter(p => p.two)])], rest = t.pitchers.filter(p => p.role !== 'SP' && !p.two);
  const cl = rest.filter(p => p.role === 'CL').sort((a, b) => b.sv - a.sv).slice(0, 1);
  t.pitchers = [...sp, ...rest.filter(p => !cl.includes(p)).slice(0, 7), ...cl];
}

const out = [];
for (const [lg, f] of [['CPBL', 'data/raw/cpbl.json'], ['NPB', 'data/raw/npb.json']]) if (fs.existsSync(f)) { const t = J(f).teams; t.forEach(trim); out.push(...buildLeague(lg, t)); }
out.push(...buildLeague('MLB', mlb()));
fs.mkdirSync('src/data', { recursive: true });
fs.writeFileSync('src/data/teams.json', JSON.stringify({ season: '2026', teams: out }));
for (const lg of ['CPBL', 'NPB', 'MLB']) {
  const T = out.filter(t => t.league === lg), pl = T.flatMap(t => t.players); if (!T.length) continue;
  const top = f => pl.filter(f).sort((a, b) => b.ovr - a.ovr).slice(0, 6).map(p => `${p.name} ${p.ovr}`).join(', ');
  console.log(lg, T.length, '隊', pl.length, '人 | 打', top(p => !p.p), '| 投', top(p => p.p));
  for (const t of T) { const miss = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'].filter(q => !t.players.some(p => p.pos === q || p.alt.includes(q))); const sp = t.players.filter(p => p.p?.role === 'SP').length; if (miss.length || sp < 4) console.log('  注意', t.name, '缺', miss, 'SP', sp); }
}
