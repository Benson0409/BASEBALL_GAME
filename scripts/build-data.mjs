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
const LV = { MLB: { b: 70, s: 10 }, NPB: { b: 68, s: 10 }, CPBL: { b: 63, s: 10.5 }, AAA: { b: 61, s: 9 }, NPB2: { b: 57, s: 9 }, CPBL2: { b: 53, s: 9.5 } };
const BASE = { AAA: 'MLB', NPB2: 'NPB', CPBL2: 'CPBL' }, TIER = { AAA: '3A ', NPB2: '二軍 ', CPBL2: '二軍 ' }; // 二軍與 3A：成績只跟同一層級比較
const POSF = { C: [58, 74], SS: [76, 74], '2B': [72, 60], '3B': [68, 74], CF: [76, 68], LF: [62, 60], RF: [66, 74], '1B': [62, 52], DH: [42, 48] };
const SPDP = { C: 42, SS: 68, '2B': 66, '3B': 54, CF: 76, LF: 62, RF: 62, '1B': 42, DH: 42 };

// ---------- 真實數據（scripts/fetch-data.mjs 收集）----------
const REAL = Object.fromEntries(['mlb', 'npb', 'cpbl'].map(k => { try { return [k, J(`data/raw/${k}-real.json`)]; } catch { return [k, { bat: {}, pit: {} }]; } }));
const nk = s => String(s).normalize('NFKC').replace(/[#*＊◎\s・.．·]/g, '').replace(/髙/g, '高').replace(/﨑/g, '崎').replace(/濵|濱/g, '浜').replace(/邊|邉/g, '辺').replace(/澤/g, '沢').replace(/齋|齊|斎/g, '斉').replace(/廣/g, '広').replace(/櫻/g, '桜').replace(/嶋|嶌/g, '島').replace(/眞/g, '真').replace(/瀨/g, '瀬');
const FAST = new Set(['FF', 'SI', 'FC']), sat = (v, m) => Math.max(-m, Math.min(m, v));
// 逐區成績 → 熱區。輸入為捕手視角左上到右下；輸出改成打者視角（內角→外角），-1 冷 ~ 1 熱。樣本少的格子向本人平均收縮
function zones(z, bats, pa) {
  if (!z) return null; let v, floor;
  if (Array.isArray(z)) { const f = q => q[1] + 1.6 * q[2], n = z.reduce((a, q) => a + q[0], 0), m = z.reduce((a, q) => a + f(q), 0) / n; if (n < 25) return null; v = z.map(q => (f(q) + m * 22) / (q[0] + 22)); floor = 0.07; }
  else { if (pa < 60 || z.avg.some(x => x == null)) return null; v = z.avg.map((a, i) => 0.5 * a + 0.5 * z.slg[i]); floor = 0.16; }
  if (bats !== 'R') v = [0, 3, 6].flatMap(i => [v[i + 2], v[i + 1], v[i]]); // 左打（左右開弓以對右投的左打為準）
  const m = mean(v), top = Math.max(floor, ...v.map(x => Math.abs(x - m))); return v.map(x => Math.round(((x - m) / top) * 100) / 100);
}
const zOf = (list, f) => { const v = list.map(f).filter(x => x != null && Number.isFinite(x)), m = v.length > 3 ? mean(v) : 0, s = v.length > 3 ? sd(v) : 1; return x => (x == null || !Number.isFinite(x) ? null : sat((x - m) / s, 2.6)); };
// 日職個人守備（規定出賽）：守備率＋每場助殺／刺殺，換算成同守位的標準差
const npbFld = (() => { const by = {}, out = new Map(); for (const [pos, , nm0, pct, g, po, a] of REAL.npb.fld || []) (by[pos] ||= []).push({ n: nk(nm0.replace(/\(.*/, '')), pct: +pct, r: (pos === '外野手' || pos === '捕手' ? +po : +a) / +g }); for (const L of Object.values(by)) { const a = zOf(L, x => x.pct), b = zOf(L, x => x.r); for (const x of L) out.set(x.n, 0.55 * a(x.pct) + 0.6 * b(x.r) + 0.4); } return out; })();
function attach(league, t) {
  if (BASE[league]) { for (const b of t.batters) b.x = {}; for (const p of t.pitchers) p.x = null; return; } const R = REAL[league.toLowerCase()];
  for (const b of t.batters) { b.x = (league === 'MLB' ? R.bat[b.id.slice(1)] : league === 'NPB' ? R.bat[b.rk || `${t.id}/${b.name}`] : R.bat[nk(b.name)]) || {}; if (league === 'NPB') b.x.fz = npbFld.get(nk(b.name)); }
  for (const p of t.pitchers) p.x = (league === 'MLB' ? R.pit[p.id.replace(/\D/g, '')] : league === 'NPB' ? R.pit[p.rk || `${t.id}/${p.name}`] : R.pit[nk(p.name)]) || null;
}
// 投手球種：日職用實際配球，中職用 TrackMan 實測均速（速球／變化球兩類）
function arsenal(league, p) {
  let list = (p.pitches?.length ? p.pitches : ['FF', 'SL', 'CH']).map(x => (typeof x === 'string' ? { t: x } : { ...x })); const x = p.x;
  if (x && league === 'NPB') { const tot = Object.values(x).reduce((a, q) => a + q.n, 0); if (tot >= 40) list = Object.entries(x).filter(([, q]) => q.n / tot > 0.025).sort((a, b) => b[1].n - a[1].n).map(([t, q]) => ({ t, ...q })); }
  if (x && league === 'MLB') for (const q of list) Object.assign(q, x[q.t] || {}, { v: q.v });
  if (x && league === 'CPBL') { const f = x.fastball?.v, b = x.breakingball?.v; for (const q of list) q.v = Math.round({ FF: f, SI: f - 1, FC: f - 5, SL: b + 2, ST: b, CU: b - 7, CH: f - 12, FS: f - 11, KN: b - 15 }[q.t]) || undefined; }
  if (!list.some(q => FAST.has(q.t))) list.unshift({ t: 'FF' }); list = list.slice(0, list.length > 5 && !list.slice(0, 5).some(q => FAST.has(q.t)) ? 6 : 5);
  return [...list.filter(q => FAST.has(q.t)), ...list.filter(q => !FAST.has(q.t))]; // 速球排在最前面
}

function buildLeague(league, teams) {
  teams.forEach(t => attach(league, t));
  const L = LV[league];
  const B = teams.flatMap(t => t.batters.filter(b => b.pa >= 60)), P = teams.flatMap(t => t.pitchers.filter(p => p.ip >= 15));
  const fB = { avg: b => b.avg, iso: b => (b.slg != null && b.avg != null ? b.slg - b.avg : null), hr: b => b.hr / b.pa, bb: b => (b.bb == null ? null : b.bb / b.pa), so: b => (b.so == null ? null : b.so / b.pa), sb: b => (b.sb == null ? null : b.sb / b.pa) };
  const fP = { k: p => (p.so == null ? null : p.so / p.ip), bb: p => (p.bb == null ? null : p.bb / p.ip), era: p => p.era, whip: p => p.whip };
  const norm = (arr, f) => { const v = arr.map(f).filter(x => x != null && Number.isFinite(x)); return v.length > 3 ? [mean(v), sd(v)] : [0, 1]; };
  const nB = Object.fromEntries(Object.entries(fB).map(([k, f]) => [k, norm(B, f)]));
  const nP = Object.fromEntries(Object.entries(fP).map(([k, f]) => [k, norm(P, f)]));
  const z = (o, k, F, N, n, kk) => { const v = F[k](o); return v == null || !Number.isFinite(v) ? 0 : (shrink(v, n, kk, N[k][0]) - N[k][0]) / N[k][1]; };
  const XB = teams.flatMap(t => t.batters).filter(b => b.pa >= 60), zE = zOf(XB, b => b.x.max), zR = zOf(XB, b => b.x.brl), zW = {}; { const all = {}; for (const p of teams.flatMap(t => t.pitchers)) if (p.x && league !== 'CPBL') for (const [t, q] of Object.entries(p.x)) if (q.n >= 30) (all[t] ||= []).push(q); for (const t in all) zW[t] = [zOf(all[t], q => q.wh), zOf(all[t], q => (q.rv != null ? q.rv : -q.ba))]; }
  return teams.map(t => {
    const id = i => `${t.id}-${i}`;
    const batters = t.batters.map((b, i) => {
      const n = b.pa || 0, zz = k => z(b, k, fB, nB, n, 120), pos = b.pos || 'DH', h = hash(b.name);
      const base = L.b;
      const con = clamp(base + L.s * (0.95 * zz('avg') - 0.4 * zz('so')));
      const pz = 0.6 * zz('iso') + 0.6 * zz('hr'), ez = b.x.max != null && n >= 40 ? 0.55 * zE(b.x.max) + 0.6 * zR(b.x.brl) : null, pow = clamp(base - 4 + L.s * 1.15 * (ez == null ? pz : 0.62 * pz + 0.38 * ez)); // 長打成績＋實測擊球初速與強勁擊球率
      const eye = clamp(base + L.s * (1.0 * zz('bb') - 0.35 * zz('so')));
      const spd = b.sprint ? clamp(62 + (b.sprint - 27) * 12.5) : clamp(SPDP[pos] + 9 * zz('sb') + (h - 0.5) * 8);
      const adj = L.b - 68;
      const fz = b.x.oaa != null ? sat(b.x.oaa * 1.5, 22) : b.x.fz != null ? sat(b.x.fz * 7, 18) : null, fld = clamp(POSF[pos][0] + adj + (fz ?? (h - 0.5) * 12)); // OAA 或守備成績，沒有公開數據才估計
      const arm = b.x.arm ? clamp(66 + (b.x.arm - 84) * 2.5) : clamp(POSF[pos][1] + adj + (hash(b.name + 'a') - 0.5) * 14), hz = zones(b.x.z, b.bats || 'R', n); // 實測傳球球速
      const prem = { C: 5, SS: 4, CF: 3, '2B': 2, '3B': 1 }[pos] || 0;
      const ovr = clamp(0.34 * con + 0.3 * pow + 0.14 * eye + 0.08 * spd + 0.14 * fld + prem + 2);
      const stat = b.stat ? b.stat : n ? `${TIER[league] || ''}${b.avg != null ? b.avg.toFixed(3).replace(/^0/, '') : '-'} ${b.hr ?? 0}轟 ${b.rbi ?? 0}打點` : '本季無一軍成績';
      return { id: b.id || id('b' + i), name: nm(b.name), en: b.en, num: b.num ?? 0, pos, alt: b.alt || [], bats: b.bats || 'R', throws: b.throws || 'R', ovr, r: { con, pow, eye, spd, fld, arm }, stat, pa: n, ...(hz ? { hz } : {}), ...(b.x.max && n >= 40 ? { ev: [Math.round(b.x.ev * (league === 'MLB' ? 1.609 : 1)), Math.round(b.x.max * (league === 'MLB' ? 1.609 : 1))] } : {}) };
    });
    const pitchers = t.pitchers.map((p, i) => {
      const n = p.ip || 0, zz = k => z(p, k, fP, nP, n, 25), h = hash(p.name);
      const velo = Math.round((league === 'CPBL' && p.x?.fastball?.max) || p.veloMax || (league === 'CPBL' ? 146 : 150) + h * 5);
      const stf = clamp(L.b + L.s * (0.8 * zz('k') - 0.25 * zz('era')) + (velo - ({ CPBL: 149, CPBL2: 146, NPB2: 151 }[league] || 154)) * 0.5);
      const ctl = clamp(L.b + L.s * (-0.9 * zz('bb') - 0.25 * zz('whip')));
      const sta = p.role === 'SP' ? clamp(72 + Math.min(18, n / 11) + (h - 0.5) * 6) : clamp(34 + h * 14);
      const run = clamp(L.b - L.s * 0.9 * zz('era'));
      const ovr = clamp(0.42 * stf + 0.33 * ctl + 0.25 * run + 3);
      const list = arsenal(league, p), tot = list.reduce((a, q) => a + (q.n || 0), 0) || 1;
      // 球質：投手整體三振力為底，再依每種球的實測揮空率與被打成績拉開差距
      const pitches = list.map((x, j) => { const w = zW[x.t], k = x.n ? x.n / (x.n + (league === 'MLB' ? 120 : 35)) : 0, adj = w && k ? -0.5 + k * (9 * (w[0](x.wh) || 0) + 4 * (w[1](x.rv ?? -x.ba) || 0)) + Math.min(6, (x.n / tot) * 10) - 3 : 6 - j * 4 + (hash(p.name + x.t) - 0.5) * 10; return { t: x.t, v: x.v, q: clamp(stf + adj) }; });
      const stat = p.stat ? p.stat : n ? `${TIER[league] || ''}防禦率 ${p.era != null ? p.era.toFixed(2) : '-'} ${Math.floor(n)}局 ${p.so ?? '-'}K${p.sv ? ` ${p.sv}救援` : ''}` : '本季無一軍成績';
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
  const num = v => (v == null || v === '' || isNaN(+v) ? null : +v);
  // 官方 40 人名單，2026-12-28 抓取：不在名單上的自由球員不列入，背號以名單為準
  const r40 = J(d + 'roster.json'), last = J(d + 'last.json'), jp = J(d + 'jp.json'), on = new Map(r40.players.map(r => [r.id, r])); for (const p of r40.people) people.set(p.id, p);
  const teamOf = id => teams.get(on.get(id)?.team), no = (id, p) => num(on.get(id)?.num) ?? num(p.primaryNumber), seen = new Set();
  const old = s => `去年 ${s}`;
  const teams = new Map(Object.entries(MLBZH).map(([id, m]) => [+id, { id: 'mlb-' + id, name: m[0], short: m[1], colors: { p: m[2], s: m[3], a: m[4] }, batters: [], pitchers: [] }]));
  for (const t of J(d + 'teams.json').teams) if (teams.has(t.id)) teams.get(t.id).abbr = t.abbreviation;
  const PM = { ff: 'FF', si: 'SI', fc: 'FC', sl: 'SL', ch: 'CH', cu: 'CU', fs: 'FS', kn: 'KN', st: 'ST', sv: 'CU' };
  const H = splits('hit.json'), PT = splits('pit.json'), had = (L, id, f) => L.some(s => s.player.id === id && f(s.stat)); // 今年因傷沒有出賽的人用去年成績
  for (const s of last.hit) if (on.has(s.player.id) && !had(H, s.player.id, x => x.plateAppearances >= 40)) H.push({ ...s, old: 1 }); for (const s of last.pit) if (on.has(s.player.id) && !had(PT, s.player.id, x => +x.inningsPitched >= 10)) PT.push({ ...s, old: 1 });
  const uniq = L => { const m = new Map(); for (const s of L) m.set(s.player.id, s); return [...m.values()]; };
  for (const s of uniq(H)) {
    const pid = s.player.id, p = people.get(pid), t = teamOf(pid); if (!p || !t) continue; seen.add(pid);
    const isP = p.primaryPosition.abbreviation === 'P'; if (isP) continue;
    const gp = Object.entries(g.get(pid) || {}).filter(e => e[0] !== 'DH').sort((a, b) => b[1] - a[1]);
    const pp = p.primaryPosition.abbreviation, pos = gp[0]?.[0] && POSF[gp[0][0]] ? gp[0][0] : POSF[pp] ? pp : 'DH', x = s.stat;
    t.batters.push({ id: 'm' + pid, name: zhm[p.fullName] || p.fullName, en: p.fullName, num: no(pid, p), pos, alt: gp.slice(1).filter(e => e[1] >= 5 && POSF[e[0]]).map(e => e[0]), bats: p.batSide?.code, throws: p.pitchHand?.code, pa: x.plateAppearances, avg: num(x.avg), obp: num(x.obp), slg: num(x.slg), hr: x.homeRuns, rbi: x.rbi, sb: x.stolenBases, bb: x.baseOnBalls, so: x.strikeOuts, sprint: sprint.get(pid), ...(s.old ? { stat: old(`${x.avg} ${x.homeRuns}轟 ${x.rbi}打點`) } : {}) });
  }
  for (const s of uniq(PT)) {
    const pid = s.player.id, p = people.get(pid), t = teamOf(pid); if (!p || !t) continue; seen.add(pid);
    if (!['P', 'TWP'].includes(p.primaryPosition.abbreviation)) continue;
    const x = s.stat, ip = Math.floor(+x.inningsPitched) + ((+x.inningsPitched * 10) % 10) / 3, u = use.get(pid), v = spd.get(pid);
    const mix = {}; if (u && v) for (const k in PM) { const n = +u['n_' + k]; if (n > 3) { const c = PM[k]; if (!mix[c] || mix[c].n < n) mix[c] = { t: c, n, v: Math.round(+v[k + '_avg_speed'] * 1.609) }; } }
    const pitches = Object.values(mix).sort((a, b) => b.n - a.n);
    const top = pitches.length ? Math.max(...pitches.map(q => q.v || 0)) + 4 : null;
    t.pitchers.push({ two: p.primaryPosition.abbreviation === 'TWP', id: 'm' + pid + 'p', name: zhm[p.fullName] || p.fullName, en: p.fullName, num: no(pid, p), throws: p.pitchHand?.code, bats: p.batSide?.code === 'S' ? 'R' : p.batSide?.code, role: x.gamesStarted >= x.gamesPlayed * 0.5 ? 'SP' : x.saves >= 12 ? 'CL' : 'RP', ip, era: num(x.era), so: x.strikeOuts, bb: x.baseOnBalls, whip: num(x.whip), sv: x.saves, veloMax: top, pitches: pitches.length ? pitches : null, ...(s.old ? { stat: old(`防禦率 ${x.era} ${Math.floor(ip)}局 ${x.strikeOuts}K`) } : {}) });
  }
  for (const q of jp) { const t = teams.get(on.get(q.pid)?.team); if (t) t[q.kind].push(q.rec); } // 今年冬天從日職過去的球員，用日職成績換算
  // 名單上還沒有背號的人：用他之前的背號，衝突時給空號
  for (const t of teams.values()) { trim(t); const all = [...t.batters, ...t.pitchers], who = new Map(), key = p => p.id.replace(/p$/, ''); for (const p of all) if (p.num != null && !who.has(p.num)) who.set(p.num, key(p)); let k = 60; for (const p of all) if (p.num == null || who.get(p.num) !== key(p)) { const twin = all.find(q => q !== p && key(q) === key(p) && q.num != null); if (twin) { p.num = twin.num; continue; } while (who.has(k)) k++; p.num = k; who.set(k, key(p)); } }
  return [...teams.values()];
}
// 每隊保留：每守位至少一人、總共 14 野手；6 先發 7 牛棚
const STARN = new Set(J('data/raw/allstar.json').teams.flatMap(t => t.names).map(nk));
function trim(t) {
  const star = /2-/.test(t.id) ? p => STARN.has(nk(p.name)) : () => false; // 二軍裡參加過明星賽的人一定留著
  t.batters.sort((a, b) => b.pa - a.pa);
  const keep = new Set();
  for (const pos of ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) { const c = t.batters.find(b => b.pos === pos && !keep.has(b)) || t.batters.find(b => b.alt?.includes(pos) && !keep.has(b)); if (c) keep.add(c); }
  const c2 = t.batters.filter(b => b.pos === 'C')[1]; if (c2) keep.add(c2);
  for (const b of t.batters) if (keep.size < 15 || star(b)) keep.add(b);
  t.batters = [...keep].sort((a, b) => b.pa - a.pa);
  t.pitchers.sort((a, b) => b.ip - a.ip);
  const sp = [...new Set([...t.pitchers.filter(p => p.role === 'SP').slice(0, 6), ...t.pitchers.filter(p => p.two || (star(p) && p.role === 'SP'))])], rest = t.pitchers.filter(p => p.role !== 'SP' && !p.two);
  const cl = rest.filter(p => p.role === 'CL').sort((a, b) => b.sv - a.sv).slice(0, 1);
  t.pitchers = [...sp, ...rest.filter(p => !cl.includes(p)).filter((p, i) => i < 7 || star(p)), ...cl];
}

const out = [];
for (const [lg, f] of [['CPBL', 'data/raw/cpbl.json'], ['NPB', 'data/raw/npb.json']]) if (fs.existsSync(f)) { const t = J(f).teams; t.forEach(trim); out.push(...buildLeague(lg, t)); }
// 原始檔很大不進版控；整理後的 data/raw/mlb.json 才是建置來源
if (fs.existsSync('scratch/mlb/hit.json')) fs.writeFileSync('data/raw/mlb.json', JSON.stringify({ season: 2026, teams: mlb() }));
out.push(...buildLeague('MLB', J('data/raw/mlb.json').teams));
for (const [lg, f] of [['CPBL2', 'cpbl2'], ['NPB2', 'npb2'], ['AAA', 'aaa']]) { const t = J(`data/raw/${f}.json`).teams; t.forEach(trim); out.push(...buildLeague(lg, t)); }
// 明星隊只記球員編號，載入時再指到同一位球員
const stars = J('data/raw/allstar.json').teams.map(({ names, of, ...t }) => { const P = [of, of + '2', 'MLB'].filter((l, i, a) => a.indexOf(l) === i).flatMap(l => out.filter(q => q.league === l)).flatMap(q => q.players), miss = [], refs = []; for (const who of names) { const L = P.filter(p => (/^m\d/.test(who) ? p.id.replace(/p$/, '') === who : nk(p.name.replace(/^[A-Z][.．]/, '')) === nk(who))); if (L.length) refs.push(...L.filter(p => L[0].id.replace(/p$/, '') === p.id.replace(/p$/, '')).map(p => p.id)); else miss.push(who); } console.log(t.name, refs.length, '人，不在名單：', miss.join(' ')); return { ...t, league: 'STAR', refs: [...new Set(refs)] }; });
fs.mkdirSync('src/data', { recursive: true });
fs.writeFileSync('src/data/teams.json', JSON.stringify({ season: '2026', teams: out, stars }));
for (const lg of Object.keys(LV)) {
  const T = out.filter(t => t.league === lg), pl = T.flatMap(t => t.players); if (!T.length) continue;
  const top = f => pl.filter(f).sort((a, b) => b.ovr - a.ovr).slice(0, 6).map(p => `${p.name} ${p.ovr}`).join(', ');
  console.log(lg, T.length, '隊', pl.length, '人 | 打', top(p => !p.p), '| 投', top(p => p.p));
  for (const t of T) { const miss = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'].filter(q => !t.players.some(p => p.pos === q || p.alt.includes(q))); const sp = t.players.filter(p => p.p?.role === 'SP').length; if (miss.length || sp < 4) console.log('  注意', t.name, '缺', miss, 'SP', sp); }
}

{ const c = lg => { const P = out.filter(t => t.league === lg).flatMap(t => t.players), b = P.filter(p => !p.p); return `${lg} 真實熱區 ${b.filter(p => p.hz).length}/${b.length} 實測初速 ${b.filter(p => p.ev).length}`; }; console.log(['CPBL', 'NPB', 'MLB'].map(c).join(' | ')); }
