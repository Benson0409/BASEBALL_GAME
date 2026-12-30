// 球種：spd=相對最快球速比例，h=橫移(正=投手手臂側)，v=下墜，單位公尺（到本壘時的總位移）
export const PITCH = {
  FF: { zh: '四縫線速球', spd: 0.975, h: 0.1, v: -0.3, color: '#e4572e' },
  SI: { zh: '伸卡速球', spd: 0.96, h: 0.36, v: -0.62, color: '#f2a541' },
  FC: { zh: '卡特速球', spd: 0.93, h: -0.16, v: -0.48, color: '#c0563b' },
  SL: { zh: '滑球', spd: 0.875, h: -0.36, v: -0.86, color: '#3d8bcd' },
  ST: { zh: '橫掃球', spd: 0.845, h: -0.68, v: -0.72, color: '#53b3cb' },
  CU: { zh: '曲球', spd: 0.79, h: -0.28, v: -1.45, color: '#5b7fd1' },
  CH: { zh: '變速球', spd: 0.87, h: 0.34, v: -0.95, color: '#58a55c' },
  FS: { zh: '指叉球', spd: 0.89, h: 0.12, v: -1.15, color: '#2f9e8f' },
  KN: { zh: '蝴蝶球', spd: 0.72, h: 0, v: -0.9, color: '#a7a34b' },
};
export const isFast = t => PITCH[t].spd > 0.92; // 速球類
// 球威：這顆球的品質加上投手本身的球威。65 是一軍平均，88 以上是頂尖
export const heftOf = (p, t) => Math.round(((p.pitches.find(q => q.t === t) || p.pitches[0]).q) * 0.55 + (p.stf ?? 60) * 0.45);
export const heftG = h => Math.max(-1, Math.min(1.25, (h - 65) / 28)); // −1 很輕、0 平均、+1 很重
export const heftRank = h => (h >= 84 ? 'S' : h >= 74 ? 'A' : h >= 64 ? 'B' : h >= 54 ? 'C' : 'D');
export const ZONE = { x: 0.25, lo: 0.52, hi: 1.12, midY: 0.82 };
export const inZone = (x, y) => Math.abs(x) <= ZONE.x && y >= ZONE.lo && y <= ZONE.hi;
export const REL_Z = -16.5;

// 建立投球軌跡。loc=進壘點，slow=時間放慢倍率
export function makePitch({ type, velo, loc, lefty, q, slow, rng, heft = 65 }) {
  const P = PITCH[type], arm = lefty ? 1 : -1; // 右投手由捕手視角看在左側(-x)
  const k = 0.6 + (q / 99) * 0.65, g = heftG(heft), kv = type === 'FF' ? 2.1 - k : k; // 好的四縫線速球下墜少，看起來往上竄；好的變化球位移大
  const feel = 140 + (velo - 140) * 1.4, T = (Math.abs(REL_Z) / ((feel / 3.6) * 0.93)) * slow; // 速差略為放大：速球更有壓迫感，變化球更慢
  return {
    type, velo, T, loc, q,
    rel: { x: arm * 0.34, y: 1.86 }, bx: arm * P.h * k, by: P.v * kv, heft, g, life: isFast(type) ? Math.max(0, g) * 0.1 : 0,
    wob: type === 'KN' ? { a: 0.1, p: rng() * 6.28 } : null,
  };
}
// s = 0..1（>1 為通過本壘後）
export function pitchPos(p, s, out = {}) {
  out.hide = false; if (p.warp && s < p.warp.b) { const w = p.warp, k = Math.min(s, w.a) / w.a, e = pitchPos({ ...p, warp: null }, w.a); out.x = p.rel.x + (w.x * 0.8 - p.rel.x) * k; out.y = p.rel.y + (e.y + 0.25 - p.rel.y) * k; out.z = REL_Z * (1 - Math.min(s, w.a)); out.hide = s >= w.a; return out; } // 迷路魔球：進傳送門後先消失
  if (p.ease && s < 1) s = Math.min(1, 1 - (1 - s) ** p.ease); // 差一點就到球：越靠近本壘越慢
  if (p.life && s < 1) s -= p.life * s * (1 - s); // 球威好的速球，進壘前還會再往前竄
  out.x = p.rel.x + (p.loc.x - p.bx - p.rel.x) * s + p.bx * s * s;
  out.y = p.rel.y + (p.loc.y - p.by - p.rel.y) * s + p.by * s * s;
  out.z = REL_Z * (1 - s);
  if (p.wob) { const w = p.wob.a * Math.sin(s * Math.PI) ; out.x += w * Math.sin(s * 9 + p.wob.p); out.y += w * 0.6 * Math.cos(s * 7 + p.wob.p); }
  if (p.cork && s < 1) { const w = p.cork.a * Math.sin(s * Math.PI), a = s * 19 + p.cork.p; out.x += w * Math.cos(a); out.y += w * Math.sin(a); }
  if (out.y < 0.04) out.y = 0.04;
  return out;
}
