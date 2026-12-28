// 各球場的配色、看台配置與特色造景。名稱與造景皆為自創，外野距離在 engine/field.js
import * as THREE from 'three';
import { fenceDist, fenceH } from '../engine/field.js';
const RAD = Math.PI / 180, TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (deg, off = 0, y = 0) => { const a = deg * RAD, r = fenceDist(a) + off; return V(Math.sin(a) * r, y, -Math.cos(a) * r); };
const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex(), mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

// open＝沒有看台（看得到場外）、lawn＝草坡看台、top＝外野上層看台的範圍、deck2＝內野有沒有第二層、board＝記分板 [角度, 後退, 縮放]
// mow＝割草紋路 check stripe ring fan none、turf＝全人工草皮、wall 樣式 pad ivy brick tall wood
export const LAYOUT = {
  classic: {},
  dome: { turf: true, mow: 'none' },
  night: { open: [[18, 45]], board: [-24, 5.2, 0.95], mow: 'stripe' },
  mountain: { open: [[-20, 20]], top: [], board: [0, 6, 0.86], mow: 'fan' },
  sakura: { top: [], roof: 0xd9dfe2, soil: true, mow: 'none', board: [0, 5.2, 1.06] },
  sunset: { lawn: [[-45, -11]], top: [[11, 45]], board: [24, 5.2, 0.9], mow: 'ring' },
  canyon: { open: [[-45, -26], [26, 45]], top: [], board: [16, 5.6, 0.9], mow: 'fan' },
  star: { turf: true, mow: 'stripe' },
  monster: { style: 'tall', top: [[-45, -15]], board: [16, 6, 0.86], mow: 'check' },
  ivy: { style: 'ivy', top: [], board: [0, 7, 0.92], mow: 'stripe', bench: true },
  avenue: { frieze: true, board: [0, 5.2, 1.1], mow: 'stripe' },
  river: { open: [[15, 45]], top: [[-45, -16]], board: [-24, 5.6, 0.95], mow: 'check' },
  cactus: { lawn: [[-45, -8], [8, 45]], top: [], deck2: false, board: [0, 5.2, 0.78], mow: 'ring' },
  market: { open: [[-22, 22]], top: [], deck2: false, board: [-30, 5.4, 0.8], mow: 'check' },
  corn: { style: 'wood', open: [[-45, 45]], top: [], deck2: false, board: [21, 4.5, 0.62], mow: 'none' },
  volcano: { open: [[-15, 15]], top: [], board: [27, 5.2, 0.86], mow: 'ring' },
};
export const NEW_PARKS = {
  monster: { name: '綠巨牆公園', grass: 0x6fa648, clay: 0xb06a49, track: 0xa65c45, apron: 0xa59d90, wall: 0x2a6b4c, trim: 0xeee5cf, facade: 0x9c4b3e, steps: 0xaaa39b, seats: [0x2c5a48, 0x9e4238, 0x35654f, 0x2f5670], sky: '#4f9ddb', horizon: '#d6ebf2', fog: 0xc6dce4, fogNear: 170, fogFar: 390, sunlight: 0xffeccd, sunPower: 2.05, ambient: 0xcfe7ff, ambientPower: 1.48, env: ['#b9dcf5', '#6c7f4c'] },
  ivy: { name: '長春藤老球場', grass: 0x75ad4c, clay: 0xb97250, track: 0xa8604a, apron: 0xb0a491, wall: 0x7e4334, trim: 0xf0e4c4, facade: 0x3f6b58, steps: 0xb3a596, seats: [0x3c6f58, 0x47795f, 0x35664f, 0x4d7f68], sky: '#5aa8e2', horizon: '#e0f0f2', fog: 0xcfe2e6, fogNear: 170, fogFar: 390, sunlight: 0xfff0d4, sunPower: 2.1, ambient: 0xd2eaff, ambientPower: 1.5, env: ['#bfe0f6', '#6f8a4c'] },
  avenue: { name: '帝國大道球場', grass: 0x6aa04c, clay: 0xb4714e, track: 0x9d5e4c, apron: 0x9da1a8, wall: 0x27406a, trim: 0xf4f1e6, facade: 0xb7b2a5, steps: 0xa8aab0, seats: [0x2f4d7c, 0x375a8c, 0x2a4570, 0x44689a], sky: '#5a93cf', horizon: '#dbe6ee', fog: 0xc6d3de, fogNear: 165, fogFar: 380, sunlight: 0xfff0d8, sunPower: 2, ambient: 0xd2e2f8, ambientPower: 1.5, env: ['#bcd6ee', '#74806a'] },
  river: { name: '三橋河岸球場', grass: 0x72aa4e, clay: 0xba7450, track: 0xa65f49, apron: 0xb3aa98, wall: 0x2b4b52, trim: 0xf2dfa9, facade: 0xc7a878, steps: 0xb8ab98, seats: [0x29474d, 0x35585c, 0x3f666a, 0x2f5057], sky: '#4a9bdc', horizon: '#d8edf4', fog: 0xc8dfe8, fogNear: 175, fogFar: 410, sunlight: 0xffeed0, sunPower: 2.05, ambient: 0xcfe8ff, ambientPower: 1.5, env: ['#b7dbf5', '#6f8450'] },
  cactus: { name: '仙人掌球場', grass: 0x84b04a, clay: 0xc77d52, track: 0xb76845, apron: 0xcdaa7e, wall: 0x2f6c6e, trim: 0xf7e2b6, facade: 0xc58a5c, steps: 0xcdb292, seats: [0x2f7a7c, 0x3c8a86, 0xc77a4a, 0x35706f], sky: '#3f9ce4', horizon: '#f3e8cf', fog: 0xe9dcc2, fogNear: 185, fogFar: 440, sunlight: 0xfff2d2, sunPower: 2.2, ambient: 0xffeed8, ambientPower: 1.42, env: ['#c6def0', '#94804f'] },
  market: { night: true, name: '夜市球場', grass: 0x569358, clay: 0xaf6f56, track: 0x92564c, apron: 0x665f63, wall: 0x7a3436, trim: 0xf9d692, facade: 0x5a4448, steps: 0x7d7478, seats: [0x8c4a44, 0x3f6679, 0x9a6a48, 0x4c6b62], sky: '#171d38', horizon: '#6b5470', fog: 0x3a3450, fogNear: 170, fogFar: 400, sunlight: 0xffeed6, sunPower: 2.15, ambient: 0xb4b4da, ambientPower: 1.12, env: ['#4a4470', '#3d4538'] },
  corn: { name: '玉米田球場', grass: 0x7fb146, clay: 0xb8794e, track: 0xa86a47, apron: 0x8fa654, wall: 0x8f6b43, trim: 0xf3e6c4, facade: 0x9c7046, steps: 0xb89f7c, seats: [0x9a7748, 0x7f8f50, 0xa6844f, 0x86693f], sky: '#58a9e6', horizon: '#f6ecc9', fog: 0xe8e6c8, fogNear: 185, fogFar: 450, sunlight: 0xfff0c4, sunPower: 2.1, ambient: 0xe0ecf0, ambientPower: 1.45, env: ['#c7e0ee', '#87914a'] },
  volcano: { name: '火山島球場', grass: 0x5fa352, clay: 0x6d5249, track: 0x5c4640, apron: 0x6f6660, wall: 0x2d4a55, trim: 0xf4cf9a, facade: 0x5d4b48, steps: 0x857a74, seats: [0x2f6b78, 0xb0553c, 0x3a7b80, 0x9a4836], sky: '#3f93cf', horizon: '#f2dcc6', fog: 0xdccdc0, fogNear: 185, fogFar: 450, sunlight: 0xffedd0, sunPower: 2.1, ambient: 0xdfe6f4, ambientPower: 1.42, env: ['#bcd8ea', '#64784e'] },
};
const inside = (L, g) => (L || []).some(([a, b]) => g >= a && g < b);
// 外野第 g 度這一段的看台：none 沒有、lawn 草坡、low 只有下層、high 只有上層（高牆後面）、both 兩層
export function deckAt(id, g) { const L = LAYOUT[id] || {}; if (g == null) return L.deck2 === false ? 'low' : 'both'; if (inside(L.open, g)) return 'none'; if (inside(L.lawn, g)) return 'lawn'; const top = !L.top || inside(L.top, g); return fenceH(g * RAD) > 5.5 ? (top ? 'high' : 'none') : top ? 'both' : 'low'; }

// 牆面：藤蔓、紅磚、高牆記分板、木板
export function dressWall(ctx, id, theme, random) {
  const style = LAYOUT[id]?.style, B = ctx.building;
  if (style === 'ivy') { // 紅磚牆爬滿葉子
    for (let i = 0; i < 2300; i++) { const g = -44.5 + random() * 89, y = 0.1 + random() ** 0.8 * 3.1, p = at(g, -0.07 - random() * 0.1, y), t = V(Math.cos(g * RAD), 0, Math.sin(g * RAD)), s = 0.24 + random() * 0.3, c = mix(0x2f6d38, 0x74a845, random()); B.quad(p.clone().addScaledVector(t, -s), p.clone().setY(y - s * 0.9), p.clone().addScaledVector(t, s), p.clone().setY(y + s * 0.8), c); }
  }
  if (style === 'tall') { // 高牆：壓條、手動記分板、梯子
    for (let g = -45; g < -15; g += 2.5) { const p = at(g, -0.05); B.beam(p.clone().setY(0.3), p.clone().setY(10.8), 0.09, dim(theme.wall, 0.78)); }
    for (const y of [3.6, 7.2]) for (let g = -45; g < -15; g += 2.5) B.beam(at(g, -0.05, y), at(g + 2.5, -0.05, y), 0.08, dim(theme.wall, 0.78));
    const n = 8, a = at(-37.5, -0.16), b = at(-22.5, -0.16), side = b.clone().sub(a).normalize(), W = a.distanceTo(b), yaw = Math.atan2(a.z - b.z, b.x - a.x), mid = a.clone().lerp(b, 0.5); B.box(mid.x, 2.2, mid.z, W, 2.9, 0.12, dim(theme.wall, 0.6), yaw); B.box(mid.x, 3.72, mid.z, W + 0.3, 0.14, 0.2, theme.trim, yaw);
    const nrm = V(Math.sin(yaw), 0, Math.cos(yaw)); for (const row of [0, 1]) for (let i = 0; i < n * 2; i++) { const p = a.clone().addScaledVector(side, (i + 0.7) * (W / (n * 2 + 0.6))).addScaledVector(nrm, 0.08); B.box(p.x, 2.75 - row * 1.15, p.z, W / 21, 0.86, 0.06, i < 2 ? 0xe9e2c8 : 0x1f3b30, yaw); if (i > 1 && random() < 0.55) B.box(p.x + nrm.x * 0.04, 2.75 - row * 1.15, p.z + nrm.z * 0.04, W / 60, 0.5, 0.05, 0xf3ecd4, yaw); }
    const l = at(-19, -0.22), lt = V(Math.cos(-19 * RAD), 0, Math.sin(-19 * RAD)); for (const s of [-0.35, 0.35]) B.beam(l.clone().addScaledVector(lt, s).setY(3.9), l.clone().addScaledVector(lt, s).setY(11.2), 0.07, theme.trim); for (let y = 4.3; y < 11; y += 0.55) B.beam(l.clone().addScaledVector(lt, -0.35).setY(y), l.clone().addScaledVector(lt, 0.35).setY(y), 0.05, theme.trim);
  }
  if (style === 'wood') for (let g = -45; g < 45; g += 1.25) { const p = at(g, -0.05), q = at(g + 1.25, -0.05); for (const y of [0.42, 0.98, 1.54]) B.beam(p.clone().setY(y), q.clone().setY(y), 0.3, y === 0.98 ? 0xa57d4f : 0x96703f, 0.07); B.box(p.x, 0.98, p.z, 0.2, 2, 0.2, 0x7a5a35, -g * RAD); }
}

// 草坡看台：斜坡鋪草，野餐墊與坐著的觀眾
export function lawnDeck(ctx, theme, p, q, normal, random, bucket, yaw) {
  const B = ctx.building, pt = (a, off, y) => a.clone().addScaledVector(normal, off).setY(y), g1 = mix(theme.grass, 0x3f7a34, 0.25);
  B.quad(pt(p, 0, 0), pt(q, 0, 0), pt(q, 0, 1.1), pt(p, 0, 1.1), theme.facade); B.quad(pt(p, 0, 1.1), pt(q, 0, 1.1), pt(q, 13, 5.2), pt(p, 13, 5.2), g1); B.quad(pt(p, 13, 5.2), pt(q, 13, 5.2), pt(q, 17, 5.2), pt(p, 17, 5.2), theme.steps); B.quad(pt(q, 17, 0), pt(p, 17, 0), pt(p, 17, 5.2), pt(q, 17, 5.2), theme.facade);
  const along = q.clone().sub(p); for (let k = 0; k < 7; k++) { const u = 0.08 + random() * 0.84, d = 1.2 + random() * 10.6, y = 1.1 + (d / 13) * 4.1, c = p.clone().addScaledVector(along, u).addScaledVector(normal, d).setY(y), sl = 4.1 / 13, w = 0.85, t = along.clone().normalize(), up = normal.clone().setY(sl); const col = [0xd9604c, 0xf0c25a, 0x4f8fb0, 0xf1e6cf, 0x7a5a9a][(random() * 5) | 0], m = c.clone().setY(y + 0.04);
    B.quad(m.clone().addScaledVector(t, -w).addScaledVector(up, -0.6), m.clone().addScaledVector(t, w).addScaledVector(up, -0.6), m.clone().addScaledVector(t, w).addScaledVector(up, 0.6), m.clone().addScaledVector(t, -w).addScaledVector(up, 0.6), col);
    for (const s of random() < 0.7 ? [-0.42, 0.42] : [0]) bucket.push({ fan: c.clone().addScaledVector(t, s).setY(y - 0.18), yaw, size: 1, aisle: false, detail: 0 }); }
}

// 場外造景
export function parkScenery(ctx, id, theme, random, far, night) {
  const B = ctx.building, A = ctx.accents, L = LAYOUT[id] || {};
  const water = (a0, a1, off0, off1, col, glint) => { for (let g = a0; g < a1; g += 2.5) B.quad(at(g, off0, 0.02), at(g + 2.5, off0, 0.02), at(g + 2.5, off1, 0.02), at(g, off1, 0.02), col); for (let i = 0; i < 230; i++) { const g = a0 + random() * (a1 - a0), o = off0 + 1 + random() * (off1 - off0 - 2), p = at(g, o, 0.05), w = 0.8 + random() * 3; B.quad(p, V(p.x + w, 0.05, p.z), V(p.x + w, 0.05, p.z - 0.18), V(p.x, 0.05, p.z - 0.18), glint); } };
  const kayak = (g, o, c) => { const p = at(g, o, 0.25), r = random() * 3; const geo = new THREE.SphereGeometry(1, 10, 6).scale(1.9, 0.3, 0.45).rotateY(r).translate(p.x, 0.25, p.z); B.add(geo, c); B.add(new THREE.CapsuleGeometry(0.24, 0.4, 3, 8).translate(p.x, 0.75, p.z), 0xf2efe6); B.add(new THREE.SphereGeometry(0.24, 10, 8).translate(p.x, 1.35, p.z), 0xd9a47e); B.beam(V(p.x - 0.9, 0.5, p.z + 0.3), V(p.x + 0.9, 1.1, p.z + 0.3), 0.06, 0xf0c25a); };
  const promenade = (a0, a1) => { for (let g = a0; g < a1; g += 1.25) { B.quad(at(g, 0.35, 0.05), at(g + 1.25, 0.35, 0.05), at(g + 1.25, 6, 0.05), at(g, 6, 0.05), theme.steps); B.beam(at(g, 5.8, 1.05), at(g + 1.25, 5.8, 1.05), 0.08, theme.trim); B.beam(at(g, 5.8, 0), at(g, 5.8, 1.05), 0.08, theme.trim); } };
  if (id === 'night') { promenade(18.75, 45); water(18.75, 46.25, 6, 62, night ? 0x1d3a55 : 0x2f6c8c, 0x7fa6b8); for (let i = 0; i < 6; i++) kayak(21 + i * 4.2, 11 + random() * 16, [0xd9604c, 0xf0c25a, 0x5aa07a][i % 3]); }
  if (id === 'river') {
    promenade(17.5, 45); water(15, 46.25, 6, 60, 0x3c7f9c, 0xbfe0ea); for (let i = 0; i < 5; i++) kayak(20 + i * 5, 12 + random() * 14, [0xd9604c, 0xf0c25a, 0x5aa07a][i % 3]);
    for (const [k, [x0, z0, x1, z1]] of [[34, -152, 128, -118], [16, -188, 150, -150], [-6, -218, 172, -186]].entries()) { // 三座黃色拱橋
      const a = V(x0, 7, z0), b = V(x1, 7, z1), n = 16, c = k % 2 ? 0xe2b53c : 0xf0c24a, side = b.clone().sub(a).normalize().cross(V(0, 1, 0)).multiplyScalar(2.6); far.slab(a, b, 7, 0.9, 6, dim(c, 0.72));
      for (const s of [-1, 1]) { let p0 = null; for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t).addScaledVector(side, s).setY(7 + Math.sin(t * Math.PI) * 15); if (p0) far.beam(p0, p, 0.95, c); if (i && i < n) far.beam(p.clone().setY(7), p, 0.34, dim(c, 0.86)); p0 = p; } }
      for (const t of [0.02, 0.98]) { const p = a.clone().lerp(b, t); far.box(p.x, 3.4, p.z, 5, 7, 8, 0xb9a88c); }
    }
  }
  if (id === 'market') { // 外野後方的夜市：攤位、燈籠串、招牌
    const roofs = [0xd9483b, 0xf0a93a, 0x3f8f86, 0xe06a3c, 0x7a4f9a, 0x3a74a8];
    for (const off of [9, 17.5]) for (let g = -21; g <= 21; g += 3.6) { const p = at(g + (off > 10 ? 1.8 : 0), off), yaw = -g * RAD, c = roofs[(random() * 6) | 0], loc = (x, y, z) => V(p.x + x * Math.cos(yaw) + z * Math.sin(yaw), y, p.z - x * Math.sin(yaw) + z * Math.cos(yaw)), box = (x, y, z, w, h, d, col, G = B) => { const q = loc(x, y, z); G.box(q.x, q.y, q.z, w, h, d, col, yaw); };
      const H = off > 10 ? 2.2 : 0; box(0, 0.6 + H, 0.9, 4.8, 1.2, 0.7, dim(c, 0.6)); box(0, 1.24 + H, 0.9, 5, 0.1, 0.95, 0xf1dcae); for (const x of [-2.4, 2.4]) for (const z of [-1.4, 1.4]) box(x, 1.6 + H, z, 0.1, 3.2, 0.1, 0xcfc4b0); if (H) box(0, H / 2, 0, 6.4, H, 4, 0x4a3f44);
      for (let i = 0; i < 6; i++) box(-2.25 + i * 0.9, 3.35 + H, 0.4, 0.9, 0.12, 3.6, i % 2 ? 0xf6ead2 : c); box(0, 2.4 + H, -1.3, 4.6, 1.5, 0.1, 0xffdd9a, A); box(0, 4.05 + H, 1.7, 3.6, 0.85, 0.16, [0xff6a50, 0xffc24a, 0x66d0c0, 0xff8f4a][(random() * 4) | 0], A); box(0, 4.05 + H, 1.8, 2.7, 0.42, 0.05, 0xfff4d8, A); }
    for (const off of [5.5, 13, 21]) for (let g = -22; g < 22; g += 5.5) { const a = at(g, off, 8.6), b = at(g + 5.5, off, 8.6); B.beam(a.clone().setY(0), a, 0.16, 0x4a4048); let p0 = a; for (let i = 1; i <= 7; i++) { const t = i / 7, p = a.clone().lerp(b, t).setY(8.6 - Math.sin(t * Math.PI) * 1.4); B.beam(p0, p, 0.04, 0x3a3238); if (i < 7) { A.add(new THREE.SphereGeometry(0.42, 10, 8).scale(1, 0.86, 1).translate(p.x, p.y - 0.5, p.z), i % 2 ? 0xe0543f : 0xf0a648); } p0 = p; } }
    const w = at(9, 44), wr = 17, cy = 20.5, wheel = 16; for (let i = 0; i < wheel; i++) { const a = (i / wheel) * TAU, b = ((i + 1) / wheel) * TAU, P = (t, z) => V(w.x + Math.cos(t) * wr, cy + Math.sin(t) * wr, w.z + z); for (const z of [-0.8, 0.8]) { A.beam(P(a, z), P(b, z), 0.34, i % 2 ? 0xe58a5c : 0x6bb8b0); far.beam(V(w.x, cy, w.z + z), P(a, z), 0.16, 0x8f98b0); } const c = P(a, 0); far.box(c.x, c.y - 1.2, c.z, 2.1, 1.9, 2, [0xd9604c, 0xf0c25a, 0x4f8fb0, 0x5aa07a][i % 4]); } for (const s of [-1, 1]) far.beam(V(w.x + s * 8, 0, w.z), V(w.x, cy, w.z), 0.8, 0x8f98b0); // 摩天輪
  }
  if (id === 'corn') { // 牆外就是玉米田，遠方有穀倉與農舍
    const g = new THREE.BufferGeometry(), P = [], C = [], tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); }; const gr = [0.36, 0.55, 0.2], gl = [0.5, 0.68, 0.26], y1 = [0.93, 0.78, 0.36];
    tri([-0.05, 0, 0], [0.05, 0, 0], [0, 2.9, 0], gr); tri([0, 0, -0.05], [0, 0, 0.05], [0, 2.9, 0], gr); for (let i = 0; i < 7; i++) { const a = i * 2.4, h = 0.55 + i * 0.3, r = 0.75 - i * 0.045, dx = Math.cos(a), dz = Math.sin(a); tri([-dz * 0.09, h, dx * 0.09], [dz * 0.09, h, -dx * 0.09], [dx * r, h + 0.42 - (i % 3) * 0.16, dz * r], i % 2 ? gr : gl); } tri([-0.13, 2.8, 0], [0.13, 2.8, 0], [0, 3.35, 0], y1); tri([0.06, 1.5, 0.1], [0.24, 1.5, -0.02], [0.2, 2, 0.05], y1);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); const N = g.attributes.normal.array; for (let i = 0; i < N.length; i += 3) { N[i] *= 0.3; N[i + 1] = 0.85; N[i + 2] = N[i + 2] * 0.3 + 0.35; }
    const spots = []; for (let o = 1; o < 44; o += o < 12 ? 1.05 : 2) for (let a = -47; a < 47; a += (o < 12 ? 0.62 : 1.15)) spots.push(at(Math.max(-52, a), o + random() * 0.5)); const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), spots.length), o = new THREE.Object3D(); spots.forEach((p, i) => { o.position.copy(p); o.rotation.y = random() * 6.28; o.scale.setScalar(0.9 + random() * 0.32); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.name = '玉米田'; m.computeBoundingSphere(); ctx.group.add(m);
    far.box(-62, 8, -205, 26, 16, 20, 0xa8443a); for (let i = 0; i < 2; i++) far.quad(V(-76, 16, i ? -194 : -216), V(-48, 16, i ? -194 : -216), V(-48, 25, -205), V(-76, 25, -205), 0x6b4a44); far.quad(V(-75, 16, -194.8), V(-49, 16, -194.8), V(-62, 25, -194.8), V(-62, 25, -194.8), 0xa8443a); far.box(-62, 5.5, -194.6, 8, 11, 0.4, 0xf0e4cc); far.add(new THREE.CylinderGeometry(4.4, 4.4, 24, 16).translate(-86, 12, -208), 0xb9c0c2); far.add(new THREE.SphereGeometry(4.4, 16, 8, 0, TAU, 0, Math.PI / 2).translate(-86, 24, -208), 0x98a2a6);
    far.box(66, 5, -198, 20, 10, 14, 0xf3ecdb); far.quad(V(54, 10, -190), V(78, 10, -190), V(78, 17, -198), V(54, 17, -198), 0x5c7484); far.box(66, 3.4, -190.8, 3, 6, 0.3, 0x7a5a3a); for (const x of [59, 73]) far.box(x, 6, -190.8, 2.6, 3, 0.3, 0x8fb4c4);
    for (let i = 0; i < 46; i++) { const a = -1.3 + random() * 2.6, r = 225 + random() * 40, x = Math.sin(a) * r, z = -30 - Math.cos(a) * r, h = 7 + random() * 7; far.add(new THREE.SphereGeometry(1, 8, 6).scale(h * 0.9, h, h * 0.9).translate(x, h * 0.75, z), mix(0x5c8a48, 0x86a85a, random())); } far.box(0, -0.5, -160, 640, 0.6, 420, 0x9fb35c);
  }
  if (id === 'cactus') { for (let i = 0; i < 34; i++) { const a = -1.5 + random() * 3, r = 158 + random() * 26, x = Math.sin(a) * r, z = -40 - Math.cos(a) * r, h = 5 + random() * 8, c = mix(0x4c7c4a, 0x7d9a56, random()); far.add(new THREE.CapsuleGeometry(1, h, 4, 8).translate(x, h / 2 + 0.8, z), c); for (const s of [-1, 1]) if (random() < 0.8) { const y = h * (0.35 + random() * 0.25); far.beam(V(x, y, z), V(x + s * 2.6, y, z), 1, c); far.add(new THREE.CapsuleGeometry(0.62, h * 0.32, 3, 7).translate(x + s * 2.6, y + h * 0.16 + 0.4, z), c); } } far.box(0, -0.5, -160, 640, 0.6, 420, 0xd6b487); }
  if (id === 'ivy') for (let i = -8; i <= 8; i++) { // 牆外整排公寓，屋頂也坐滿人
    const w = 13, x = i * 14.2, z = -168 + Math.abs(i) * 3.6, h = 15 + ((i * 7 + 80) % 5) * 1.7, c = [0xa4553f, 0xb98a62, 0x8d5a4a, 0xc4a27a][(i + 80) % 4], turn = -x * 0.0032; far.box(x, h / 2, z, w, h, 12, c, turn); far.box(x, h + 0.3, z, w + 0.6, 0.6, 12.6, dim(c, 0.7), turn); for (let r = 0; r < 4; r++) for (const o of [-4, 0, 4]) { far.box(x + o, 3.4 + r * 3.6, z + 6.15, 2, 2.1, 0.2, r % 2 ? 0x7f9fb0 : 0xe9d9a8, turn); far.box(x + o, 2.1 + r * 3.6, z + 6.2, 2.5, 0.3, 0.4, 0xe8dcc2, turn); } if (i % 2 === 0 && h < 22) for (let r = 0; r < 3; r++) { far.box(x, h + 1 + r * 1.1, z + 2 - r * 1.8, w * 0.86, 0.9, 1.7, 0x4b7a62, turn); for (let k = 0; k < 9; k++) if (random() < 0.8) { const px = x - 4.8 + k * 1.2, c2 = [0x3f68a0, 0xd0503e, 0xf0ead8, 0xe6b04a][(random() * 4) | 0]; far.box(px, h + 2 + r * 1.1, z + 2.1 - r * 1.8, 0.7, 0.9, 0.5, c2); far.add(new THREE.SphereGeometry(0.36, 6, 5).translate(px, h + 2.8 + r * 1.1, z + 2.1 - r * 1.8), 0xd8a27c); } } }
  if (id === 'monster') { // 高牆外的大招牌
    const s = V(-66, 0, -176); for (const x of [-9, 0, 9]) far.box(s.x + x, 15, s.z - 1, 1, 30, 1, 0x59636a); far.box(s.x, 36, s.z, 27, 17, 1, 0xf6f1e4, 0.28); far.add(new THREE.CylinderGeometry(6, 6, 0.6, 28).rotateX(Math.PI / 2).rotateY(0.28).translate(s.x + 0.4, 37.4, s.z + 0.8), 0xd9543f); far.add(new THREE.CylinderGeometry(4.4, 4.4, 0.7, 28).rotateX(Math.PI / 2).rotateY(0.28).translate(s.x + 0.45, 37.4, s.z + 0.95), 0xf6f1e4); far.add(new THREE.CylinderGeometry(2.6, 2.6, 0.8, 28).rotateX(Math.PI / 2).rotateY(0.28).translate(s.x + 0.5, 37.4, s.z + 1.1), 0xd9543f); far.box(s.x + 0.4, 29.4, s.z + 0.7, 21, 1.6, 0.3, 0x2f6a9a, 0.28); }
  if (id === 'volcano') { // 冒煙的火山與海
    const c = V(-34, 0, -286), seg = 28, R = [118, 84, 52, 28, 15], H = [0, 22, 50, 82, 98], pt = (j, i) => { const a = (i / seg) * TAU, k = 1 + 0.07 * Math.sin(a * 5 + j) + 0.05 * Math.sin(a * 11 + j * 2); return V(c.x + Math.cos(a) * R[j] * k, H[j] + (j === 4 ? 3 * Math.sin(a * 3) : 0), c.z + Math.sin(a) * R[j] * k); }; for (let j = 0; j < 4; j++) for (let i = 0; i < seg; i++) far.quad(pt(j, i + 1), pt(j, i), pt(j + 1, i), pt(j + 1, i + 1), mix([0x5f8a55, 0x6c7a55, 0x6d5b54, 0x5a4b4a][j], i % 2 ? 0xffffff : 0x000000, 0.05));
    for (const a of [1.2, 1.75, 2.05]) { let p0 = null; for (let k = 0; k <= 9; k++) { const t = k / 9, r = 15 + t ** 1.5 * 44, y = 98 - t ** 0.72 * 46, w = a + Math.sin(k * 1.3 + a * 5) * 0.06, p = V(c.x + Math.cos(w) * r, y + 1.5, c.z + Math.sin(w) * r + 1.5); if (p0) far.beam(p0, p, 2.3 - t * 0.9, k % 2 ? 0xe9713c : 0xf0954a); p0 = p; } }
    for (let i = 0; i < 13; i++) { const r = 7 + i * 1.5; far.add(new THREE.SphereGeometry(1, 10, 8).scale(r, r * 0.72, r).translate(c.x + i * 4.6 + Math.sin(i * 2) * 4, 106 + i * 5.4, c.z), mix(0x8d8481, 0xe6ddd6, i / 13)); }
    for (let i = 0; i < 26; i++) { const p = at(-14 + random() * 28, 9 + random() * 20), s = 0.8 + random() * 2; B.add(new THREE.DodecahedronGeometry(s, 0).scale(1, 0.7, 1).rotateY(random() * 6).translate(p.x, s * 0.35, p.z), mix(0x4c4341, 0x77675f, random())); } for (const g of [-11, -5, 6, 12]) { const p = at(g, 12, 0); A.add(new THREE.CylinderGeometry(1.5, 1.7, 0.16, 18).translate(p.x, 0.14, p.z), 0xe9793f); B.add(new THREE.TorusGeometry(1.75, 0.4, 6, 16).rotateX(Math.PI / 2).translate(p.x, 0.2, p.z), 0x54494a); }
  }
  if (id === 'canyon') for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const p = at(s * (27 + random() * 18), 5 + random() * 17), h = 1.2 + random() * 5; B.add(new THREE.DodecahedronGeometry(1, 0).scale(1.4 + random() * 2.4, h, 1.4 + random() * 2).rotateY(random() * 6).translate(p.x, h * 0.45, p.z), mix(0xb4583a, 0xdc9560, random())); }
  if (id === 'mountain') { for (let i = 0; i < 34; i++) { const g = -20 + random() * 40, p = at(g, 9 + random() * 15), h = 5 + random() * 6; B.add(new THREE.CylinderGeometry(0.35, 0.5, h * 0.3, 6).translate(p.x, h * 0.15, p.z), 0x5d4433); for (let k = 0; k < 3; k++) B.add(new THREE.ConeGeometry(2.3 - k * 0.55, h * 0.42, 7).translate(p.x, h * (0.36 + k * 0.24), p.z), theme.snow ? 0xd5e2e2 : mix(0x2f6a45, 0x4b8a55, random())); } for (let i = 0; i < 20; i++) { const p = at(-17 + random() * 34, 3 + random() * 6), s = 0.6 + random() * 1.4; B.add(new THREE.DodecahedronGeometry(s, 0).translate(p.x, s * 0.4, p.z), mix(0x8c8a84, 0xb7b2a8, random())); } }
  if (L.board && L.board[0] !== 0) { // 記分板不在中間時，中外野留一塊深色背景讓打者看清楚球
    const n = 7; for (let i = -n; i < n; i++) B.quad(at(i * 1.25, 1.2, 0), at((i + 1) * 1.25, 1.2, 0), at((i + 1) * 1.25, 1.2, 8.4), at(i * 1.25, 1.2, 8.4), dim(theme.wall, i % 2 ? 0.52 : 0.58)); for (let i = -n; i < n; i++) B.beam(at(i * 1.25, 1.2, 8.5), at((i + 1) * 1.25, 1.2, 8.5), 0.3, theme.trim); }
}

// 上層看台頂端的裝飾：白色拱形飾邊、遮陽棚
export function deckTrim(ctx, id, theme, section, mid, infield) {
  const L = LAYOUT[id] || {}, B = ctx.building;
  if (L.frieze) { const [a, b] = section(8.95, 14.2), n = 6; for (let i = 0; i < n; i++) { const p = a.clone().lerp(b, i / n), q = a.clone().lerp(b, (i + 1) / n), m = p.clone().lerp(q, 0.5); B.quad(p.clone().setY(13.2), q.clone().setY(13.2), q.clone().setY(15.2), p.clone().setY(15.2), 0xf6f3ea); B.quad(p.clone().setY(11.7), p.clone().lerp(q, 0.25).setY(12.5), p.clone().lerp(q, 0.25).setY(13.2), p.clone().setY(13.2), 0xe9e5d9); B.quad(p.clone().lerp(q, 0.75).setY(12.5), q.clone().setY(11.7), q.clone().setY(13.2), p.clone().lerp(q, 0.75).setY(13.2), 0xe9e5d9); } }
  if (L.roof && infield && Math.abs(mid.x) > 27) { const [a, b] = section(7.6, 18.6), [c, d] = section(17.4, 16.6); B.quad(a, b, d, c, L.roof); B.quad(c.clone().setY(16.35), d.clone().setY(16.35), b.clone().setY(18.35), a.clone().setY(18.35), dim(L.roof, 0.62)); B.slab(a, b, 18.4, 0.5, 0.3, theme.trim); const [e] = section(16, 0); B.beam(e.clone().setY(9), e.clone().setY(17), 0.4, dim(L.roof, 0.7)); }
}
