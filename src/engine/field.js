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
