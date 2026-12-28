// 換局啦啦隊：在看台的舞台上表演，走進觀眾席擊掌，最後帶全場舉毛巾。隊形與運鏡都由時間決定。
import * as THREE from 'three';
import { STAGE } from './stadium.js';
export const CHEER_T = 7.4, SQUAD = 9, BEAT = 60 / 132;
const ease = u => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); }, CUT = [2.5, 4.7];
// 走進觀眾席的四個人：[左右, 第幾排]
const AISLE = [[-4.05, 4], [4.05, 4], [-4.05, 5.0], [4.05, 5.0]];
export function cheerFrame(s, v, dt) {
  const side = s.side === 1 ? 1 : -1, S = STAGE, nx = S.nx * side, nz = S.nz, rx = nz, rz = -nx, t = s.t; // n=往看台上方，r=面向球場時的左手邊
  const at = (lat, depth, y) => ({ x: S.x * side + nx * depth + rx * lat, y, z: S.z + nz * depth + rz * lat }), out = Math.atan2(-nx, -nz), e = [], big = t > CUT[1];
  for (let i = 0; i < SQUAD; i++) {
    const row = i > 4, base = { k: 'd' + s.side + i, s: s.side, pid: 'cheer' + i, role: 'd', row: i };
    if (!row) { const p = at((i - 2) * 1.3, big ? 0.75 + Math.abs(i - 2) * 0.3 : 0.7 + (i % 2) * 0.75, S.y); e.push({ ...base, ...p, r: out, a: big ? 'twave' : 'dance', t: big ? t : t + i * 0.02, tw: big ? 'span' : null }); continue; }
    const [lat, n] = AISLE[i - 5], p = at(lat, n * S.tread + 0.36, S.floor + n * S.rise), g = Math.sign(lat), face = Math.atan2(-g * rx, -g * rz); // 面向旁邊的觀眾
    e.push({ ...base, ...p, r: big ? out : t < CUT[0] ? out : face, a: big || t < CUT[0] ? 'tspin' : 'five', t: t + i * 0.13, tw: big || t < CUT[0] ? 'spin' : null });
  }
  // 運鏡：舞台近景橫移 → 走道擊掌 → 整區舉毛巾
  const V = q => new THREE.Vector3(q.x, q.y, q.z), k = t < CUT[0] ? 0 : t < CUT[1] ? 1 : 2, u = Math.min(1.15, k === 0 ? t / CUT[0] : k === 1 ? (t - CUT[0]) / (CUT[1] - CUT[0]) : (t - CUT[1]) / (CHEER_T - CUT[1]));
  if (k === 0) { const lat = -3.1 + u * 3.6; v.foc?.set(8, 22, 0.6, 0); v.setCam(V(at(lat, -5.6, 3.5)), V(at(lat * 0.4, 1, S.y + 1.05)), 46); }
  else if (k === 1) { v.foc?.set(6, 16, 0.6, 0); v.setCam(V(at(0.9 + u * 0.4, 1.5 + u * 0.15, 5.5)), V(at(3.75, 4.6, 4.15)), 42); }
  else { v.foc?.set(16, 40, 0.4, 0); v.setCam(V(at(2.6 - u * 3.4, -10.4 + ease(u) * 1.5, 5.4)), V(at(0.3 - u * 0.5, 2.2, 3.7)), 44); }
  if (t > CUT[0] - 0.5) v.stad.wave?.(1);
  return { b: { x: 0, y: -6, z: 0 }, hold: null, hand: 0, e, ph: 'show', tr: 0, col: '#fff', t, at: at(0, -1.5, 4.6) };
}
// 啦啦隊手上的毛巾：兩手拉直，或單手轉圈
const N = 10;
export class Towels {
  constructor(scene) { this.scene = scene; this.L = []; this.tex = new Map(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); }
  map(team) {
    const key = team.id || team.abbr; let t = this.tex.get(key); if (t) return t; const c = document.createElement('canvas'); c.width = 512; c.height = 144; const g = c.getContext('2d'), C = team.colors; g.fillStyle = C.p; g.fillRect(0, 0, 512, 144); g.fillStyle = '#f6f2e8'; g.fillRect(0, 0, 512, 14); g.fillRect(0, 130, 512, 14); g.font = '900 74px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.45)'; const w = Math.min(440, g.measureText(team.name).width); g.strokeText(team.name, 256, 75, 440); g.fillStyle = '#fff'; g.fillText(team.name, 256, 75, 440); void w;
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.tex.set(key, t); return t;
  }
  one(i) {
    if (this.L[i]) return this.L[i]; const g = new THREE.BufferGeometry(), uv = [], ix = []; for (let j = 0; j <= N; j++) { uv.push(j / N, 1, j / N, 0); if (j < N) ix.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 2, j * 2 + 1, j * 2 + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: '#e9e6e0' })); m.material.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', `\n#ifdef USE_MAP\n vec2 tuv = gl_FrontFacing ? vMapUv : vec2(1. - vMapUv.x, vMapUv.y); diffuseColor *= texture2D(map, tuv);\n#endif\n`); }; m.frustumCulled = false; m.visible = false; this.scene.add(m); return (this.L[i] = m);
  }
  update(F, chars, teams) {
    let n = 0; for (const e of F.e) {
      if (!e.tw) continue; const c = chars.get(e.k + e.role), T = teams[e.s]; if (!c || !T) continue; const m = this.one(n++), P = m.geometry.attributes.position, tx = this.map(T); if (m.material.map !== tx) { m.material.map = tx; m.material.needsUpdate = true; } m.visible = true; c.group.updateMatrixWorld(true); c.hand('R', this.a); c.hand('L', this.b); const A = this.a, B = this.b, t = e.t;
      for (let j = 0; j <= N; j++) {
        const u = j / N; let x, y, z, dx = 0, dy = -0.27, dz = 0;
        if (e.tw === 'span') { const q = Math.sin(u * Math.PI); x = A.x + (B.x - A.x) * u; y = A.y + (B.y - A.y) * u + 0.33 - q * 0.05 + Math.sin(u * 9 - t * 11) * 0.018 * q; z = A.z + (B.z - A.z) * u; const f = Math.sin(u * 7 - t * 9) * 0.05 * q; dx = Math.sin(e.r) * f; dz = Math.cos(e.r) * f; }
        else { const a = e.r + t * 11 - u * 1.9, r = 0.06 + u * 0.62; x = A.x + Math.sin(a) * r; z = A.z + Math.cos(a) * r; y = A.y + 0.1 + Math.sin(u * 5 - t * 13) * 0.05 * u + u * 0.06; dy = -0.23; dx = Math.sin(a) * 0.05; dz = Math.cos(a) * 0.05; }
        P.setXYZ(j * 2, x, y, z); P.setXYZ(j * 2 + 1, x + dx, y + dy, z + dz);
      }
      P.needsUpdate = true;
    }
    for (let i = n; i < this.L.length; i++) this.L[i].visible = false;
  }
}
