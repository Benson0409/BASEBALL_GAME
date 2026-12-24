// 大頭卡通球員：單一 SkinnedMesh + 描邊，四肢以兩段式 IK 擺姿勢。
import { CELE } from './celebrate.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import LOOKS from '../data/looks.json' with { type: 'json' };
import castClips from './cast-clips.json' with { type: 'json' };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const B = { hip: 0, chest: 1, head: 2, uaL: 3, faL: 4, uaR: 5, faR: 6, thL: 7, shL: 8, ftL: 9, thR: 10, shR: 11, ftR: 12, bat: 13 };
const ARM = 0.25, LEG = 0.31, SH = [0.235, 0.36, 0], HIPX = 0.11;
const SKIN = { a: ['#f3cba4', '#eebd92', '#e2ab7e', '#d59c6e'], m: ['#f3cba4', '#e2ab7e', '#c98d5f', '#a56b43', '#7d4d30', '#5f3a26'] };
const HAIR = ['#1b1512', '#2a1d16', '#3a261a', '#5a3b22', '#8a6234'];
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// 角色材質：頂點色 + 每頂點粗糙度，布料帶細織紋，邊緣光讓角色從草地上跳出來
const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.55 });
bodyMat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSurf; varying vec2 vSurf; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vRest = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSurf; varying vec3 vRest;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      { float px = fwidth(vRest.y) * 260.0; float cl = max(vSurf.y, 0.0), hr = max(-vSurf.y, 0.0); if (hr > 0.0) { float a = atan(vRest.x, vRest.z + 0.02) * 46.0 + sin(vRest.y * 38.0) * 1.3; float st = sin(a) * 0.6 + sin(a * 2.3 + vRest.y * 60.0) * 0.4; diffuseColor.rgb *= 1.0 + hr * 0.13 * st * clamp(1.0 - px * 0.5, 0.0, 1.0); } float weave = sin(vRest.y * 520.0) * sin((vRest.x + vRest.z) * 520.0); diffuseColor.rgb *= 1.0 + cl * 0.055 * weave * clamp(1.0 - px, 0.0, 1.0);
        float fold = sin(vRest.y * 34.0 + sin(vRest.x * 21.0 + vRest.z * 13.0) * 1.6); diffuseColor.rgb *= 1.0 - cl * 0.05 * smoothstep(0.35, 1.0, fold); }`)
    .replace('#include <opaque_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); outgoingLight += diffuseColor.rgb * rim * (0.12 + 0.14 * clamp(normal.y, 0.0, 1.0));
      #include <opaque_fragment>`);
};
const lineMat = new THREE.MeshBasicMaterial({ color: '#1a1f28', side: THREE.BackSide });
export const lineW = { value: 0.0095 }; // 描邊粗細；大頭特寫時改細
lineMat.onBeforeCompile = s => { s.uniforms.lineW = lineW; s.vertexShader = 'uniform float lineW;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * lineW;'); };

const cache = {}; let HI = true; // HI：近景用的高細節
const n2 = (h, l) => (HI ? h : l);
const G = {
  sph: (r, w = 12, h = 8) => { const q = HI === 2 ? 3.4 : 1.6; w = n2(Math.round(w * q), w); h = n2(Math.round(h * q), h); return (cache[`s${r}${w},${h}`] ||= new THREE.SphereGeometry(r, w, h)); },
  cap: (r, l) => { const a = n2(HI === 2 ? 12 : 6, 3), b = n2(HI === 2 ? 36 : 16, 9); return (cache[`c${r}${l},${a}`] ||= new THREE.CapsuleGeometry(r, l, a, b)); },
  cyl: (a, b, h, n = 12) => { n = n2(Math.round(n * (HI === 2 ? 4 : 1.7)), n); return (cache[`y${a}${b}${h},${n}`] ||= new THREE.CylinderGeometry(a, b, h, n)); },
  dome: r => (cache[`d${r}${HI}`] ||= new THREE.SphereGeometry(r, n2(HI === 2 ? 80 : 30, 18), n2(HI === 2 ? 36 : 14, 8), 0, Math.PI * 2, 0, Math.PI * 0.52)),
  tor: (r, t, arc = Math.PI * 2) => (cache[`t${r}${t}${arc}${HI}`] ||= new THREE.TorusGeometry(r, t, n2(HI === 2 ? 14 : 8, 5), n2(HI === 2 ? 80 : 28, 14), arc)),
  // 帽簷：前緣微彎的薄片
  brim: () => (cache[`b${HI}`] ||= (() => { const g = new THREE.CylinderGeometry(0.2, 0.2, 0.018, n2(HI === 2 ? 90 : 32, 18), 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) - x * x * 1.25); } g.computeVertexNormals(); return g; })()),
  // 百褶裙
  skirt: () => (cache[`k${HI}`] ||= (() => { const n = 56, g = new THREE.CylinderGeometry(0.19, 0.31, 0.21, n, 3, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 14) * 0.05 * (0.5 - y / 0.21); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g; })()),
  pom: () => (cache.pom ||= (() => { const g = new THREE.IcosahedronGeometry(0.15, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.26 * Math.abs(Math.sin(x * 71 + y * 47) * Math.cos(z * 63 - y * 39)); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; })()),
};
// 材質代號 → [粗糙度, 布紋強度]
const MAT = { cloth: [0.86, 1], skin: [0.58, 0], hair: [0.62, -1], gloss: [0.2, 0], leather: [0.5, 0], eye: [0.12, 0], metal: [0.28, 0], rubber: [0.8, 0], wood: [0.34, 0] };
class Builder {
  constructor() { this.g = []; this.m = 'cloth'; this.soft = null; }
  add(geo, bone, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], mat = this.m) {
    const src = geo.index ? geo : geo.clone(), g = geo.index ? geo.clone() : src; g.deleteAttribute('uv'); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scl)));
    const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), sf = new Float32Array(n * 2), S = MAT[mat];
    for (let i = 0; i < n; i++) { c.toArray(col, i * 3); si[i * 4] = bone; sw[i * 4] = 1; sf[i * 2] = S[0]; sf[i * 2 + 1] = S[1]; if (this.soft && bone === 2) { const k = Math.min(this.soft[2], Math.max(0, (this.soft[0] - (g.attributes.position.getY(i) - BIND[2].y)) / this.soft[1])); si[i * 4 + 1] = 1; sw[i * 4] = 1 - k; sw[i * 4 + 1] = k; } }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('aSurf', new THREE.BufferAttribute(sf, 2)); this.g.push(g);
  }
  use(m) { this.m = m; return this; }
  build() { const m = mergeGeometries(this.g); this.g.forEach(g => g.dispose()); return m; }
}
// 綁定姿勢下各骨骼的世界座標
const BIND = [V(0, 0.66, 0), V(0, 0.76, 0), V(0, 1.2, 0), V(0.235, 1.12, 0), V(0.235, 0.87, 0), V(-0.235, 1.12, 0), V(-0.235, 0.87, 0), V(0.11, 0.66, 0), V(0.11, 0.35, 0), V(0.11, 0.04, 0), V(-0.11, 0.66, 0), V(-0.11, 0.35, 0), V(-0.11, 0.04, 0), V(0, 0, 0)];
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11, -1];

// 客隊球衣一律深色、主隊一律白色系，兩隊顏色再接近也分得出來
export function roadKit(c) { const L = lum(c.p), j = L <= 0.205 ? mix(c.p, '#0a0f18', 0.28) : lum(c.s) <= 0.1 ? mix(c.s, '#3a4456', 0.25) : mix(c.p, '#0a0f18', 0.62); return { jersey: mix(j, '#8f99a6', 0.05), ink: L > 0.3 ? c.p : '#f7f3e8' }; }
function buildGeometry({ colors, role, look, lefty, home, hi = true }) {
  HI = hi; const b = new Builder(), at = (i, x, y, z) => [BIND[i].x + x, BIND[i].y + y, BIND[i].z + z], dance = role === 'd', bat = role === 'b', run = role === 'r', helm = bat || run, PI = Math.PI;
  const road = roadKit(colors), jersey = dance || role === 'u' || role === 'a' ? colors.p : home ? '#efebe0' : road.jersey, sleeve = colors.p, pants = role === 'a' ? mix(colors.p, '#000000', 0.25) : role === 'u' ? '#8d949e' : home ? '#ece8dc' : '#9da5af', acc = role === 'a' ? mix(colors.p, '#000000', 0.25) : dance ? (colors.p === '#ffffff' ? '#1d2430' : '#f7f3e8') : role === 'u' ? '#f7f3e8' : home ? colors.p : road.ink, cap = colors.p, brim = lum(colors.s) > 0.93 ? colors.p : colors.s;
  const w = look.wide, skin = look.skin, shade = mix(skin, '#8a3c22', 0.2), RX = 0.2146 * w, RZ = 0.1702 * w;
  // ---- 軀幹 ----
  b.use('cloth'); b.add(G.cap(0.185, 0.2), 1, jersey, at(1, 0, 0.17, 0), [0, 0, 0], [1.16 * w, 1.02, 0.92 * w]); if (look.belly) { b.add(G.sph(0.17, 16, 12), 1, jersey, at(1, 0, 0.062, 0.03), [0, 0, 0], [1.14 * w, 0.62, 0.9 + look.belly * 0.14]); b.add(G.cap(0.012, 0.09), 1, acc, at(1, 0, 0.062, 0.031 + 0.17 * (0.9 + look.belly * 0.14)), [0, 0, 0], [1.1, 1, 0.5]); }
  if (!dance) {
    b.add(G.sph(0.19), 0, pants, at(0, 0, 0, 0), [0, 0, 0], [1.1 * w, 0.72, 0.95 * w]);
    b.add(G.cap(0.012, 0.32), 1, acc, at(1, 0, 0.17, RZ + 0.001), [0.02, 0, 0], [1.1, 1, 0.5]);
    if (hi) for (let i = 0; i < 4; i++) b.add(G.sph(0.0115, 6, 4), 1, '#f8f4e6', at(1, 0, 0.04 + i * 0.083, RZ + 0.0075 - (i === 3 ? 0.006 : 0)), [0, 0, 0], [1, 1, 0.5], 'gloss');
    b.add(G.tor(0.092, 0.013), 1, acc, at(1, 0, 0.402, 0.004), [PI / 2 - 0.12, 0, 0], [1.02, 1, 1]);
    b.add(G.cyl(0.198, 0.198, 0.045, 16), 0, '#20242c', at(0, 0, 0.1, 0), [0, 0, 0], [1.1 * w, 1, 0.94 * w], 'leather');
    b.add(G.sph(0.028, 8, 6), 0, '#d8b04a', at(0, 0, 0.1, 0.186 * w), [0, 0, 0], [1.2, 0.8, 0.5], 'metal');
    if (hi) for (const a of [0.55, 1.35, 2.4, 3.88, 4.93, 5.73]) b.add(G.cap(0.009, 0.045), 0, pants, at(0, Math.sin(a) * 0.222 * w, 0.1, Math.cos(a) * 0.19 * w), [0, a, 0], [1.2, 1, 0.8]);
  } else { // 啦啦隊：背心、百褶裙與安全褲
    b.add(G.sph(0.185), 0, '#23262f', at(0, 0, -0.02, 0), [0, 0, 0], [1.02 * w, 0.72, 0.92 * w]); b.add(G.skirt(), 0, colors.s === '#ffffff' || lum(colors.s) > 0.9 ? '#ffffff' : colors.s, at(0, 0, -0.005, 0), [0, 0, 0], [1.03 * w, 1, 0.94 * w]);
    b.add(G.cyl(0.194, 0.198, 0.05, 20), 0, colors.p, at(0, 0, 0.1, 0), [0, 0, 0], [1.05 * w, 1, 0.92 * w]); b.add(G.tor(0.1, 0.014), 1, '#ffffff', at(1, 0, 0.392, 0.004), [PI / 2 - 0.15, 0, 0]);
    b.add(G.tor(0.184, 0.012), 1, '#ffffff', at(1, 0, 0.1, 0), [PI / 2, 0, 0], [1.155 * w, 0.925 * w, 1]);
  }
  if (role === 'a') { b.use('cloth'); b.add(G.sph(0.1, 14, 10), 1, '#fbf8ef', at(1, 0, 0.27, RZ - 0.052), [0.1, 0, 0], [0.78, 1.5, 0.66]); for (const s of [1, -1]) { b.add(G.cap(0.03, 0.17), 1, mix(colors.p, '#ffffff', 0.14), at(1, s * 0.066, 0.25, RZ + 0.004), [0.08, 0, s * -0.3], [1.15, 1, 0.42]); b.add(G.cap(0.024, 0.035), 1, '#fbf8ef', at(1, s * 0.045, 0.385, 0.092), [0.5, 0, s * 0.85], [1, 1, 0.5]); } b.add(G.sph(0.026, 10, 8), 1, colors.s, at(1, 0, 0.365, 0.118), [0, 0, 0], [1.1, 0.95, 0.8]); b.add(G.cap(0.022, 0.15), 1, colors.s, at(1, 0, 0.25, RZ + 0.012), [0.14, 0, 0], [1.1, 1, 0.45]); }
  b.use('skin'); b.add(G.cyl(0.075, 0.085, 0.1, 10), 1, skin, at(1, 0, 0.42, 0));
  // ---- 頭 ----
  const cast = role === 'a', fem = dance || !!look.fem; const fc = fem ? 0 : look.face ?? 0; b.add(G.sph(0.262, 20, 14), 2, skin, at(2, 0, 0.215, 0.005), [0, 0, 0], [1.02 + fc * 0.035, 0.97, 0.98]); if (!fem) { b.add(G.sph(0.1, 12, 8), 2, skin, at(2, 0, 0.05 - look.chin * 0.02, 0.115), [0, 0, 0], [1.3 + fc * 0.35, 0.6 + look.chin * 0.22, 1]); if (fc > 0.5 && look.beard < 4) for (const s of [1, -1]) b.add(G.sph(0.15, 16, 12), 2, skin, at(2, s * 0.098, 0.118, 0.05), [0, 0, 0], [0.94 + fc * 0.16, 0.88, 0.98]); }
  const ey = fem ? 1.14 : 1;
  for (const s of [1, -1]) {
    b.add(G.sph(0.055, 8, 6), 2, skin, at(2, s * 0.262, 0.19, -0.005), [0, 0, 0], [0.55, 1, 0.8]); if (hi) b.add(G.sph(0.034, 8, 6), 2, shade, at(2, s * 0.28, 0.19, 0.008), [0, 0, 0], [0.35, 1, 0.75]);
    b.add(G.sph(0.056, 12, 10), 2, '#ffffff', at(2, s * 0.092, 0.225, 0.226), [0, s * 0.3, 0], [0.88 * ey, 1.15 * ey, 0.42], 'eye');
    b.add(G.sph(0.036, 10, 8), 2, look.iris, at(2, s * 0.087, 0.221, 0.2435), [0, s * 0.3, 0], [0.9 * ey, 1.18 * ey, 0.36], 'eye'); b.add(G.sph(0.022, 8, 6), 2, '#120e0c', at(2, s * 0.0855, 0.22, 0.2545), [0, s * 0.3, 0], [0.95 * ey, 1.2 * ey, 0.3], 'eye');
    b.add(G.sph(0.0105, 6, 4), 2, '#ffffff', at(2, s * 0.086 + 0.012, 0.242, 0.262), [0, 0, 0], [1, 1, 0.6], 'eye');
    if (look.fierce) { b.add(G.sph(0.064, 14, 10), 2, skin, at(2, s * 0.098, 0.28, 0.211), [0.1, s * 0.3, s * 0.34], [1.1, 0.5, 0.6]); b.add(G.cap(0.013, 0.088), 2, '#1a0f0c', at(2, s * 0.092, 0.257, 0.259), [0, s * 0.34, PI / 2 + s * 0.34], [0.6, 1, 0.7]); }
    else b.add(G.cap(0.0085, 0.082), 2, fem ? '#1a1412' : mix(shade, '#2a1712', 0.55), at(2, s * 0.094, 0.224 + 0.062 * ey, 0.24), [0, s * 0.34, PI / 2 + s * 0.08], [fem ? 1.4 : 1, 1, 1]); // 上眼線
    b.use('hair').add(G.cap(0.0135, 0.072), 2, look.hair, look.fierce ? at(2, s * 0.096, 0.268, 0.266) : at(2, s * 0.092, fem ? 0.322 : 0.297, fem ? 0.23 : 0.237), [0, fem ? 0 : s * 0.3, PI / 2 + s * (look.fierce ? 0.34 : fem ? look.brow : look.brow * 0.55 - 0.06)], look.fierce ? [1.45, 1.15, 1.2] : [fem ? 0.7 : 1.2 * look.bw, fem ? 1 : 0.86, 1]); b.use('skin');
    b.add(G.sph(0.035, 8, 6), 2, mix(skin, '#ff7a6c', fem ? 0.38 : 0.3), at(2, s * 0.16, 0.135, 0.19), [0, s * 0.6, 0], [1, 0.65, 0.35]);
    if (!fem && !look.fierce && look.eye && !(look.eye === 2 && look.black)) b.add(G.sph(0.0625, 12, 9), 2, skin, at(2, s * 0.095, look.eye === 1 ? 0.272 : 0.17, 0.214), [0, s * 0.3, s * (look.eye === 1 ? -0.16 : 0)], [1, look.eye === 1 ? 0.62 : 0.42, 0.58]);
    if (look.black && !fem) b.add(G.cap(0.013, 0.045), 2, '#1b1a1c', at(2, s * 0.112, 0.163, 0.236), [0.1, s * 0.4, PI / 2 + s * 0.12], [1, 1, 0.35]);
  }
  b.add(G.sph(0.034, 10, 8), 2, mix(skin, '#b0532f', 0.18), at(2, 0, 0.165, 0.262), [0, 0, 0], fem ? [0.6, 0.5, 0.6] : [[1.05, 0.85, 0.9], [0.82, 1.08, 1.05], [1.32, 0.86, 0.92], [0.86, 0.76, 0.75]][look.nose]);
  if (fem) { b.add(new THREE.SphereGeometry(0.05, 18, 8, 0, PI * 2, PI / 2, PI / 2), 2, '#a03338', at(2, 0, 0.123, 0.231), [0.16, 0, 0], [1.05, 0.82, 0.36]); b.add(new THREE.SphereGeometry(0.046, 18, 4, 0, PI * 2, PI / 2, PI * 0.13), 2, '#ffffff', at(2, 0, 0.123, 0.234), [0.16, 0, 0], [1.05, 0.82, 0.37], 'eye'); for (const s of [1, -1]) b.add(G.sph(0.008, 6, 4), 2, shade, at(2, s * 0.057, 0.125, 0.229)); }
  else if (look.fierce) { b.add(G.sph(0.072, 18, 12), 2, '#4a1210', at(2, 0, 0.07, 0.212), [0.25, 0, 0], [1.25, 0.86, 0.5]); b.add(G.sph(0.046, 12, 8), 2, '#d9605c', at(2, 0, 0.04, 0.232), [0.3, 0, 0], [1.1, 0.55, 0.4]); b.add(G.sph(0.066, 16, 8), 2, '#ffffff', at(2, 0, 0.112, 0.222), [0.25, 0, 0], [1.12, 0.24, 0.5], 'eye'); b.add(G.sph(0.05, 12, 6), 2, '#ffffff', at(2, 0, 0.022, 0.217), [0.3, 0, 0], [1.02, 0.2, 0.45], 'eye'); }
  else if (look.mouth) b.add(G.cap(0.011, 0.075), 2, '#5a231b', at(2, 0, 0.092, 0.238), [0.2, 0, PI / 2 + 0.06]);
  else { b.add(G.sph(0.045, 10, 6), 2, '#6b231d', at(2, 0, 0.093, 0.224), [0.3, 0, 0], [1.15, 0.5, 0.4]); b.add(G.sph(0.036, 8, 5), 2, '#ffffff', at(2, 0, 0.104, 0.231), [0.3, 0, 0], [1.1, 0.2, 0.4], 'eye'); }
  b.use('hair'); if (!fem) {
    const H = look.hair, H2 = mix(H, '#ffffff', 0.05), F = look.beard, up = look.fierce ? -0.045 : 0;
    if (F === 1) b.use('skin').add(G.sph(0.236, 18, 12), 2, mix(skin, H, 0.3), at(2, 0, 0.128, 0.0165), [0, 0, 0], [1.005, 0.72, 0.935]), b.use('hair'); // 鬍渣
    if (F >= 4) { // 落腮鬍
      b.add(G.sph(0.235, 18, 12), 2, H, at(2, 0, 0.112, 0.02), [0, 0, 0], [1.0 + (look.face || 0) * 0.04, 0.76, 0.93]); for (const s of [1, -1]) b.add(G.cap(0.034, 0.13), 2, H, at(2, s * 0.224, 0.16, 0.066), [-0.3, 0, s * -0.02], [0.95, 1, 1.35]), b.add(G.sph(0.08, 12, 9), 2, H, at(2, s * (0.176 + Math.max(0, look.face || 0) * 0.012), 0.082, 0.085), [0, 0, 0], [0.92, 1, 1]);
      if (hi) for (let i = -2; i <= 2; i++) b.add(G.sph(0.066, 10, 8), 2, H, at(2, i * 0.062, 0.018 + Math.abs(i) * 0.02 + up, 0.142 - Math.abs(i) * 0.028), [0, 0, 0], [0.95, 0.85, 0.85]);
      if (F === 5) b.soft = [0.02, 0.22, 0.45]; if (F === 5) for (let r = 0; r < 2; r++) for (let i = -2 + r; i <= 2 - r; i++) b.add(G.sph(0.082 - r * 0.012, 12, 9), 2, (i + r) % 2 ? H2 : H, at(2, i * 0.055, -0.04 - r * 0.055 + Math.abs(i) * 0.02, 0.145 - Math.abs(i) * 0.022), [-0.15, 0, i * 0.12], [0.9, 1.15, 0.85]); // 大鬍子
    }
    b.soft = null; if (F === 3) { b.add(G.sph(0.062, 12, 9), 2, H, at(2, 0, 0.012 + up, 0.196), [0.25, 0, 0], [1.05, 0.95, 0.62]); for (const s of [1, -1]) b.add(G.cap(0.0135, 0.05), 2, H, at(2, s * 0.072, 0.082 + up / 2, 0.226), [0.2, 0, s * 0.12], [1, 1, 0.8]); }
    if (F >= 2) for (const s of [1, -1]) b.add(G.cap(F === 2 ? 0.021 : 0.0165, 0.056), 2, H, at(2, s * 0.037, F === 2 ? 0.13 : 0.133, 0.25), [0, s * 0.28, PI / 2 - s * (F === 2 ? 0.3 : 0.16)], [1, 1, 0.8]); // 八字鬍
    b.add(G.sph(0.262, 16, 10), 2, H, at(2, 0, 0.225, -0.035), [0, 0, 0], [1.045, look.cut ? 0.93 : 0.85, 0.95]); if (F < 4) for (const s of [1, -1]) b.add(G.cap(0.026, look.cut ? 0.07 : 0.045), 2, H, at(2, s * 0.245, look.cut ? 0.19 : 0.205, 0.062), [0, 0, s * 0.1], [0.55, 1, 1.1]);
    b.soft = [0.12, 0.3, 0.75];
    if (look.cut === 1) for (let i = -3; i <= 3; i++) b.add(G.sph(0.058, 8, 6), 2, i % 2 ? H2 : H, at(2, i * 0.068, 0.045 + Math.abs(i) * 0.016, -0.2 + Math.abs(i) * 0.03), [0.35, 0, i * 0.12], [0.85, 1.15, 0.7]); // 後髮外翹
    if (look.cut === 2) { b.add(G.sph(0.17, 14, 10), 2, H, at(2, 0, 0.05, -0.14), [0, 0, 0], [1.4, 1.0, 0.7]); for (let i = -4; i <= 4; i++) { const q = i / 4; b.add(G.cap(0.047, 0.17), 2, i % 2 ? H2 : H, at(2, Math.sin(q * 1.75) * 0.262, -0.02 + Math.abs(q) * 0.03, -Math.cos(q * 1.75) * 0.225 + 0.01), [0.08, 0, q * 0.16], [0.95, 1, 0.8]); b.add(G.sph(0.045, 8, 6), 2, i % 2 ? H : H2, at(2, Math.sin(q * 1.75) * 0.285, -0.14 + Math.abs(q) * 0.03, -Math.cos(q * 1.75) * 0.235 + 0.01), [0, 0, 0], [0.9, 0.8, 0.8]); } } // 長髮
    if (look.cut === 3) for (let i = -6; i <= 6; i++) { const q = i / 6, x = Math.sin(q * 1.95), z = -Math.cos(q * 1.95); for (let k = 0; k < 4; k++) b.add(G.sph(0.034, 8, 6), 2, (k + i) % 2 ? H2 : H, at(2, x * (0.268 + k * 0.008), 0.13 - k * 0.062, z * 0.24 + 0.012), [0, 0, x * 0.1], [0.78, 1.25, 0.78]); } // 辮子
    if (look.cut === 4) for (let i = -5; i <= 5; i++) for (let k = 0; k < 2; k++) { const q = i / 5; b.add(G.sph(0.064, 10, 8), 2, (k + i) % 2 ? H2 : H, at(2, Math.sin(q * 1.7) * 0.268, 0.145 - k * 0.085, -Math.cos(q * 1.7) * 0.25 + 0.01), [0, 0, 0], [0.9, 0.95, 0.9]); } // 捲髮
    b.soft = null;
    if (look.glass && role !== 'c') { b.use('gloss'); const c = look.glass === 2 ? '#e8d81e' : '#1c1f26'; for (const s of [1, -1]) { b.add(G.tor(0.066, 0.0085), 2, c, at(2, s * 0.092, 0.222, 0.274), [0, s * 0.26, 0], [1.08, 0.88, 1]); b.add(G.cap(0.0075, 0.2), 2, c, at(2, s * 0.222, 0.232, 0.168), [PI / 2, s * 0.42, 0], [1, 1, 1]); } b.add(G.cap(0.0075, 0.03), 2, c, at(2, 0, 0.232, 0.287), [0, 0, PI / 2]); b.use('hair'); }
  } else {
    b.add(G.sph(0.275, 20, 14), 2, look.hair, at(2, 0, 0.25, -0.03), [0, 0, 0], [1.05, 1, 1.0]); for (let i = -3; i <= 3; i++) b.add(G.sph(0.075, 10, 8), 2, look.hair, at(2, i * 0.066, 0.385 - Math.abs(i) * 0.016, 0.178 - Math.abs(i) * 0.02), [0.5, 0, -i * 0.12], [0.75, 1.1, 0.55]);
    for (const s of [1, -1]) b.add(G.cap(0.04, 0.13), 2, look.hair, at(2, s * 0.255, 0.17, 0.05), [0, 0, s * 0.06], [0.6, 1, 0.8]);
    const tie = (x, y, z, sx) => { b.use('cloth').add(G.sph(0.045, 8, 6), 2, colors.s, at(2, x, y, z), [0, 0, 0], [1, 1, 1]); for (const q of [1, -1]) b.add(G.sph(0.055, 8, 6), 2, lum(colors.s) > 0.9 ? '#ffd23e' : colors.s, at(2, x + q * 0.058, y + 0.02, z), [0, 0, q * 0.5], [1.1, 0.7, 0.5]); b.use('hair'); for (let i = 0; i < 4; i++) b.add(G.sph(0.085 - i * 0.012, 12, 8), 2, look.hair, at(2, x + sx * (0.05 + i * 0.045), y - 0.035 - i * 0.1, z - 0.07 + i * 0.008), [0, 0, 0], [0.85, 1.05, 0.85]); };
    if (look.tail === 0) tie(0, 0.42, -0.25, 0); else if (look.tail === 1) { tie(0.25, 0.36, -0.09, 1); tie(-0.25, 0.36, -0.09, -1); } else { b.add(G.sph(0.24, 16, 10), 2, look.hair, at(2, 0, 0.08, -0.075), [0, 0, 0], [1.16, 0.85, 0.85]); b.use('cloth').add(G.tor(0.276, 0.017, PI), 2, lum(colors.s) > 0.9 ? '#ffd23e' : colors.s, at(2, 0, 0.27, -0.01), [0, 0, 0], [1.05, 1, 1]); }
  }
  // ---- 帽子 / 頭盔 / 面罩 ----
  if (role === 'a') { b.use('hair'); if (!fem) { b.add(G.sph(0.273, 20, 14), 2, look.hair, at(2, 0, 0.262, -0.03), [0, 0, 0], [1.04, 0.95, 1]); for (let i = -3; i <= 3; i++) b.add(G.sph(0.07, 10, 8), 2, i % 2 ? look.hair : mix(look.hair, '#ffffff', 0.06), at(2, i * 0.064 + 0.02, 0.412 - Math.abs(i) * 0.018, 0.165 - Math.abs(i) * 0.02), [0.5, 0, 0.5 - i * 0.12], [0.8, 1.15, 0.6]); } b.use('leather'); b.add(G.tor(0.285, 0.014, PI), 2, '#20242c', at(2, 0, 0.255, -0.02), [0, 0, 0], [1.06, 1.06, 1]); for (const s of [1, -1]) b.add(G.sph(0.07, 12, 9), 2, '#2a303c', at(2, s * 0.292, 0.215, -0.01), [0, 0, 0], [0.45, 1, 1]); b.add(G.cap(0.008, 0.16), 2, '#20242c', at(2, 0.245, 0.12, 0.13), [1.15, -0.5, 0]); b.add(G.sph(0.022, 8, 6), 2, '#ffb23e', at(2, 0.175, 0.07, 0.225)); } // 主播：耳麥
  if (!dance && role !== 'a') {
    const soft = role === 'f' || role === 'm' || role === 'u', hm = soft ? 'cloth' : 'gloss', lid = helm ? 0.288 : 0.28; b.use(hm); b.add(G.dome(lid), 2, cap, at(2, 0, 0.262, -0.008), [-0.1, 0, 0], [1.02, soft ? 0.92 : 1, 1.03]);
    b.add(G.brim(), 2, role === 'c' ? cap : brim, at(2, 0, 0.28, role === 'c' ? -0.21 : 0.225), [role === 'c' ? -0.12 : 0.12, 0, 0], [0.98, 1, 0.95]);
    if (soft) { b.add(G.sph(0.022, 8, 6), 2, brim, at(2, 0, 0.518, -0.03)); if (hi) for (let i = 0; i < 3; i++) b.add(G.tor(0.2805, 0.0032, PI), 2, mix(cap, '#000000', 0.35), at(2, 0, 0.262, -0.008), [-0.1, i * PI / 3 + PI / 6, 0], [1.02, 0.922, 1.03]); }
    if (helm) { const s = lefty ? -1 : 1; b.add(G.sph(0.13, 14, 10), 2, cap, at(2, s * 0.222, 0.2, 0), [0, 0, 0], [0.5, 1.05, 0.95]); b.add(G.sph(0.03, 10, 8), 2, '#15181e', at(2, s * 0.284, 0.19, 0.005), [0, 0, 0], [0.3, 1, 1]); if (look.jaw) b.add(G.cap(0.024, 0.13), 2, cap, at(2, s * 0.215, 0.1, 0.13), [1.15, s * -0.35, 0], [0.6, 1, 1.5]); b.add(G.tor(0.283, 0.009, PI), 2, mix(cap, '#ffffff', 0.12), at(2, 0, 0.268, -0.008), [-0.1, PI / 2, 0], [1.03, 1.01, 1]); }
  }
  if (role === 'u') { b.use('cloth'); b.add(G.sph(0.05, 10, 8), 0, '#14181f', at(0, 0.17 * w, -0.02, 0.1), [0, 0, 0], [0.9, 1.15, 0.8]); b.use('leather').add(G.cap(0.02, 0.05), 1, '#e9e2cf', at(1, -0.085, 0.27, 0.165), [0.2, 0, 0], [1.1, 1, 0.4]); } // 球袋與胸章
  if (role === 'c') { // 捕手護具
    b.use('leather'); b.add(G.cap(0.18, 0.16), 1, colors.p, at(1, 0, 0.17, 0.045), [0, 0, 0], [1.08 * w, 1, 0.9]);
    for (const y of [0.02, 0.1, 0.18, 0.26]) b.add(G.cap(0.013, 0.2), 1, colors.s, at(1, 0, y, 0.212), [0, 0, PI / 2], [1, 1, 0.8]); for (const s of [1, -1]) { b.add(G.cap(0.04, 0.12), 1, mix(colors.p, '#ffffff', 0.08), at(1, s * 0.09, 0.31, 0.155), [0.25, 0, s * 0.7], [1, 1, 0.6]); b.add(G.cap(0.013, 0.3), 1, '#20242c', at(1, s * 0.11, 0.24, -0.175 * w), [0.1, 0, s * 0.35], [1, 1, 0.5]); }
    b.use('metal'); for (const y of [0.05, 0.115, 0.17, 0.3]) b.add(G.tor(0.272, 0.0105, PI * 0.8), 2, '#262b34', at(2, 0, y, 0.026), [PI / 2, 0, PI * 0.1], [1, 1.08, 1]); for (const x of [-0.05, 0.05]) b.add(G.cap(0.0105, 0.24), 2, '#262b34', at(2, x, 0.175, 0.312), [0, 0, 0]);
    b.use('leather').add(G.sph(0.09, 12, 8), 2, '#262b34', at(2, 0, 0.02, 0.245), [0.3, 0, 0], [1.3, 0.55, 0.55]); for (const s of [1, -1]) b.add(G.cap(0.03, 0.2), 2, '#262b34', at(2, s * 0.262, 0.19, 0.075), [0, 0, 0], [0.5, 1, 1]);
  }
  // ---- 手臂 ----
  const fingers = (f, s, c, m) => { b.use(m); b.add(G.sph(0.062, 12, 9), f, c, at(f, 0, -0.238, 0), [0, 0, 0], [0.8, 1.02, 1.02]); for (let i = 0; i < 4; i++) { b.add(G.cap(0.0175, 0.03), f, c, at(f, -s * 0.004, -0.285 + Math.abs(i - 1.4) * 0.006, (i - 1.5) * 0.031), [0, 0, 0]); b.add(G.cap(0.0165, 0.022), f, c, at(f, -s * 0.026, -0.3 + Math.abs(i - 1.4) * 0.006, (i - 1.5) * 0.031), [0, 0, -s * 1.1]); } b.add(G.cap(0.02, 0.036), f, c, at(f, -s * 0.034, -0.232, 0.052), [-0.7, 0, -s * 0.45]); };
  for (const [u, f, s] of [[3, 4, 1], [5, 6, -1]]) {
    if (dance) { b.use('cloth').add(G.sph(0.088, 12, 8), u, jersey, at(u, 0, -0.005, 0)); b.add(G.cyl(0.078, 0.086, 0.07, 12), u, jersey, at(u, 0, -0.055, 0)); b.add(G.tor(0.082, 0.009), u, '#ffffff', at(u, 0, -0.09, 0), [PI / 2, 0, 0]); b.use('skin').add(G.cap(0.05, 0.15), u, skin, at(u, 0, -0.16, 0)); b.add(G.cap(0.048, 0.16), f, skin, at(f, 0, -0.1, 0)); b.use('cloth').add(G.cyl(0.054, 0.054, 0.05, 12), f, '#ffffff', at(f, 0, -0.17, 0)); b.use('hair').add(G.pom(), f, s > 0 ? colors.p : lum(colors.s) > 0.9 ? '#ffd23e' : colors.s, at(f, 0, -0.29, 0)); continue; }
    b.use('cloth').add(G.sph(0.092, 12, 8), u, jersey, at(u, 0, -0.005, 0)); b.add(G.cap(0.074, 0.1), u, jersey, at(u, 0, -0.08, 0)); b.add(G.cyl(0.0815, 0.083, 0.026, 12), u, acc, at(u, 0, -0.168, 0)); if (hi) b.add(G.cyl(0.0805, 0.0815, 0.008, 12), u, acc, at(u, 0, -0.142, 0));
    b.use(look.under ? 'cloth' : 'skin'); b.add(G.cap(0.053, 0.14), u, look.under ? sleeve : skin, at(u, 0, -0.17, 0)); b.add(G.cap(0.055, 0.1), f, look.under ? sleeve : skin, at(f, 0, -0.07, 0)); b.add(G.cyl(0.054, 0.044, 0.13, 12), f, look.under ? sleeve : skin, at(f, 0, -0.14, 0));
    const glove = (s === 1) !== lefty;
    if ((role === 'f' || role === 'c') && glove) {
      const lc = role === 'c' ? '#7a4a22' : look.glove, dk = mix(lc, '#000000', 0.3), lt = mix(lc, '#ffffff', 0.12); b.use('leather');
      b.add(G.sph(0.125, 14, 12), f, lc, at(f, 0, -0.27, 0.005), [0, 0, 0], [1, role === 'c' ? 1.15 : 0.95, 0.5]); b.add(G.sph(0.088, 12, 10), f, dk, at(f, -s * 0.008, -0.275, 0.044), [0, 0, 0], [0.95, 1.05, 0.38]);
      if (role === 'c') { b.add(G.tor(0.112, 0.03), f, lt, at(f, 0, -0.285, 0.02), [0, 0, 0], [1.02, 1.12, 0.9]); }
      else for (let i = 0; i < 4; i++) b.add(G.cap(0.0335, 0.085), f, i % 2 ? lt : lc, at(f, s * (0.09 - i * 0.052), -0.372 + Math.abs(i - 1.3) * 0.016, 0.018), [0.28, 0, s * (0.2 - i * 0.12)], [0.92, 1, 0.85]);
      b.add(G.cap(0.036, 0.09), f, lc, at(f, -s * 0.125, -0.3, 0.03), [0.1, 0, -s * 0.42]); b.add(G.cap(0.012, 0.07), f, lt, at(f, -s * 0.1, -0.355, 0.03), [0, 0, 0.9 * s], [1.6, 1, 0.6]); b.add(G.cyl(0.066, 0.06, 0.05, 14), f, dk, at(f, 0, -0.185, 0));
    } else {
      const bg = bat ? (look.batG ? colors.p : '#22262e') : skin; if (hi) fingers(f, s, bg, bat ? 'leather' : 'skin'); else b.use(bat ? 'leather' : 'skin').add(G.sph(0.07, 10, 8), f, bg, at(f, 0, -0.25, 0), [0, 0, 0], [0.95, 1.05, 1]);
      if (helm) b.use('cloth').add(G.cyl(0.053, 0.05, 0.036, 12), f, colors.s, at(f, 0, -0.178, 0));
      if (bat && look.guard && s === 1 !== lefty) { b.use('leather').add(G.cap(0.062, 0.05), f, colors.p, at(f, s * 0.018, -0.02, 0), [0, 0, 0], [0.75, 1, 1]); }
    }
  }
  // ---- 腿 ----
  for (const [t, s, f, sd] of [[7, 8, 9, 1], [10, 11, 12, -1]]) {
    if (dance) { b.use('skin'); b.add(G.cap(0.084, 0.2), t, skin, at(t, 0, -0.14, 0)); b.add(G.cap(0.066, 0.08), s, skin, at(s, 0, -0.03, 0)); b.use('cloth').add(G.cap(0.066, 0.15), s, '#ffffff', at(s, 0, -0.17, 0)); b.add(G.cyl(0.07, 0.07, 0.022, 14), s, colors.p, at(s, 0, -0.1, 0)); b.use('rubber').add(G.sph(0.09, 12, 8), f, '#ffffff', at(f, 0, 0.025, 0.055), [0, 0, 0], [0.84, 0.72, 1.45]); b.add(G.sph(0.09, 12, 6), f, colors.p, at(f, 0, -0.018, 0.055), [0, 0, 0], [0.88, 0.3, 1.5]); continue; }
    b.use('cloth'); b.add(G.cap(0.098, 0.2), t, pants, at(t, 0, -0.13, 0), [0, 0, 0], [w, 1, w]); b.add(G.sph(0.092, 10, 8), s, pants, at(s, 0, 0, 0)); b.add(G.cap(0.078, 0.1), s, pants, at(s, 0, -0.07, 0)); if (hi) { b.add(G.cap(0.0105, 0.22), t, acc, at(t, sd * 0.096 * w, -0.13, 0), [0, 0, 0], [0.5, 1, 1.3]); b.add(G.cap(0.0105, 0.09), s, acc, at(s, sd * 0.078, -0.07, 0), [0, 0, 0], [0.5, 1, 1.3]); }
    b.add(G.cap(0.062, 0.14), s, look.socks ? colors.p : pants, at(s, 0, -0.19, 0)); if (look.socks) { b.add(G.cyl(0.066, 0.066, 0.02, 10), s, colors.s, at(s, 0, -0.14, 0)); if (hi) b.add(G.cyl(0.0655, 0.0655, 0.01, 10), s, colors.s, at(s, 0, -0.17, 0)); }
    b.use('leather'); b.add(G.sph(0.09, 14, 10), f, look.shoe ? colors.p : '#1c2028', at(f, 0, 0.025, 0.055), [0, 0, 0], [0.86, 0.72, 1.55]); b.add(G.sph(0.09, 12, 6), f, '#f2efe6', at(f, 0, -0.018, 0.055), [0, 0, 0], [0.9, 0.3, 1.6]); b.add(G.cyl(0.066, 0.07, 0.04, 12), f, look.shoe ? colors.p : '#1c2028', at(f, 0, 0.065, 0));
    if (hi) for (let i = 0; i < 3; i++) b.add(G.cap(0.007, 0.05), f, '#f2efe6', at(f, 0, 0.082 - i * 0.009, 0.075 + i * 0.03), [0.3, 0, PI / 2]);
    if (role === 'c') { b.add(G.cap(0.07, 0.17), s, colors.p, at(s, 0, -0.12, 0.045), [0, 0, 0], [1.05, 1, 0.7]); b.add(G.sph(0.085, 12, 9), s, colors.s, at(s, 0, 0.01, 0.04), [0, 0, 0], [1, 1, 0.75]); for (const y of [-0.08, -0.14, -0.2]) b.add(G.cap(0.01, 0.075), s, colors.s, at(s, 0, y, 0.095), [0, 0, PI / 2], [1, 1, 0.6]); }
    if (bat && look.guard && (sd === 1) !== lefty) b.add(G.cap(0.06, 0.13), s, colors.p, at(s, 0, -0.16, 0.04), [0, 0, 0], [0.95, 1, 0.65]);
  }
  if (bat) { // 球棒沿 +Y
    const wood = look.bat; b.use('wood'); b.add(G.cyl(0.02, 0.017, 0.4, 10), 13, wood, [0, 0.16, 0]); b.add(G.cyl(0.045, 0.02, 0.28, 12), 13, wood, [0, 0.5, 0]); b.add(G.cap(0.045, 0.2), 13, wood, [0, 0.74, 0]); b.add(G.sph(0.03, 10, 8), 13, wood, [0, -0.05, 0], [0, 0, 0], [1, 0.6, 1]); b.add(G.cyl(0.0225, 0.0225, 0.2, 10), 13, '#2b2f36', [0, 0.07, 0], [0, 0, 0], [1, 1, 1], 'rubber'); b.add(G.cyl(0.0456, 0.0456, 0.05, 14), 13, colors.p, [0, 0.66, 0]); b.add(G.cyl(0.0457, 0.0457, 0.008, 14), 13, '#f2efe6', [0, 0.695, 0]);
  }
  return b.build();
}
const lum = c => { const k = new THREE.Color(c); return 0.3 * k.r + 0.59 * k.g + 0.11 * k.b; };
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// 貼圖：左=背號與姓名，中=胸前隊名與號碼，右=帽徽
function decal(player, team, home, role) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 256; const x = c.getContext('2d'); x.scale(2, 2); x.textAlign = 'center'; x.lineJoin = 'round';
  const base = role === 'd' ? '#ffffff' : home ? team.colors.p : roadKit(team.colors).ink, edge = role === 'd' ? 'rgba(0,0,0,.3)' : home ? '#ffffff' : 'rgba(0,0,0,.35)', font = '"Arial Black","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const put = (t, px, py, s, mw, f = base, e = edge) => { x.font = `900 ${s}px ${font}`; x.lineWidth = s * 0.13; x.strokeStyle = e; x.strokeText(t, px, py, mw); x.fillStyle = f; x.fillText(t, px, py, mw); };
  const short = /[\u3040-\u9fff]/.test(player.name) ? player.name.replace(/^.*[.．]/, '').slice(0, 5) : player.name.split(' ').pop(); put(short, 64, 27, 21, 112); put(String(player.num ?? ''), 64, 112, 84, 112); put(team.abbr || '', 192, 58, 40, 112); if (role !== 'd' && role !== 'm') put(String(player.num ?? ''), 224, 108, 34, 50);
  const capInk = lum(team.colors.p) > 0.42 ? '#1b2230' : lum(team.colors.s) > 0.3 ? team.colors.s : '#fff7e2'; put((team.abbr || '').slice(0, 3), 320, 88, 62, 110, capInk, lum(team.colors.p) > 0.42 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.4)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let decalGeo, capGeo;
function getDecalGeo() { // 背號與胸前字樣：貼在軀幹曲面
  if (decalGeo) return decalGeo; const mk = (r, h, y, a0, u0) => { const g = new THREE.CylinderGeometry(r, r, h, 16, 1, true, a0 - 0.62, 1.24), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (u0 + uv.getX(i)) / 3); g.scale(1.16, 1, 0.92); g.translate(0, y, 0); return g; };
  return (decalGeo = mergeGeometries([mk(0.193, 0.27, 0.2, Math.PI, 0), mk(0.193, 0.27, 0.2, 0, 1)]));
}
function getCapGeo() { // 帽徽：貼在帽子正面
  if (capGeo) return capGeo; const g = new THREE.SphereGeometry(0.2865, 12, 8, Math.PI / 2 - 0.42, 0.84, 0.72, 0.66), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (2 + uv.getX(i)) / 3); g.scale(1.02, 0.94, 1.03); g.rotateX(-0.1); g.translate(0, 0.262, -0.008); return (capGeo = g);
}

// ---------- 姿勢 ----------
// 右投右打基準；座標為角色根空間 (左=+x, 上=+y, 前=+z)。左撇子鏡射。
const P = (o) => ({ hip: [0, 0.64, 0], hr: [0, 0, 0], cr: [0, 0, 0], hd: [0, 0, 0], hL: [0.34, 0.68, 0.08], hR: [-0.34, 0.68, 0.08], fL: [0.14, 0.04, 0], fR: [-0.14, 0.04, 0], ...o });
const stand = P({});
const ready = P({ hip: [0, 0.5, -0.06], cr: [0.5, 0, 0], hd: [-0.42, 0, 0], hL: [0.24, 0.5, 0.42], hR: [-0.24, 0.5, 0.4], fL: [0.27, 0.04, 0.02], fR: [-0.27, 0.04, 0.02] });
const relax = P({ hip: [0, 0.56, -0.03], cr: [0.36, 0, 0], hd: [-0.3, 0, 0], hL: [0.2, 0.5, 0.2], hR: [-0.2, 0.5, 0.2], fL: [0.22, 0.04, 0.02], fR: [-0.22, 0.04, 0.02] });
const set = P({ hr: [0, -0.55, 0], cr: [0.06, 0.1, 0], hd: [0, 0.45, 0], hL: [0.02, 1.0, 0.3], hR: [-0.04, 0.96, 0.27], fL: [0.12, 0.04, 0.1], fR: [-0.12, 0.04, -0.08] });
const crouch = P({ hip: [0, 0.27, -0.1], cr: [0.28, 0, 0], hd: [-0.2, 0, 0], hL: [0.06, 0.66, 0.5], hR: [-0.3, 0.42, 0.05], fL: [0.3, 0.04, 0.06], fR: [-0.3, 0.04, 0.06] });
const stance = P({ hip: [-0.05, 0.57, -0.02], hr: [0, -0.2, 0], cr: [0.2, -0.25, 0], hd: [-0.1, 1.15, 0], fL: [0.3, 0.04, 0.02], fR: [-0.3, 0.04, 0], bat: [-0.24, 1.09, 0.17, -0.28, 0.92, -0.38] });
const UP0 = P({ hip: [0, 0.6, 0], cr: [0.12, 0, 0], hd: [-0.08, 0, 0], hL: [0.3, 0.7, 0.16], hR: [-0.3, 0.7, 0.16], fL: [0.2, 0.04, 0.04], fR: [-0.2, 0.04, 0.02] }), SAFE0 = P({ hip: [0, 0.54, 0], cr: [0.24, 0, 0], hd: [-0.2, 0, 0], hL: [0.02, 0.86, 0.44], hR: [-0.06, 0.93, 0.38], fL: [0.26, 0.04, 0.05], fR: [-0.26, 0.04, 0.02] }), SAFE1 = P({ hip: [0, 0.54, 0], cr: [0.16, 0, 0], hd: [-0.14, 0, 0], hL: [0.7, 0.98, 0.16], hR: [-0.7, 0.98, 0.16], fL: [0.27, 0.04, 0.05], fR: [-0.27, 0.04, 0.02] });
const K = { // 關鍵影格動畫 [秒, 姿勢]
  pitch: [[0, set], [0.38, P({ hip: [0, 0.66, -0.04], hr: [0, -1.35, 0], cr: [-0.08, -0.1, 0], hd: [0, 1.35, 0], hL: [-0.12, 1.08, 0.26], hR: [-0.18, 1.06, 0.13], fL: [-0.02, 0.62, 0.26], fR: [0, 0.04, -0.05] })], [0.62, P({ hip: [0, 0.6, 0.02], hr: [0, -1.4, 0], cr: [-0.12, -0.1, 0.1], hd: [0, 1.4, 0], hL: [0.05, 1.05, 0.42], hR: [-0.2, 0.72, -0.4], fL: [0.05, 0.3, 0.44], fR: [0, 0.04, -0.1] })], [0.9, P({ hip: [0, 0.46, 0.42], hr: [0, -0.85, 0], cr: [-0.18, -0.45, 0], hd: [0, 1.2, 0], hL: [0.16, 1.02, 0.95], hR: [-0.3, 1.18, -0.02], fL: [0.05, 0.04, 0.95], fR: [-0.02, 0.05, -0.22] })], [1.08, P({ hip: [0, 0.46, 0.62], hr: [0.15, 0.15, 0], cr: [0.35, 0.3, 0.12], hd: [-0.3, -0.35, 0], hL: [0.32, 0.86, 0.66], hR: [-0.31, 1.41, 0.99], fL: [0.05, 0.04, 0.95], fR: [-0.12, 0.12, -0.2] })], [1.28, P({ hip: [0, 0.47, 0.72], hr: [0.3, 0.55, 0], cr: [0.75, 0.4, 0], hd: [-0.75, -0.7, 0], hL: [0.42, 0.72, 0.52], hR: [0.26, 0.46, 1.1], fL: [0.05, 0.04, 0.95], fR: [-0.26, 0.42, 0.12] })], [1.65, P({ hip: [0, 0.52, 0.8], cr: [0.4, 0, 0], hd: [-0.35, 0, 0], hL: [0.24, 0.66, 1.15], hR: [-0.24, 0.6, 1.15], fL: [0.22, 0.04, 0.9], fR: [-0.24, 0.04, 0.8] })]],
  swing: [[0, stance], [0.06, P({ hip: [0.02, 0.55, 0], hr: [0, 0.3, 0], cr: [0.2, -0.1, 0], hd: [0, 0.4, 0], fL: [0.42, 0.04, 0.02], fR: [-0.28, 0.04, 0], bat: [-0.1, 1.02, 0.27, -0.85, 0.35, -0.2] })], [0.14, P({ hip: [0.08, 0.54, 0], hr: [0, 1.0, 0], cr: [0.16, 0.15, -0.1], hd: [0.25, -0.75, 0], fL: [0.42, 0.04, 0.02], fR: [-0.26, 0.07, 0.02], bat: [0.26, 0.95, 0.22, 0.08, -0.12, 0.98] })], [0.23, P({ hip: [0.1, 0.55, 0], hr: [0, 1.5, 0], cr: [0.05, 0.5, -0.1], hd: [0.1, -1.2, 0], fL: [0.42, 0.04, 0.02], fR: [-0.24, 0.1, 0.05], bat: [0.35, 1.07, 0.03, 0.92, 0.2, -0.25] })], [0.38, P({ hip: [0.1, 0.57, 0], hr: [0, 1.7, 0], cr: [-0.12, 0.75, 0], hd: [0, -1.3, 0], fL: [0.42, 0.04, 0.02], fR: [-0.2, 0.1, 0.08], bat: [0.33, 1.24, -0.13, -0.35, 0.35, -0.9] })], [0.9, P({ hip: [0.06, 0.6, 0], hr: [0, 1.3, 0], cr: [0, 0.4, 0], hd: [0, -0.5, 0], fL: [0.36, 0.04, 0.02], fR: [-0.18, 0.05, 0.1], bat: [0.36, 0.95, 0.1, 0.5, -0.3, -0.6] })]],
  bunt: [[0, stance], [0.18, P({ hip: [0, 0.48, 0], hr: [0, 1.1, 0], cr: [0.32, 0.1, 0], hd: [-0.1, 0.1, 0], fL: [0.3, 0.04, -0.05], fR: [-0.22, 0.04, 0.16], bat: [0.2, 0.89, 0.25, 0.25, 0.18, 0.95], bunt: 1 })]],
  field: [[0, P({ hip: [0, 0.4, -0.05], cr: [0.9, 0, 0], hd: [-0.6, 0, 0], hL: [0.05, 0.14, 0.5], hR: [-0.1, 0.24, 0.48], fL: [0.32, 0.04, 0.08], fR: [-0.3, 0.04, -0.02] })], [0.22, P({ hip: [0, 0.52, 0], cr: [0.35, -0.2, 0], hd: [-0.2, 0, 0], hL: [0, 0.8, 0.32], hR: [-0.06, 0.82, 0.28], fL: [0.26, 0.04, 0.12], fR: [-0.26, 0.04, 0] })]],
  catch: [[0, P({ hip: [0, 0.6, 0], cr: [-0.1, 0, 0], hd: [-0.35, 0, 0], hL: [0.12, 1.5, 0.3], hR: [-0.1, 1.25, 0.28], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, 0] })], [0.3, P({ hL: [0.02, 1.0, 0.3], hR: [-0.06, 0.98, 0.28], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, 0] })]],
  throw: [[0, P({ hip: [0, 0.6, -0.04], hr: [0, -0.8, 0], cr: [-0.06, -0.3, 0], hd: [0, 1, 0], hL: [0.05, 1.05, 0.45], hR: [-0.35, 1.12, -0.3], fL: [0.1, 0.12, 0.3], fR: [-0.1, 0.04, -0.15] })], [0.16, P({ hip: [0, 0.54, 0.1], hr: [0, -0.4, 0], cr: [-0.12, -0.35, 0], hd: [0, 0.7, 0], hL: [0.2, 1, 0.5], hR: [-0.34, 1.28, -0.12], fL: [0.08, 0.04, 0.46], fR: [-0.1, 0.05, -0.2] })], [0.25, P({ hip: [0, 0.52, 0.2], hr: [0.1, 0.25, 0], cr: [0.28, 0.35, 0], hd: [-0.2, -0.4, 0], hL: [0.36, 0.8, 0.2], hR: [-0.18, 1.32, 0.6], fL: [0.08, 0.04, 0.46], fR: [-0.14, 0.12, -0.2] })], [0.45, P({ hip: [0, 0.54, 0.24], hr: [0.15, 0.5, 0], cr: [0.5, 0.3, 0], hd: [-0.4, -0.5, 0], hL: [0.4, 0.7, 0.1], hR: [0.18, 0.55, 0.62], fL: [0.08, 0.04, 0.46], fR: [-0.22, 0.2, 0.05] })], [0.8, ready]],
  under: [[0, P({ hip: [0, 0.57, 0], cr: [-0.06, 0, 0], hd: [-0.5, 0, 0], hL: [0.2, 1.36, 0.34], hR: [-0.18, 1.12, 0.32], fL: [0.22, 0.04, 0.08], fR: [-0.22, 0.04, -0.04] })]],
  low: [[0, P({ hip: [0, 0.4, -0.05], cr: [0.86, 0, 0], hd: [-0.68, 0, 0], hL: [0.08, 0.16, 0.5], hR: [-0.18, 0.3, 0.44], fL: [0.32, 0.04, 0.08], fR: [-0.3, 0.04, -0.02] })]],
  stretch: [[0, P({ hip: [0, 0.44, 0.12], cr: [0.3, 0.2, 0], hd: [-0.2, 0, 0], hL: [0.16, 0.95, 0.72], hR: [-0.36, 0.8, -0.05], fL: [0.12, 0.04, 0.55], fR: [-0.12, 0.05, -0.32] })], [0.35, P({ hL: [0.05, 0.98, 0.34], hR: [-0.08, 0.95, 0.28] })]],
  tag: [[0, P({ hip: [0, 0.45, 0], cr: [0.7, 0, 0], hd: [-0.4, 0, 0], hL: [0.08, 0.3, 0.62], hR: [-0.3, 0.6, 0.2], fL: [0.28, 0.04, 0.15], fR: [-0.26, 0.04, -0.1] })], [0.4, P({ hL: [0.27, 1.57, 0.12] })]],
  dive: [[0, P({ hip: [0, 0.48, 0.1], cr: [0.7, 0, 0], hL: [0.2, 0.7, 0.6], fL: [0.12, 0.04, 0.1], fR: [-0.12, 0.05, -0.35] })], [0.16, P({ hip: [0, 0.42, 0.15], hr: [1.15, 0, 0], cr: [0.25, 0, 0], hd: [-0.95, 0, 0], hL: [0.16, 0.58, 0.98], hR: [-0.3, 0.42, 0.7], fL: [0.12, 0.42, -0.42], fR: [-0.12, 0.3, -0.45] })], [0.36, P({ hip: [0, 0.18, 0.2], hr: [1.4, 0, 0], cr: [0.12, 0, 0], hd: [-1.1, 0, 0], hL: [0.14, 0.2, 1.08], hR: [-0.34, 0.12, 0.72], fL: [0.14, 0.16, -0.4], fR: [-0.14, 0.24, -0.38] })], [0.62, P({ hip: [0, 0.18, 0.2], hr: [1.4, 0, 0], cr: [-0.04, 0, 0], hd: [-1.05, 0, 0], hL: [0.18, 0.46, 0.95], hR: [-0.34, 0.1, 0.6], fL: [0.14, 0.14, -0.4], fR: [-0.14, 0.18, -0.38] })], [0.84, P({ hip: [0, 0.31, 0.1], hr: [1.0, 0, 0], cr: [0.05, 0, 0], hd: [-0.9, 0, 0], hL: [0.2, 0.72, 0.78], hR: [-0.32, 0.09, 0.52], fL: [0.16, 0.12, -0.36], fR: [-0.15, 0.1, -0.42] })], [1.02, P({ hip: [0, 0.42, 0.04], hr: [0.4, 0, 0], cr: [0.4, 0, 0], hd: [-0.65, 0, 0], hL: [0.2, 0.86, 0.56], hR: [-0.32, 0.26, 0.42], fL: [0.18, 0.05, 0.3], fR: [-0.16, 0.06, -0.38] })], [1.25, P({ hip: [0, 0.55, 0], cr: [0.3, 0, 0], hd: [-0.25, 0, 0], hL: [0.16, 0.98, 0.38], hR: [-0.26, 0.7, 0.28], fL: [0.2, 0.04, 0.16], fR: [-0.18, 0.04, -0.14] })]],
  jump: [[0, P({ hip: [0, 0.4, 0], cr: [0.34, 0, 0], hd: [-0.5, 0, 0], hL: [0.3, 0.62, -0.02], hR: [-0.34, 0.56, -0.08], fL: [0.18, 0.04, 0.02], fR: [-0.18, 0.04, -0.02] })], [0.08, P({ hip: [0, 0.68, 0], cr: [0.02, 0, 0.04], hd: [-0.55, 0, 0], hL: [0.22, 1.35, 0.3], hR: [-0.36, 0.95, 0.12], fL: [0.17, 0.09, 0], fR: [-0.17, 0.08, -0.02] })], [0.19, P({ hip: [0, 1.06, 0], cr: [-0.1, 0, 0.12], hd: [-0.5, 0, 0], hL: [0.13, 2.08, 0.18], hR: [-0.4, 1.28, 0.06], fL: [0.15, 0.42, -0.12], fR: [-0.13, 0.5, -0.2] })], [0.3, P({ hip: [0, 1.17, 0], cr: [-0.08, 0, 0.17], hd: [-0.5, 0, 0], hL: [0.12, 2.22, 0.13], hR: [-0.42, 1.36, 0.02], fL: [0.15, 0.56, -0.16], fR: [-0.13, 0.7, -0.26] })], [0.41, P({ hip: [0, 1.04, 0], cr: [0.02, 0, 0.12], hd: [-0.4, 0, 0], hL: [0.13, 2.0, 0.2], hR: [-0.42, 1.24, 0.06], fL: [0.17, 0.44, -0.06], fR: [-0.16, 0.5, -0.12] })], [0.53, P({ hip: [0, 0.64, 0], cr: [0.18, 0, 0.03], hd: [-0.25, 0, 0], hL: [0.18, 1.4, 0.34], hR: [-0.4, 0.92, 0.14], fL: [0.2, 0.05, 0.05], fR: [-0.2, 0.06, 0] })], [0.64, P({ hip: [0, 0.43, -0.02], cr: [0.42, 0, 0], hd: [-0.35, 0, 0], hL: [0.2, 0.98, 0.42], hR: [-0.36, 0.62, 0.16], fL: [0.21, 0.04, 0.06], fR: [-0.21, 0.04, 0] })], [0.95, P({ hip: [0, 0.62, 0], hL: [0.3, 1.58, 0.14], hR: [-0.33, 0.7, 0.08], fL: [0.17, 0.04, 0.03], fR: [-0.17, 0.04, 0] })]],
  slide: [[0, P({ hip: [0, 0.4, 0], cr: [-0.3, 0, 0] })], [0.14, P({ hip: [0, 0.17, -0.1], hr: [-0.95, 0, 0], cr: [0.15, 0, 0], hd: [0.75, 0, 0], hL: [0.42, 0.72, -0.35], hR: [-0.44, 0.62, -0.4], fL: [0.08, 0.12, 0.5], fR: [-0.06, 0.1, 0.18] })]],
  mitt: [[0, crouch], [0.08, crouch], [0.5, P({ hip: [0, 0.52, 0], cr: [0.12, 0, 0], hL: [0.05, 0.95, 0.35], hR: [-0.1, 0.95, 0.3], fL: [0.24, 0.04, 0.06], fR: [-0.24, 0.04, 0.06] })], [0.75, P({ hip: [0, 0.58, 0], hr: [0, 0.2, 0], cr: [0.2, 0.2, 0], hL: [0.35, 0.8, 0.1], hR: [-0.14, 1.12, 0.52], fL: [0.2, 0.04, 0.2], fR: [-0.22, 0.04, -0.05] })], [1.3, crouch]],
  // 裁判手勢
  u_stand: [[0, P({ hL: [0.31, 0.66, 0.1], hR: [-0.31, 0.66, 0.1], fL: [0.17, 0.04, 0.02], fR: [-0.17, 0.04, 0.02] })]],
  u_ready: [[0, P({ hip: [0, 0.54, -0.05], cr: [0.42, 0, 0], hd: [-0.36, 0, 0], hL: [0.25, 0.42, 0.24], hR: [-0.25, 0.42, 0.24], fL: [0.25, 0.04, 0.03], fR: [-0.25, 0.04, 0.03] })]],
  u_plate: [[0, P({ hip: [0, 0.45, -0.08], cr: [0.5, 0, 0], hd: [-0.42, 0, 0], hL: [0.27, 0.42, 0.26], hR: [-0.27, 0.42, 0.26], fL: [0.27, 0.04, 0.1], fR: [-0.27, 0.04, -0.06] })]],
  u_strike: [[0, UP0], [0.14, P({ hip: [0, 0.6, 0], cr: [0.05, -0.25, 0], hd: [0, 0.2, 0], hL: [0.3, 0.72, 0.16], hR: [-0.3, 1.12, 0.26], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, -0.04] })], [0.26, P({ hip: [0, 0.6, 0], cr: [0.08, 0.35, 0], hd: [0, -0.3, 0], hL: [0.3, 0.72, 0.16], hR: [-0.42, 1.02, 0.52], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, -0.04] })], [0.8, P({ hip: [0, 0.6, 0], cr: [0.08, 0.3, 0], hd: [0, -0.25, 0], hL: [0.3, 0.72, 0.16], hR: [-0.42, 1, 0.5], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, -0.04] })], [1.05, P({})]],
  u_k: [[0, UP0], [0.2, P({ hip: [0, 0.56, 0], cr: [0.2, 0.45, 0], hd: [0, -0.3, 0], hL: [0.34, 0.8, 0.2], hR: [-0.12, 1.0, 0.52], fL: [0.24, 0.04, 0.12], fR: [-0.2, 0.04, -0.1] })], [0.38, P({ hip: [0, 0.58, -0.04], cr: [-0.12, -0.65, 0], hd: [0, 0.5, 0], hL: [0.38, 0.98, 0.34], hR: [-0.46, 1.08, -0.1], fL: [0.24, 0.24, 0.24], fR: [-0.14, 0.04, -0.08] })], [0.56, P({ hip: [0, 0.52, 0.03], cr: [0.22, 0.3, 0], hd: [-0.1, -0.2, 0], hL: [0.36, 0.72, 0.1], hR: [-0.36, 0.92, 0.5], fL: [0.26, 0.04, 0.24], fR: [-0.18, 0.04, -0.12] })], [1.25, P({ hip: [0, 0.54, 0.02], cr: [0.18, 0.25, 0], hd: [-0.08, -0.2, 0], hL: [0.36, 0.72, 0.1], hR: [-0.36, 0.92, 0.48], fL: [0.26, 0.04, 0.22], fR: [-0.18, 0.04, -0.12] })], [1.5, P({})]],
  u_out: [[0, UP0], [0.16, P({ hip: [0, 0.62, 0], cr: [-0.08, -0.2, 0], hd: [0, 0.15, 0], hL: [0.3, 0.74, 0.16], hR: [-0.38, 1.42, 0.12], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, -0.05] })], [0.3, P({ hip: [0, 0.55, 0], cr: [0.22, 0.2, 0], hd: [-0.15, -0.15, 0], hL: [0.3, 0.74, 0.16], hR: [-0.38, 0.98, 0.42], fL: [0.22, 0.04, 0.1], fR: [-0.2, 0.04, -0.08] })], [0.42, P({ hip: [0, 0.58, 0], cr: [0.12, 0.12, 0], hd: [-0.08, -0.1, 0], hL: [0.3, 0.74, 0.16], hR: [-0.38, 1.14, 0.38], fL: [0.22, 0.04, 0.1], fR: [-0.2, 0.04, -0.08] })], [1.15, P({ hip: [0, 0.59, 0], cr: [0.1, 0.1, 0], hd: [-0.08, -0.1, 0], hL: [0.3, 0.74, 0.16], hR: [-0.38, 1.12, 0.38], fL: [0.22, 0.04, 0.1], fR: [-0.2, 0.04, -0.08] })], [1.4, P({})]],
  u_safe: [[0, UP0], [0.15, SAFE0], [0.32, SAFE1], [0.62, SAFE1], [0.76, SAFE0], [0.92, SAFE1], [1.4, SAFE1], [1.65, P({})]],
  u_foul: [[0, UP0], [0.22, P({ cr: [-0.05, 0, 0], hd: [-0.1, 0, 0], hL: [0.42, 1.5, 0.12], hR: [-0.42, 1.5, 0.12], fL: [0.19, 0.04, 0.03], fR: [-0.19, 0.04, 0.03] })], [1.1, P({ cr: [-0.05, 0, 0], hd: [-0.1, 0, 0], hL: [0.42, 1.52, 0.12], hR: [-0.42, 1.52, 0.12], fL: [0.19, 0.04, 0.03], fR: [-0.19, 0.04, 0.03] })], [1.35, P({})]],
  u_hr: [[0, UP0], ...Array.from({ length: 17 }, (_, i) => [0.2 + i * 0.13, P({ cr: [-0.06, 0, 0], hd: [-0.2, 0, 0], hL: [0.3, 0.74, 0.16], hR: [-0.4 + Math.cos(i * Math.PI / 2) * 0.09, 1.58, 0.06 + Math.sin(i * Math.PI / 2) * 0.09], fL: [0.19, 0.04, 0.03], fR: [-0.19, 0.04, 0.03] })]), [2.6, P({})]],
  u_point: [[0, UP0], [0.2, P({ cr: [0.04, 0.4, 0], hd: [0, -0.1, 0], hL: [0.3, 0.72, 0.12], hR: [-0.4, 1.02, 0.52], fL: [0.2, 0.04, 0.05], fR: [-0.2, 0.04, -0.03] })], [0.95, P({ cr: [0.04, 0.4, 0], hd: [0, -0.1, 0], hL: [0.3, 0.72, 0.12], hR: [-0.4, 1.02, 0.52], fL: [0.2, 0.04, 0.05], fR: [-0.2, 0.04, -0.03] })], [1.2, P({})]],
  u_head: [[0, UP0], [0.16, P({ cr: [0.06, 0, 0], hd: [0.08, 0, 0.06], hL: [0.42, 1.2, 0.08], hR: [-0.3, 0.74, 0.18], fL: [0.18, 0.04, 0.03], fR: [-0.18, 0.04, 0.03] })]],
  u_box: [[0, UP0], ...[[0.2, 0.1, 1.3], [0.42, 0.44, 1.3], [0.64, 0.44, 0.88], [0.86, 0.12, 0.88], [1.08, 0.1, 1.3], [1.3, 0.44, 1.3], [1.52, 0.44, 0.88], [1.74, 0.12, 0.88]].map(([t, x, y]) => [t, P({ hL: [x, y, 0.46], hR: [-x, y, 0.46], fL: [0.19, 0.04, 0.03], fR: [-0.19, 0.04, 0.03] })]), [2, P({})]],
  out: [[0, stand], [0.35, P({ hip: [0, 0.6, 0], cr: [0.35, 0, 0], hd: [0.4, 0, 0], hL: [0.27, 0.72, 0.02], hR: [-0.27, 0.72, 0.02] })]],
};
// 出招動作：在 Blender 裡擺好姿勢後匯出（art/blender/cast_poses.py）
for (const [id, L] of Object.entries(castClips)) K['cast_' + id] = L.map(([t, p]) => [t, P(p)]);
export const POSES = { K, stance, set };
export const ANIMS = [...Object.keys(K), "run", "trot", "cheer", "lead", "stance", "load", "hold", "ready", "idle", "crouch", "set", "stand", "dance", "salute", "talk", "listen", ...Object.keys(CELE).map(k => "ce_" + k)];
const lerp = (a, b, t) => a + (b - a) * t;
function blend(a, b, t, out) { for (const k of ['hip', 'hr', 'cr', 'hd', 'hL', 'hR', 'fL', 'fR']) for (let i = 0; i < 3; i++) out[k][i] = lerp(a[k][i], b[k][i], t); const x = a.bat || b.bat; if (x) { out.bat ||= [0, 0, 0, 0, 0, 0]; const p = a.bat || b.bat, q = b.bat || a.bat; for (let i = 0; i < 6; i++) out.bat[i] = lerp(p[i], q[i], t); } else out.bat = null; out.bunt = (t > 0.5 ? b : a).bunt; return out; }
const fresh = () => { const o = {}; for (const k of ['hip', 'hr', 'cr', 'hd', 'hL', 'hR', 'fL', 'fR']) o[k] = [0, 0, 0]; o.bat = null; return o; };
// 單調三次曲線：經過每個關鍵姿勢時保持速度，不會「停一下再走」，也不會衝過頭
const FLAT = ['hip', 'hr', 'cr', 'hd', 'hL', 'hR', 'fL', 'fR'], curves = new WeakMap();
function curve(keys) {
  let c = curves.get(keys); if (c) return c; const n = keys.length, T = keys.map(k => k[0]), V = keys.map(k => [...FLAT.flatMap(f => k[1][f]), ...(k[1].bat || [])]), D = V.map(v => v.map(() => 0));
  for (let i = 1; i < n - 1; i++) for (let j = 0; j < V[i].length; j++) { const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], a = (V[i][j] - V[i - 1][j]) / h0, b = (V[i + 1][j] - V[i][j]) / h1; if (a * b > 0) { const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; D[i][j] = (w0 + w1) / (w0 / a + w1 / b); } }
  curves.set(keys, (c = { T, V, D })); return c;
}
function track(keys, t, out) {
  let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++; if (i >= keys.length - 1) return blend(keys[i][1], keys[i][1], 0, out);
  const { T, V, D } = curve(keys), h = T[i + 1] - T[i], u = Math.max(0, (t - T[i]) / h), u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, c = 3 * u2 - 2 * u3, d = (u3 - u2) * h, at = j => a * V[i][j] + b * D[i][j] + c * V[i + 1][j] + d * D[i + 1][j];
  for (let k = 0; k < 8; k++) for (let j = 0; j < 3; j++) out[FLAT[k]][j] = at(k * 3 + j); if (V[i].length > 24 && V[i + 1].length > 24) { out.bat ||= [0, 0, 0, 0, 0, 0]; for (let j = 0; j < 6; j++) out.bat[j] = at(24 + j); } else out.bat = null; out.bunt = (u > 0.5 ? keys[i + 1] : keys[i])[1].bunt; return out;
}

// 啦啦隊舞步：每 4 拍換一個動作，8 個動作一輪
const BT = 60 / 132, hop = u => Math.abs(Math.sin(u * Math.PI));
function dance(t, c, out) {
  const b = Math.max(0, t) / BT, bar = Math.floor(b / 4) % 4, q = b % 4, n = Math.floor(q), u = q - n, k = u * u * (3 - 2 * u), s = n % 2 ? -1 : 1, sw = Math.sin(b * Math.PI), j = hop(b); blend(stand, stand, 0, out); out.hip = [sw * 0.05, 0.6 + j * 0.03, 0]; out.hr = [0, sw * 0.18, sw * 0.07]; out.cr = [0, -sw * 0.12, -sw * 0.09]; out.hd = [-0.12, sw * 0.12, sw * 0.08]; out.fL = [0.17, 0.04, 0.02]; out.fR = [-0.17, 0.04, 0.02];
  if (bar === 0) { const a = 1.18 + 0.52 * Math.max(0, sw), d = 1.18 + 0.52 * Math.max(0, -sw); out.hL = [0.48, a, 0.2]; out.hR = [-0.48, d, 0.2]; } // 左右交替舉高
  else if (bar === 1) { const p = Math.sin(k * Math.PI), f = [0.36, 0.98, 0.32], g = [0.44, 1.3, 0.62]; const L = s > 0 ? p : 0, R = s < 0 ? p : 0; out.hL = f.map((v, i) => v + (g[i] - v) * L); out.hR = f.map((v, i) => (v + (g[i] - v) * R) * (i ? 1 : -1)); out.cr[1] += (R - L) * 0.35; (s > 0 ? out.fL : out.fR)[2] += p * 0.16; } // 出拳踏步
  else if (bar === 2) { const p = Math.sin(k * Math.PI); out.hL = [0.5 - p * 0.18, 0.86 + p * 0.72, 0.28]; out.hR = [-0.5 + p * 0.18, 0.86 + p * 0.72, 0.28]; const f = s > 0 ? out.fL : out.fR; f[1] = 0.04 + p * 0.2; f[2] = 0.02 + p * 0.3; out.hip[1] = 0.6 + p * 0.02; } // 抬腿舉球
  else { const p = Math.sin(k * Math.PI), h = n === 1 || n === 3 ? p : 0; out.hip = [0, 0.56 + h * 0.36, 0]; out.hr = out.cr = [0, 0, 0]; out.hd = [-0.2, 0, 0]; out.fL = [0.17 + h * 0.12, 0.04 + h * 0.3, 0]; out.fR = [-0.17 - h * 0.12, 0.04 + h * 0.3, 0]; out.hL = [0.42 + h * 0.08, 0.72 + h * 1.0, 0.2]; out.hR = [-0.42 - h * 0.08, 0.72 + h * 1.0, 0.2]; } // 大跳
  return out;
}

export const cadence = v => 7.6 + Math.min(9, v) * 1.02;
// 動作銜接時間（秒）：爆發動作要快，移動與待命要柔
const MIX = { swing: 0.05, bunt: 0.12, pitch: 0.16, throw: 0.1, dive: 0.1, jump: 0.09, slide: 0.12, catch: 0.12, field: 0.14, stretch: 0.14, tag: 0.1, under: 0.26, low: 0.22, mitt: 0.08, load: 0.12, run: 0.18, trot: 0.25, ready: 0.24, idle: 0.3, hold: 0.2, lead: 0.24, stand: 0.26, crouch: 0.26, set: 0.28 };
function samplePose(a, t, c, out) {
  out.root = null; if (a[0] === 'c' && a[1] === 'e' && a[2] === '_') { blend(stand, stand, 0, out); CELE[a.slice(3)].f(t, out); return out; }
  const breathe = Math.sin(t * 2.6 + c.seed) * 0.012;
  switch (a) {
    case 'run': {
      // 步幅與步頻都跟著實際速度走；腳著地時平順後推，離地時抬膝往前
      const v = c.v ?? 7, ph = c.ph ?? t * 13.5, A = Math.max(0.06, Math.min(0.46, (v * 0.92) / cadence(v))), w = A / 0.42, s = Math.sin(ph) * Math.min(1, w), foot = q => { const l = Math.max(0, Math.sin(q + 1.2)); return [0, 0.05 + l * l * (1.7 - 0.7 * l) * 0.36 * w, Math.cos(q + 1.2) * A - 0.05 * w]; }; blend(stand, stand, 0, out);
      const L = foot(ph), R = foot(ph + Math.PI); out.hip = [0, 0.6 + (0.5 + 0.5 * Math.cos(2 * ph)) * 0.055 * w + (1 - Math.min(1, w)) * 0.03, 0]; out.hr = [0.12 * w, s * 0.16, 0]; out.cr = [0.08 + 0.18 * w, -s * 0.34, 0]; out.hd = [-0.08 - 0.22 * w, s * 0.18, 0]; out.fL = [0.09, L[1], L[2]]; out.fR = [-0.09, R[1], R[2]];
      const g = (k0, x) => { const k = k0 * Math.min(1.05, w); return [x * (0.3 - k * k * 0.05), 0.84 - (1 - Math.min(1, w)) * 0.12 + (k + 1) * (k + 1) * 0.05 * w, 0.08 + k * 0.34]; }; out.hL = g(-Math.cos(ph + 1.2), 1); out.hR = g(-Math.cos(ph + 1.2 + Math.PI), -1); return out;
    }
    case 'trot': { samplePose('run', t * 0.72, c, out); out.cr[0] = 0.05; out.hd[0] = -0.1; if (c.fist) { out.hR = [-0.3, 1.75 + Math.sin(t * 9) * 0.1, 0.12]; } return out; }
    case 'cheer': { const k = Math.abs(Math.sin(t * 6 + c.seed)); blend(stand, stand, 0, out); out.hip[1] = 0.62 + k * 0.24; out.fL[1] = out.fR[1] = 0.04 + k * 0.22; out.hL = [0.36, 1.72 + k * 0.2, 0.08]; out.hR = [-0.36, 1.72 + k * 0.2, 0.08]; out.hd = [-0.25, Math.sin(t * 4) * 0.2, 0]; return out; }
    case 'lead': { blend(ready, ready, 0, out); out.hip[0] = Math.sin(t * 3 + c.seed) * 0.05; out.hL = [0.34, 0.6, 0.24]; out.hR = [-0.34, 0.6, 0.24]; return out; }
    case 'stance': { blend(stance, stance, 0, out); const w = Math.sin(t * 4.2 + c.seed); out.bat[3] += w * 0.1; out.bat[5] += Math.cos(t * 4.2 + c.seed) * 0.09; out.hip[1] += breathe * 1.6; return out; }
    case 'load': { const u = Math.min(1, t / 0.32), e = u * u * (3 - 2 * u); blend(stance, stance, 0, out); out.hip[0] -= 0.06 * e; out.hr[1] -= 0.2 * e; out.fL = [0.3 + 0.08 * e, 0.04 + Math.sin(u * Math.PI) * 0.14, 0.02]; out.bat[0] -= 0.05 * e; out.bat[1] += 0.03 * e; return out; }
    case 'hold': return track([[0, P({ hL: [0.04, 0.98, 0.3], hR: [-0.06, 0.96, 0.27], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, 0] })]], 0, out);
    case 'ready': blend(ready, ready, 0, out); out.hip[1] += breathe * 1.5; out.hip[0] += Math.sin(t * 1.9 + c.seed) * 0.03; return out;
    case 'idle': blend(relax, relax, 0, out); out.hip[1] += breathe; return out;
    case 'crouch': blend(crouch, crouch, 0, out); out.cr[0] += breathe; return out;
    case 'set': blend(set, set, 0, out); out.hip[1] += breathe * 0.7; return out;
    case 'walk': { samplePose('run', t * 0.5, c, out); out.cr[0] = 0.04; out.hd[0] = -0.05; out.hip[1] = 0.62; for (const f of [out.fL, out.fR]) f[1] = 0.04 + (f[1] - 0.05) * 0.5; for (const h of [out.hL, out.hR]) { h[1] = 0.7; h[2] *= 0.6; } return out; }
    case 'talk': { blend(stand, stand, 0, out); const p = Math.sin(t * 5.3), q = Math.sin(t * 3.1 + 1); out.hL = [0.3, 1.0 + p * 0.1, 0.36]; out.hR = [-0.3, 0.98 + q * 0.14, 0.34]; out.hd = [0.05 + Math.sin(t * 6) * 0.07, q * 0.12, 0]; out.cr = [0.12, q * 0.08, 0]; out.hip[1] += breathe; return out; }
    case 'listen': { blend(stand, stand, 0, out); const n = Math.sin(t * 1.7 + c.seed), k = Math.max(0, Math.sin(t * 0.9)) ** 6; out.hL = [0.19, 0.985, 0.36]; out.hR = [-0.19, 0.985, 0.36]; out.cr[0] = 0.05; out.hd = [0.04 + k * Math.sin(t * 9) * 0.12, n * 0.05, 0]; out.hip[1] += breathe; return out; }
    case 'salute': { blend(stand, stand, 0, out); out.hR = [0.085, 1.0, 0.262]; out.hd = [-0.1, 0, 0]; out.fL = [0.12, 0.04, 0]; out.fR = [-0.12, 0.04, 0]; out.hip[1] += breathe * 0.8; return out; }
    case 'dance': return dance(t, c, out);
    case 'stand': blend(stand, stand, 0, out); out.hip[1] += breathe; return out;
    default: if (typeof a !== 'string') return blend(a, a, 0, out); return K[a] ? track(K[a], t, out) : blend(stand, stand, 0, out);
  }
}
function mirror(p) { for (const [l, r] of [['hL', 'hR'], ['fL', 'fR']]) { const t = p[l]; p[l] = p[r]; p[r] = t; p[l][0] *= -1; p[r][0] *= -1; } p.hip[0] *= -1; for (const k of ['hr', 'cr', 'hd']) { p[k][1] *= -1; p[k][2] *= -1; } if (p.bat) { p.bat[0] *= -1; p.bat[3] *= -1; } }

const REACH = new Set(['ready', 'under', 'low', 'hold', 'stretch', 'catch', 'field', 'dive', 'jump', 'crouch', 'mitt', 'run']);
const DOWN = V(0, -1, 0), UP = V(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
// 兩段式 IK；target 與 pole 都在 parent 空間
function ik(up, lo, len, target, pole) {
  const s = up.position; v1.subVectors(target, s); let d = v1.length(); const max = len * 2 * 0.997; if (d > max) { v1.multiplyScalar(max / d); d = max; } if (d < 0.08) { v1.set(0, -0.08, 0); d = 0.08; }
  const h = Math.sqrt(Math.max(0, len * len - (d * d) / 4)); v2.copy(v1).normalize(); v3.copy(pole).addScaledVector(v2, -pole.dot(v2)); if (v3.lengthSq() < 1e-6) v3.set(0, 0, 1); v3.normalize(); v4.copy(v1).multiplyScalar(0.5).addScaledVector(v3, h);
  up.quaternion.setFromUnitVectors(DOWN, v2.copy(v4).normalize()); v2.subVectors(v1, v4).normalize().applyQuaternion(q1.copy(up.quaternion).invert()); lo.quaternion.setFromUnitVectors(DOWN, v2);
}

// ---------- 防穿模 ----------
// 軀幹、骨盆、頭各用一個橢球近似（胸骨座標），手肘與手若落在裡面就推到表面
const HC = V(0, 0.215, -0.01), TC = V(0, 0.17, 0), HP = V(0, 0.44, 0), hqi = new THREE.Quaternion(), hipC = V(), w1 = V(), w2 = V(), w3 = V(), w4 = V(), w5 = V(), w6 = V(), wS = V();
class Hull {
  constructor(role, w, look = {}) { this.X = []; if (role !== 'd') { if (look.beard >= 4) this.X.push([V(0, look.beard === 5 ? 0 : 0.035, 0.12), V(0.15, look.beard === 5 ? 0.13 : 0.085, 0.115)]); } this.T = V(0.2146 * w, 0.288, 0.1702 * w + (role === 'c' ? 0.035 : 0)); this.P = V(0.209 * w, 0.145, 0.182 * w + (look.belly || 0) * 0.02); this.H = role === 'd' ? V(0.285, 0.285, 0.285) : V(0.275, 0.285, 0.275); if (role === 'd') this.P.set(0.3 * w, 0.14, 0.28 * w); }
  pose(ch, hd) { this.hd = hd; hqi.copy(hd.quaternion).invert(); hipC.set(0, -0.1, 0).applyQuaternion(q2.copy(ch.quaternion).invert()); }
  depth(p, r) { const f = (q, R) => { const l = Math.hypot(q.x / (R.x + r), q.y / (R.y + r), q.z / (R.z + r)); return l >= 1 ? 0 : (1 - l) * (Math.min(R.x, R.z) + r); }; let x = 0; for (const [c, R] of this.X) x = Math.max(x, f(w1.subVectors(p, HP).applyQuaternion(hqi).sub(c), R)); return Math.max(x, f(w1.subVectors(p, TC), this.T), f(w1.subVectors(p, hipC), this.P), f(w1.subVectors(p, HP).applyQuaternion(hqi).sub(HC), this.H)); }
  push(p, r) { // 沿橢球放射方向推出；兩次迭代處理頭頸交界
    for (let i = 0; i < 3; i++) for (const [c, R, h] of [[TC, this.T], [hipC, this.P], [HC, this.H, 1], ...this.X.map(q => [...q, 1])]) { w1.copy(p); if (h) w1.sub(HP).applyQuaternion(hqi); w1.sub(c); w2.set(w1.x / (R.x + r), w1.y / (R.y + r), w1.z / (R.z + r)); const l = w2.length(); if (l >= 1) continue; if (l < 0.05) w1.set(0, 0, 0.05); w1.multiplyScalar(1.001 / Math.max(l, 0.05)).add(c); if (h) w1.applyQuaternion(this.hd.quaternion).add(HP); p.copy(w1); }
    return p;
  }
}
const SWV = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.55, -1.55, 1.9, -1.9, 2.3, -2.3];
// 選一個不會讓手肘與前臂插進身體的旋轉角，並隨時間平滑
function arm(up, lo, target, pole, hull, st, i) {
  const s = up.position; w3.subVectors(target, s); let d = w3.length(); const max = ARM * 1.994; if (d > max) { w3.multiplyScalar(max / d); d = max; } const h = Math.sqrt(Math.max(0, ARM * ARM - (d * d) / 4)), n = wS.copy(w3).normalize(); w4.copy(pole).addScaledVector(n, -pole.dot(n)); if (w4.lengthSq() < 1e-6) w4.set(0, 0, 1).addScaledVector(n, -n.z); w4.normalize();
  let best = 0, bc = 1e9; for (const a of SWV) { w5.copy(w4).applyAxisAngle(n, a).multiplyScalar(h).addScaledVector(w3, 0.5).add(s); const c = hull.depth(w5, 0.055) * 1.3 + hull.depth(w6.lerpVectors(s, w5, 0.72), 0.03) + hull.depth(w6.lerpVectors(w5, target, 0.35), 0.055) + hull.depth(w6.lerpVectors(w5, target, 0.7), 0.055) + Math.abs(a) * 0.006 + Math.abs(a - st[i]) * 0.004; if (c < bc) { bc = c; best = a; } }
  st[i] = st.on ? st[i] + (best - st[i]) * (st.k ?? 0.6) : best; w5.copy(w4).applyAxisAngle(n, st[i]); ik(up, lo, ARM, target, w5);
}

// 依球員真實特徵決定外型：身高、體重、膚色、髮色、鬍子、髮型、眼鏡、臉長（src/data/looks.json）
export function looksOf(p) {
  const h = hash(p.id + 'x'), q = LOOKS.p[p.id] || [182, 86, 4 + (h % 4), h % 3, (h >>> 4) % 5, 0, 0, 5], [cm, kg, sk, hr, beard, cut, glass, ar] = q, bmi = kg / (cm / 100) ** 2, c = (v, a, b) => Math.min(b, Math.max(a, v));
  return { skin: LOOKS.skin[sk], hair: LOOKS.hair[hr], beard, cut, glass, tall: c(1 + (cm - 184) * 0.0052, 0.92, 1.085), wide: c(0.985 + (bmi - 26) * 0.021, 0.9, 1.13), belly: c((bmi - 28.5) / 5, 0, 1), face: c((bmi - 25.5) / 7 - Math.max(0, cm - 186) * 0.022 + (4.5 - ar) * 0.05, -0.35, 1), chin: c((ar - 4.5) / 4.5, -0.6, 1), nose: (h >>> 6) % 4, iris: LOOKS.p[p.id] && p.id[0] === 'm' && sk < 7 ? ['#4a2c1a', '#5b3420', '#46603f', '#3d5a78', '#5a4a2c'][(h >>> 15) % 5] : ['#35241a', '#4a2c1a', '#2b1b13'][(h >>> 15) % 3], eye: [0, 1, 0, 2, 0, 1][(h >>> 9) % 6], bw: 0.85 + ((h >>> 12) % 5) * 0.14 };
}
export class Character {
  constructor(player, team, { role, home, fierce = false }) {
    this.player = player; this.role = role; const h = hash(player.id), pick = (a, s) => a[(h >>> s) % a.length], pool = team.league === 'MLB' || player.id[0] === 'm' ? SKIN.m : SKIN.a;
    this.lefty = role === 'b' || role === 'd' ? false : player.throws === 'L'; this.seed = (h % 628) / 100;
    const pw = player.r.pow; this.look = { skin: pick(pool, 3), hair: pick(HAIR, 7), wide: 0.84, iris: role === 'd' ? pick(['#5b3420', '#7a4a24', '#3f2a1c'], 4) : pick(['#4a2c1a', '#5b3420', '#35241a', '#46603f', '#3d5a78'].slice(0, pool === SKIN.m ? 5 : 3), 4), black: (h >>> 10) % 3 === 0, jaw: (h >>> 14) % 2, fierce, guard: (h >>> 16) % 3 !== 0, shoe: (h >>> 18) % 2, tail: h % 3, brow: 0.12 + ((h >>> 5) % 10) * 0.025, mouth: (h >>> 9) % 3, under: (h >>> 17) % 3 === 0, socks: (h >>> 19) % 2 === 0, batG: (h >>> 21) % 2, glove: pick(['#9a5b28', '#b8772f', '#5b3a22', '#c0452f', '#2d2a2a'], 8), bat: pick(['#d9a861', '#2a2320', '#a4502c', '#e3c48d'], 12) }; if (role !== 'd') Object.assign(this.look, looksOf(player), player.look);
    this.group = new THREE.Group(); this.bones = BIND.map((_, i) => { const b = new THREE.Bone(); return b; });
    PARENT.forEach((p, i) => { if (p >= 0) { this.bones[p].add(this.bones[i]); this.bones[i].position.subVectors(BIND[i], BIND[p]); } else this.bones[i].position.copy(BIND[i]); });
    const roots = new THREE.Group(); roots.add(this.bones[0], this.bones[13]); this.body = roots; this.group.add(roots); this.scale = 1.12 * (this.look.tall || 1 + (((h >>> 23) % 9) - 4) * 0.01); roots.scale.setScalar(this.scale);
    const inv = BIND.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)); const skel = new THREE.Skeleton(this.bones, inv);
    this.spec = { colors: player.suit || team.colors, role, look: this.look, lefty: this.lefty, home }; this.geos = {}; const geo = this.detail(role === 'd'); this.hull = new Hull(role, this.look.wide, this.look); this.sw = [0, 0];
    this.mesh = new THREE.SkinnedMesh(geo, bodyMat); this.line = new THREE.SkinnedMesh(geo, lineMat); for (const m of [this.mesh, this.line]) { m.frustumCulled = false; m.bind(skel, new THREE.Matrix4()); roots.add(m); }
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.tex = decal(player, team, home, role); const dm = new THREE.MeshStandardMaterial({ map: this.tex, transparent: true, roughness: 0.8, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }); this.decal = new THREE.Mesh(getDecalGeo(), dm); if (role === 'f' || role === 'b' || role === 'r' || role === 'm') { this.crest = new THREE.Mesh(getCapGeo(), dm); if (role !== 'f' && role !== 'm') this.crest.scale.setScalar(1.035); this.bones[2].add(this.crest); } this.decal.scale.set(this.look.wide * 1.02, 1, this.look.wide * 1.02); this.bones[1].add(this.decal);
    this.pose = fresh(); this.prev = fresh(); this.cur = fresh(); this.anim = ''; this.mixT = 1; this.squash = 0;
  }
  // 近景高細節、遠景低細節；切換時才建立
  detail(hi) { this.hi = hi; const g = (this.geos[hi ? 1 : 0] ||= buildGeometry({ ...this.spec, hi })); if (this.mesh) { this.mesh.geometry = g; this.line.geometry = g; } return g; }
  // s: {anim, at, batSide, ball(世界座標，可選), aimY, fist}
  apply(s) {
    const B0 = this.bones, c = { seed: this.seed, fist: s.fist, v: s.v, ph: s.ph };
    samplePose(s.anim, s.at, c, this.pose); if (s.anim === 'swing' && this.pose.bat) { const k = Math.max(0, 1 - Math.abs(s.at - 0.14) / 0.1), y = THREE.MathUtils.clamp((s.aimY ?? 0.85) / this.scale, 0.3, 1.35); this.pose.bat[1] = lerp(this.pose.bat[1], y + 0.04, k); this.pose.hip[1] -= k * Math.max(0, 0.75 - y) * 0.35; this.pose.cr[0] += k * Math.max(0, 0.8 - y) * 0.5; }
    const mir = (this.mir = this.role === 'b' ? s.batSide === 'L' : this.lefty); if (mir) mirror(this.pose);
    { const R0 = this.pose.root, n = this.rn ||= [0, 0, 0], q = 0.72 * this.scale; if (s.anim !== this.anim) { this.rp = this.started ? [Math.atan2(Math.sin(n[0]), Math.cos(n[0])), n[1], n[2]] : [0, 0, 0]; this.ru = 0; }
      this.ru = Math.min(1, (this.ru ?? 1) + (s.dt ?? 0.016) / 0.22); const k = 1 - this.ru * this.ru * (3 - 2 * this.ru); for (let i = 0; i < 3; i++) n[i] = (R0 ? R0[i] : 0) + (this.rp?.[i] || 0) * k; const y = n[0], f = n[1], R = n; this.body.rotation.set(f, y, 0, 'YXZ'); this.body.position.set(-Math.sin(y) * Math.sin(f) * q, (R ? R[2] : 0) + q - Math.cos(f) * q, -Math.cos(y) * Math.sin(f) * q); }
    // 動作切換時短暫混合
    if (s.anim !== this.anim) { this.anim = s.anim; blend(this.cur, this.cur, 0, this.prev); this.mixT = this.started ? 0 : 1; this.lastAt = s.at; } const dt = Math.max(0, Math.min(0.05, s.at - this.lastAt)); this.lastAt = s.at; this.mixT = Math.min(1, this.mixT + dt / (MIX[s.anim] || 0.2)); this.started = true; const kd = s.dt ?? dt; this.sw.k = kd > 0 ? 1 - Math.exp(-34 * kd) : 0.5;
    let p = this.pose; if (this.mixT < 1) p = blend(this.prev, this.pose, this.mixT * this.mixT * (3 - 2 * this.mixT), this.cur); else blend(this.pose, this.pose, 0, this.cur);
    const hip = B0[0], ch = B0[1]; hip.position.set(...p.hip); hip.rotation.set(p.hr[0], p.hr[1], p.hr[2], 'YXZ'); ch.rotation.set(p.cr[0], p.cr[1], p.cr[2], 'YXZ'); B0[2].rotation.set(p.hd[0], p.hd[1], p.hd[2], 'YXZ');
    hip.updateMatrix(); ch.updateMatrix(); m1.multiplyMatrices(hip.matrix, ch.matrix).invert(); m2.copy(hip.matrix).invert();
    let hL = v5.set(...p.hL), hR = v6.set(...p.hR);
    if (p.bat && this.role === 'b') { const b = B0[13], d = v7.set(p.bat[3], p.bat[4], p.bat[5]).normalize(); b.position.set(p.bat[0], p.bat[1], p.bat[2]); b.quaternion.setFromUnitVectors(UP, d); this.clearBat(b.position, d, p.bunt ? 0.42 : 0.13, m1, hip, ch); const lowIsL = !mir; const a = v5.copy(b.position), e = v6.copy(b.position).addScaledVector(d, p.bunt ? 0.42 : 0.13); if (!lowIsL) { v8.copy(a); a.copy(e); e.copy(v8); } hL = a; hR = e; b.visible = true; b.scale.setScalar(1); }
    else if (this.role === 'b' && s.anim.startsWith('cast_')) { const b = B0[13], h = mir ? hL : hR, k = mir ? 1 : -1, d = v7.set(h.x - k * 0.2, h.y - 0.95, h.z).normalize(); d.y += 0.75; d.z += 0.12; d.normalize(); b.position.copy(h); b.quaternion.setFromUnitVectors(UP, d); b.visible = true; b.scale.setScalar(1); } // 出招時單手握棒
    else B0[13].scale.setScalar(0.0001);
    // 接球時手套提早伸向球，接到後慢慢收回；位移量做平滑，不會一格就跳過去
    { const ro = (this.ro ||= V()), kd = s.dt ?? dt, g = this.lefty ? hR : hL, want = v9.set(0, 0, 0); let on = false;
      if (s.ball && REACH.has(s.anim)) { this.group.updateMatrixWorld(); v8.copy(s.ball); this.body.worldToLocal(v8); const dist = v8.distanceTo(v7.set(0, 1, 0.1)), k = THREE.MathUtils.clamp(((s.reach ?? 1.7) + 1.3 - dist) / 1.5, 0, 1); if (k > 0) { on = true; v7.set(0, 1.1, 0); const o = want.subVectors(v8, v7); if (o.length() > 0.72) o.setLength(0.72); o.add(v7).sub(g).multiplyScalar(k * k * (3 - 2 * k)); } }
      want.sub(ro); const l = want.length(), mx = (on ? 13 : 6) * kd; want.multiplyScalar(1 - Math.exp(-(on ? 34 : 13) * kd)); if (want.length() > mx) want.setLength(mx); if (l > 1e-5) ro.add(want); g.add(ro); }
    hL.applyMatrix4(m1); hR.applyMatrix4(m1); this.sw.on = this.moving; this.moving = true;
    if (Character.solid) { this.hull.pose(ch, B0[2]); const held = p.bat && this.role === 'b', gl = this.role === 'f' || this.role === 'c', rad = l => (this.role === 'd' ? 0.12 : gl && l !== this.lefty ? 0.085 : 0.062); if (!held) { this.hull.push(hL, rad(true)); this.hull.push(hR, rad(false)); if (this.role === 'd') { const k = 0.15 - hL.x; if (k > 0) hL.x += k; const j = 0.15 + hR.x; if (j > 0) hR.x -= j; } } arm(B0[3], B0[4], hL, pL, this.hull, this.sw, 0); arm(B0[5], B0[6], hR, pR, this.hull, this.sw, 1); }
    else { ik(B0[3], B0[4], ARM, hL, pL); ik(B0[5], B0[6], ARM, hR, pR); }
    v5.set(...p.fL).applyMatrix4(m2); v7.set(0.12, 0.1, 1); ik(B0[7], B0[8], LEG, v5, v7); v6.set(...p.fR).applyMatrix4(m2); v7.set(-0.12, 0.1, 1); ik(B0[10], B0[11], LEG, v6, v7);
    for (const [t, sh, f, sd] of [[7, 8, 9, 1], [10, 11, 12, -1]]) { q2.copy(hip.quaternion).multiply(B0[t].quaternion).multiply(B0[sh].quaternion).invert(); const a0 = Math.max(0, Math.min(1, ((sd > 0 ? p.fL[1] : p.fR[1]) - 0.07) / 0.2)), air = a0 * a0 * (3 - 2 * a0); q1.setFromEuler(eu.set(air * (0.5 + p.hr[0]), sd * 0.22 + p.hr[1] * 0.7, 0)); B0[f].quaternion.copy(q2.multiply(q1)); }
  }
  // 接手另一個模型的姿勢（打者變跑者），避免畫面跳一下
  adopt(o) { blend(o.cur, o.cur, 0, this.cur); this.cur.bat = null; this.anim = ''; this.started = true; this.lastAt = 0; this.sw[0] = o.sw[0]; this.sw[1] = o.sw[1]; }
  // 球棒整支平移，讓握把處的雙手與棒身都在身體外側
  clearBat(pos, d, gap, toChest, hip, ch) {
    if (!Character.solid) return; this.hull.pose(ch, this.bones[2]); const move = V(), rot = new THREE.Quaternion().copy(hip.quaternion).multiply(ch.quaternion);
    for (let n = 0; n < 6; n++) { let big = 0; for (const [y, r] of [[0, 0.055], [gap, 0.055], [0.3, 0.03], [0.45, 0.035], [0.6, 0.045], [0.75, 0.045]]) { const a = w6.copy(pos).addScaledVector(d, y).applyMatrix4(toChest), o = a.clone(); this.hull.push(a, r); const q = a.sub(o); if (q.length() > big) { big = q.length(); move.copy(q); } } if (big < 0.002) break; pos.add(move.applyQuaternion(rot)); }
  }
  // 手中球位置（世界座標）
  hand(which, out) { const b = this.bones[which === 'L' ? 4 : 6]; b.updateWorldMatrix(true, false); return out.set(0, -0.28, 0.04).applyMatrix4(b.matrixWorld); }
  throwHand(out) { return this.hand(this.lefty ? 'L' : 'R', out); } gloveHand(out) { return this.hand(this.lefty ? 'R' : 'L', out); }
  batTip(out, k = 0.8) { const b = this.bones[13]; b.updateWorldMatrix(true, false); return out.set(0, k, 0).applyMatrix4(b.matrixWorld); }
  dispose() { for (const g of Object.values(this.geos)) g.dispose(); this.tex.dispose(); this.decal.material.dispose(); this.mesh.skeleton.dispose(); this.group.removeFromParent(); }
}
Character.solid = true;
const v5 = V(), v6 = V(), v7 = V(), v8 = V(), v9 = V(), pL = V(0.55, -0.5, -0.65), pR = V(-0.55, -0.5, -0.65), eu = new THREE.Euler();
