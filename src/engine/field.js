// 球場幾何。單位公尺；中外野 = -Z，右外野 = +X。
export const BASES = [
  { x: 0, z: 0 },
  { x: 19.4, z: -19.4 },
  { x: 0, z: -38.8 },
  { x: -19.4, z: -19.4 },
];
export const MOUND = { x: 0, y: 0.25, z: -18.44 };
export const FENCE_H = 3.2;
// 各球場的外野：d＝[角度, 距離]（左負右正，角度取 1.25 的倍數），line＝牆是直的不是弧的，h＝[起, 迄, 牆高]，air＝空氣阻力倍率
// 沒列的球場用標準外型：標竿 100、左右中間 115、中外野 122
const PARKS = {
  dome: { d: [[-45, 100], [-22.5, 110], [0, 122], [22.5, 110], [45, 100]], h: [[-45, 45, 4.2]] },
  night: { line: 1, d: [[-45, 103], [-25, 114], [0, 120], [13.75, 125], [26.25, 113], [45, 95]], h: [[-45, 18.75, 2.6], [18.75, 45, 7.2]] },
  mountain: { d: [[-45, 106], [-22.5, 119], [0, 125], [22.5, 117], [45, 107]], h: [[-45, 45, 2.8]], air: 0.93 },
  sakura: { d: [[-45, 97], [-22.5, 118], [0, 119], [22.5, 118], [45, 97]], h: [[-45, 45, 2.6]] },
  sunset: { line: 1, d: [[-45, 99], [-22.5, 113], [0, 121], [22.5, 116], [45, 98]], h: [[-45, 0, 2.4], [0, 45, 3.4]] },
  canyon: { line: 1, d: [[-45, 102], [-30, 113], [-12.5, 125], [0, 121], [22.5, 117], [45, 103]], h: [[-45, 45, 3]] },
  star: { d: [[-45, 100], [-22.5, 116], [0, 122], [22.5, 116], [45, 100]], h: [[-45, 45, 4.2]] },
  monster: { line: 1, d: [[-45, 95], [-15, 115], [-2.5, 119], [8.75, 125], [22.5, 116], [37.5, 108], [45, 95]], h: [[-45, -15, 11], [-15, 10, 5], [10, 45, 2]] },
  ivy: { d: [[-45, 107], [-22.5, 112], [0, 122], [22.5, 112], [45, 106]], h: [[-45, 45, 3.6]] },
  avenue: { d: [[-45, 97], [-22.5, 121], [0, 124], [22.5, 114], [45, 96]], h: [[-45, 45, 2.5]] },
  river: { line: 1, d: [[-45, 99], [-27.5, 117], [-16.25, 125], [0, 121], [22.5, 114], [45, 98]], h: [[-45, 17.5, 2.2], [17.5, 45, 6.4]] },
  cactus: { d: [[-45, 105], [-22.5, 119], [0, 125], [22.5, 119], [45, 105]], h: [[-45, 45, 2.4]], air: 0.96 },
  market: { d: [[-45, 99], [-22.5, 110], [0, 120], [22.5, 110], [45, 99]], h: [[-45, 45, 3]] },
  corn: { d: [[-45, 102], [-22.5, 115], [0, 121], [22.5, 115], [45, 102]], h: [[-45, 45, 1.9]] },
  volcano: { line: 1, d: [[-45, 98], [-32.5, 104], [-17.5, 113], [0, 126], [17.5, 113], [32.5, 104], [45, 98]], h: [[-45, 45, 3.2]] },
};
const RAD = Math.PI / 180, STEP = 0.25, CELLS = 90 / STEP;
// 每 0.25 度一格先算好：直牆用兩點連線求交點，弧牆用平滑曲線
const table = P => Array.from({ length: CELLS + 1 }, (_, i) => {
  const g = i * STEP - 45, D = P.d; let k = 0; while (k < D.length - 2 && g > D[k + 1][0]) k++; const [a0, r0] = D[k], [a1, r1] = D[k + 1];
  if (P.line) { const A = a0 * RAD, B = a1 * RAD, t = g * RAD; return (r0 * r1 * Math.sin(B - A)) / (r0 * Math.sin(t - A) + r1 * Math.sin(B - t)); }
  const t = (g - a0) / (a1 - a0), pa = D[k - 1]?.[1] ?? r0 * 2 - r1, pb = D[k + 2]?.[1] ?? r1 * 2 - r0, m0 = (r1 - pa) / 2, m1 = (pb - r0) / 2, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * r0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * r1 + (t3 - t2) * m1;
});
for (const P of Object.values(PARKS)) P.r = table(P);
let park = null;
// 換球場：比賽與畫面共用同一組外野距離
export const setPark = id => { park = PARKS[id] || null; };
const cell = ang => Math.max(-45, Math.min(45, ang / RAD));
export const fenceH = ang => { if (!park) return FENCE_H; const g = cell(ang); for (const [a, b, h] of park.h) if (g >= a && g < b) return h; return park.h.at(-1)[2]; };
export const airDrag = () => park?.air || 1;
// 牆面的朝外方向（直牆與弧牆的角度不同，球彈回的方向也不同）
export function fenceNormal(ang) { const a = Math.max(-0.78, Math.min(0.78, ang)), e = 0.006, p = fenceDist(a - e), q = fenceDist(a + e), x = Math.sin(a + e) * q - Math.sin(a - e) * p, z = -Math.cos(a + e) * q + Math.cos(a - e) * p, l = Math.hypot(x, z); return { x: z / l, z: -x / l }; }
// 選球場時的說明：左、中、右距離與較高的牆
export function parkInfo(id) { const P = PARKS[id], keep = park; park = P || null; const f = a => Math.round(fenceDist(a * RAD)), r = { l: f(-45), c: f(0), r: f(45), h: P ? P.h.map(x => x[2]) : [FENCE_H], hl: fenceH(-0.6), hr: fenceH(0.6), air: P?.air || 1, line: Array.from({ length: 37 }, (_, i) => { const a = (i * 2.5 - 45) * RAD, d = fenceDist(a); return [Math.sin(a) * d, -Math.cos(a) * d]; }) }; park = keep; return r; }
export const BASE_LEN = 27.43;
// 標竿 100m、左右中間 115m、中外野 122m
export function fenceDist(ang) {
  if (park) { const i = (cell(ang) + 45) / STEP, k = Math.min(CELLS - 1, Math.floor(i)); return park.r[k] + (park.r[k + 1] - park.r[k]) * (i - k); }
  const a = Math.min(1, Math.abs(ang) / (Math.PI / 4));
  return 122 - 22 * Math.pow(a, 1.8);
}
export const angOf = (x, z) => Math.atan2(x, -z);
export const isFair = (x, z) => z <= 0.3 && Math.abs(x) <= -z + 0.25;
// 界外看台（與 stadium.js 的看台輪廓相同）：回傳離看台前緣多遠，負值為場內
export const FOUL_STANDS = [[74, -65], [69, -56], [62, -48], [55, -40], [48, -32], [42, -24], [37, -16], [33, -8], [29, 0], [25, 8], [20, 14.6], [14, 19], [7, 21], [0, 21.8]];
export function standOff(x, z) {
  const ax = Math.abs(x); let best = 1e9, off = -1e9;
  for (let i = 0; i < FOUL_STANDS.length - 1; i++) {
    const [a, b] = FOUL_STANDS[i], [c, d] = FOUL_STANDS[i + 1], ex = c - a, ez = d - b, l = Math.hypot(ex, ez), t = Math.max(0, Math.min(1, ((ax - a) * ex + (z - b) * ez) / (l * l))), q = Math.hypot(ax - a - ex * t, z - b - ez * t);
    if (q < best) { best = q; off = ((ax - a) * -ez + (z - b) * ex) / l; }
  }
  return off;
}
// 看台在該深度的座位高度（兩層）；超出最後一排回傳 -1
export const standY = off => (off < 0 ? -1 : off < 7 ? 1.7 + Math.floor(off / 0.88) * 0.51 : off < 9.1 ? 5.6 : off < 15.6 ? 8 + Math.floor((off - 9.1) / 0.88) * 0.57 : -1);
export const NET = { x: 13.8, z: 17.6, y: 7.85 };
