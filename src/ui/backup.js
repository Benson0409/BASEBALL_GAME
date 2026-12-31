// 自製球員與球隊的備份檔：匯出成一個文字檔，匯入時每一欄都重新檢查（檔案可能來自別人或被改過）
import { clean, plain } from './mine.js';
const APP = 'BASEBALL_GAME', VERSION = 1, MAX_BYTES = 3e6, MAX_PLAYERS = 500, MAX_TEAMS = 100;
const DEF = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'], rec = v => v && typeof v === 'object' && !Array.isArray(v), pid = v => typeof v === 'string' && /^[\w:.-]{1,60}$/.test(v), hex = (v, d) => (typeof v === 'string' && /^#[\da-f]{6}$/i.test(v) ? v : d);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), byId = L => [...new Map(L.map(x => [x.id, x])).values()];

export function cleanTeam(q) {
  if (!rec(q) || typeof q.id !== 'string' || !/^allstar:[\w.-]{1,60}$/.test(q.id) || !Array.isArray(q.pids)) return null;
  const c = rec(q.colors) ? q.colors : {}, pids = [...new Set(q.pids.filter(pid))].slice(0, 25), name = plain(q.name, 24), abbr = plain(q.abbr, 6); if (!name || !pids.length) return null;
  const order = [], seen = new Set(); for (const o of Array.isArray(q.order) ? q.order : []) if (rec(o) && pids.includes(o.pid) && DEF.includes(o.pos) && !seen.has(o.pid) && !seen.has(o.pos)) { seen.add(o.pid).add(o.pos); order.push({ pid: o.pid, pos: o.pos }); }
  return { id: q.id, name, abbr: abbr || 'AS', colors: { p: hex(c.p, '#21584a'), s: hex(c.s, '#f2e5c9'), a: hex(c.a, '#ffad63') }, pids, spPid: pids.includes(q.spPid) ? q.spPid : undefined, order };
}
export const pack = (players, teams) => JSON.stringify({ app: APP, kind: 'mine', v: VERSION, players: players.map(clean), teams: teams.map(cleanTeam).filter(Boolean) });
export const fileName = (d = new Date()) => `棒球大亂鬥備份-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.txt`;
export const tooBig = size => size > MAX_BYTES;

// 讀不懂就丟出可以直接顯示給玩家的說明
export function unpack(text) {
  if (tooBig(text.length)) throw new Error('這個檔案太大，不是棒球大亂鬥的備份檔。');
  let q; try { q = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('讀不懂這個檔案，請選擇從「自製球員與球隊」存出來的備份檔。'); }
  if (!rec(q) || q.app !== APP || q.kind !== 'mine' || !Array.isArray(q.players) || !Array.isArray(q.teams)) throw new Error('這不是棒球大亂鬥的備份檔。');
  if (q.v !== VERSION) throw new Error('這個備份檔是較新的版本存的，請先更新遊戲再匯入。');
  if (q.players.length > MAX_PLAYERS || q.teams.length > MAX_TEAMS) throw new Error(`一次最多匯入 ${MAX_PLAYERS} 位球員和 ${MAX_TEAMS} 支球隊。`);
  const players = byId(q.players.filter(x => rec(x) && /^mine-\w+0$/.test(x.id) && plain(x.name, 10)).map(clean)), teams = byId(q.teams.map(cleanTeam).filter(Boolean));
  if (!players.length && !teams.length) throw new Error('這個備份檔裡沒有可以匯入的球員或球隊。');
  return { players, teams, skipped: q.players.length + q.teams.length - players.length - teams.length };
}
// 和目前的清單比對：new 新的、diff 已有但內容不同、same 完全相同
export function compare(current, incoming, normal) {
  const have = new Map(current.map(x => [x.id, normal(x)]));
  return incoming.map(item => ({ item, state: !have.has(item.id) ? 'new' : same(have.get(item.id), item) ? 'same' : 'diff' }));
}
// 絕不刪掉目前有的；overwrite 才用備份蓋掉同一位
export function merge(current, incoming, overwrite) {
  const by = new Map(incoming.map(x => [x.id, x])), have = new Set(current.map(x => x.id));
  return [...(overwrite ? current.map(x => by.get(x.id) ?? x) : current), ...incoming.filter(x => !have.has(x.id))];
}
