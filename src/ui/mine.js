// 自製球員：資料只存在這台裝置。一位二刀流會變成打者與投手兩筆資料，投手的代號是打者代號加上 p
export const mineKey = 'bb.mine.v1';
export const FIELD = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'], PT = ['FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS', 'KN'], MAX_PITCH = 5;
const int = (v, a, b, d) => { const n = Math.round(Number(v)); return v !== null && v !== '' && Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; }, rec = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), one = (v, L, d) => (L.includes(v) ? v : d);
export const newId = () => `mine-${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 14)}0`;
export const blank = () => clean({ id: newId(), num: 1 + Math.floor(Math.random() * 98), body: randomBody() });
export function randomBody(keep = {}) {
  const R = n => Math.floor(Math.random() * n), mid = () => Math.max(0, Math.min(9, Math.round(4.5 + (Math.random() + Math.random() + Math.random() - 1.5) * 4.6)));
  return { cm: keep.cm ?? 172 + R(20), kg: keep.kg ?? 72 + R(28), skin: R(10), hair: R(4) ? R(2) : R(9), beard: R(3) ? 0 : R(6), cut: R(3) ? 0 : R(5), glass: R(8) ? 0 : 1, round: mid(), f: Array.from({ length: 16 }, mid), seed: R(1e6) };
}
// 名字會放進畫面，去掉會影響排版的符號
export const plain = (s, n) => String(s ?? '').replace(/[<>&"'`\\]/g, '').trim().slice(0, n);
// 儲存的資料可能被改壞：每一欄都檢查，壞的換成預設值
export function clean(raw) {
  const q = rec(raw), r = rec(q.r), p = rec(q.p), b = rec(q.body), s = rec(q.sig), n = rec(q.sigName), kind = one(q.kind, ['b', 'p', 't'], 'b'), pos = one(q.pos, FIELD, 'CF');
  const P = new Map((Array.isArray(p.pitches) ? p.pitches : []).map(rec).filter(x => PT.includes(x.t)).map(x => [x.t, int(x.q, 20, 99, 65)])), sk = o => (typeof o === 'string' && /^[a-z]{2,12}$/.test(o) ? o : ''), nm = o => plain(o, 8);
  if (!P.size) { P.set('FF', 70); P.set('SL', 65); P.set('CH', 60); }
  return {
    id: /^mine-[\w]+0$/.test(q.id) ? q.id : newId(), name: plain(q.name, 10), num: int(q.num, 0, 99, 1), kind, pos, alt: [...new Set(Array.isArray(q.alt) ? q.alt : [])].filter(x => FIELD.includes(x) && x !== pos && x !== 'DH'), bats: one(q.bats, ['R', 'L', 'S'], 'R'), throws: one(q.throws, ['R', 'L'], 'R'), team: typeof q.team === 'string' ? q.team : '',
    r: Object.fromEntries(['con', 'pow', 'eye', 'spd', 'fld', 'arm'].map(k => [k, int(r[k], 20, 99, 65)])),
    p: { role: one(p.role, ['SP', 'RP', 'CL'], 'SP'), velo: int(p.velo, 115, 168, 148), ctl: int(p.ctl, 20, 99, 65), stf: int(p.stf, 20, 99, 65), sta: int(p.sta, 20, 99, 70), pitches: PT.filter(t => P.has(t)).slice(0, MAX_PITCH).map(t => ({ t, q: P.get(t) })) },
    body: { cm: int(b.cm, 155, 210, 182), kg: int(b.kg, 55, 140, 84), skin: int(b.skin, 0, 13, 3), hair: int(b.hair, 0, 8, 0), beard: int(b.beard, 0, 5, 0), cut: int(b.cut, 0, 4, 0), glass: int(b.glass, 0, 2, 0), round: int(b.round, 0, 9, 5), f: Array.from({ length: 16 }, (_, i) => int(b.f?.[i], 0, 9, 4)), seed: int(b.seed, 0, 1e6, 7) },
    sig: { p: sk(s.p), b: sk(s.b), f: sk(s.f) }, sigName: { p: nm(n.p), b: nm(n.b), f: nm(n.f) },
  };
}
// 綜合能力：用現有兩千多名球員的資料反推出來的算法
const cap = v => Math.max(20, Math.min(99, Math.round(v)));
export const ovrB = r => cap(4.9 + r.con * 0.316 + r.pow * 0.256 + r.eye * 0.122 + r.spd * 0.044 + r.fld * 0.193 + r.arm * 0.054);
export const ovrP = p => cap(4.4 + p.ctl * 0.443 + p.stf * 0.538);
const ZH = { SP: '先發投手', RP: '後援投手', CL: '終結者' };
// 變成比賽用的球員資料。mages：哪些招式屬於魔法系
export function build(m, skills = {}) {
  const b = m.body, base = { name: m.name || '自製球員', num: m.num, bats: m.bats, throws: m.throws, mine: true, tid: m.team || 'cpbl-mine', body: [b.cm, b.kg, b.skin, b.hair, b.beard, b.cut, b.glass, b.round, b.f.join('')], seed: `mine${b.seed}`, sigs: m.sig, sigName: m.sigName }, out = [], mage = L => L.some(t => skills[m.sig[t]]?.spell);
  if (m.kind !== 'p') out.push({ ...base, id: m.id, pos: m.pos, alt: m.alt, ovr: ovrB(m.r), r: { ...m.r }, stat: m.kind === 't' ? '自製球員　二刀流' : '自製球員', mage: mage(['b', 'f']) });
  if (m.kind !== 'b') out.push({ ...base, id: m.id + 'p', pos: 'P', alt: [], ovr: ovrP(m.p), r: { con: 22, pow: 22, eye: 25, spd: Math.min(60, m.kind === 't' ? m.r.spd : 45), fld: m.kind === 't' ? m.r.fld : 66, arm: 72 }, stat: `自製球員　${ZH[m.p.role]}`, mage: mage(['p']), p: { ...m.p, pitches: m.p.pitches.map(q => ({ ...q })) } });
  return out;
}
export function read() { const L = JSON.parse(localStorage.getItem(mineKey) ?? '[]'); return Array.isArray(L) ? [...new Map(L.filter(x => x && typeof x === 'object').map(clean).map(x => [x.id, x])).values()] : []; }
export function write(list) { localStorage.setItem(mineKey, JSON.stringify(list)); }
// 把自製球員放進選定的球隊；沒有選球隊的是自由球員，只在「我的球隊」裡出場
export function attach(teams, list, skills) {
  const by = new Map(), free = []; for (const t of teams) { t.base ||= t.players; t.players = t.base; by.set(t.id, t); }
  for (const m of list) { const t = by.get(m.team), L = build(m, skills); if (t && t.league !== 'STAR') t.players = [...t.players, ...L]; else free.push(...L.map(p => ({ ...p, tid: 'cpbl-mine' }))); }
  return free;
}
