// Blender 雕好的身體零件（art/blender/player.py）：解碼後依球員身材與臉型變形，再交給 characters.js 綁骨
import DATA from '../assets/player-models.json' with { type: 'json' };
import { torsoOf, headOf, sm } from './body.js';
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), cache = new Map();
// lod：0 特寫、1 近景、2 遠景
export function mold(name, lod) {
  const key = name + lod; let g = cache.get(key); if (g) return g;
  const M = DATA[name][lod], q = new Uint16Array(bytes(M.p).buffer), m = new Int8Array(bytes(M.n).buffer), N = q.length / 3, p = new Float32Array(N * 3), n = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) { const k = i % 3; p[i] = M.box[k] + (q[i] / 65535) * (M.box[k + 3] - M.box[k]); n[i] = m[i] / 127; }
  cache.set(key, (g = { p, n, ao: Float32Array.from(bytes(M.a), v => v / 255), slot: bytes(M.s), i: new Uint16Array(bytes(M.i).buffer), N })); return g;
}
// 變形後重算平滑法線（同位置的點要一起算）
const weld = new Map();
export function renormal(name, lod, P, idx, Q) {
  const M = mold(name, lod), key = name + lod; let w = weld.get(key); if (!w) { const m = new Map(); w = new Uint16Array(M.N); for (let i = 0; i < M.N; i++) { const k = `${Math.round(M.p[i * 3] * 8e3)},${Math.round(M.p[i * 3 + 1] * 8e3)},${Math.round(M.p[i * 3 + 2] * 8e3)}`; if (!m.has(k)) m.set(k, i); w[i] = m.get(k); } weld.set(key, w); }
  const A = new Float32Array(M.N * 3); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2], n = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2]; for (const q of [a, b, c]) { const j = w[q / 3] * 3; for (let k = 0; k < 3; k++) A[j + k] += n[k]; } }
  for (let i = 0; i < M.N; i++) { const j = w[i] * 3, l = Math.hypot(A[j], A[j + 1], A[j + 2]) || 1; for (let k = 0; k < 3; k++) Q[i * 3 + k] = A[j + k] / l; }
}
const T0 = torsoOf({ wide: 1 }), H0 = headOf({}), NOSE = [[1.05, 0.88, 0.94], [0.84, 1.06, 1.05], [1.3, 0.9, 0.96], [0.88, 0.82, 0.84]];
// 上衣：體寬與肚子
export const fitTorso = look => { const T = torsoOf(look); return v => { const a = Math.atan2(v[0] / 0.2146, v[2] / 0.17), A = T0(a, v[1]), B = T(a, v[1]), k = 1 - 0.75 * sm((Math.abs(v[0]) - 0.15) / 0.06); v[0] += (B[0] - A[0]) * k; v[2] += (B[2] - A[2]) * k; }; };
// 頭：臉寬、下巴長度、鼻型
export const fitHead = o => { const G = o.g, H = headOf(o), S = o.fem ? null : G ? [1 + G.nw * 0.085, 1 + G.nl * 0.07, 1.02 + G.nl * 0.05 - G.nw * 0.02] : NOSE[o.nose || 0]; return v => {
  if (G) { const x = Math.abs(v[0]), f = sm((v[2] - 0.2) / 0.03); v[2] += f * (0.017 + G.nl * 0.004) * Math.exp(-((x / 0.02) ** 2)) * sm((v[1] - 0.165) / 0.02) * sm((0.275 - v[1]) / 0.06); /* 鼻樑 */ v[2] += f * 0.007 * Math.exp(-(((v[1] - 0.276) / 0.02) ** 2)) * Math.exp(-(((x - 0.075) / 0.06) ** 2)); /* 眉骨 */ } if (S) { const d = Math.hypot(v[0], (v[1] - 0.17) * 0.9, Math.min(0, v[2] - 0.262)), k = sm((0.075 - d) / 0.045) * sm((v[2] - 0.225) / 0.02); v[0] *= 1 + (S[0] - 1) * k; v[1] += (v[1] - 0.17) * (S[1] - 1) * k; v[2] += (v[2] - 0.235) * (S[2] - 1) * k; } if (o.eye && !o.fem) { const d = Math.hypot((Math.abs(v[0]) - 0.096) / 0.075, (v[1] - 0.225) / 0.085), up = v[1] > 0.225, k = sm((1.15 - d) / 0.4) * sm((v[2] - 0.2) / 0.03); if (o.eye === 1 && up) v[1] -= 0.0095 * k * sm((v[1] - 0.225) / 0.03); else if (o.eye === 2 && !up) v[1] += 0.011 * k * sm((0.225 - v[1]) / 0.03); } const a = Math.atan2(v[0] / 0.267, (v[2] - 0.005) / 0.257), y = Math.max(-0.038, Math.min(0.468, v[1])), A = H0(a, y), B = H(a, y); for (let i = 0; i < 3; i++) v[i] += B[i] - A[i]; }; };
// 褲子：腰臀跟著體寬，小腿不變粗
export const fitPants = (w, belly) => v => { const s = v[0] < 0 ? -1 : 1, leg = sm((-0.02 - v[1]) / 0.1), k = 1 + (w - 1) * sm((v[1] + 0.36) / 0.16), cx = s * 0.11 * leg; v[0] = cx + (v[0] - cx) * k; v[2] = v[2] * k + belly * 0.02 * sm((v[1] + 0.02) / 0.1) * (v[2] > 0 ? 1.4 : 0.4); };
