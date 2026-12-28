// 人體曲面：軀幹、頭、帽子都用同一組數學曲面算出來，衣服、頭髮、鬍子直接貼著曲面長，任何角度都不會浮起來或疊在一起
import * as THREE from 'three';
const S = Math.sin, C = Math.cos, PI = Math.PI, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)); export const sm = u => { const k = cl(u); return k * k * (3 - 2 * k); };
const mesh = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
// 平滑通過每個控制點（每列第一個數字是參數，由小到大）
const spline = T => t => {
  const n = T.length; if (t <= T[0][0]) return T[0]; if (t >= T[n - 1][0]) return T[n - 1]; let i = 0; while (t >= T[i + 1][0]) i++; const A = T[i], B = T[i + 1], h = B[0] - A[0], u = (t - A[0]) / h, P = T[Math.max(0, i - 1)], Q = T[Math.min(n - 1, i + 2)];
  return A.map((a, k) => { if (!k) return t; const b = B[k], d = (b - a) / h, s0 = i ? (a - P[k]) / (A[0] - P[0]) : d, s1 = i + 2 < n ? (Q[k] - b) / (Q[0] - B[0]) : d, m = (x, y) => (x * y > 0 ? (2 * x * y) / (x + y) : 0), m0 = m(s0, d), m1 = m(d, s1), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * b + (u3 - u2) * h * m1; });
};
// 沿 v（下到上）一圈一圈接起來的封閉曲面；p0、p1 是上下封口的中心
export function loft(fn, na, nv, p0, p1) {
  const pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i < na; i++) pos.push(...fn((i / na) * 2 * PI - PI, j / nv)); const at = (i, j) => j * na + (i % na);
  for (let j = 0; j < nv; j++) for (let i = 0; i < na; i++) idx.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
  if (p0) { const k = pos.length / 3; pos.push(...p0); for (let i = 0; i < na; i++) idx.push(k, at(i + 1, 0), at(i, 0)); } if (p1) { const k = pos.length / 3; pos.push(...p1); for (let i = 0; i < na; i++) idx.push(k, at(i, nv), at(i + 1, nv)); } return mesh(pos, idx);
}
// 肢體：控制點 [高度, 半徑x, 半徑z, 偏移x, 偏移z]，由下往上
export function tube(R, na, sub) { const T = R.map(r => [r[0], r[1], r[2] ?? r[1], r[3] || 0, r[4] || 0]), f = spline(T), n = T.length - 1, at = v => { const q = cl(v) * n, i = Math.min(n - 1, Math.floor(q)); return f(T[i][0] + (T[i + 1][0] - T[i][0]) * (q - i)); }, a = T[0], b = T[n]; return loft((t, v) => { const r = at(v); return [S(t) * r[1] + r[3], r[0], C(t) * r[2] + r[4]]; }, na, n * sub, [a[3], a[0], a[4]], [b[3], b[0], b[4]]); }
// 貼在曲面上的一塊布：surf(角度, 高度, 浮起多少)，邊緣自動收進曲面裡
export function patch(surf, lo, hi, y0, y1, off, na, ny, tuck = 0.007) {
  const pos = [], idx = [], L = typeof lo === 'function' ? lo : () => lo, H = typeof hi === 'function' ? hi : () => hi, O = typeof off === 'function' ? off : () => off, W = na + 3;
  for (let j = -1; j <= ny + 1; j++) for (let i = -1; i <= na + 1; i++) { const y = y0 + (y1 - y0) * cl(j / ny), a = L(y) + (H(y) - L(y)) * cl(i / na), e = i < 0 || j < 0 || i > na || j > ny; pos.push(...surf(a, y, e ? -tuck : O(a, y))); }
  for (let j = 0; j < ny + 2; j++) for (let i = 0; i < na + 2; i++) { const k = j * W + i; idx.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); } return mesh(pos, idx);
}
// ---------- 軀幹（以胸骨為原點） ----------
const TR = spline([[-0.04, 0.19, 0.158], [0.03, 0.2, 0.165], [0.1, 0.2075, 0.1695], [0.19, 0.2146, 0.1702], [0.27, 0.215, 0.165], [0.325, 0.2, 0.15], [0.366, 0.162, 0.126], [0.398, 0.114, 0.102], [0.425, 0.09, 0.09]]);
export const torsoOf = look => { const w = look.wide, by = look.belly || 0; return (a, y, off = 0) => { const [, rx, rz] = TR(y), g = by * Math.exp(-(((y - 0.07) / 0.1) ** 2)); return [S(a) * (rx * w + g * 0.012 + off), y, g * 0.026 + C(a) * (rz * w + g * 0.016 + off)]; }; };
export const torsoMesh = (surf, na, nv) => loft((a, v) => surf(a, -0.04 + v * 0.465), na, nv, [0, -0.04, 0], [0, 0.425, 0]);
// 軀幹下緣跟著骨盆走，彎腰時衣服還塞在皮帶裡
export const tuckIn = y => 1 - sm((y + 0.03) / 0.09);
// ---------- 頭（以頭骨為原點） ----------
const HY = 0.215;
export const headOf = ({ face = 0, chin = 0, fem = false }) => (a, y, off = 0) => {
  const sp = cl((y - HY) / 0.254, -1, 1), cp = Math.sqrt(Math.max(0, 1 - sp * sp)), sa = S(a), ca = C(a), fr = Math.max(0, ca), lo = sm((-sp - 0.34) / 0.4), ck = Math.exp(-(((sp + 0.42) / 0.3) ** 2));
  let x = sa * cp * (0.267 + face * 0.009), z = ca * cp * 0.257, h = y; if (!fem) { z += lo * fr * fr * cp * 0.036; x += Math.sign(sa) * Math.abs(sa) * ck * (0.006 + Math.max(0, face) * 0.017); h -= lo * fr * (0.004 + Math.max(0, chin) * 0.018); } else if (face || chin) { x += Math.sign(sa) * Math.abs(sa) * ck * face * 0.009; h -= lo * fr * chin * 0.014; z += lo * fr * fr * cp * chin * 0.016; } if (ca < 0) z *= 1 - 0.16 * lo; return [x + sa * cp * off, h + sp * off, 0.005 + z + ca * cp * off];
};
const lat = (v, y0, y1) => { const q = y => Math.asin(cl((y - HY) / 0.254, -1, 1)), a = q(y0), b = q(y1); return HY + S(a + (b - a) * v) * 0.254; };
export const headMesh = (surf, na, nv) => loft((a, v) => surf(a, lat(v, -0.036, 0.466)), na, nv, surf(0, -0.039), surf(0, 0.469));
// 邊界表 [[離正前方的角度, 高度]…]，左右對稱
export const edge = T => { const f = spline(T); return a => f(Math.min(PI, Math.abs(a)))[1]; };
// 頭髮：從頭頂蓋到髮際線；鬍子：從下巴往上長到邊界。末端兩圈收進皮膚裡，邊緣圓潤乾淨
const cover = (surf, B, off, na, nv, up) => { const O = typeof off === 'function' ? off : () => off; return loft((a, v) => { const n = nv - 2, j = Math.round(v * nv), b = B(a); if (up) { const k = cl((j - 2) / n); return surf(a, lat(k, b + (j < 1 ? 0.012 : 0), 0.466), j < 1 ? -0.012 : j < 2 ? O(a, 0) * 0.45 : O(a, k)); } const k = cl(j / n); return surf(a, lat(k, -0.036, b - (j > n + 1 ? 0.012 : 0)), j > n + 1 ? -0.012 : j > n ? O(a, 1) * 0.45 : O(a, 1 - k)); }, na, nv, up ? null : surf(0, -0.039, O(0, 1)), up ? surf(0, 0.469, O(0, 1)) : null); };
export const hairMesh = (surf, B, off, na, nv) => cover(surf, B, off, na, nv, true);
export const beardMesh = (surf, B, off, na, nv) => cover(surf, B, off, na, nv, false);
// ---------- 帽子與頭盔 ----------
export const hatOf = soft => { const R = soft ? [0.286, 0.258, 0.288] : [0.2945, 0.289, 0.297], cy = 0.262, cz = -0.008; return { R, cy, cz, p(a, y, off = 0) { const u = (y - cy) / R[1], k = u >= 0 ? Math.sqrt(Math.max(0, 1 - u * u)) : 1 - u * u * 0.34, f = soft && u > 0 ? 1 + 0.1 * u * (1 - u) * Math.max(0, C(a)) * 4 * 0.16 : 1; return [S(a) * (R[0] * k + off), y, cz + C(a) * (R[2] * k * f + off)]; } }; };
export function hatMesh(H, B, na, nv) {
  const top = H.cy + H.R[1]; return loft((a, v) => { const j = Math.round(v * nv), b = B(a); if (j < 1) return H.p(a, b + 0.045, -0.03); if (j < 2) return H.p(a, b, -0.012); const k = (j - 2) / (nv - 2), q = Math.asin(cl((b - H.cy) / H.R[1], -1, 1)), t = q + (PI / 2 - q) * Math.min(k, 0.985); return H.p(a, H.cy + S(t) * H.R[1]); }, na, nv, null, [0, top, H.cz]);
}
// 帽簷：從帽緣長出來，中間平、兩側往下彎
export function brimMesh(H, B, len, n, wide = 1.22) {
  const K = 16, pos = [], idx = []; for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, a = u * wide, b = H.p(a, B(a) + 0.004, -0.016), L = len * Math.pow(Math.max(0, C((u * PI) / 2)), 0.62) + 0.012; for (let j = 0; j < K; j++) { const t = j / K, top = t < 0.5, v = top ? t * 2 : 2 - t * 2, x = b[0] + S(a) * v * L * 0.3, z = b[2] + v * L, th = 0.0075 * (1 - 0.35 * v) * (v < 0.01 || v > 0.99 ? 0 : 1); pos.push(x, b[1] + 0.006 - v * v * 0.02 - v * x * x * 1.05 + (top ? th : -th), z); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < K; j++) { const a = i * K + j, b = i * K + ((j + 1) % K), c = a + K, d = b + K; idx.push(a, b, c, b, d, c); } for (const [i, f] of [[0, 1], [n, 0]]) for (let j = 1; j < K - 1; j++) { const o = i * K; f ? idx.push(o, o + j + 1, o + j) : idx.push(o, o + j, o + j + 1); } return mesh(pos, idx);
}
// 帽子上的車縫線：沿經線的細條
export const seamMesh = (H, B, a, n = 10) => { const w = 0.006; return patch((x, y, off) => H.p(x, y, off), y => a - w / Math.max(0.12, Math.sqrt(Math.max(0, 1 - ((y - H.cy) / H.R[1]) ** 2))), y => a + w / Math.max(0.12, Math.sqrt(Math.max(0, 1 - ((y - H.cy) / H.R[1]) ** 2))), B(a) + 0.006, H.cy + H.R[1] * 0.985, 0.0022, 1, n, 0.004); };
// 鞋面：腳尖低、腳背高、底部平
export const shoeMesh = (na, nv) => loft((a, v) => { const t = v * PI * 0.5, z = C(a), r = C(t) ** 0.72, f = z > 0 ? 0.152 : 0.088, h = 0.082 - Math.max(0, z) * r * 0.036; return [S(a) * 0.075 * r * (z > 0 ? 1.04 : 0.95), -0.024 + S(t) * h, 0.022 + z * f * r]; }, na, nv, [0, -0.024, 0.03], null);
export const soleMesh = na => loft((a, v) => { const z = C(a), k = [0.95, 1, 1, 0.97][Math.round(v * 3)]; return [S(a) * 0.081 * k * (z > 0 ? 1.05 : 0.96), [-0.043, -0.037, -0.02, -0.014][Math.round(v * 3)], 0.024 + z * (z > 0 ? 0.16 : 0.096) * k]; }, na, 3, [0, -0.043, 0.03], [0, -0.014, 0.03]);
