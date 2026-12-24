// 打者九宮格熱區。有真實逐區成績就用 p.hz（MLB 官方、日職逐區打擊、中職逐球落點）；樣本不足的球員才由能力值推算。
import { ZONE } from './pitches.js';
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0; };
const cache = new WeakMap();
// 以打者為準：[列 上中下][欄 內角 中間 外角]，值 -1（冷）到 1（熱），九格平均為 0
export function heatOf(p) {
  if (p.hz) return p.hz; let g = cache.get(p); if (g) return g; const pw = (p.r.pow - 60) / 40, ct = (p.r.con - 60) / 40, v = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const n = (hash(`${p.id}/${r}${c}`) % 1000) / 500 - 1, mid = (r === 1 ? 0.35 : 0) + (c === 1 ? 0.35 : 0);
    v.push(n * 0.75 + mid + pw * (c === 0 ? 0.3 : c === 2 ? -0.35 : 0) + pw * (r === 2 ? 0.2 : r === 0 ? -0.1 : 0) + ct * (c === 2 ? 0.3 : 0));
  }
  const avg = v.reduce((a, b) => a + b, 0) / 9, top = Math.max(...v.map(x => Math.abs(x - avg)));
  g = v.map(x => (x - avg) / top); cache.set(p, g); return g;
}
// 指定位置的熱度。side='R' 右打站在 -x，內角即 -x
export function heatAt(p, side, x, y) {
  const g = heatOf(p), u = Math.max(-1, Math.min(1, x / ZONE.x)) * (side === 'L' ? -1 : 1), w = Math.max(-1, Math.min(1, (y - ZONE.midY) / (ZONE.hi - ZONE.midY)));
  const c = u < -1 / 3 ? 0 : u > 1 / 3 ? 2 : 1, r = w > 1 / 3 ? 0 : w < -1 / 3 ? 2 : 1, off = Math.max(0, Math.abs(x) - ZONE.x) + Math.max(0, y - ZONE.hi, ZONE.lo - y);
  return g[r * 3 + c] * Math.max(0, 1 - off / 0.15);
}
