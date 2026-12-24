// 球場幾何。單位公尺；中外野 = -Z，右外野 = +X。
export const BASES = [
  { x: 0, z: 0 },
  { x: 19.4, z: -19.4 },
  { x: 0, z: -38.8 },
  { x: -19.4, z: -19.4 },
];
export const MOUND = { x: 0, y: 0.25, z: -18.44 };
export const FENCE_H = 3.2;
export const BASE_LEN = 27.43;
// 標竿 100m、左右中間 115m、中外野 122m
export function fenceDist(ang) {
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
