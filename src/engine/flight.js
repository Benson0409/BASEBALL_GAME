import { fenceDist, fenceH, fenceNormal, airDrag, angOf, isFair, standOff, standY, NET } from './field.js';
export const HZ = 60, DT = 1 / HZ;
// 空氣阻力刻意調低、重力略加重：球到後段仍有速度，距離與真實相近但飛得更俐落
const G = 11.6, DRAG = 0.0031, KL = 0.0011;

// 自由球軌跡預先算好；守備 AI 與畫面都讀同一份
export function flyPath(p0, v0, { spin = 0, sec = 11, batted = false, env = null } = {}) {
  let { x, y, z } = p0, [vx, vy, vz] = v0;
  const pts = [], n = Math.round(sec * HZ);
  const r = { pts, bounce: -1, wall: -1, hr: -1, grd: false, rest: n, stand: -1, fair: null, foulAt: -1, dist: 0, land: null, apex: y, spd: [] };
  let rolling = false, bounces = 0; const wx = env ? env.x * 0.55 : 0, wz = env ? env.z * 0.55 : 0, RF = env?.roll || 1, KP = env?.keep || 1, GR = G * (env?.g || 1), KD = DRAG * (batted ? airDrag() : 1);
  for (let i = 0; i <= n; i++) {
    pts.push(x, y, z); const sp = Math.hypot(vx, vy, vz); r.spd.push(sp); if (y > r.apex) r.apex = y;
    if (r.hr >= 0 && y < 0.1) { r.rest = i; break; }
    if (rolling) {
      const h = Math.hypot(vx, vz), d = (h > 14 ? 2.6 : 2.1) * RF * DT; if (h <= d) { r.rest = i; if (batted && r.fair === null) { r.fair = isFair(x, z); if (!r.fair) r.foulAt = i; } break; }
      vx -= (vx / h) * d; vz -= (vz / h) * d;
    } else {
      const h = Math.hypot(vx, vz) || 1e-6;
      const k = Math.min(1, Math.max(0, y / 9)), rx = vx - wx * k, rz = vz - wz * k, rs = Math.hypot(rx, vy, rz); // 風越高越強
      const ax = -KD * rs * rx - spin * KL * sp * vy * (vx / h), az = -KD * rs * rz - spin * KL * sp * vy * (vz / h);
      const ay = -GR - KD * rs * vy + spin * KL * sp * h;
      vx += ax * DT; vy += ay * DT; vz += az * DT;
    }
    const px = x, pz = z; x += vx * DT; y += vy * DT; z += vz * DT;
    if (!rolling && y <= 0.05) {
      y = 0.05; bounces++;
      if (r.bounce < 0) { r.bounce = i + 1; r.land = { x, z }; r.dist = Math.hypot(x, z); }
      if (batted && r.fair === null && (z > 0.5 || Math.abs(x) > -z + 4)) { r.fair = false; r.foulAt = i + 1; }
      if (batted && r.fair === null && Math.hypot(x, z) > 27.4) { r.fair = isFair(x, z); if (!r.fair) r.foulAt = i + 1; }
      const keep = (bounces > 1 ? 0.94 : Math.abs(vy) > 14 ? 0.74 : 0.86) * KP; vy = Math.abs(vy) * 0.42; vx *= keep; vz *= keep; if (vy < 1.1) { rolling = true; vy = 0; }
    }
    if (batted && r.fair !== true && r.hr < 0 && Math.abs(x) > -z + 2) { // 界外：本壘後方護網與看台
      if (z > NET.z && pz <= NET.z && y < NET.y && Math.abs(x) < NET.x) { z = NET.z - 0.1; vz *= -0.12; vx *= 0.3; vy *= 0.4; }
      const off = standOff(x, z);
      if (off > 0) {
        if (y < 1.7 && off < 0.9) { x = px; z = pz; vx *= -0.3; vz *= -0.3; } // 看台前的矮牆
        else if (y <= standY(off)) { pts.push(x, y, z); r.spd.push(sp); r.stand = r.rest = i + 1; r.fair = false; if (r.foulAt < 0) r.foulAt = i + 1; if (r.bounce < 0) { r.bounce = i + 1; r.land = { x, z }; r.dist = Math.hypot(x, z); } break; }
      }
    }
    if (batted && r.fair === null && bounces > 0 && Math.hypot(x, z) > 27.4) { r.fair = isFair(x, z); if (!r.fair) r.foulAt = i + 1; }
    const d = Math.hypot(x, z);
    if (r.hr < 0 && z < 0 && (Math.abs(x) <= -z * 1.02 || r.fair)) { // 界內球滾進界外角落時同樣有牆
      const f = fenceDist(angOf(x, z));
      if (d >= f) {
        if (y > fenceH(angOf(x, z))) { r.hr = i + 1; r.hrY = y; if (bounces) r.grd = true; else { r.fair = isFair(x, z) || !!r.fair; if (!r.fair) { r.hr = -1; r.foulAt = i + 1; } } }
        else { if (r.wall < 0) r.wall = i + 1; let { x: nx, z: nz } = fenceNormal(angOf(x, z)), vn = vx * nx + vz * nz; if (vn <= 0) { nx = x / d; nz = z / d; vn = vx * nx + vz * nz; } if (vn > 0) { vx -= 1.4 * vn * nx; vz -= 1.4 * vn * nz; vx *= 0.7; vz *= 0.7; } x = px; z = pz; }
      }
    } else if (r.hr < 0 && z < -5 && (Math.abs(x) - -z) > 16) { vx *= 0.9; vz *= 0.9; } // 界外看台
  }
  if (r.hr >= 0 && !r.grd) { // 估計落點距離
    const i = pts.length / 3 - 1; r.dist = Math.hypot(pts[i * 3], pts[i * 3 + 2]);
  }
  if (batted && r.fair === null) r.fair = isFair(x, z);
  r.n = pts.length / 3;
  return r;
}
export const at = (r, i, o = {}) => { i = Math.max(0, Math.min(r.n - 1, i)) * 3; o.x = r.pts[i]; o.y = r.pts[i + 1]; o.z = r.pts[i + 2]; return o; };
