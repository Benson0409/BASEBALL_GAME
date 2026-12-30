// 大頭卡通球員：單一 SkinnedMesh + 描邊，四肢以兩段式 IK 擺姿勢。
import { CELE } from './celebrate.js';
import { FINE } from './realm-ground.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import LOOKS from '../data/looks.json' with { type: 'json' };
import { torsoOf, torsoMesh, tuckIn, headOf, edge, hairMesh, hangMesh, ropeMesh, bagMesh, beardMesh, strip, hatOf, hatMesh, brimMesh, seamMesh, tube, patch, sm } from './body.js';
import { mold, renormal, fitTorso, fitHead, fitPants } from './mold.js';
import castClips from './cast-clips.json' with { type: 'json' };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const B = { hip: 0, chest: 1, head: 2, uaL: 3, faL: 4, uaR: 5, faR: 6, thL: 7, shL: 8, ftL: 9, thR: 10, shR: 11, ftR: 12, bat: 13 };
const ARM = 0.25, LEG = 0.31, SH = [0.235, 0.36, 0], HIPX = 0.11;
const SKIN = { a: ['#f3cba4', '#eebd92', '#e2ab7e', '#d59c6e'], m: ['#f3cba4', '#e2ab7e', '#c98d5f', '#a56b43', '#7d4d30', '#5f3a26'] };
const HAIR = ['#1b1512', '#2a1d16', '#3a261a', '#5a3b22', '#8a6234'];
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// 角色材質：頂點色 + 每頂點粗糙度，布料帶細織紋，邊緣光讓角色從草地上跳出來
const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.55 });
bodyMat.onBeforeCompile = s => { s.uniforms.fineK = FINE;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSurf; attribute vec4 aPaint; varying vec2 vSurf; varying vec3 vRest; varying vec4 vPaint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vRest = position; vPaint = aPaint;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vSurf; varying vec3 vRest; varying vec4 vPaint; uniform float fineK;
float bar(float d, float w) { float e = max(fwidth(d), 1e-5); return clamp((w - abs(d)) / e + 0.5, 0.0, 1.0); }
float vh(vec3 p) { p = fract(p * vec3(.1031, .1130, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(vh(i), vh(i + vec3(1, 0, 0)), f.x), mix(vh(i + vec3(0, 1, 0)), vh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(vh(i + vec3(0, 0, 1)), vh(i + vec3(1, 0, 1)), f.x), mix(vh(i + vec3(0, 1, 1)), vh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float near1(float y, float c, float w) { float d = (y - c) / w; return exp(-d * d); }
// 布料的皺褶高度（公尺）：集中在腰際、手肘、膝蓋與褲腳
float folds(vec3 p) { float side = abs(p.x), leg = step(p.y, 0.62), slv = step(0.2, side) * step(0.62, p.y);
  float a = near1(p.y, 0.815, 0.045) * (1.0 - slv) * step(0.77, p.y) + slv * (near1(p.y, 0.875, 0.05) + near1(p.y, 1.03, 0.05) * 0.6) + leg * (near1(p.y, 0.365, 0.075) + near1(p.y, 0.16, 0.06) * 0.8) + near1(p.y, 0.6, 0.05) * (1.0 - slv) * 0.6;
  float w = sin(p.y * 118.0 + sin(p.x * 26.0 + p.z * 19.0) * 2.1 + sin(p.x * 41.0 - p.z * 33.0 + p.y * 17.0) * 1.3); return a * (w * 0.5 + 0.5) * 0.0042 + sin(p.x * 27.0 + p.y * 15.0) * sin(p.z * 25.0 - p.y * 11.0 + 1.3) * 0.0014; }
vec3 bump(vec3 n, vec3 pos, float h, float face) { vec3 sx = dFdx(pos), sy = dFdy(pos), a = cross(sy, n), b = cross(n, sx); float d = dot(sx, a) * face; vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g); }`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float px = length(fwidth(vRest)), k = clamp(1.4 - px * 110.0, 0.0, 1.0) * fineK; // 遠處自動略過，不多花力氣
        if (k > 0.0) { float t = vSurf.y, h = 0.0; if (t > 0.5 && t < 1.5) h = folds(vRest); else if (t > 1.5 && t < 2.5) h = vn(vRest * 60.0) * 0.0016; if (h != 0.0) normal = bump(normal, -vViewPosition, h * k, faceDirection); } }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      { float mk = 0.0; // 條紋直接畫在布上：1 褲管側線、2 前襟滾邊、3 袖口滾邊
        if (vPaint.w > 2.5) mk = max(bar(vRest.y - 0.9555, 0.0105), bar(vRest.y - 0.9785, 0.0035)); else if (vPaint.w > 1.5) mk = vRest.z > 0.0 ? bar(abs(vRest.x) - 0.05, 0.006) * step(0.79, vRest.y) * step(vRest.y, 1.16) : 0.0; else if (vPaint.w > 0.5) mk = abs(vRest.x) > 0.115 ? bar(vRest.z - 0.002, 0.0125) * step(vRest.y, 0.755) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vPaint.rgb, mk); }
      { float px = fwidth(vRest.y) * 260.0; float sy = vSurf.y, cl = step(0.5, sy) * step(sy, 1.5), hr = max(-sy, 0.0); if (hr > 0.0) { float a = atan(vRest.x, vRest.z + 0.02) * 46.0 + sin(vRest.y * 38.0) * 1.3; float st = sin(a) * 0.6 + sin(a * 2.3 + vRest.y * 60.0) * 0.4; diffuseColor.rgb *= 1.0 + hr * 0.13 * st * clamp(1.0 - px * 0.5, 0.0, 1.0); } float weave = sin(vRest.y * 520.0) * sin((vRest.x + vRest.z) * 520.0); diffuseColor.rgb *= 1.0 + cl * 0.055 * weave * clamp(1.0 - px, 0.0, 1.0);
        float fold = sin(vRest.y * 34.0 + sin(vRest.x * 21.0 + vRest.z * 13.0) * 1.6); diffuseColor.rgb *= 1.0 - cl * 0.05 * smoothstep(0.35, 1.0, fold);
        float fine = clamp(1.4 - length(fwidth(vRest)) * 170.0, 0.0, 1.0) * fineK;
        if (fine > 0.0) {
          if (cl > 0.5 && vPaint.w > 1.5) { float d = length(vec3(abs(vRest.x) - 0.235, vRest.y - 1.12, vRest.z)) - 0.112; float sm1 = bar(d, 0.0016), st = bar(d - 0.006, 0.0009) * step(0.4, fract(atan(vRest.z, vRest.y - 1.12) * 26.0)); diffuseColor.rgb *= 1.0 - (sm1 * 0.3 + st * 0.22) * fine; } // 肩線車縫
          if (cl > 0.5 && vPaint.w > 0.5 && vPaint.w < 1.5 && vRest.z < -0.03 && vRest.y > 0.6) { vec2 q = vec2(abs(vRest.x) - 0.1, vRest.y - 0.69); float w = bar(q.y, 0.0016) * step(abs(q.x), 0.045); diffuseColor.rgb *= 1.0 - w * 0.34 * fine; } // 後口袋
          if (sy > 1.5 && sy < 2.5) diffuseColor.rgb *= 1.0 + (vn(vRest * 33.0) - 0.5) * 0.2 * fine; // 皮革色差
          if (sy > 2.5 && sy < 3.5) { float gr = sin(vRest.x * 420.0 + vn(vRest * vec3(30.0, 5.0, 30.0)) * 9.0); diffuseColor.rgb *= 1.0 + gr * 0.075 * fine; } // 木紋
        } }`)
    .replace('#include <opaque_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); if (vSurf.y > 3.5) outgoingLight += diffuseColor.rgb * vec3(0.10, 0.028, 0.012) * (1.0 - clamp(normal.y, 0.0, 1.0)); outgoingLight += diffuseColor.rgb * rim * (0.12 + 0.14 * clamp(normal.y, 0.0, 1.0));
      #include <opaque_fragment>`);
};
const lineMat = new THREE.MeshBasicMaterial({ color: '#1a1f28', side: THREE.BackSide });
export const lineW = { value: 0.0095 }; // 描邊粗細；大頭特寫時改細
lineMat.onBeforeCompile = s => { s.uniforms.lineW = lineW; s.vertexShader = 'uniform float lineW; attribute vec4 aPaint;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * lineW * (aPaint.w < 0.5 ? 1.0 - aPaint.x : 1.0);').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = projectionMatrix * vec4(mvPosition.xyz * (1.0 + 0.014 / max(0.1, -mvPosition.z)), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; if (aPaint.w < -0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }'); };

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
const MAT = { cloth: [0.86, 1], skin: [0.58, 4], hair: [0.62, -1], gloss: [0.2, 0], leather: [0.5, 2], eye: [0.12, 0], metal: [0.28, 0], rubber: [0.8, 0], wood: [0.34, 3] };
class Builder {
  constructor() { this.g = []; this.m = 'cloth'; this.soft = null; this.mix = null; }
  // 直接放入算好的曲面（座標以骨頭為原點）；mix 決定關節附近怎麼分給另一根骨頭
  put(geo, bone, color, mix = null, mat = this.m, off = BIND[bone]) { this.mix = mix; this.add(geo, bone, color, [off.x, off.y, off.z], [0, 0, 0], [1, 1, 1], mat); this.mix = null; geo.dispose(); }
  add(geo, bone, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], mat = this.m) {
    const src = geo.index ? geo : geo.clone(), g = geo.index ? geo.clone() : src; g.deleteAttribute('uv'); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scl)));
    const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), sf = new Float32Array(n * 2), S = MAT[mat];
    for (let i = 0; i < n; i++) { c.toArray(col, i * 3); si[i * 4] = bone; sw[i * 4] = 1; sf[i * 2] = S[0]; sf[i * 2 + 1] = S[1]; const mx = this.mix?.(g.attributes.position.getX(i), g.attributes.position.getY(i)); if (mx && mx[1] > 0) { si[i * 4 + 1] = mx[0]; sw[i * 4] = 1 - mx[1]; sw[i * 4 + 1] = mx[1]; } else if (this.soft && bone === 2) { const k = Math.min(this.soft[2], Math.max(0, (this.soft[0] - (g.attributes.position.getY(i) - BIND[2].y)) / this.soft[1])); si[i * 4 + 1] = 1; sw[i * 4] = 1 - k; sw[i * 4 + 1] = k; } }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('aSurf', new THREE.BufferAttribute(sf, 2)); g.setAttribute('aPaint', new THREE.BufferAttribute(new Float32Array(n * 4).fill(this.flat ? -1 : 0), 4)); this.g.push(g); // flat：五官不描邊
  }
  // Blender 零件。cols：每個色槽的顏色；fit：依身材變形；wt(x,y,z)：骨頭權重；flip：左右鏡射；paint：[顏色, 代號]；tone：逐點調色
  cast(name, bone, cols, { fit, wt, flip, paint, mats, tone, smooth, thin, off = BIND[bone] } = {}) {
    const M = mold(name, HI === 2 ? 0 : HI ? 1 : 2), n = M.N, P = new Float32Array(n * 3), Q = new Float32Array(n * 3), C = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), sf = new Float32Array(n * 2), pt = new Float32Array(n * 4), v = [0, 0, 0], K = cols.map(c => new THREE.Color(c)), S = cols.map((_, i) => MAT[mats?.[i] || this.m]), pc = paint && new THREE.Color(paint[0]), t = new THREE.Color(), idx = new Uint32Array(M.i.length);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) v[k] = M.p[i * 3 + k]; const o = Math.min(cols.length - 1, M.slot[i]), ao = 1 - (1 - M.ao[i]) * 0.8; t.copy(K[o]); tone?.(v, t, o); if (thin) pt[i * 4] = thin(v); fit?.(v); if (flip) v[0] = -v[0]; P[i * 3] = v[0] + off.x; P[i * 3 + 1] = v[1] + off.y; P[i * 3 + 2] = v[2] + off.z; Q[i * 3] = flip ? -M.n[i * 3] : M.n[i * 3]; Q[i * 3 + 1] = M.n[i * 3 + 1]; Q[i * 3 + 2] = M.n[i * 3 + 2];
      C[i * 3] = t.r * ao; C[i * 3 + 1] = t.g * ao; C[i * 3 + 2] = t.b * ao; sf[i * 2] = S[o][0]; sf[i * 2 + 1] = S[o][1]; if (pc) { pt[i * 4] = pc.r * ao; pt[i * 4 + 1] = pc.g * ao; pt[i * 4 + 2] = pc.b * ao; pt[i * 4 + 3] = paint[1]; }
      const W = wt ? wt(v[0], v[1], v[2]) : null; if (W) { let j = 0, sum = 0; for (const [b, w] of W) if (w > 0.002 && j < 4) { si[i * 4 + j] = b; sw[i * 4 + j++] = w; sum += w; } for (let k = 0; k < j; k++) sw[i * 4 + k] /= sum; } else { si[i * 4] = bone; sw[i * 4] = 1; }
    }
    for (let i = 0; i < idx.length; i += 3) { idx[i] = M.i[i]; idx[i + 1] = M.i[i + (flip ? 2 : 1)]; idx[i + 2] = M.i[i + (flip ? 1 : 2)]; }
    if (smooth) renormal(name, HI === 2 ? 0 : HI ? 1 : 2, P, idx, Q); const g = new THREE.BufferGeometry(); for (const [k, a, z] of [['position', P, 3], ['normal', Q, 3], ['color', C, 3], ['skinIndex', si, 4], ['skinWeight', sw, 4], ['aSurf', sf, 2], ['aPaint', pt, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, z)); g.setIndex(new THREE.BufferAttribute(idx, 1)); this.g.push(g);
  }
  // 沿著幾個點的細線（眼線、鼻影）
  line(pts, r, bone, color) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n2(HI === 2 ? 20 : 10, 5), r, n2(6, 4)); this.put(g, bone, color); }
  use(m) { this.m = m; return this; }
  build() { const m = mergeGeometries(this.g); this.g.forEach(g => g.dispose()); return m; }
}
// 綁定姿勢下各骨骼的世界座標
const BIND = [V(0, 0.66, 0), V(0, 0.76, 0), V(0, 1.2, 0), V(0.235, 1.12, 0), V(0.235, 0.87, 0), V(-0.235, 1.12, 0), V(-0.235, 0.87, 0), V(0.11, 0.66, 0), V(0.11, 0.35, 0), V(0.11, 0.04, 0), V(-0.11, 0.66, 0), V(-0.11, 0.35, 0), V(-0.11, 0.04, 0), V(0, 0, 0), V(0, 1.42, 0.02), V(0.235, 0.67, 0), V(-0.235, 0.67, 0)]; const LID = 14, HAND = { 4: 15, 6: 16 }, WRIST = 0.2;
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11, -1, 2, 4, 6];

// 客隊球衣一律深色、主隊一律白色系，兩隊顏色再接近也分得出來
export function roadKit(c) { const L = lum(c.p), j = L <= 0.205 ? mix(c.p, '#0a0f18', 0.28) : lum(c.s) <= 0.1 ? mix(c.s, '#3a4456', 0.25) : mix(c.p, '#0a0f18', 0.62); return { jersey: mix(j, '#8f99a6', 0.05), ink: L > 0.3 ? c.p : '#f7f3e8' }; }
const homeInk = c => (lum(c.p) < 0.42 ? c.p : lum(c.s) < 0.3 ? c.s : mix(c.p, '#1a1205', 0.45)); // 亮色系球隊在白衣上改用深色字
const isCap = role => role === 'f' || role === 'm' || role === 'u', CAPE = [[0, 0.29], [1.2, 0.272], [2.2, 0.246], [Math.PI, 0.236]];
const GAP = 0.0036; // 兩眼距離的變化量
// 真人比例的五官：眼皮、雙眼皮、眉毛、嘴唇都依量到的比例畫，g 的每一項是與平均的差距（標準差）
function manFace(b, look, g, hs, hi, N, at, shade) {
  b.flat = true; const PI = Math.PI, skin = look.skin, F = look.fierce, dark = lum(skin) < 0.25, lash = mix(shade, '#20120e', 0.72), X = 0.0915 + g.gap * GAP + g.ew * 0.0008, kx = 0.9 + g.ew * 0.036, EY = 0.213, ER = 0.0505, C0 = [ER * kx, ER * 1.12, ER * 0.42];
  const up = F ? 0.3 : Math.max(0.16, Math.min(0.66, 0.4 + g.eh * 0.115)), dn = F ? 0.42 : Math.max(0.36, Math.min(0.66, 0.52 + g.eh * 0.035)), tl = (F ? -0.2 : 0.02 + g.tilt * 0.05);
  for (const s of [1, -1]) {
    const E = [s * X, EY, 0.2265], R = new THREE.Matrix4().compose(V(...E), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * 0.3, s * tl)), V(1, 1, 1)), on = (u, v, k = 1) => { const z = Math.sqrt(Math.max(0, 1 - u * u - v * v)); return V(u * C0[0] * k, v * C0[1] * k, z * C0[2] * k + (k - 1) * 0.012).applyMatrix4(R).toArray(); };
    b.add(G.sph(ER, 14, 10), 2, '#f6f2ea', at(2, ...E), [0, s * 0.3, s * tl], [kx, 1.12, 0.42], 'eye');
    const look1 = 0.0045 * s; b.add(G.sph(0.0275, 12, 9), 2, look.iris, at(2, E[0] - look1, EY - 0.001, 0.2425), [0, s * 0.3, 0], [0.96, 1.06, 0.36], 'eye'); b.add(G.sph(0.0152, 9, 7), 2, '#0f0b0a', at(2, E[0] - look1 * 1.3, EY - 0.001, 0.2515), [0, s * 0.3, 0], [0.96, 1.06, 0.3], 'eye'); b.add(G.sph(0.0064, 6, 4), 2, '#ffffff', at(2, E[0] - look1 + 0.0078, EY + 0.0095, 0.2568), [0, 0, 0], [1, 1, 0.6], 'eye');
    if (hi) b.add(G.sph(0.0218, 10, 8), 2, mix(look.iris, '#ffd9a0', 0.2), at(2, E[0] - look1, EY - 0.005, 0.2462), [0, s * 0.3, 0], [0.95, 0.98, 0.34], 'eye');
    // 上下眼皮：貼著眼球的弧面，邊緣就是眼睛的形狀
    const U = u => up * (1 - 0.72 * Math.abs(u) ** 2.3) - 0.06 * u * s, D = u => -dn * (1 - 0.62 * Math.abs(u) ** 2.2), lid = (top, k) => { const pos = [], idx = [], n = N(16, 9), m = 5; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, lim = Math.sqrt(Math.max(0, 1 - u * u)), e = Math.max(-lim, Math.min(lim, top ? U(u) : D(u))), v = e + ((top ? lim : -lim) - e) * (j / m); pos.push(...on(u * 0.999, v * 0.999, j === m ? 0.96 : k)); if (i < n && j < m) { const q = j * (n + 1) + i; top ? idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1) : idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } } const G2 = new THREE.BufferGeometry(); G2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G2.setIndex(idx); G2.computeVertexNormals(); return G2; };
    b.use('skin'); b.put(lid(true, 1.075), 2, mix(skin, '#8a3c22', dark ? 0.1 : 0.13)); b.put(lid(false, 1.06), 2, mix(skin, '#8a3c22', 0.07));
    const row = (f, k, a = -0.93, z = 0.93, n = 7) => Array.from({ length: n }, (_, i) => { const u = a + ((z - a) * i) / (n - 1); return on(u, f(u), k); });
    b.line(row(U, 1.085), 0.0043, 2, lash); if (hi) { b.line(row(D, 1.065, -0.8, 0.8), 0.0014, 2, mix(shade, '#5a2a1c', 0.45)); if (look.fold !== 0 && !F) b.line(row(u => U(u) + 0.17, 1.09, -0.8, 0.85), 0.0016, 2, mix(skin, '#6a2c1a', 0.42)); }
    if (hi) b.add(G.sph(ER * 1.08, 16, 12), LID, mix(skin, '#8a3c22', 0.1), [s * X, BIND[2].y + EY, 0.2275], [0, s * 0.3, s * tl], [kx * 1.01, 1.13, 0.5]); // 眨眼用的眼皮
    // 眉毛：內側粗、外側細
    const y0 = 0.279 + g.brh * 0.0058, bt = (g.bti * 0.0055), w = (0.0098 + g.brt * 0.0021) * (look.bw ? 0.55 + look.bw * 0.45 : 1); b.use('hair');
    b.put(strip(hs, (F ? [[0.13, 0.25, 0.011], [0.27, 0.265, 0.0135], [0.47, 0.291, 0.011], [0.62, 0.3, 0.004]] : [[0.165 - g.brt * 0.012, y0 - 0.006 - bt, w * 0.62], [0.25, y0 + 0.001 - bt * 0.4, w], [0.42, y0 + 0.0055 + bt * 0.6, w * 0.88], [0.6, y0 - 0.0065 + bt, w * 0.28]]).map(([a, y, q]) => [s * a, y, q]), 0.0065, 0.0072, N(18, 8)), 2, mix(look.hair, skin, 0.06)); b.use('skin');
    if (look.black) b.add(G.cap(0.0115, 0.04), 2, '#1b1a1c', at(2, ...hs(s * 0.42, 0.16, 0.0015)), [0.1, s * 0.4, PI / 2 + s * 0.1], [1, 1, 0.3]);
    if (hi && !F) b.put(strip(hs, [[s * 0.15, 0.155, 0.0006], [s * 0.21, 0.13, 0.002], [s * (0.245 + g.mw * 0.012), 0.1, 0.0006]], -0.0004, 0.0014, 8, 5), 2, mix(skin, '#7a3420', 0.3)); // 法令紋
  }
  if (F) return; const mw = 0.2 + g.mw * 0.016, my = 0.092, sm1 = 0.004 + g.smile * 0.0035, lp = 0.0072 + g.lip * 0.0019, red = mix(skin, dark ? '#7c3a36' : '#b4483f', 0.4), L = (a, k) => my + sm1 * (a / mw) ** 2 * 1.4 + k;
  const teeth = look.mouth === 0, op = teeth ? 0.0085 : 0;
  if (teeth) { const M = (c, o, k, m) => b.put(patch((a, y, e) => hs(a, L(a, y), e), y => -mw * 0.94 * Math.sqrt(Math.max(0.03, 1 - (y / (op * 1.15)) ** 2)), y => mw * 0.94 * Math.sqrt(Math.max(0.03, 1 - (y / (op * 1.15)) ** 2)), -op * k, op, o, N(14, 8), N(6, 4), 0.004), 2, c, null, m); M('#5a1c18', 0.001, 1, 'skin'); M('#ffffff', 0.0025, 0.45, 'eye'); }
  b.put(strip(hs, [-1, -0.62, -0.24, 0, 0.24, 0.62, 1].map((u, i) => [u * mw, L(u * mw, op + lp * [0, 0.55, 0.95, 0.72, 0.95, 0.55, 0][i]), Math.max(0.0008, lp * [0.1, 0.55, 0.85, 0.7, 0.85, 0.55, 0.1][i])]), 0.0012, 0.0048, N(22, 10)), 2, red); // 上唇
  b.put(strip(hs, [-1, -0.6, 0, 0.6, 1].map((u, i) => [u * mw * 0.95, L(u * mw, -op - lp * [0, 0.85, 1.25, 0.85, 0][i]), Math.max(0.0008, lp * [0.1, 0.8, 1.15, 0.8, 0.1][i])]), 0.0014, 0.0062, N(22, 10)), 2, mix(red, '#ffb4a0', 0.12)); // 下唇
  if (!teeth) b.put(strip(hs, [-1.06, -0.6, 0, 0.6, 1.06].map((u, i) => [u * mw, L(u * mw, 0), [0.0006, 0.0017, 0.0019, 0.0017, 0.0006][i]]), 0.0052, 0.0022, N(22, 10), 6), 2, '#4e1d17');
  if (hi) b.put(strip(hs, [[-0.1, my - lp * 3.4 - 0.009, 0.0008], [0, my - lp * 3.4 - 0.0115, 0.0026], [0.1, my - lp * 3.4 - 0.009, 0.0008]], -0.0008, 0.0016, 8, 5), 2, mix(skin, '#7a3420', 0.24));
}
function buildGeometry({ colors, role, look, lefty, home, hi = true }) {
  HI = hi; const b = new Builder(), at = (i, x, y, z) => [BIND[i].x + x, BIND[i].y + y, BIND[i].z + z], dance = role === 'd', bat = role === 'b', run = role === 'r', helm = bat || run, PI = Math.PI;
  const road = roadKit(colors), jersey = dance || role === 'u' || role === 'a' ? colors.p : home ? '#efebe0' : road.jersey, sleeve = colors.p, pants = role === 'a' ? mix(colors.p, '#000000', 0.25) : role === 'u' ? '#8d949e' : home ? '#ece8dc' : '#9da5af', acc = role === 'a' ? mix(colors.p, '#000000', 0.25) : dance ? (colors.p === '#ffffff' ? '#1d2430' : '#f7f3e8') : role === 'u' ? '#f7f3e8' : home ? homeInk(colors) : road.ink, cap = colors.p, brim = lum(colors.s) > 0.93 ? colors.p : colors.s;
  const w = look.wide, skin = look.skin, shade = mix(skin, '#8a3c22', 0.2), RX = 0.2146 * w, RZ = 0.1702 * w;
  // ---- 軀幹 ----
  const N = (h, l) => (HI === 2 ? h * 2 : HI ? h : l), T = torsoOf(look), JT = (x, y) => [0, tuckIn(y - BIND[1].y)]; // 上衣下緣跟著骨盆
  const WT = f => (x, y) => { const [o, k] = f(x, y + BIND[1].y); return [[1, 1 - k], [o, k]]; }, tuckP = role !== 'a' && role !== 'u' && !dance && look.socks;
  b.use('cloth'); if (dance) b.put(torsoMesh(T, N(36, 16), N(20, 8)), 1, jersey, JT); else b.cast('jersey', 1, [jersey], { fit: fitTorso(look), wt: WT(JT), paint: role === 'a' ? null : [acc, 2] });
  if (!dance) {
    b.cast(tuckP ? 'knick' : 'pants', 0, [pants], { fit: fitPants(w, look.belly || 0), paint: role === 'a' ? null : [acc, 1], wt: (x, y) => { const th = sm((0.02 - y) / 0.14), l = sm((x + 0.025) / 0.05), kn = sm((-LEG + 0.065 - y) / 0.13); return [[0, 1 - th], [7, th * l * (1 - kn)], [8, th * l * kn], [10, th * (1 - l) * (1 - kn)], [11, th * (1 - l) * kn]]; } });
    if (role !== 'a') { // 前襟、鈕扣、領口都貼著胸口的曲面
      if (hi) for (const y of [0.075, 0.125, 0.25, 0.3, 0.348]) { const q = T(0, y, -0.003); b.add(G.sph(0.0115, 10, 8), 1, lum(jersey) > 0.7 ? '#c9c3b2' : '#f3eede', at(1, ...q), [0, 0, 0], [1, 1, 0.75], 'eye'); } // 赤道埋進衣服，描邊才不會露出半圈
    }
    b.put(tube([[0.392, 0.108, 0.1, 0, 0.002], [0.405, 0.112, 0.106, 0, 0.004], [0.422, 0.1, 0.098, 0, 0.004], [0.43, 0.09, 0.09, 0, 0.004]].map(r => [r[0], r[1] * (0.5 + w * 0.5), r[2] * (0.5 + w * 0.5), 0, r[4]]), N(28, 14), 2), 1, role === 'a' ? '#fbf8ef' : acc);
    const belt = [[0.082, 0.2, 0.166], [0.086, 0.2075, 0.1735], [0.116, 0.2085, 0.1745], [0.12, 0.2, 0.166]].map(r => [r[0], r[1] * w + look.belly * 0.004 || r[1] * w, r[2] * w + (look.belly || 0) * 0.012, 0, (look.belly || 0) * 0.012]); b.put(tube(belt, N(36, 16), 2), 0, '#20242c', null, 'leather');
    b.add(G.cyl(0.024, 0.024, 0.01, 16), 0, '#d8b04a', at(0, 0, 0.101, 0.1755 * w + (look.belly || 0) * 0.024), [PI / 2, 0, 0], [1.25, 1, 0.82], 'metal');
    if (hi) for (const a of [0.62, 1.4, 2.45, 3.83, 4.88, 5.66]) b.add(G.cap(0.0075, 0.034), 0, pants, at(0, Math.sin(a) * 0.2085 * w, 0.101, Math.cos(a) * 0.1745 * w + (look.belly || 0) * 0.012 * (1 + Math.max(0, Math.cos(a)))), [0, a, 0], [1.3, 1, 0.7]);
  } else { // 啦啦隊：背心、百褶裙與安全褲
    b.add(G.sph(0.185), 0, '#23262f', at(0, 0, -0.02, 0), [0, 0, 0], [1.02 * w, 0.72, 0.92 * w]); b.add(G.skirt(), 0, colors.s === '#ffffff' || lum(colors.s) > 0.9 ? '#ffffff' : colors.s, at(0, 0, -0.005, 0), [0, 0, 0], [1.03 * w, 1, 0.94 * w]);
    b.add(G.cyl(0.194, 0.198, 0.05, 20), 0, colors.p, at(0, 0, 0.1, 0), [0, 0, 0], [1.05 * w, 1, 0.92 * w]); b.put(tube([[0.39, 0.1, 0.094], [0.405, 0.105, 0.1], [0.425, 0.088, 0.088]], N(28, 14), 2), 1, '#ffffff');
    b.put(patch(T, -PI, PI, 0.09, 0.108, 0.004, N(36, 16), 1), 1, '#ffffff');
  }
  if (role === 'a') { // 主播：襯衫、翻領、領帶
    const e = y => 0.05 + Math.max(0, y - 0.07) * 1.55; b.put(patch(T, y => -e(y), e, 0.07, 0.4, 0.008, N(8, 4), N(14, 7)), 1, '#fbf8ef', JT); const lap = mix(colors.p, '#ffffff', 0.13), wd = y => 0.05 + 0.24 * sm((y - 0.06) / 0.17) * (1 - 0.45 * sm((y - 0.27) / 0.1));
    for (const s of [1, -1]) b.put(patch(T, y => (s > 0 ? e(y) - 0.02 : -e(y) - wd(y)), y => (s > 0 ? e(y) + wd(y) : -e(y) + 0.02), 0.06, 0.385, 0.017, N(6, 3), N(14, 7)), 1, lap, JT);
    b.put(patch(T, y => -0.05 - 0.05 * sm((0.3 - y) / 0.16) * (y < 0.11 ? Math.max(0.12, (y - 0.075) / 0.035) : 1), y => 0.05 + 0.05 * sm((0.3 - y) / 0.16) * (y < 0.11 ? Math.max(0.12, (y - 0.075) / 0.035) : 1), 0.078, 0.372, 0.014, 4, N(18, 8)), 1, colors.s, JT); const k = T(0, 0.372, 0.01); b.add(G.sph(0.025, 12, 9), 1, colors.s, at(1, k[0], k[1], k[2]), [0.5, 0, 0], [1.15, 0.95, 0.75]);
    for (const s of [1, -1]) b.add(G.cap(0.02, 0.034), 1, '#fbf8ef', at(1, s * 0.046, 0.396, 0.1), [0.75, 0, s * 0.95], [1, 1, 0.45]); for (const y of [0.05, -0.0]) { const q = T(0.03, y, 0.004); b.add(G.sph(0.011, 8, 6), 1, '#20242c', at(1, ...q), [0, 0, 0], [1, 1, 0.5], 'gloss'); }
  }
  b.use('skin'); b.put(tube([[0.375, 0.088, 0.086], [0.42, 0.078, 0.078], [0.475, 0.082, 0.082, 0, 0.004], [0.51, 0.07, 0.07, 0, 0.004]], N(20, 10), 2), 1, skin, (x, y) => [2, sm((y - BIND[1].y - 0.4) / 0.08)]);
  // ---- 頭 ----
  const BD0 = [[0, 0.056], [0.14, 0.062], [0.27, 0.1], [0.52, 0.13], [1.0, 0.152], [1.24, 0.2], [1.44, 0.205], [1.58, 0.1], [1.85, 0.02], [2.3, -0.02], [PI, -0.028]];
  const cast = role === 'a', fem = dance || !!look.fem; const fc = fem && !dance ? 0 : look.face ?? 0, chn = fem && !dance ? 0 : look.chin; const gf = !fem && look.g || null, hs = headOf({ face: fc, chin: chn, fem, g: gf }); { const bd = look.beard === 1 && !fem ? edge(BD0) : null, sc = new THREE.Color(mix(skin, look.hair, 0.34)), blush = new THREE.Color(mix(skin, '#f2584a', 0.75)); b.cast(fem ? 'headF' : 'head', 2, [skin, mix(skin, '#b0532f', fem ? 0.06 : 0.12), mix(skin, '#8a3c22', 0.13)], { smooth: !!gf, thin: gf ? v => 0.72 * sm((0.17 - Math.abs(v[0])) / 0.05) * sm((v[1] - 0.02) / 0.04) * sm((v[2] - 0.12) / 0.05) : null, fit: fitHead({ face: fc, chin: chn, fem, g: gf, nose: look.nose, eye: look.fierce || gf ? 0 : look.eye }), tone: (v, t, o) => { if (o === 0) t.lerp(blush, 0.42 * Math.exp(-(((Math.abs(v[0]) - 0.165) / 0.034) ** 2) - ((v[1] - 0.138) / 0.024) ** 2) * (v[2] > 0.05 ? 1 : 0)); if (bd) t.lerp(sc, sm((bd(Math.atan2(v[0] / 0.267, v[2] / 0.257)) - v[1]) / 0.022)); } }); } // 鬍渣直接染在皮膚上
  const ey = dance ? look.big : fem ? 1.14 : 1;
  if (gf) { manFace(b, look, gf, hs, hi, N, at, shade); b.flat = false; } else for (const s of [1, -1]) {
    b.add(G.sph(0.056, 12, 10), 2, '#ffffff', at(2, s * 0.092, 0.225, 0.226), [0, s * 0.3, 0], [0.88 * ey, 1.15 * ey, 0.42], 'eye');
    b.add(G.sph(0.036, 10, 8), 2, look.iris, at(2, s * 0.087, 0.221, 0.2435), [0, s * 0.3, 0], [0.9 * ey, 1.18 * ey, 0.36], 'eye'); b.add(G.sph(0.022, 8, 6), 2, '#120e0c', at(2, s * 0.0855, 0.22, 0.2545), [0, s * 0.3, 0], [0.95 * ey, 1.2 * ey, 0.3], 'eye');
    b.add(G.sph(0.0105, 6, 4), 2, '#ffffff', at(2, s * 0.086 + 0.012, 0.242, 0.262), [0, 0, 0], [1, 1, 0.6], 'eye');
    if (hi) { b.add(G.sph(0.0288, 10, 8), 2, mix(look.iris, '#ffd9a0', 0.26), at(2, s * 0.0865, 0.2155, 0.2478), [0, s * 0.3, 0], [0.92 * ey, 1.08 * ey, 0.34], 'eye'); b.add(G.sph(0.0058, 6, 4), 2, '#ffffff', at(2, s * 0.086 - 0.011, 0.2, 0.2585), [0, 0, 0], [1, 1, 0.5], 'eye'); } // 虹膜下緣較亮，加一點反光，眼睛更有神
    if (look.fierce) { b.add(G.sph(0.064, 14, 10), 2, skin, at(2, s * 0.098, 0.28, 0.211), [0.1, s * 0.3, s * 0.34], [1.1, 0.5, 0.6]); b.add(G.cap(0.013, 0.088), 2, '#1a0f0c', at(2, s * 0.092, 0.257, 0.259), [0, s * 0.34, PI / 2 + s * 0.34], [0.6, 1, 0.7]); }
    else b.line([-0.047, -0.03, -0.01, 0.012, 0.032, 0.049].map(u => { const y = (fem ? 0.05 : look.eye === 1 ? 0.0375 : 0.046) - 7 * u * u - 0.003, rx = 0.0563 * ey * 0.99, ry = 0.0705 * ey, z = 0.0304 * Math.sqrt(Math.max(0.02, 1 - (u / rx) ** 2 - (y / ry) ** 2)), c = Math.cos(s * 0.3), q = Math.sin(s * 0.3); return [s * 0.092 + u * c + z * q, 0.225 + y, 0.226 - u * q + z * c]; }), fem ? 0.0075 : 0.0052, 2, fem ? '#1a1412' : mix(shade, '#2a1712', 0.6)); // 上眼線沿著眼皮邊緣
    b.use('hair').add(G.cap(0.0135, 0.072), 2, look.hair, look.fierce ? at(2, s * 0.096, 0.268, 0.266) : at(2, s * 0.092, fem ? 0.322 : 0.297, fem ? 0.23 : 0.237), [0, fem ? 0 : s * 0.3, PI / 2 + s * (look.fierce ? 0.34 : fem ? look.brow : look.brow * 0.55 - 0.06)], look.fierce ? [1.45, 1.15, 1.2] : [fem ? 0.7 : 1.2 * look.bw, fem ? 1 : 0.86, 1]); b.use('skin');
    if (look.black && !fem) b.add(G.cap(0.013, 0.045), 2, '#1b1a1c', at(2, s * 0.112, 0.163, 0.236), [0.1, s * 0.4, PI / 2 + s * 0.12], [1, 1, 0.35]);
  }
  if (hi && !gf) for (const s of [1, -1]) b.add(G.sph(0.0605, 16, 12), LID, mix(skin, '#8a3c22', 0.08), [s * 0.0925, BIND[2].y + 0.225, 0.2265], [0, s * 0.3, 0], [0.9 * ey, 1.16 * ey, 0.5]); // 眨眼用的眼皮
  if (dance && look.mole) b.add(G.sph(0.0075, 6, 4), 2, '#3a201a', at(2, ...hs(look.mole * 0.5, 0.128, 0.001)));
  if (dance && look.lips) b.line([-0.044, -0.028, -0.01, 0.01, 0.028, 0.044].map(x => { const y = 0.103 + 8.5 * x * x, q = hs(Math.atan2(x, 0.24), y, 0.002); return [x, y, q[2]]; }), look.lips === 2 ? 0.0095 : 0.0066, 2, look.lips === 2 ? '#b8404a' : '#7a2f2c');
  else if (fem) { b.add(new THREE.SphereGeometry(0.05, 18, 8, 0, PI * 2, PI / 2, PI / 2), 2, '#a03338', at(2, 0, 0.123, 0.231), [0.16, 0, 0], [1.05, 0.82, 0.36]); b.add(new THREE.SphereGeometry(0.046, 18, 4, 0, PI * 2, PI / 2, PI * 0.13), 2, '#ffffff', at(2, 0, 0.123, 0.234), [0.16, 0, 0], [1.05, 0.82, 0.37], 'eye'); for (const s of [1, -1]) b.add(G.sph(0.008, 6, 4), 2, shade, at(2, s * 0.057, 0.125, 0.229)); }
  else if (gf && !look.fierce) { /* manFace 已畫好嘴 */ } else if (look.fierce) { b.add(G.sph(0.072, 18, 12), 2, '#4a1210', at(2, 0, 0.07, 0.212), [0.25, 0, 0], [1.25, 0.86, 0.5]); b.add(G.sph(0.046, 12, 8), 2, '#d9605c', at(2, 0, 0.04, 0.232), [0.3, 0, 0], [1.1, 0.55, 0.4]); b.add(G.sph(0.066, 16, 8), 2, '#ffffff', at(2, 0, 0.099, 0.2265), [0.25, 0, 0], [0.95, 0.22, 0.5], 'eye'); b.add(G.sph(0.05, 12, 6), 2, '#ffffff', at(2, 0, 0.033, 0.2215), [0.3, 0, 0], [0.98, 0.18, 0.5], 'eye'); }
  else if (look.mouth) b.line([-0.05, -0.034, -0.014, 0.01, 0.032, 0.046].map(x => { const y = 0.09 + 7.5 * x * x + (look.mouth === 2 ? x * 0.12 : 0), q = hs(Math.atan2(x, 0.24), y, 0.002); return [x, y, q[2]]; }), 0.0068, 2, '#5a231b'); // 微笑
  else { const M = (y0, y1, c, o, m) => b.put(patch((a, y, k) => hs(a, y, k), y => -0.21 * Math.sqrt(Math.max(0.05, (y - 0.066) / 0.042)), y => 0.21 * Math.sqrt(Math.max(0.05, (y - 0.066) / 0.042)), y0, y1, o, N(12, 8), N(6, 4), 0.004), 2, c, null, m); M(0.0665, 0.108, '#6b231d', 0.002, 'skin'); M(0.093, 0.1055, '#ffffff', 0.0045, 'eye'); } // 露齒笑
  b.use('hair'); if (!fem) {
    const H = look.hair, H2 = mix(H, '#ffffff', 0.05), F = look.beard, up = look.fierce ? -0.045 : 0, BD = edge(look.fierce ? [[0, 0.0], [0.16, 0.006], [0.36, 0.085], [0.6, 0.13], [1.0, 0.152], [1.24, 0.2], [1.44, 0.205], [1.58, 0.1], [1.85, 0.02], [2.3, -0.02], [PI, -0.028]] : BD0);
    if (F >= 4) { // 落腮鬍
      b.put(beardMesh(hs, BD, (a, k) => (0.012 + 0.024 * sm(k * 1.6) * (0.35 + 0.65 * Math.max(0, Math.cos(a)))) * (Math.abs(a) > 1.5 ? 0.6 : 1), N(60, 26), N(18, 9)), 2, H);
      if (F === 5) { b.soft = [0.02, 0.22, 0.45]; b.put(bagMesh(hs, 0.082, N(54, 26), N(16, 9)), 2, H); } // 大鬍子
    }
    b.soft = null; if (gf && !look.fierce && (F === 2 || F === 3 || F >= 4)) { const mw = 0.2 + gf.mw * 0.016; for (const s of [1, -1]) b.put(strip(hs, [[s * 0.012, 0.137, 0.007], [s * 0.09, 0.137, 0.0125], [s * 0.18, 0.126, 0.0115], [s * (mw + 0.045), F === 2 ? 0.108 : 0.095, 0.004]], 0.009, 0.0095, N(16, 8)), 2, H); if (F === 3) b.put(patch((a, y, k) => hs(a, y, k), y => -0.3 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.02) / 0.062) ** 2)), y => 0.3 * Math.sqrt(Math.max(0.1, 1 - ((y - 0.02) / 0.062) ** 2)), -0.03, 0.062, 0.0125, N(14, 8), N(12, 6), 0.004), 2, H); } else if (F === 3) { b.add(G.sph(0.062, 12, 9), 2, H, at(2, 0, 0.012 + up, 0.196), [0.25, 0, 0], [1.05, 0.95, 0.62]); for (const s of [1, -1]) b.add(G.cap(0.0135, 0.05), 2, H, at(2, s * 0.072, 0.082 + up / 2, 0.226), [0.2, 0, s * 0.12], [1, 1, 0.8]); }
    if (F >= 2 && (!gf || look.fierce)) for (const s of [1, -1]) b.add(G.cap(F === 2 ? 0.021 : 0.0165, 0.056), 2, H, at(2, s * 0.037, F === 2 ? 0.13 : 0.133, 0.25), [0, s * 0.28, PI / 2 - s * (F === 2 ? 0.3 : 0.16)], [1, 1, 0.8]); // 八字鬍
    { const nape = look.cut ? 0.045 : 0.08, sb = look.cut ? 0.135 : 0.168; if (role !== 'a') b.put(hairMesh(hs, edge([[0, 0.33], [0.98, 0.33], [1.14, sb + 0.012], [1.26, sb], [1.38, sb + 0.012], [1.46, 0.245], [1.72, 0.245], [1.86, 0.15], [2.25, nape + 0.01], [PI, nape]]), look.cut ? 0.018 : 0.0125, N(72, 30), N(14, 8)), 2, H); }
    b.soft = [0.12, 0.3, 0.75];
    { const rib = (n, d) => a => d * Math.abs(Math.cos(a * n)), side = (x, y) => edge([[0, x], [1.95, x], [2.35, (x + y) / 2], [2.75, y], [PI, y]]), hd = role === 'b' || role === 'r' || role === 'c', hang = o => b.put(hangMesh(hs, { rim: hd ? 0.125 : 0.25, na: N(64, 28), nv: N(16, 9), ...o }), 2, H);
      if (look.cut === 1) { const B = side(0.06, 0.0), R = rib(10, 0.007); hang({ a0: 1.95, bot: a => B(a) - R(a), off: (a, k) => 0.016 + R(a) + 0.012 * sm(k * 1.4), flare: 0.16 }); } // 後髮外翹
      if (look.cut === 2) { const B = side(0.03, -0.12), R = rib(11, 0.009); hang({ a0: 1.8, bot: a => B(a) - R(a) * 1.6, off: (a, k) => 0.016 + R(a) + 0.016 * sm(k * 1.5), flare: 0.035, lean: 0.012 }); } // 長髮
      if (look.cut === 3) for (let i = hd ? -4 : -5; i <= (hd ? 4 : 5); i++) { const yt = hd ? 0.075 : 0.17, a = PI - i * 0.245, d = Math.abs(i) / 5, y0 = -0.115 + 0.15 * sm((d - 0.35) / 0.5) + (i % 2 ? 0.012 : 0), q = hs(a, Math.min(0.15, yt + 0.03), 0.02), w = (y, f) => [q[0] * f, y, q[2] * f - 0.004]; b.put(ropeMesh([w(y0, 1.03), w((y0 + yt - 0.07) / 2, 1.02), w(yt - 0.07, 1), hs(a, yt, 0.014), hs(a, yt + 0.045, hd ? -0.012 : 0.004)], 0.026, 5 + Math.round((0.05 - y0) * 14), N(10, 6), N(34, 14)), 2, i % 2 ? H2 : H); } // 辮子
      if (look.cut === 4) { const B = side(0.075, 0.03); hang({ a0: 1.82, top: 0.262, bot: a => B(a) - 0.012 * Math.abs(Math.sin(a * 7.5)), na: N(110, 44), nv: N(30, 14), off: (a, k) => 0.022 + 0.015 * sm(k * 2.5) + 0.017 * Math.abs(Math.sin(a * 7.5 + (Math.floor(k * 4) % 2) * 1.57)) * Math.abs(Math.sin(k * 4 * PI)) }); } } // 捲髮
    b.soft = null;
    if (look.glass && role !== 'c') { b.use('gloss'); const GX = gf ? 0.0915 + gf.gap * GAP + gf.ew * 0.0008 : 0.092, c = look.glass === 2 ? '#e8d81e' : '#1c1f26'; for (const s of [1, -1]) { b.add(G.tor(0.062, 0.0075), 2, c, at(2, s * GX, 0.216, 0.2655), [0, s * 0.3, 0], [1.08, 0.88, 1]); b.line([[s * (GX + 0.063), 0.226, 0.2475], ...[[0.74, 0.02], [0.92, 0.0185], [1.12, 0.018], [1.3, 0.0185], [1.4, 0.016]].map(([a, o]) => hs(s * a, 0.226, o))], 0.0066, 2, c); } b.line([[-GX + 0.058, 0.228, 0.2825], [0, 0.235, 0.292 + (gf ? gf.nl * 0.002 : 0)], [GX - 0.058, 0.228, 0.2825]], 0.0062, 2, c); b.use('hair'); }
  } else {
    b.add(G.sph(0.275, 20, 14), 2, look.hair, at(2, 0, 0.25, -0.03), [0, 0, 0], [1.05, 1, 1.0]); const H2 = mix(look.hair, '#ffffff', 0.05), lock = (x, y, z, r, rot, sc, c = look.hair) => b.add(G.sph(r, 12, 9), 2, c, at(2, x, y, z), rot, sc);
    if (look.fringe === 1) for (let i = 0; i < 6; i++) lock(0.12 - i * 0.062, 0.412 - i * i * 0.0052, 0.182 - i * i * 0.0042, 0.078, [0.5, 0, 0.55 + i * 0.1], [0.72, 1.12, 0.5], i % 2 ? look.hair : H2); // 旁分
    else if (look.fringe === 2) for (const s of [1, -1]) for (let i = 0; i < 3; i++) lock(s * (0.058 + i * 0.07), 0.408 - i * i * 0.017, 0.176 - i * i * 0.017, 0.08, [0.5, 0, s * (0.75 + i * 0.12)], [0.66, 1.15, 0.5], i % 2 ? look.hair : H2); // 中分
    else if (look.fringe === 3) for (let i = -2; i <= 2; i++) lock(i * 0.082, 0.398 - i * i * 0.014, 0.162 - i * i * 0.013, 0.088, [0.62, 0, -i * 0.2], [0.62, 1.3, 0.52], i % 2 ? look.hair : H2); // 往後梳
    else for (let i = -3; i <= 3; i++) lock(i * 0.066, 0.385 - Math.abs(i) * 0.016, 0.178 - Math.abs(i) * 0.02, 0.075, [0.5, 0, -i * 0.12], [0.75, 1.1, 0.55]);
    for (const s of [1, -1]) b.add(G.cap(0.04, 0.13), 2, look.hair, at(2, s * 0.255, 0.17, 0.05), [0, 0, s * 0.06], [0.6, 1, 0.8]);
    const tie = (x, y, z, sx) => { b.use('cloth').add(G.sph(0.045, 8, 6), 2, colors.s, at(2, x, y, z), [0, 0, 0], [1, 1, 1]); for (const q of [1, -1]) b.add(G.sph(0.055, 8, 6), 2, lum(colors.s) > 0.9 ? '#ffd23e' : colors.s, at(2, x + q * 0.058, y + 0.02, z), [0, 0, q * 0.5], [1.1, 0.7, 0.5]); b.use('hair'); for (let i = 0; i < 4; i++) b.add(G.sph(0.085 - i * 0.012, 12, 8), 2, look.hair, at(2, x + sx * (0.05 + i * 0.045), y - 0.035 - i * 0.1, z - 0.07 + i * 0.008), [0, 0, 0], [0.85, 1.05, 0.85]); };
    const bow = lum(colors.s) > 0.9 ? '#ffd23e' : colors.s; if (look.tail === 0) tie(0, 0.42, -0.25, 0); else if (look.tail === 1) { tie(0.25, 0.36, -0.09, 1); tie(-0.25, 0.36, -0.09, -1); } else if (look.tail === 2) { b.add(G.sph(0.24, 16, 10), 2, look.hair, at(2, 0, 0.08, -0.075), [0, 0, 0], [1.16, 0.85, 0.85]); b.use('cloth').add(G.tor(0.276, 0.017, PI), 2, lum(colors.s) > 0.9 ? '#ffd23e' : colors.s, at(2, 0, 0.27, -0.01), [0, 0, 0], [1.05, 1, 1]); }
    else if (look.tail === 3) { b.add(G.sph(0.245, 18, 12), 2, look.hair, at(2, 0, 0.1, -0.09), [0, 0, 0], [1.12, 1, 0.8]); b.add(G.sph(0.19, 16, 10), 2, look.hair, at(2, 0, -0.07, -0.17), [0.1, 0, 0], [1.12, 1.15, 0.45]); for (const s of [1, -1]) b.add(G.cap(0.042, 0.14), 2, look.hair, at(2, s * 0.262, 0.07, 0.015), [0, 0, s * 0.05], [0.62, 1, 0.9]); b.use('gloss').add(G.cap(0.013, 0.055), 2, bow, at(2, -0.225, 0.345, 0.125), [0.5, 0, 0.9], [1, 1, 0.7]); } // 長直髮
    else if (look.tail === 4) { tie(-0.27, 0.3, -0.07, -0.7); b.add(G.sph(0.2, 14, 9), 2, look.hair, at(2, 0.03, 0.15, -0.1), [0, 0, 0], [1.15, 0.9, 0.85]); } // 側馬尾
    else if (look.tail === 5) for (const s of [1, -1]) { b.add(G.sph(0.098, 16, 12), 2, look.hair, at(2, s * 0.185, 0.475, -0.05), [0, 0, s * -0.3], [1, 0.95, 1]); b.use('cloth').add(G.tor(0.068, 0.018), 2, bow, at(2, s * 0.158, 0.412, -0.045), [PI / 2, s * 0.35, 0], [1, 1, 1]); b.use('hair'); } // 丸子頭
    else if (look.tail === 6) { b.add(G.sph(0.2, 14, 9), 2, look.hair, at(2, 0, 0.13, -0.11), [0, 0, 0], [1.16, 0.8, 0.8]); for (const [x, y, z, r] of [[-0.09, 0.505, -0.06, -0.5], [0.05, 0.515, -0.03, 0.3], [0.14, 0.48, -0.08, 0.8]]) b.add(G.sph(0.06, 10, 8), 2, look.hair, at(2, x, y, z), [0, 0, r], [0.7, 1.1, 0.7]); b.use('gloss').add(G.sph(0.034, 10, 8), 2, bow, at(2, 0.225, 0.36, 0.11), [0, 0, 0], [1, 1, 0.6]); } // 短髮
    else if (look.tail === 7) for (const s of [1, -1]) { for (let i = 0; i < 4; i++) b.add(G.sph(0.06 - i * 0.005, 12, 9), 2, i % 2 ? H2 : look.hair, at(2, s * (0.265 + i * 0.012), 0.075 - i * 0.062, -0.055 + i * 0.004), [0, 0, s * 0.3], [0.95, 0.85, 0.95]); b.use('cloth').add(G.sph(0.034, 8, 6), 2, bow, at(2, s * 0.303, -0.162, -0.043), [0, 0, 0], [1.2, 0.7, 1.2]); b.use('hair'); } // 雙辮子
    else for (let i = 0; i < 17; i++) { const u = i / 16, q = i < 6 ? 0 : i < 11 ? 1 : 2, j = i - [0, 6, 11][q], a = 1.36 + (j + (q === 1 ? 0.5 : 0)) * 0.713, y = 0.45 - q * 0.14 + Math.sin(i * 5.1) * 0.022; b.add(G.sph(0.098 + (i * 7 % 5) * 0.006, 12, 9), 2, i % 3 ? look.hair : H2, at(2, Math.sin(a) * 0.235, y - u * 0.02, Math.cos(a) * 0.215 - 0.045)); } // 蓬蓬捲
  }
  // ---- 帽子 / 頭盔 / 面罩 ----
  if (role === 'a') { b.use('hair'); if (!fem) { b.put(hairMesh(hs, edge([[0, 0.372], [0.55, 0.36], [0.95, 0.31], [1.14, 0.18], [1.26, 0.168], [1.38, 0.18], [1.46, 0.245], [1.72, 0.245], [1.86, 0.15], [2.25, 0.085], [PI, 0.075]]), (a, k) => 0.014 + 0.026 * sm(k * 1.5), N(72, 30), N(18, 9)), 2, look.hair); for (let i = -3; i <= 3; i++) b.add(G.sph(0.062, 12, 9), 2, i % 2 ? look.hair : mix(look.hair, '#ffffff', 0.06), at(2, i * 0.058 + 0.018, 0.424 - Math.abs(i) * 0.017, 0.148 - Math.abs(i) * 0.018), [0.55, 0, 0.55 - i * 0.12], [0.85, 1.2, 0.5]); } b.use('leather'); b.add(G.tor(0.293, 0.0125, PI), 2, '#20242c', at(2, 0, 0.236, -0.006), [0, 0, 0], [1.045, 1.015, 1.5]); for (const s of [1, -1]) { b.add(G.cyl(0.066, 0.062, 0.04, 22), 2, '#2a303c', at(2, s * 0.3, 0.2, -0.004), [0, 0, PI / 2]); b.add(G.tor(0.05, 0.02), 2, '#15181e', at(2, s * 0.283, 0.2, -0.004), [0, PI / 2, 0]); b.add(G.cyl(0.03, 0.03, 0.006, 16), 2, '#ffb23e', at(2, s * 0.322, 0.2, -0.004), [0, 0, PI / 2]); } const bm = [[0.31, 0.178, 0.0], ...[[1.36, 0.142, 0.036], [1.12, 0.112, 0.036], [0.88, 0.088, 0.036], [0.62, 0.07, 0.04]].map(q => hs(...q))]; b.line(bm, 0.0085, 2, '#20242c'); b.add(G.sph(0.024, 10, 8), 2, '#ffb23e', at(2, ...bm.at(-1)), [0, 0, 0], [1.2, 0.9, 0.9]); } // 主播：耳麥
  if (!dance && role !== 'a') {
    const soft = isCap(role), hm = soft ? 'cloth' : 'gloss', HT = hatOf(soft), ear = soft || !gf ? 0 : 0.011 + Math.max(0, fc) * 0.013 + (look.beard >= 4 ? 0.006 : 0), H = { ...HT, p: (a, y, o = 0) => HT.p(a, y, o + ear * sm((0.31 - y) / 0.09) * sm((Math.abs(a) - 0.9) / 0.25) * sm((2.25 - Math.abs(a)) / 0.3)) }, s0 = lefty ? -1 : 1, hu = gf ? 0.026 : 0, raise = f => a => f(a) + hu * sm((1.75 - Math.abs(a)) / 0.5), open = raise(edge(soft ? CAPE : [[0, 0.288], [0.95, 0.282], [1.4, 0.262], [1.75, 0.255], [2.25, 0.18], [PI, 0.15]])), flap = raise(edge([[0, 0.288], [0.72, 0.284], [1.02, look.jaw ? 0.17 : 0.215], [1.24, 0.108], [1.86, 0.104], [2.2, 0.145], [PI, 0.15]])), E = soft ? open : a => (role === 'c' || a * s0 > 0 ? flap(a) : open(a)); // 打擊頭盔只有面向投手的那一側有護耳
    b.use(hm); b.put(hatMesh(H, E, N(72, 30), N(20, 10)), 2, cap); { const g = brimMesh(H, open, helm ? 0.135 : 0.158, N(30, 14), gf ? 1.04 : 1.22); if (role === 'c') g.rotateY(PI); b.put(g, 2, role === 'c' ? cap : brim); }
    if (soft) { b.add(G.sph(0.02, 10, 8), 2, brim, at(2, 0, 0.52, -0.008), [0, 0, 0], [1, 0.7, 1]); if (hi) for (let i = 0; i < 6; i++) b.put(seamMesh(H, E, i * PI / 3 + PI / 6 - PI), 2, mix(cap, '#000000', 0.32)); }
    if (helm) { b.add(G.sph(0.034, 12, 9), 2, '#15181e', at(2, s0 * (0.289 + ear), 0.192, -0.004), [0, 0, 0], [0.22, 1, 1]); if (hi) { b.add(G.tor(0.036, 0.006), 2, mix(cap, '#000000', 0.3), at(2, s0 * (0.293 + ear), 0.192, -0.004), [0, PI / 2, 0]); for (const a of [2.5, -2.5, 3.14]) { const q = H.p(a, 0.42, 0); b.add(G.sph(0.012, 8, 6), 2, '#15181e', at(2, ...q), [0, a, 0], [1, 1, 0.4]); } b.put(patch((a, y, o) => H.p(a, y, o), y => -0.035 / Math.max(0.15, Math.sqrt(Math.max(0, 1 - ((y - 0.262) / 0.289) ** 2))), y => 0.035 / Math.max(0.15, Math.sqrt(Math.max(0, 1 - ((y - 0.262) / 0.289) ** 2))), 0.46, 0.545, 0.004, 2, 8, 0.004), 2, mix(cap, '#ffffff', 0.12)); } }
  }
  if (role === 'u') { b.use('cloth'); b.add(G.sph(0.055, 12, 9), 0, '#14181f', at(0, 0.158 * w, 0.012, 0.142 * w), [0.1, 0.75, 0], [1.05, 1.25, 0.7]); { const q = T(-0.48, 0.25, 0.002); b.use('leather').add(G.cap(0.018, 0.03), 1, '#e9e2cf', at(1, ...q), [0.1, -0.48, 0], [1.1, 1, 0.35]); } } // 球袋與胸章
  if (role === 'c') { // 捕手護具
    b.use('leather'); const pw = y => 1.2 - 0.5 * sm((y - 0.24) / 0.12) - 0.35 * sm((0.05 - y) / 0.09); b.put(patch(T, y => -pw(y), pw, -0.035, 0.365, (a, y) => 0.034 + 0.006 * Math.cos((y - 0.02) * 78), N(24, 12), N(36, 12), 0.004), 1, colors.p, (x, y) => [0, tuckIn(y - BIND[1].y) * 0.6]);
    for (const y of [0.06, 0.141, 0.221]) b.put(patch(T, -0.72, 0.72, y - 0.006, y + 0.006, 0.034, N(16, 8), 1, -0.024), 1, colors.s); for (const s of [1, -1]) { b.add(G.sph(0.075, 14, 10), 1, mix(colors.p, '#ffffff', 0.08), at(1, s * 0.178 * w, 0.345, 0.05), [0.2, 0, s * -0.5], [1.05, 0.55, 1]); b.put(patch(T, y => PI + s * (0.18 + (y - 0.1) * 1.9) - 0.07, y => PI + s * (0.18 + (y - 0.1) * 1.9) + 0.07, 0.09, 0.36, 0.005, 1, N(10, 5)), 1, '#20242c'); }
    b.use('metal'); for (const y of [0.05, 0.115, 0.17, 0.3]) b.add(G.tor(0.272, 0.0105, PI * 0.8), 2, '#262b34', at(2, 0, y, 0.026), [PI / 2, 0, PI * 0.1], [1, 1.08, 1]); for (const x of [-0.05, 0.05]) b.add(G.cap(0.0105, 0.24), 2, '#262b34', at(2, x, 0.175, 0.312), [0, 0, 0]);
    b.use('leather').add(G.sph(0.09, 12, 8), 2, '#262b34', at(2, 0, 0.02, 0.245), [0.3, 0, 0], [1.3, 0.55, 0.55]); for (const s of [1, -1]) b.add(G.cap(0.03, 0.2), 2, '#262b34', at(2, s * 0.262, 0.19, 0.075), [0, 0, 0], [0.5, 1, 1]);
  }
  // ---- 手臂 ----
  for (const [u, f, s] of [[3, 4, 1], [5, 6, -1]]) {
    const EL = (x, y) => [f, sm((BIND[u].y - ARM + 0.055 - y) / 0.11)], ar = k => [[-0.452, 0.034 * k, 0.04 * k], [-0.432, 0.041 * k, 0.046 * k], [-0.39, 0.0445 * k], [-0.33, 0.053 * k], [-0.29, 0.0555 * k], [-0.25, 0.0535 * k], [-0.2, 0.0545 * k], [-0.13, 0.057 * k], [-0.06, 0.055 * k], [-0.02, 0.04 * k]], nA = N(22, 11), nS = N(3, 1);
    if (dance) { if (look.sleeve === 0) b.use('skin').add(G.sph(0.07, 14, 10), u, skin, at(u, 0, -0.005, 0)); else { b.use('cloth').add(G.sph(0.084, 14, 10), u, jersey, at(u, 0, -0.005, 0)); b.put(tube([[-0.096, 0.074], [-0.092, 0.08], [-0.05, 0.081], [0.01, 0.07]], nA, nS), u, jersey); b.put(tube([[-0.1, 0.076], [-0.096, 0.0825], [-0.084, 0.0825], [-0.08, 0.076]], nA, 1), u, '#ffffff'); } b.use('skin').put(tube(ar(0.9), nA, nS), u, skin, EL); b.add(G.sph(0.045, 12, 9), f, skin, at(f, 0, 0, 0)); b.use('cloth').add(G.cyl(0.05, 0.05, 0.045, 14), f, '#ffffff', at(f, 0, -0.17, 0)); b.use('hair').add(G.pom(), f, s > 0 ? colors.p : lum(colors.s) > 0.9 ? '#ffd23e' : colors.s, at(f, 0, -0.29, 0)); continue; }
    b.use('cloth').cast(role === 'a' ? 'sleeveL' : 'sleeve', u, [jersey], { flip: s < 0, paint: role === 'a' ? null : [acc, 3], wt: role === 'a' ? (x, y) => { const k = EL(0, y + BIND[u].y)[1]; return [[u, 1 - k], [f, k]]; } : null }); // 袖子從肩膀順下來
    b.use(look.under ? 'cloth' : 'skin'); if (role !== 'a') { b.put(tube(ar(1), nA, nS), u, look.under ? sleeve : skin, EL); b.add(G.sph(0.0495, 12, 9), f, look.under ? sleeve : skin, at(f, 0, 0, 0)); } else b.use('cloth').add(G.cyl(0.049, 0.049, 0.02, 16), f, '#fbf8ef', at(f, 0, -0.204, 0));
    const glove = (s === 1) !== lefty, hb = HAND[f], off = BIND[f];
    if ((role === 'f' || role === 'c') && glove) {
      const lc = role === 'c' ? '#7a4a22' : look.glove; b.use('leather').cast(role === 'c' ? 'mitt' : 'glove', hb, [lc, mix(lc, '#000000', role === 'c' ? 0.22 : 0.32), mix(lc, '#ffffff', role === 'c' ? 0.05 : 0.16)], { flip: s < 0, off }); b.use('skin').add(G.sph(0.041, 12, 9), f, look.under ? sleeve : skin, at(f, 0, -0.198, 0));
      b.use('leather').put(tube([[-0.186, 0.046], [-0.183, 0.0565], [-0.15, 0.0585], [-0.147, 0.047]], nA, 2), f, mix(lc, '#000000', 0.42)); b.put(tube([[-0.176, 0.05], [-0.174, 0.0605], [-0.161, 0.061], [-0.159, 0.05]], nA, 1), f, mix(lc, '#ffffff', 0.14)); // 手套腕帶，遮住手腕和皮革的接縫
    } else {
      const bg = bat ? (look.batG ? colors.p : '#22262e') : skin; b.use(bat ? 'leather' : 'skin').cast(bat ? 'grip' : 'fist', hb, [bg], { flip: s < 0, off }); if (bat) b.add(G.sph(0.0425, 14, 10), f, bg, at(f, 0, -0.198, 0)); // 手腕圓球補滿轉折處
      if (helm) b.use('cloth').add(G.cyl(0.053, 0.05, 0.036, 12), f, colors.s, at(f, 0, -0.178, 0));
      if (bat && look.guard && s === 1 !== lefty) { b.use('leather').add(G.cap(0.062, 0.05), f, colors.p, at(f, s * 0.018, -0.02, 0), [0, 0, 0], [0.75, 1, 1]); }
    }
  }
  // ---- 腿 ----
  for (const [t, s, f, sd] of [[7, 8, 9, 1], [10, 11, 12, -1]]) {
    const KN = (x, y) => [s, sm((BIND[t].y - LEG + 0.065 - y) / 0.13)], nL = N(26, 12), nS = N(3, 1), shoe = (c, k) => b.use('leather').cast('shoe', f, [c, '#f2efe6', k], { flip: sd < 0 });
    if (dance) { b.use('skin').put(tube([[-0.585, 0.04], [-0.5, 0.055], [-0.43, 0.066], [-0.36, 0.062], [-0.31, 0.063], [-0.25, 0.068], [-0.14, 0.081], [-0.03, 0.09], [0.04, 0.06]], nL, nS), t, skin, KN); b.add(G.sph(0.058, 12, 9), s, skin, at(s, 0, 0, 0)); b.use('cloth'); const sk = look.sock === 1 ? 0.055 : look.sock === 2 ? -0.085 : 0; if (sk < 0) b.put(tube([[-0.285, 0.055], [-0.22, 0.063], [-0.192, 0.068], [-0.188, 0.06]], nL, nS), s, '#ffffff'); else { b.put(tube([[-0.285, 0.055], [-0.2, 0.0655], [-0.12, 0.0735], [-0.095 + sk, 0.0735], [-0.092 + sk, 0.062]], nL, nS), s, '#ffffff'); b.put(tube([[-0.118 + sk, 0.066], [-0.116 + sk, 0.0765], [-0.1 + sk, 0.0765], [-0.098 + sk, 0.066]], nL, 1), s, colors.p); } shoe('#ffffff', colors.p); continue; }
    b.use('cloth'); if (tuckP) { b.put(tube([[-0.29, 0.05], [-0.23, 0.054], [-0.16, 0.0655], [-0.12, 0.066]], nL, nS), s, colors.p); for (const [y, h] of hi ? [[-0.176, 0.014], [-0.2, 0.007]] : [[-0.176, 0.014]]) b.put(tube([[y - h, 0.054], [y - h + 0.001, 0.0665 + (y + 0.176) * 0.12], [y - 0.001, 0.0668 + (y + 0.176) * 0.12], [y, 0.054]], nL, 1), s, colors.s); }
    shoe(look.shoe ? colors.p : '#1c2028', look.shoe ? '#f2efe6' : colors.p); b.use('cloth');
    if (role === 'c') { b.add(G.cap(0.07, 0.17), s, colors.p, at(s, 0, -0.13, 0.045), [0, 0, 0], [1.08, 1, 0.74]); b.add(G.sph(0.087, 14, 10), s, colors.s, at(s, 0, 0.012, 0.038), [0, 0, 0], [1.02, 1, 0.8]); for (const y of [-0.08, -0.14, -0.2]) b.add(G.cap(0.01, 0.075), s, colors.s, at(s, 0, y, 0.095), [0, 0, PI / 2], [1, 1, 0.6]); }
    if (bat && look.guard && (sd === 1) !== lefty) { const R = y => (tuckP ? 0.0895 - 0.03 * sm((-0.1 - y) / 0.12) : 0.0855 - 0.006 * sm((-0.08 - y) / 0.1)), F = (a, y, o) => [Math.sin(a) * (R(y) + o), y, Math.cos(a) * (R(y) + o)]; b.use('gloss').put(patch(F, y => -0.95 + 0.35 * ((y + 0.155) / 0.1) ** 2, y => 0.95 - 0.35 * ((y + 0.155) / 0.1) ** 2, -0.255, -0.055, 0.016, N(14, 7), N(12, 6), 0.004), s, colors.p); b.use('cloth'); for (const y of [-0.105, -0.205]) b.put(patch(F, -PI, PI, y - 0.009, y + 0.009, 0.006, N(24, 12), 1, 0.004), s, '#20242c'); }
  }
  if (bat) { // 球棒沿 +Y
    const wood = look.bat; b.use('wood'); b.add(G.cyl(0.02, 0.017, 0.4, 10), 13, wood, [0, 0.16, 0]); b.add(G.cyl(0.045, 0.02, 0.28, 12), 13, wood, [0, 0.5, 0]); b.add(G.cap(0.045, 0.2), 13, wood, [0, 0.74, 0]); b.add(G.sph(0.034, 14, 10), 13, wood, [0, -0.079, 0], [0, 0, 0], [1, 0.55, 1]); b.add(G.cyl(0.0222, 0.0222, 0.29, 14), 13, '#2b2f36', [0, 0.07, 0], [0, 0, 0], [1, 1, 1], 'rubber'); b.add(G.cyl(0.0456, 0.0456, 0.05, 14), 13, colors.p, [0, 0.66, 0]); b.add(G.cyl(0.0457, 0.0457, 0.008, 14), 13, '#f2efe6', [0, 0.695, 0]);
  }
  return b.build();
}
const lum = c => { const k = new THREE.Color(c); return 0.3 * k.r + 0.59 * k.g + 0.11 * k.b; };
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// 貼圖：左=背號與姓名，中=胸前隊名與號碼，右=帽徽
let decalK = 2; export const setDecal = k => { decalK = k; }; // 字樣貼圖倍率：高畫質用 3
function decal(player, team, home, role) {
  const c = document.createElement('canvas'); c.width = 384 * decalK; c.height = 128 * decalK; const x = c.getContext('2d'); x.scale(decalK, decalK); x.textAlign = 'center'; x.lineJoin = 'round';
  const base = role === 'd' ? '#ffffff' : home ? homeInk(team.colors) : roadKit(team.colors).ink, edge = role === 'd' ? 'rgba(0,0,0,.3)' : home ? '#ffffff' : 'rgba(0,0,0,.35)', font = '"Arial Black","Noto Sans TC","Microsoft JhengHei",sans-serif';
  const put = (t, px, py, s, mw, f = base, e = edge) => { x.font = `900 ${s}px ${font}`; x.lineWidth = s * 0.13; x.strokeStyle = e; x.strokeText(t, px, py, mw); x.fillStyle = f; x.fillText(t, px, py, mw); if (s > 30 && decalK > 2) { x.save(); x.lineWidth = 0.7; x.setLineDash([2.2, 1.6]); x.strokeStyle = lum(f) > 0.45 ? 'rgba(0,0,0,.22)' : 'rgba(255,255,255,.3)'; x.strokeText(t, px, py - 0.2, mw); x.restore(); } }; // 近看有車縫線
  const short = /[\u3040-\u9fff]/.test(player.name) ? player.name.replace(/^.*[.．]/, '').slice(0, 5) : player.name.split(' ').pop(); put(short, 64, 27, 21, 112); put(String(player.num ?? ''), 64, 112, 84, 112); put(team.abbr || '', 192, 58, 40, 112); if (role !== 'd' && role !== 'm') put(String(player.num ?? ''), 224, 108, 34, 50);
  const capInk = lum(team.colors.p) > 0.42 ? '#1b2230' : lum(team.colors.s) > 0.3 ? team.colors.s : '#fff7e2'; put((team.abbr || '').slice(0, 3), 320, 88, 62, 110, capInk, lum(team.colors.p) > 0.42 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.4)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// 貼在曲面上的字樣：u0 是貼圖三格中的第幾格
function sheet(f, a0, a1, y0, y1, u0, na = 16, ny = 8) { const pos = [], uv = [], idx = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= na; i++) { pos.push(...f(a0 + ((a1 - a0) * i) / na, y0 + ((y1 - y0) * j) / ny)); uv.push((u0 + i / na) / 3, j / ny); if (i < na && j < ny) { const k = j * (na + 1) + i; idx.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const jerseyGeo = look => { const T = torsoOf(look), f = (a, y) => T(a, y, 0.005 + 0.0065 * Math.exp(-(((y - 0.055) / 0.05) ** 2))), L = [sheet(f, Math.PI - 0.62, Math.PI + 0.62, 0.07, 0.335, 0), sheet(f, -0.62, 0.62, 0.065, 0.335, 1)], g = mergeGeometries(L); for (const q of L) q.dispose(); return g; };
const crestGeo = (soft, up = 0) => { const H = hatOf(soft); return sheet((a, y) => H.p(a, y, 0.0035), -0.42, 0.42, 0.31 + up, 0.485 + up * 0.7, 2, 14, 8); };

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
  pitch: [[0, set], [0.38, P({ hip: [0, 0.66, -0.04], hr: [0, -1.35, 0], cr: [-0.08, -0.1, 0], hd: [0, 1.35, 0], hL: [-0.12, 1.08, 0.26], hR: [-0.18, 1.06, 0.13], fL: [-0.02, 0.62, 0.26], fR: [0, 0.04, -0.05] })], [0.62, P({ hip: [0, 0.6, 0.02], hr: [0, -1.4, 0], cr: [-0.12, -0.1, 0.1], hd: [0, 1.4, 0], hL: [0.05, 1.05, 0.42], hR: [-0.2, 0.72, -0.4], fL: [0.05, 0.3, 0.44], fR: [0, 0.04, -0.1] })], [0.9, P({ hip: [0, 0.46, 0.42], hr: [0, -0.85, 0], cr: [-0.18, -0.45, 0], hd: [0, 1.2, 0], hL: [0.16, 1.02, 0.95], hR: [-0.3, 1.18, -0.02], fL: [0.05, 0.04, 0.95], fR: [-0.02, 0.05, -0.22] })], [1.08, P({ hip: [0, 0.46, 0.62], hr: [0.15, 0.15, 0], cr: [0.35, 0.3, 0.12], hd: [-0.3, -0.35, 0], hL: [0.32, 0.86, 0.66], hR: [-0.27, 1.2, 1.16], fL: [0.05, 0.04, 0.95], fR: [-0.12, 0.12, -0.2] })], [1.16, P({ hip: [0, 0.462, 0.67], hr: [0.23, 0.38, 0], cr: [0.56, 0.36, 0.08], hd: [-0.55, -0.55, 0], hL: [0.39, 0.72, 0.76], hR: [0.08, 0.68, 1.34], fL: [0.05, 0.04, 0.95], fR: [-0.2, 0.26, -0.05] })], [1.28, P({ hip: [0, 0.47, 0.72], hr: [0.3, 0.55, 0], cr: [0.75, 0.4, 0], hd: [-0.75, -0.7, 0], hL: [0.44, 0.62, 0.86], hR: [0.3, 0.34, 1.0], fL: [0.05, 0.04, 0.95], fR: [-0.26, 0.42, 0.12] })], [1.65, P({ hip: [0, 0.52, 0.8], cr: [0.4, 0, 0], hd: [-0.35, 0, 0], hL: [0.26, 0.62, 1.24], hR: [-0.24, 0.56, 1.26], fL: [0.22, 0.04, 0.9], fR: [-0.24, 0.04, 0.8] })]],
  // 揮棒：前腳踩下→髖先轉、棒頭落後→擊球點手臂打直→往投手方向延伸→繞到肩後收棒→放鬆
  swing: [[0, P({ hip: [-0.06, 0.55, -0.01], hr: [0, -0.32, 0], cr: [0.2, -0.38, 0], hd: [-0.05, 1.36, 0], fL: [0.38, 0.05, 0.02], fR: [-0.3, 0.04, 0], bat: [-0.33, 1.1, 0.13, -0.3, 0.9, -0.36] })],
    [0.05, P({ hip: [0, 0.53, 0], hr: [0, 0.3, 0], cr: [0.2, -0.32, -0.02], hd: [0.08, 0.66, 0], fL: [0.42, 0.04, 0.02], fR: [-0.29, 0.045, 0], bat: [-0.17, 1.05, 0.3, -0.88, 0.42, -0.14] })],
    [0.1, P({ hip: [0.05, 0.53, 0], hr: [0, 0.74, 0], cr: [0.19, -0.04, -0.07], hd: [0.2, -0.2, 0], fL: [0.42, 0.04, 0.02], fR: [-0.27, 0.06, 0.01], bat: [0.14, 1.05, 0.38, -0.74, 0.02, 0.66] })],
    [0.14, P({ hip: [0.08, 0.54, 0], hr: [0, 1.04, 0], cr: [0.17, 0.13, -0.1], hd: [0.27, -0.74, 0], fL: [0.42, 0.04, 0.02], fR: [-0.26, 0.08, 0.03], bat: [0.36, 1.06, 0.34, 0.08, -0.12, 0.98] })],
    [0.19, P({ hip: [0.1, 0.55, 0], hr: [0, 1.32, 0], cr: [0.12, 0.14, -0.1], hd: [0.22, -0.88, 0], fL: [0.42, 0.04, 0.02], fR: [-0.25, 0.1, 0.05], bat: [0.47, 1.1, 0.2, 0.84, 0.06, 0.52] })],
    [0.26, P({ hip: [0.11, 0.56, 0], hr: [0, 1.45, 0], cr: [0.03, 0.26, -0.06], hd: [0.1, -0.84, 0], fL: [0.42, 0.04, 0.02], fR: [-0.23, 0.12, 0.07], bat: [0.44, 1.2, 0.0, 0.66, 0.5, -0.56] })],
    [0.36, P({ hip: [0.12, 0.575, 0], hr: [0, 1.52, 0], cr: [-0.04, 0.32, 0], hd: [0.02, -0.82, 0], fL: [0.42, 0.04, 0.02], fR: [-0.21, 0.14, 0.09], bat: [0.42, 1.24, -0.17, -0.3, 0.45, -0.84] })],
    [0.52, P({ hip: [0.12, 0.585, 0], hr: [0, 1.54, 0], cr: [-0.08, 0.34, 0.03], hd: [-0.02, -0.84, 0], fL: [0.42, 0.04, 0.02], fR: [-0.19, 0.16, 0.11], bat: [0.39, 1.24, -0.24, -0.6, 0.3, -0.74] })],
    [0.8, P({ hip: [0.1, 0.59, 0], hr: [0, 1.4, 0], cr: [-0.02, 0.2, 0], hd: [-0.04, -0.62, 0], fL: [0.4, 0.04, 0.02], fR: [-0.18, 0.1, 0.1], bat: [0.43, 1.02, -0.1, 0.1, 0.2, -0.97] })],
    [1.15, P({ hip: [0.06, 0.6, 0], hr: [0, 1.15, 0], cr: [0.03, 0.1, 0], hd: [-0.02, -0.28, 0], fL: [0.36, 0.04, 0.02], fR: [-0.18, 0.05, 0.1], bat: [0.41, 0.88, 0.06, 0.5, -0.36, -0.55] })]],
  bunt: [[0, stance], [0.09, P({ hip: [-0.02, 0.53, -0.01], hr: [0, 0.4, 0], cr: [0.26, -0.08, 0], hd: [-0.1, 0.65, 0], fL: [0.3, 0.05, -0.02], fR: [-0.26, 0.06, 0.08], bat: [-0.06, 1.0, 0.32, -0.36, 0.84, 0.4] })], [0.2, P({ hip: [0, 0.48, 0], hr: [0, 1.1, 0], cr: [0.32, 0.1, 0], hd: [-0.1, 0.1, 0], fL: [0.3, 0.04, -0.05], fR: [-0.22, 0.04, 0.16], bat: [0.2, 0.89, 0.25, 0.25, 0.18, 0.95], bunt: 1 })]],
  field: [[0, P({ hip: [0, 0.4, -0.05], cr: [0.9, 0, 0], hd: [-0.6, 0, 0], hL: [0.05, 0.14, 0.5], hR: [-0.1, 0.24, 0.48], fL: [0.32, 0.04, 0.08], fR: [-0.3, 0.04, -0.02] })], [0.22, P({ hip: [0, 0.52, 0], cr: [0.35, -0.2, 0], hd: [-0.2, 0, 0], hL: [0, 0.8, 0.32], hR: [-0.06, 0.82, 0.28], fL: [0.26, 0.04, 0.12], fR: [-0.26, 0.04, 0] })]],
  catch: [[0, P({ hip: [0, 0.6, 0], cr: [-0.1, 0, 0], hd: [-0.35, 0, 0], hL: [0.12, 1.5, 0.3], hR: [-0.2, 1.2, 0.26], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, 0] })], [0.2, P({ hip: [0, 0.6, 0], hL: [0.1, 1.08, 0.34], hR: [-0.27, 1.0, 0.2], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, 0] })], [0.36, P({ hL: [0.02, 1.0, 0.3], hR: [-0.06, 0.98, 0.28], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, 0] })]],
  throw: [[0, P({ hip: [0, 0.6, -0.04], hr: [0, -0.8, 0], cr: [-0.06, -0.3, 0], hd: [0, 1, 0], hL: [0.05, 1.05, 0.45], hR: [-0.35, 1.12, -0.3], fL: [0.1, 0.12, 0.3], fR: [-0.1, 0.04, -0.15] })], [0.16, P({ hip: [0, 0.54, 0.1], hr: [0, -0.4, 0], cr: [-0.12, -0.35, 0], hd: [0, 0.7, 0], hL: [0.2, 1, 0.5], hR: [-0.34, 1.28, -0.12], fL: [0.08, 0.04, 0.46], fR: [-0.1, 0.05, -0.2] })], [0.25, P({ hip: [0, 0.52, 0.2], hr: [0.1, 0.25, 0], cr: [0.28, 0.35, 0], hd: [-0.2, -0.4, 0], hL: [0.36, 0.8, 0.2], hR: [-0.3, 1.18, 0.78], fL: [0.08, 0.04, 0.46], fR: [-0.14, 0.12, -0.2] })], [0.45, P({ hip: [0, 0.54, 0.24], hr: [0.15, 0.5, 0], cr: [0.5, 0.3, 0], hd: [-0.4, -0.5, 0], hL: [0.4, 0.7, 0.1], hR: [0.1, 0.5, 0.82], fL: [0.08, 0.04, 0.46], fR: [-0.22, 0.2, 0.05] })], [0.8, ready]],
  under: [[0, P({ hip: [0, 0.57, 0], cr: [-0.06, 0, 0], hd: [-0.5, 0, 0], hL: [0.2, 1.36, 0.34], hR: [-0.18, 1.12, 0.32], fL: [0.22, 0.04, 0.08], fR: [-0.22, 0.04, -0.04] })]],
  low: [[0, P({ hip: [0, 0.4, -0.05], cr: [0.86, 0, 0], hd: [-0.68, 0, 0], hL: [0.08, 0.16, 0.5], hR: [-0.18, 0.3, 0.44], fL: [0.32, 0.04, 0.08], fR: [-0.3, 0.04, -0.02] })]],
  stretch: [[0, P({ hip: [0, 0.44, 0.12], cr: [0.3, 0.2, 0], hd: [-0.2, 0, 0], hL: [0.16, 0.95, 0.72], hR: [-0.36, 0.8, -0.05], fL: [0.12, 0.04, 0.55], fR: [-0.12, 0.05, -0.32] })], [0.35, P({ hL: [0.05, 0.98, 0.34], hR: [-0.08, 0.95, 0.28] })]],
  taglo: [[0, P({ hip: [0, 0.4, 0], cr: [0.72, 0, 0], hd: [-0.45, 0, 0], hL: [0.08, 0.3, 0.62], hR: [-0.3, 0.55, 0.25], fL: [0.32, 0.04, 0.16], fR: [-0.3, 0.04, -0.14] })]],
  tagset: [[0, P({ hip: [0, 0.52, 0], cr: [0.36, 0, 0], hd: [-0.2, 0, 0], hL: [0.1, 0.62, 0.55], hR: [-0.26, 0.72, 0.3], fL: [0.3, 0.04, 0.17], fR: [-0.28, 0.04, -0.12] })]],
  tag: [[0, P({ hip: [0, 0.5, 0], cr: [0.4, 0, 0], hd: [-0.2, 0, 0], hL: [0.08, 0.45, 0.64], hR: [-0.28, 0.66, 0.22], fL: [0.3, 0.04, 0.2], fR: [-0.28, 0.04, -0.12] })], [0.42, P({ hip: [0, 0.5, 0], cr: [0.4, 0, 0], hd: [-0.2, 0, 0], hL: [0.08, 0.45, 0.64], hR: [-0.28, 0.66, 0.22], fL: [0.3, 0.04, 0.2], fR: [-0.28, 0.04, -0.12] })], [0.7, P({ hL: [0.27, 1.57, 0.12] })]],
  dive: [[0, P({ hip: [0, 0.48, 0.1], cr: [0.7, 0, 0], hL: [0.2, 0.7, 0.6], fL: [0.12, 0.04, 0.1], fR: [-0.12, 0.05, -0.35] })], [0.16, P({ hip: [0, 0.42, 0.15], hr: [1.15, 0, 0], cr: [0.25, 0, 0], hd: [-0.95, 0, 0], hL: [0.16, 0.58, 0.98], hR: [-0.3, 0.42, 0.7], fL: [0.12, 0.42, -0.42], fR: [-0.12, 0.3, -0.45] })], [0.36, P({ hip: [0, 0.18, 0.2], hr: [1.4, 0, 0], cr: [0.12, 0, 0], hd: [-1.1, 0, 0], hL: [0.14, 0.2, 1.08], hR: [-0.34, 0.12, 0.72], fL: [0.14, 0.16, -0.4], fR: [-0.14, 0.24, -0.38] })], [0.62, P({ hip: [0, 0.18, 0.2], hr: [1.4, 0, 0], cr: [-0.04, 0, 0], hd: [-1.05, 0, 0], hL: [0.18, 0.46, 0.95], hR: [-0.34, 0.1, 0.6], fL: [0.14, 0.14, -0.4], fR: [-0.14, 0.18, -0.38] })], [0.84, P({ hip: [0, 0.31, 0.1], hr: [1.0, 0, 0], cr: [0.05, 0, 0], hd: [-0.9, 0, 0], hL: [0.2, 0.72, 0.78], hR: [-0.32, 0.09, 0.52], fL: [0.16, 0.12, -0.36], fR: [-0.15, 0.1, -0.42] })], [1.02, P({ hip: [0, 0.42, 0.04], hr: [0.4, 0, 0], cr: [0.4, 0, 0], hd: [-0.65, 0, 0], hL: [0.2, 0.86, 0.56], hR: [-0.32, 0.26, 0.42], fL: [0.18, 0.05, 0.3], fR: [-0.16, 0.06, -0.38] })], [1.25, P({ hip: [0, 0.55, 0], cr: [0.3, 0, 0], hd: [-0.25, 0, 0], hL: [0.16, 0.98, 0.38], hR: [-0.26, 0.7, 0.28], fL: [0.2, 0.04, 0.16], fR: [-0.18, 0.04, -0.14] })]],
  jump: [[0, P({ hip: [0, 0.4, 0], cr: [0.34, 0, 0], hd: [-0.5, 0, 0], hL: [0.3, 0.62, -0.02], hR: [-0.34, 0.56, -0.08], fL: [0.18, 0.04, 0.02], fR: [-0.18, 0.04, -0.02] })], [0.08, P({ hip: [0, 0.68, 0], cr: [0.02, 0, 0.04], hd: [-0.55, 0, 0], hL: [0.22, 1.35, 0.3], hR: [-0.36, 0.95, 0.12], fL: [0.17, 0.09, 0], fR: [-0.17, 0.08, -0.02] })], [0.19, P({ hip: [0, 1.06, 0], cr: [-0.1, 0, 0.12], hd: [-0.5, 0, 0], hL: [0.13, 2.08, 0.18], hR: [-0.4, 1.28, 0.06], fL: [0.15, 0.42, -0.12], fR: [-0.13, 0.5, -0.2] })], [0.3, P({ hip: [0, 1.17, 0], cr: [-0.08, 0, 0.17], hd: [-0.5, 0, 0], hL: [0.12, 2.22, 0.13], hR: [-0.42, 1.36, 0.02], fL: [0.15, 0.56, -0.16], fR: [-0.13, 0.7, -0.26] })], [0.41, P({ hip: [0, 1.04, 0], cr: [0.02, 0, 0.12], hd: [-0.4, 0, 0], hL: [0.13, 2.0, 0.2], hR: [-0.42, 1.24, 0.06], fL: [0.17, 0.44, -0.06], fR: [-0.16, 0.5, -0.12] })], [0.53, P({ hip: [0, 0.64, 0], cr: [0.18, 0, 0.03], hd: [-0.25, 0, 0], hL: [0.18, 1.4, 0.34], hR: [-0.4, 0.92, 0.14], fL: [0.2, 0.05, 0.05], fR: [-0.2, 0.06, 0] })], [0.64, P({ hip: [0, 0.43, -0.02], cr: [0.42, 0, 0], hd: [-0.35, 0, 0], hL: [0.2, 0.98, 0.42], hR: [-0.36, 0.62, 0.16], fL: [0.21, 0.04, 0.06], fR: [-0.21, 0.04, 0] })], [0.95, P({ hip: [0, 0.62, 0], hL: [0.24, 1.08, 0.44], hR: [-0.33, 0.7, 0.08], fL: [0.17, 0.04, 0.03], fR: [-0.17, 0.04, 0] })]],
  slide: [[0, P({ hip: [0, 0.4, 0], cr: [-0.3, 0, 0] })], [0.14, P({ hip: [0, 0.17, -0.1], hr: [-0.95, 0, 0], cr: [0.15, 0, 0], hd: [0.75, 0, 0], hL: [0.42, 0.72, -0.35], hR: [-0.44, 0.62, -0.4], fL: [0.08, 0.12, 0.5], fR: [-0.06, 0.1, 0.18] })]],
  mitt: [[0, crouch], [0.08, crouch], [0.5, P({ hip: [0, 0.52, 0], cr: [0.12, 0, 0], hL: [0.05, 0.95, 0.35], hR: [-0.1, 0.95, 0.3], fL: [0.24, 0.04, 0.06], fR: [-0.24, 0.04, 0.06] })], [0.64, P({ hip: [0, 0.56, 0], hr: [0, -0.25, 0], cr: [0.08, -0.2, 0], hd: [0, 0.4, 0], hL: [0.2, 0.92, 0.34], hR: [-0.42, 1.1, 0.02], fL: [0.22, 0.04, 0.14], fR: [-0.23, 0.04, 0.0] })], [0.78, P({ hip: [0, 0.58, 0], hr: [0, 0.2, 0], cr: [0.2, 0.2, 0], hL: [0.35, 0.8, 0.1], hR: [-0.2, 1.06, 0.62], fL: [0.2, 0.04, 0.2], fR: [-0.22, 0.04, -0.05] })], [1.3, crouch]],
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
export const ANIMS = [...Object.keys(K), "run", "trot", "cheer", "lead", "stance", "load", "hold", "ready", "idle", "crouch", "set", "stand", "dance", "salute", "talk", "listen", "twave", "tspin", "five", ...Object.keys(CELE).map(k => "ce_" + k)];
const lerp = (a, b, t) => a + (b - a) * t;
function blend(a, b, t, out) { for (const k of ['hip', 'hr', 'cr', 'hd', 'hL', 'hR', 'fL', 'fR']) for (let i = 0; i < 3; i++) out[k][i] = lerp(a[k][i], b[k][i], t); const x = a.bat || b.bat; if (x) { out.bat ||= [0, 0, 0, 0, 0, 0]; const p = a.bat || b.bat, q = b.bat || a.bat; for (let i = 0; i < 6; i++) out.bat[i] = lerp(p[i], q[i], t); } else out.bat = null; out.bunt = lerp(a.bunt || 0, b.bunt || 0, t); return out; }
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
  for (let k = 0; k < 8; k++) for (let j = 0; j < 3; j++) out[FLAT[k]][j] = at(k * 3 + j); if (V[i].length > 24 && V[i + 1].length > 24) { out.bat ||= [0, 0, 0, 0, 0, 0]; for (let j = 0; j < 6; j++) out.bat[j] = at(24 + j); } else out.bat = null; out.bunt = lerp(keys[i][1].bunt || 0, keys[i + 1][1].bunt || 0, u); return out;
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
const MIX = { stance: 0.32, swing: 0.045, bunt: 0.12, pitch: 0.16, throw: 0.1, dive: 0.1, jump: 0.09, slide: 0.12, catch: 0.12, field: 0.14, stretch: 0.14, tag: 0.08, tagset: 0.1, taglo: 0.1, under: 0.26, low: 0.22, mitt: 0.08, load: 0.12, run: 0.18, trot: 0.25, ready: 0.24, idle: 0.3, hold: 0.2, lead: 0.24, stand: 0.26, crouch: 0.26, set: 0.28 };
function samplePose(a, t, c, out) {
  out.root = null; if (a[0] === 'c' && a[1] === 'e' && a[2] === '_') { blend(stand, stand, 0, out); CELE[a.slice(3)].f(t, out); return out; }
  const breathe = Math.sin(t * 2.6 + c.seed) * 0.012;
  switch (a) {
    case 'run': {
      // 步幅與步頻都跟著實際速度走；腳著地時平順後推，離地時抬膝往前
      const v = c.v ?? 7, ph = c.ph ?? t * 13.5, A = Math.max(0.06, Math.min(0.46, (v * 0.92) / cadence(v))), w = A / 0.42, s = Math.sin(ph) * Math.min(1, w), foot = q => { const l = Math.max(0, Math.sin(q + 1.2)); return [0, 0.05 + l * l * (1.7 - 0.7 * l) * 0.36 * w, Math.cos(q + 1.2) * A - 0.05 * w]; }; blend(stand, stand, 0, out);
      const L = foot(ph), R = foot(ph + Math.PI); out.hip = [0, 0.6 + (0.5 + 0.5 * Math.cos(2 * ph)) * 0.055 * w + (1 - Math.min(1, w)) * 0.03, 0]; out.hr = [0.12 * w, s * 0.16, 0]; out.cr = [0.08 + 0.18 * w, -s * 0.34, 0]; out.hd = [-0.08 - 0.22 * w, s * 0.18, 0]; out.fL = [0.09, L[1], L[2]]; out.fR = [-0.09, R[1], R[2]];
      const g = (k0, x) => { const k = k0 * Math.min(1.05, w); return [x * (0.325 - k * k * 0.05), 0.84 - (1 - Math.min(1, w)) * 0.12 + (k + 1) * (k + 1) * 0.036 * w, 0.08 + k * 0.34]; }; out.hL = g(-Math.cos(ph + 1.2), 1); out.hR = g(-Math.cos(ph + 1.2 + Math.PI), -1); return out;
    }
    case 'trot': { samplePose('run', t * 0.72, c, out); out.cr[0] = 0.05; out.hd[0] = -0.1; if (c.fist) { out.hR = [-0.43, 1.62 + Math.sin(t * 9) * 0.07, 0.16]; } return out; }
    case 'cheer': { const k = Math.abs(Math.sin(t * 6 + c.seed)); blend(stand, stand, 0, out); out.hip[1] = 0.62 + k * 0.24; out.fL[1] = out.fR[1] = 0.04 + k * 0.22; out.hL = [0.36, 1.72 + k * 0.2, 0.08]; out.hR = [-0.36, 1.72 + k * 0.2, 0.08]; out.hd = [-0.25, Math.sin(t * 4) * 0.2, 0]; return out; }
    case 'lead': { blend(ready, ready, 0, out); out.hip[0] = Math.sin(t * 3 + c.seed) * 0.05; out.hL = [0.34, 0.6, 0.24]; out.hR = [-0.34, 0.6, 0.24]; return out; }
    case 'stance': { blend(stance, stance, 0, out); const w = Math.sin(t * 4.2 + c.seed); out.bat[3] += w * 0.1; out.bat[5] += Math.cos(t * 4.2 + c.seed) * 0.09; out.hip[1] += breathe * 1.6; return out; }
    case 'load': { // 投手抬腿時重心往後，球飛來時抬前腳、手往後拉，踩下去剛好準備開轉
      blend(stance, stance, 0, out); const e = sm(t / 0.5), q = c.ld ?? 0, k = sm(q), w = Math.sin(t * 4.2 + c.seed) * (1 - k); out.hip[0] -= 0.05 * e - 0.02 * sm(q - 0.6); out.hip[1] -= 0.02 * k; out.hr[1] -= 0.08 * e + 0.12 * k; out.cr[1] -= 0.04 * e + 0.12 * k; out.hd[1] += 0.12 * e + 0.22 * k; const l = Math.sin(Math.min(1, Math.max(0, q)) * Math.PI); out.fL = [0.3 - 0.05 * l + 0.1 * sm((q - 0.45) / 0.55), 0.04 + l * 0.2, 0.02 + l * 0.05];
      out.bat[0] -= 0.03 * e + 0.08 * k; out.bat[1] += 0.03 * k; out.bat[2] -= 0.04 * k; out.bat[3] += w * 0.09; out.bat[5] += Math.cos(t * 4.2 + c.seed) * 0.08 * (1 - k); return out; }
    case 'hold': return track([[0, P({ hL: [0.04, 0.98, 0.3], hR: [-0.06, 0.96, 0.27], fL: [0.2, 0.04, 0.06], fR: [-0.2, 0.04, 0] })]], 0, out);
    case 'ready': blend(ready, ready, 0, out); out.hip[1] += breathe * 1.5; out.hip[0] += Math.sin(t * 1.9 + c.seed) * 0.03; return out;
    case 'idle': blend(relax, relax, 0, out); out.hip[1] += breathe; return out;
    case 'crouch': blend(crouch, crouch, 0, out); out.cr[0] += breathe; return out;
    case 'set': blend(set, set, 0, out); out.hip[1] += breathe * 0.7; return out;
    case 'walk': { samplePose('run', t * 0.5, c, out); out.cr[0] = 0.04; out.hd[0] = -0.05; out.hip[1] = 0.62; for (const f of [out.fL, out.fR]) f[1] = 0.04 + (f[1] - 0.05) * 0.5; for (const h of [out.hL, out.hR]) { h[1] = 0.7; h[2] *= 0.6; } return out; }
    case 'talk': { blend(stand, stand, 0, out); const p = Math.sin(t * 5.3), q = Math.sin(t * 3.1 + 1); const g = (k, x) => { const e = sm(k * 1.5); return [x * (0.15 + e * 0.1), 0.985 + e * (0.12 + p * 0.03), 0.47 - e * 0.02 + e * q * 0.03]; }, w = Math.sin(t * 0.95 + c.seed); out.hL = g(w, 1); out.hR = g(-w, -1); out.hd = [0.03 + Math.sin(t * 6) * 0.045, q * 0.1, w * 0.03]; out.cr = [0.12, w * 0.06, 0]; out.hip[1] += breathe * 0.6; return out; }
    case 'listen': { blend(stand, stand, 0, out); const n = Math.sin(t * 1.7 + c.seed), k = Math.max(0, Math.sin(t * 0.9)) ** 6; out.hL = [0.12, 0.985, 0.46]; out.hR = [-0.12, 0.985, 0.46]; out.cr[0] = 0.1; out.hd = [0.04 + k * Math.sin(t * 9) * 0.12, n * 0.05, 0]; out.hip[1] += breathe; return out; }
    case 'salute': { blend(stand, stand, 0, out); out.hR = [0.085, 1.0, 0.262]; out.hd = [-0.1, 0, 0]; out.fL = [0.12, 0.04, 0]; out.fR = [-0.12, 0.04, 0]; out.hip[1] += breathe * 0.8; return out; }
    case 'dance': return dance(t, c, out);
    // 雙手把毛巾拉直舉過頭，跟著拍子左右擺
    case 'twave': { dance(t, c, out); const b = (t / BT) * Math.PI, w = Math.sin(b), h = Math.abs(Math.cos(b)); out.hip = [w * 0.07, 0.6 + h * 0.05, 0]; out.hr = [0, 0, w * 0.06]; out.cr = [0, w * 0.1, -w * 0.12]; out.hd = [-0.16, w * 0.14, w * 0.08]; out.hL = [0.37 + w * 0.13, 1.64 - w * 0.1, 0.14]; out.hR = [-0.37 + w * 0.13, 1.64 + w * 0.1, 0.14]; out.fL = [0.17, 0.04 + Math.max(0, w) * 0.07, 0.02]; out.fR = [-0.17, 0.04 + Math.max(0, -w) * 0.07, 0.02]; return out; }
    // 單手轉毛巾
    case 'tspin': { blend(stand, stand, 0, out); const a = t * 11, b = hop(t / BT); out.hip = [0, 0.6 + b * 0.05, 0]; out.cr = [0, -0.12, 0.1]; out.hd = [-0.2, 0.1, 0]; out.hR = [-0.43 + Math.cos(a) * 0.08, 1.66, 0.16 + Math.sin(a) * 0.08]; out.hL = [0.42, 1.02 + b * 0.16, 0.24]; out.fL = [0.18, 0.04, 0.03]; out.fR = [-0.17, 0.04 + b * 0.04, -0.02]; return out; }
    // 跟觀眾擊掌
    case 'five': { blend(stand, stand, 0, out); const u = (t / (BT * 2)) % 1, k = Math.exp(-((u - 0.5) ** 2) / 0.02), j = hop(t / BT); out.hip = [0, 0.6 + j * 0.03, 0.05 * k]; out.cr = [0.1 + 0.18 * k, 0, 0]; out.hd = [0.05, Math.sin(t * 3) * 0.12, 0]; out.hL = [0.3, 1.12 + k * 0.2, 0.26 + k * 0.32]; out.hR = [-0.3, 1.12 + k * 0.2, 0.26 + k * 0.32]; return out; }
    case 'stand': blend(stand, stand, 0, out); out.hip[1] += breathe; return out;
    default: if (typeof a !== 'string') return blend(a, a, 0, out); return K[a] ? track(K[a], t, out) : blend(stand, stand, 0, out);
  }
}
function mirror(p) { for (const [l, r] of [['hL', 'hR'], ['fL', 'fR']]) { const t = p[l]; p[l] = p[r]; p[r] = t; p[l][0] *= -1; p[r][0] *= -1; } p.hip[0] *= -1; for (const k of ['hr', 'cr', 'hd']) { p[k][1] *= -1; p[k][2] *= -1; } if (p.bat) { p.bat[0] *= -1; p.bat[3] *= -1; } }

const REACH = new Set(['ready', 'under', 'low', 'hold', 'stretch', 'catch', 'field', 'dive', 'jump', 'crouch', 'mitt', 'run', 'tag', 'tagset', 'taglo']);
const DOWN = V(0, -1, 0), UP = V(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
// 兩段式 IK；target 與 pole 都在 parent 空間
function ik(up, lo, len, target, pole, l2 = len) {
  const s = up.position; v1.subVectors(target, s); let d = v1.length(); const max = (len + l2) * 0.997; if (d > max) { v1.multiplyScalar(max / d); d = max; } if (d < 0.08) { v1.set(0, -0.08, 0); d = 0.08; }
  const e = l2 === len ? d / 2 : Math.max(-len, Math.min(len, (d * d + len * len - l2 * l2) / (2 * d))), h = Math.sqrt(Math.max(0, len * len - e * e)); v2.copy(v1).normalize(); v3.copy(pole).addScaledVector(v2, -pole.dot(v2)); if (v3.lengthSq() < 1e-6) v3.set(0, 0, 1); v3.normalize(); v4.copy(v1).multiplyScalar(e / d).addScaledVector(v3, h);
  up.quaternion.setFromUnitVectors(DOWN, v2.copy(v4).normalize()); v2.subVectors(v1, v4).normalize().applyQuaternion(q1.copy(up.quaternion).invert()); lo.quaternion.setFromUnitVectors(DOWN, v2);
}

// ---------- 防穿模 ----------
// 軀幹、骨盆、頭各用一個橢球近似（胸骨座標），手肘與手若落在裡面就推到表面
const BRIM = V(0, 0.27, 0.24), HC = V(0, 0.215, -0.01), TC = V(0, 0.17, 0), HP = V(0, 0.44, 0), hqi = new THREE.Quaternion(), hipC = V(), w1 = V(), w2 = V(), w3 = V(), w4 = V(), w5 = V(), w6 = V(), wS = V();
class Hull {
  constructor(role, w, look = {}, k = [1, 1, 1], up = 0) { this.X = []; this.BR = BRIM.clone().setY(BRIM.y + (up ? up + 0.025 : 0)).multiply(V(...k)); this.HC = HC.clone().setY(HC.y + up).multiply(V(...k)); if (role !== 'd') { if (look.beard >= 4) this.X.push([V(0, look.beard === 5 ? 0 : 0.035, 0.12), V(0.15, look.beard === 5 ? 0.13 : 0.085, 0.115)]); } this.T = V(0.2146 * w, 0.288, 0.1702 * w + (role === 'c' ? 0.035 : 0)); this.P = V(0.209 * w, 0.145, 0.182 * w + (look.belly || 0) * 0.02); this.H = role === 'd' ? V(0.285, 0.285, 0.285) : V(0.275, 0.285, 0.275); if (role === 'd') this.P.set(0.3 * w, 0.14, 0.28 * w); this.H.multiply(V(...k)); for (const [c, R] of this.X) { c.y += up; c.multiply(V(...k)); R.multiply(V(...k)); } }
  pose(ch, hd) { this.hd = hd; hqi.copy(hd.quaternion).invert(); hipC.set(0, -0.1, 0).applyQuaternion(q2.copy(ch.quaternion).invert()); }
  depth(p, r) { const f = (q, R) => { const l = Math.hypot(q.x / (R.x + r), q.y / (R.y + r), q.z / (R.z + r)); return l >= 1 ? 0 : (1 - l) * (Math.min(R.x, R.z) + r); }; let x = 0; for (const [c, R] of this.X) x = Math.max(x, f(w1.subVectors(p, HP).applyQuaternion(hqi).sub(c), R)); return Math.max(x, f(w1.subVectors(p, TC), this.T), f(w1.subVectors(p, hipC), this.P), f(w1.subVectors(p, HP).applyQuaternion(hqi).sub(this.HC), this.H)); }
  push(p, r) { // 沿橢球放射方向推出；兩次迭代處理頭頸交界
    for (let i = 0; i < 3; i++) for (const [c, R, h] of [[TC, this.T], [hipC, this.P], [this.HC, this.H, 1], ...this.X.map(q => [...q, 1])]) { w1.copy(p); if (h) w1.sub(HP).applyQuaternion(hqi); w1.sub(c); w2.set(w1.x / (R.x + r), w1.y / (R.y + r), w1.z / (R.z + r)); const l = w2.length(); if (l >= 1) continue; if (l < 0.05) w1.set(0, 0, 0.05); w1.multiplyScalar(1.001 / Math.max(l, 0.05)).add(c); if (h) w1.applyQuaternion(this.hd.quaternion).add(HP); p.copy(w1); }
    return p;
  }
}
const NEAR = ARM * 2 * 0.62, SWN = 30, FLEX = Math.cos((180 - 138) * Math.PI / 180);
const sgA = V(), sgB = V(), segDist = (p, a, b) => { sgA.subVectors(b, a); const t = Math.max(0, Math.min(1, sgB.subVectors(p, a).dot(sgA) / Math.max(1e-6, sgA.lengthSq()))); return sgB.addScaledVector(sgA, -t).length(); };
// 繞著肩膀到手的軸線轉一圈，挑出手肘的位置：不插進身體、上臂扭轉在人體做得到的範圍內，並跟著上一格平順移動
// st.pv 是上一格的手肘方向、st.nv 是這一格算出來的
const arQ = new THREE.Quaternion(), arU = V(), arB = V(), arF = V(), arC = V(), over = v => (v > 0 ? v * (0.045 + v * 0.16) : 0);
function arm(up, lo, target, pole, hull, st, i, free, l2 = ARM) {
  const s = up.position, sd = i ? -1 : 1; w3.subVectors(target, s); let d = w3.length(); if (free && d < NEAR) { const k = (NEAR - d) / NEAR; w3.y -= 0.05 * k; w3.z += 0.12 * k; w3.setLength(NEAR - (NEAR - d) * 0.22); target.copy(w3).add(s); hull.push(target, 0.06); w3.subVectors(target, s); d = w3.length(); }
  const min = Math.sqrt(ARM * ARM + l2 * l2 - 2 * ARM * l2 * FLEX), max = (ARM + l2) * 0.992; if (d < 1e-4) { w3.set(0, -0.2, 1); d = w3.length(); } if (d > max || d < min) { const q = d > max ? max : min; w3.multiplyScalar(q / d); d = q; target.copy(w3).add(s); }
  const e = Math.max(-ARM, Math.min(ARM, (d * d + ARM * ARM - l2 * l2) / (2 * d))), mid = e / d, h = Math.sqrt(Math.max(0, ARM * ARM - e * e)), n = wS.copy(w3).normalize(); { const k = sm((w3.y / d + 0.55) / 0.75); w4.copy(pole); w4.y -= 1.1 * k; w4.z += (0.3 - w4.z) * k; } w4.addScaledVector(n, -w4.dot(n)); // 手舉高時手肘往前下方帶，不從頭後面繞過去
  if (w4.lengthSq() < 1e-6) w4.set(0, 0, 1).addScaledVector(n, -n.z); w4.normalize();
  const sg = hull.seg, pv = st.on && st.pv ? w5.copy(st.pv[i]).addScaledVector(n, -st.pv[i].dot(n)) : null, was = pv && pv.lengthSq() > 1e-4 ? Math.atan2(w6.crossVectors(w4, pv).dot(n), w4.dot(pv)) : null, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const cost = a => { arC.copy(w4).applyAxisAngle(n, a); w5.copy(arC).multiplyScalar(h).addScaledVector(w3, mid).add(s); let c = hull.depth(w5, 0.055) * 1.3 + hull.depth(w6.lerpVectors(s, w5, 0.72), 0.03); for (const k of [0.35, 0.7]) { c += hull.depth(w6.lerpVectors(w5, target, k), 0.055); if (sg) c += Math.max(0, 0.088 - segDist(w6, sg[0], sg[1])) * 1.1; } if (sg) c += Math.max(0, 0.088 - segDist(w5, sg[0], sg[1]));
    // 上臂扭轉：手臂自然垂下時前臂朝前彎，往內側可轉約 85 度、往外側約 80 度
    arU.subVectors(w5, s).normalize(); arB.subVectors(target, w5); arB.addScaledVector(arU, -arB.dot(arU)); const bl = arB.length() / l2; if (bl > 0.05) { arF.set(0, 0, 1).applyQuaternion(arQ.setFromUnitVectors(DOWN, arU)); const t = Math.atan2(w6.crossVectors(arF, arB).dot(arU), arF.dot(arB)) * sd; const hi = sm((arU.y - 0.62) / 0.28), z = arB.z / (bl * l2); c += ((over(t - 1.45) + over(-t - 1.35)) * (1 - hi) + over(-z - 0.1) * hi) * Math.min(1, bl * 2.2); } // 手舉過頭時改成只看前臂不往後折
    return c + Math.max(0, arU.y - 0.25) * 0.05 * h / ARM; }; // 手肘不輕易高過肩膀
  let best = 0, bc = 1e9; for (let j = 0; j < SWN; j++) { const a = wrap((j / SWN) * Math.PI * 2), c = cost(a) + Math.abs(a) * 0.009 + (was === null ? 0 : Math.abs(wrap(a - was)) * 0.014); if (c < bc) { bc = c; best = a; } }
  for (const q of [0.1, 0.05, 0.025]) for (const a of [best - q, best + q]) { const c = cost(a) + Math.abs(wrap(a)) * 0.009 + (was === null ? 0 : Math.abs(wrap(a - was)) * 0.014); if (c < bc) { bc = c; best = a; } }
  let a = best; if (was !== null) { const g = wrap(best - was), t = st.dt ?? 0.016, go = m => was + Math.max(-m * t, Math.min(m * t, g * (st.k ?? 0.6))); a = go(15); if (cost(a) > cost(best) + 0.03) a = go(48); } // 慢慢轉會擦過身體時才轉快一點
  w5.copy(w4).applyAxisAngle(n, a); (st.nv ||= [V(), V()])[i].copy(w5); ik(up, lo, ARM, target, w5, l2);
}

// 依球員真實特徵決定外型：身高、體重、膚色、髮色、鬍子、髮型、眼鏡、臉長（src/data/looks.json）
// 啦啦隊：一隊九個人，髮型不重複，臉型、眼睛、髮色、身高、袖長各自搭配；換一隊組合也跟著換
const DYE = ['#1b1512', '#5a3b22', '#2a1d16', '#a9743c', '#3a261a', '#6a2430', '#8a5a33', '#241a22', '#c79a58'], FACE = [[0, 0], [1.6, -0.2], [-1.4, 0.9], [0.8, 0.5], [-0.8, 0.1], [2.1, 0.2], [-1.9, 0.4], [0.3, 1.1], [1.2, 0.8]];
export function squadLook(id, pool) {
  const i = +(/^cheer(\d+)/.exec(id)?.[1] ?? hash(id) % 9) % 9, h = hash(String(id).replace(/^cheer\d+/, '')), a = (i * 2 + h) % 9, b = (i * 4 + (h >>> 4)) % 9, c = (i * 5 + (h >>> 8)) % 9, [face, chin] = FACE[b];
  const skin = pool[(i + (h >>> 6)) % pool.length], hair = Math.abs(lum(skin) - lum(DYE[a])) < 0.2 ? DYE[[0, 2, 4, 7][i % 4]] : DYE[a]; // 髮色太接近膚色就換深色
  return { tail: (i * 4 + (h >>> 3)) % 9, hair, skin, face, chin, big: 0.98 + ((c * 4) % 9) * 0.028, brow: [0.02, 0.3, 0.14, 0.38, 0.08, 0.22, -0.06, 0.18, 0.33][c], iris: ['#5b3420', '#7a4a24', '#2f1f17', '#46603f', '#5b3420', '#3d5a78', '#6b4526', '#3f2a1c', '#84602c'][a], lips: [0, 1, 0, 2, 0, 1, 0, 0, 2][b], fringe: [0, 1, 2, 3, 1, 0, 2, 1, 3][(i * 2 + (h >>> 5)) % 9], mole: [0, 0, 1, 0, 0, -1, 0, 0, 0][c], tall: 0.93 + ((i * 7 + (h >>> 7)) % 9) * 0.0155, wide: 0.79 + ((i * 5 + (h >>> 2)) % 9) * 0.0145, sleeve: (i + h) % 3 ? 1 : 0, sock: (i * 2 + h) % 3 };
}
export const LOOK_COLORS = { skin: LOOKS.skin, hair: LOOKS.hair };
export function looksOf(p) {
  const sd = p.seed ?? p.id, h = hash(sd + 'x'), q = p.body || LOOKS.p[p.id] || [182, 86, 4 + (h % 4), h % 3, (h >>> 4) % 5, 0, 0, 5], [cm, kg, sk, hr, beard, cut, glass, ar, ft] = q, z = k => (ft ? +ft[k] : ((hash(sd + 'f' + k) >>> 3) % 7) + 1.5) / 2 - 2.25, bmi = kg / (cm / 100) ** 2, c = (v, a, b) => Math.min(b, Math.max(a, v));
  const g = p.look?.g || { long: z(0), jw: z(1), cw: z(2), cl: z(3), ew: z(4), eh: z(5), gap: z(6), tilt: z(7), brt: z(8), brh: z(9), bti: z(10), nw: z(11), nl: z(12), mw: z(13), lip: z(14), smile: z(15), hollow: c((25 - bmi) / 3, -1, 1) };
  return { g, mouth: g.smile > 0.9 ? 0 : 1, fold: g.eh > -0.4 || (h >>> 5) % 3 === 0 ? 1 : 0, skin: LOOKS.skin[sk], hair: LOOKS.hair[hr], beard, cut, glass, tall: c(1 + (cm - 184) * 0.0052, 0.92, 1.085), wide: c(0.985 + (bmi - 26) * 0.021, 0.9, 1.13), belly: c((bmi - 28.5) / 5, 0, 1), face: c((bmi - 25.5) / 7 - Math.max(0, cm - 186) * 0.022 + (4.5 - ar) * 0.05, -0.35, 1), chin: c((ar - 4.5) / 4.5, -0.6, 1), nose: (h >>> 6) % 4, iris: LOOKS.p[p.id] && p.id[0] === 'm' && sk < 7 ? ['#4a2c1a', '#5b3420', '#46603f', '#3d5a78', '#5a4a2c'][(h >>> 15) % 5] : ['#35241a', '#4a2c1a', '#2b1b13'][(h >>> 15) % 3], eye: [0, 1, 0, 2, 0, 1][(h >>> 9) % 6], bw: 0.85 + ((h >>> 12) % 5) * 0.14 };
}
export class Character {
  constructor(player, team, { role, home, fierce = false }) {
    this.player = player; this.role = role; const h = hash(player.id), pick = (a, s) => a[(h >>> s) % a.length], pool = team.league === 'MLB' || player.id[0] === 'm' ? SKIN.m : SKIN.a;
    this.lefty = role === 'b' || role === 'd' ? false : player.throws === 'L'; this.seed = (h % 628) / 100;
    const pw = player.r.pow; this.look = { skin: pick(pool, 3), hair: pick(HAIR, 7), wide: 0.84, iris: role === 'd' ? pick(['#5b3420', '#7a4a24', '#3f2a1c'], 4) : pick(['#4a2c1a', '#5b3420', '#35241a', '#46603f', '#3d5a78'].slice(0, pool === SKIN.m ? 5 : 3), 4), black: (h >>> 10) % 3 === 0, jaw: (h >>> 14) % 2, fierce, guard: (h >>> 16) % 3 !== 0, shoe: (h >>> 18) % 2, tail: h % 3, brow: 0.12 + ((h >>> 5) % 10) * 0.025, mouth: (h >>> 9) % 3, under: (h >>> 17) % 3 === 0, socks: (h >>> 19) % 2 === 0, batG: (h >>> 21) % 2, glove: pick(['#9a5b28', '#b8772f', '#5b3a22', '#c0452f', '#2d2a2a'], 8), bat: pick(['#d9a861', '#2a2320', '#a4502c', '#e3c48d'], 12) }; if (role !== 'd') Object.assign(this.look, looksOf(player), player.look); else Object.assign(this.look, squadLook(player.id, pool));
    this.group = new THREE.Group(); this.bones = BIND.map((_, i) => { const b = new THREE.Bone(); return b; });
    PARENT.forEach((p, i) => { if (p >= 0) { this.bones[p].add(this.bones[i]); this.bones[i].position.subVectors(BIND[i], BIND[p]); } else this.bones[i].position.copy(BIND[i]); });
    const roots = new THREE.Group(); roots.add(this.bones[0], this.bones[13]); this.body = roots; this.group.add(roots); this.scale = 1.12 * (this.look.tall || 1 + (((h >>> 23) % 9) - 4) * 0.01); roots.scale.setScalar(this.scale);
    { const g = role === 'd' || this.look.fem ? null : this.look.g; this.hk = g ? [0.83 - g.long * 0.017 + Math.max(0, this.look.face || 0) * 0.025, 0.925 + g.long * 0.021, 0.88] : [1, 1, 1]; this.bones[2].scale.set(...this.hk); this.lift = g ? 0.035 : 0; }
    const inv = BIND.map((p, i) => new THREE.Matrix4().makeTranslation(-p.x, -p.y + (i === 2 ? this.lift : 0), -p.z)); const skel = new THREE.Skeleton(this.bones, inv);
    this.spec = { colors: player.suit || team.colors, role, look: this.look, lefty: this.lefty, home }; this.geos = {}; const geo = this.detail(role === 'd'); this.hull = new Hull(role, this.look.wide, this.look, this.hk, this.lift); this.sw = { on: false };
    this.mesh = new THREE.SkinnedMesh(geo, bodyMat); this.line = new THREE.SkinnedMesh(geo, lineMat); for (const m of [this.mesh, this.line]) { m.frustumCulled = false; m.bind(skel, new THREE.Matrix4()); roots.add(m); }
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.tex = decal(player, team, home, role); const dm = new THREE.MeshStandardMaterial({ map: this.tex, transparent: true, roughness: 0.8, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }); this.decal = new THREE.Mesh(jerseyGeo(this.look), dm); if (role === 'f' || role === 'b' || role === 'r' || role === 'm') { this.crest = new THREE.Mesh(crestGeo(isCap(role), this.lift ? 0.02 : 0), dm); this.crest.position.y = this.lift; this.bones[2].add(this.crest); } this.bones[1].add(this.decal);
    this.pose = fresh(); this.prev = fresh(); this.cur = fresh(); this.anim = ''; this.mixT = 1; this.squash = 0;
  }
  // 近景高細節、遠景低細節；切換時才建立
  detail(hi) { this.hi = hi; const g = (this.geos[+hi] ||= buildGeometry({ ...this.spec, hi })); if (this.mesh) { this.mesh.geometry = g; this.line.geometry = g; } return g; }
  // s: {anim, at, batSide, ball(世界座標，可選), aimY, fist}
  apply(s) {
    this.dt = s.dt ?? 0.016; const B0 = this.bones, c = { ld: s.ld, seed: this.seed, fist: s.fist, v: s.v, ph: s.ph };
    samplePose(s.anim, s.at, c, this.pose); if (s.anim === 'swing' && this.pose.bat) { const k = Math.max(0, 1 - Math.abs(s.at - 0.14) / 0.1), y = THREE.MathUtils.clamp((s.aimY ?? 0.85) / this.scale, 0.3, 1.35); this.pose.bat[1] = lerp(this.pose.bat[1], y + 0.04, k); this.pose.hip[1] -= k * Math.max(0, 0.75 - y) * 0.35; this.pose.cr[0] += k * Math.max(0, 0.8 - y) * 0.5; }
    const mir = (this.mir = this.role === 'b' ? s.batSide === 'L' : this.lefty); if (mir) mirror(this.pose);
    { const R0 = this.pose.root, n = this.rn ||= [0, 0, 0], q = 0.72 * this.scale; if (s.anim !== this.anim) { this.rp = this.started ? [Math.atan2(Math.sin(n[0]), Math.cos(n[0])), n[1], n[2]] : [0, 0, 0]; this.ru = 0; }
      this.ru = Math.min(1, (this.ru ?? 1) + (s.dt ?? 0.016) / 0.22); const k = 1 - this.ru * this.ru * (3 - 2 * this.ru); for (let i = 0; i < 3; i++) n[i] = (R0 ? R0[i] : 0) + (this.rp?.[i] || 0) * k; const y = n[0], f = n[1], R = n; this.body.rotation.set(f, y, 0, 'YXZ'); this.body.position.set(-Math.sin(y) * Math.sin(f) * q, (R ? R[2] : 0) + q - Math.cos(f) * q, -Math.cos(y) * Math.sin(f) * q); }
    // 動作切換時短暫混合
    if (s.anim !== this.anim) { this.fromCast = this.anim?.startsWith('cast_') && !s.anim.startsWith('cast_'); this.anim = s.anim; blend(this.cur, this.cur, 0, this.prev); this.mixT = this.started ? 0 : 1; this.lastAt = s.at; } const dt = Math.max(0, Math.min(0.05, s.at - this.lastAt)); if (this.mixT === 0 || this.mixL === undefined) { this.mixL = this.fromCast || this.soft ? 0.34 : 0; this.soft = false; } this.lastAt = s.at; this.mixT = Math.min(1, this.mixT + dt / Math.max(this.mixL, MIX[s.anim] || 0.2)); this.started = true; const kd = s.dt ?? dt; this.sw.k = kd > 0 ? 1 - Math.exp(-34 * kd) : 0.5;
    let p = this.pose; if (this.mixT < 1) p = blend(this.prev, this.pose, this.mixT * this.mixT * (3 - 2 * this.mixT), this.cur); else blend(this.pose, this.pose, 0, this.cur);
    { const c = 3.1 + (this.seed % 1.7), u = ((this.bk = (this.bk ?? this.seed) + (s.dt ?? dt)) % c) / 0.16, k = s.anim.startsWith('cast_') || u > 1 ? 0 : Math.sin(u * Math.PI); B0[LID].scale.setScalar(k > 0.35 ? 1 : 0.8); } // 眨眼
    if (s.bag && !LYING.has(s.anim)) stepOn(p, s.bag);
    const hip = B0[0], ch = B0[1]; hip.position.set(...p.hip); hip.rotation.set(p.hr[0], p.hr[1], p.hr[2], 'YXZ'); ch.rotation.set(p.cr[0], p.cr[1], p.cr[2], 'YXZ'); B0[2].rotation.set(p.hd[0], p.hd[1], p.hd[2], 'YXZ');
    hip.updateMatrix(); ch.updateMatrix(); m1.multiplyMatrices(hip.matrix, ch.matrix).invert(); m2.copy(hip.matrix).invert();
    v5.set(...p.fL).applyMatrix4(m2); v7.set(0.12, 0.1, 1); ik(B0[7], B0[8], LEG, v5, v7); v6.set(...p.fR).applyMatrix4(m2); v7.set(-0.12, 0.1, 1); ik(B0[10], B0[11], LEG, v6, v7);
    let hL = v5.set(...p.hL), hR = v6.set(...p.hR);
    if (p.bat && this.role === 'b') { const b = B0[13], d = v7.set(p.bat[3], p.bat[4], p.bat[5]).normalize(); b.position.set(p.bat[0], p.bat[1], p.bat[2]); b.quaternion.setFromUnitVectors(UP, d); this.clearBat(b.position, d, 0.13 + 0.29 * (p.bunt || 0), m1, hip, ch); this.reachBat(b.position, d, 0.13 + 0.29 * (p.bunt || 0), m1, hip, ch, mir); const lowIsL = !mir; const a = v5.copy(b.position), e = v6.copy(b.position).addScaledVector(d, 0.13 + 0.29 * (p.bunt || 0)); if (!lowIsL) { v8.copy(a); a.copy(e); e.copy(v8); } hL = a; hR = e; for (let i = 0; i < 3; i++) { p.hL[i] = a.getComponent(i); p.hR[i] = e.getComponent(i); } b.visible = true; b.scale.setScalar(1); }
    else if (this.role === 'b' && s.anim.startsWith('cast_')) { const b = B0[13], h = mir ? hL : hR, k = mir ? 1 : -1, d = v7.set(h.x - k * 0.2, h.y - 0.95, h.z).normalize(); d.y += 0.75; d.z += 0.12; d.normalize(); b.position.copy(h); b.quaternion.setFromUnitVectors(UP, d); b.visible = true; b.scale.setScalar(1); } // 出招時單手握棒
    else B0[13].scale.setScalar(0.0001);
    // 接球時手套提早伸向球，接到後慢慢收回；位移量做平滑，不會一格就跳過去
    { const ro = (this.ro ||= V()), kd = s.dt ?? dt, g = this.lefty ? hR : hL, want = v9.set(0, 0, 0); let on = false;
      if (s.ball && REACH.has(s.anim)) { this.group.updateMatrixWorld(); v8.copy(s.ball); this.body.worldToLocal(v8); const dist = v8.distanceTo(v7.set(0, 1, 0.1)), k = THREE.MathUtils.clamp(((s.reach ?? 1.7) + 1.3 - dist) / 1.5, 0, 1); if (k > 0) { on = true; v7.set(0, 1.1 + Math.max(0, p.hip[1] - 0.64), 0); const o = want.subVectors(v8, v7); if (o.length() > 0.72) o.setLength(0.72); o.add(v7).sub(g).multiplyScalar(k * k * (3 - 2 * k)); } }
      want.sub(ro); const l = want.length(), mx = (on ? 13 : 6) * kd; want.multiplyScalar(1 - Math.exp(-(on ? 34 : 13) * kd)); if (want.length() > mx) want.setLength(mx); if (l > 1e-5) ro.add(want); g.add(ro); }
    if (Character.solid && !(p.bat && this.role === 'b')) for (const [t, i] of [[7, 0], [10, 1]]) { // 蹲低時手不插進大腿與小腿
      const L = (this.legs ||= [[V(), V(), V()], [V(), V(), V()]])[i], q = hq0.copy(hip.quaternion).multiply(B0[t].quaternion); L[0].copy(B0[t].position).applyQuaternion(hip.quaternion).add(hip.position); L[1].set(0, -LEG, 0).applyQuaternion(q).add(L[0]); L[2].set(0, -LEG, 0).applyQuaternion(q.multiply(B0[t + 1].quaternion)).add(L[1]);
      for (const [h, lf] of [[hL, true], [hR, false]]) for (let n = 0; n < 2; n++) { const r = (n ? 0.055 : 0.078) * Math.sqrt(this.look.wide) + ((this.role === 'f' || this.role === 'c') && lf !== this.lefty ? 0.1 : 0.07), d = segDist(h, L[n], L[n + 1]); if (d < r) { if (d < 1e-3) sgB.set(lf ? 1 : -1, 0, 0.4); else sgB.divideScalar(d); h.addScaledVector(sgB, r - d); } } }
    hL.applyMatrix4(m1); hR.applyMatrix4(m1); this.sw.on = this.moving; this.sw.dt = s.dt ?? 0.016; if (this.sw.nv) { const q = this.sw.pv ||= [V(), V()]; q[0].copy(this.sw.nv[0]); q[1].copy(this.sw.nv[1]); } this.moving = true; const qc = hq0.copy(hip.quaternion).multiply(ch.quaternion);
    if (Character.solid) {
      this.hull.pose(ch, B0[2]); const held = p.bat && this.role === 'b', gl = this.role === 'f' || this.role === 'c', rad = l => (this.role === 'd' ? 0.12 : gl && l !== this.lefty ? 0.085 : 0.062);
      if (!held) { this.hull.push(hL, rad(true)); this.hull.push(hR, rad(false)); if (this.role === 'd') { const k = 0.15 - hL.x; if (k > 0) hL.x += k; const j = 0.15 + hR.x; if (j > 0) hR.x -= j; } }
      const a = this.role === 'a', poleL = a ? pLa : pL, poleR = a ? pRa : pR;
      if (this.role === 'b' && B0[13].visible && B0[13].scale.x > 0.5) { // 手指真的繞著握把，前臂再接到手腕
        const d = hd0.set(0, 1, 0).applyQuaternion(B0[13].quaternion).applyQuaternion(hq1.copy(qc).invert()).normalize();
        const seg = (u, k) => { const S = (this.sg ||= [[V(), V()], [V(), V()]])[k], e = this.elbow(B0[u], S[0]); S[1].set(0, -WRIST, 0).applyQuaternion(q1.copy(B0[u].quaternion).multiply(B0[u + 1].quaternion)).add(e); return S; };
        this.hull.seg = held && this.sw.on && this.sg ? this.sg[1] : null; this.grab(3, hL, held || mir ? d : null, poleL, 0); this.hull.seg = held ? seg(3, 0) : null; this.grab(5, hR, held || !mir ? d : null, poleR, 1); if (held) seg(5, 1); this.hull.seg = null; // 兩隻前臂互相避開
      } else if (gl) this.mittens(s, hL, hR, qc, poleL, poleR, ch);
      else { this.grab(3, hL, null, poleL, 0); this.grab(5, hR, null, poleR, 1); }
    } else { ik(B0[3], B0[4], ARM, hL, pL); ik(B0[5], B0[6], ARM, hR, pR); }
    for (const [t, sh, f, sd] of [[7, 8, 9, 1], [10, 11, 12, -1]]) { q2.copy(hip.quaternion).multiply(B0[t].quaternion).multiply(B0[sh].quaternion).invert(); const a0 = Math.max(0, Math.min(1, ((sd > 0 ? p.fL[1] : p.fR[1]) - 0.07) / 0.2)), air = a0 * a0 * (3 - 2 * a0); q1.setFromEuler(eu.set(air * (0.5 + p.hr[0]), sd * 0.22 + p.hr[1] * 0.7, 0)); B0[f].quaternion.copy(q2.multiply(q1)); }
  }
  // 一隻手：d 是握把方向（胸骨座標），沒有就讓手順著前臂
  grab(u, at, d, pole, i) {
    const B0 = this.bones, up = B0[u], lo = B0[u + 1], hb = B0[i ? 16 : 15]; if (!d) { arm(up, lo, at, pole, this.hull, this.sw, i, true); hb.quaternion.identity(); return; }
    const was = this.sw.on, A = hv1.set(i ? 0.03 : -0.03, WRIST - 0.262, 0), W = hv5; arm(up, lo, hv4.copy(at), pole, this.hull, this.sw, i, false, WRIST);
    for (let n = 0; n < 3; n++) { this.elbow(up, hv2); hv8.copy(hv2.sub(n ? W : at)).normalize(); this.frame(this.roll(hv2, d, i, n, was), d, hq2); { const y = hv2.set(0, 1, 0).applyQuaternion(hq2), a = Math.acos(Math.max(-1, Math.min(1, y.dot(hv8)))), ax = hv6.crossVectors(y, hv8); if (ax.lengthSq() > 1e-6) hq2.premultiply(hq4.setFromAxisAngle(ax.normalize(), Math.min(0.72, Math.max(Math.min(0.3, a * 0.5), a - 0.95)))); } // 握把斜過掌心，手腕少折一點
      W.copy(A).applyQuaternion(hq2).negate().add(at); arm(up, lo, hv4.copy(W), pole, this.hull, this.sw, i, false, WRIST); }
    hb.quaternion.copy(up.quaternion).multiply(lo.quaternion).invert().multiply(hq2);
  }
  // 手繞著握把轉的角度跟著前一格慢慢走，前臂剛好順著球棒時才不會突然翻面
  roll(t, d, i, n, on) {
    const R = (this.rollN ||= [V(), V()])[i], P = (this.rollP ||= [V(), V()])[i]; if (!n) P.copy(R); t.addScaledVector(d, -t.dot(d)); const p = hv6.copy(P).addScaledVector(d, -P.dot(d)), l = t.length();
    if (on && p.lengthSq() > 1e-4) { p.normalize(); const a = Math.atan2(hv7.crossVectors(p, t).dot(d), p.dot(t)), k = 1 - Math.exp(-45 * (this.dt ?? 0.016) * Math.min(1, l / 0.09)), m = 36 * (this.dt ?? 0.016); t.copy(p.applyAxisAngle(d, Math.max(-m, Math.min(m, a * k)))); }
    R.copy(t); return t.normalize();
  }
  elbow(up, out) { return out.set(0, -ARM, 0).applyQuaternion(up.quaternion).add(up.position); }
  // 以 z 為準、y 盡量朝 toward 的方向
  frame(toward, z, out) { const y = hv6.copy(toward).addScaledVector(z, -toward.dot(z)); if (y.lengthSq() < 1e-4) y.set(0, 1, 0).addScaledVector(z, -z.y); y.normalize(); const x = hv7.crossVectors(y, z).normalize(); return out.setFromRotationMatrix(hm.makeBasis(x, y, z)); }
  // 手套：接球時掌心朝向來球或前方；雙手靠攏時掌心迎向傳球手，讓它停在手套窩裡
  mittens(s, hL, hR, qc, poleL, poleR, ch) {
    const B0 = this.bones, gi = this.lefty ? 1 : 0, u = gi ? 5 : 3, o = gi ? 3 : 5, G = gi ? hR : hL, H = gi ? hL : hR, sx = gi ? -1 : 1, up = B0[u], lo = B0[u + 1], hb = B0[gi ? 16 : 15], inv = hq1.copy(qc).invert(), gp = gi ? poleR : poleL, hp = gi ? poleL : poleR, on = this.sw.on;
    const T = PALMS[s.anim], face = T ? 1 : 0, dist = G.distanceTo(H), tog = sm01((0.3 - dist) / 0.13) * (T ? (T[4] ? sm01(((s.at ?? 0) - T[4]) / 0.16) : 0) : 1); arm(up, lo, hv4.copy(G), gp, this.hull, this.sw, gi, true); const f = this.elbow(up, hv2).negate().add(G).normalize(), qf = hq3.copy(up.quaternion).multiply(lo.quaternion);
    const n = hv3.set(0, 0, 0), tall = hv0.copy(G).applyQuaternion(qc).y + ch.position.y + B0[0].position.y; let w = face; if (T) n.set(T[0] * sx, T[1], T[2]).normalize().applyQuaternion(inv);
    if (tog > 0) { const m = hv0.set(-0.34 * sx, 0.2, -0.04).sub(G).normalize(); if (w) n.lerp(m, tog).normalize(); else n.copy(m); w = Math.max(w, tog); } let k = w;
    if (w > 0) { const y = hv0.set(0, 1, 0).applyQuaternion(inv).multiplyScalar((T && T[3] ? 0 : Math.max(-1, Math.min(1, (tall - 0.55) * 5))) * (1 - tog * 0.45)).add(f).negate(); this.frame(y, n, hq2); hq2.copy(hq4.copy(qf).slerp(hq2, k)); } else hq2.copy(qf);
    { const y = hv0.set(0, 1, 0).applyQuaternion(hq2), bend = Math.acos(Math.max(-1, Math.min(1, -y.dot(f)))); if (bend > BEND) { const ax = hv6.crossVectors(y, hv7.copy(f).negate()).normalize(); hq2.premultiply(hq4.setFromAxisAngle(ax, bend - BEND)); } } // 手腕彎不超過這個角度
    const kd = s.dt ?? 0.016; if (this.gq && on) { hq4.copy(this.gq).premultiply(inv); hq2.copy(hq4.slerp(hq2, 1 - Math.exp(-22 * kd))); } (this.gq ||= new THREE.Quaternion()).copy(qc).multiply(hq2);
    for (let n = 0; n < 3; n++) for (const [x, y] of TIPS) { const tip = hv5.set(x * sx, y, 0.0).applyQuaternion(hq2).add(G), d = hv6.copy(tip); this.hull.push(d, this.role === 'c' ? 0.085 : 0.05); if (this.role === 'f') { const e = hv7.copy(d).sub(HP).applyQuaternion(hqi).sub(this.hull.BR), l = Math.hypot(e.x / 0.24, e.y / 0.13, e.z / 0.27); if (l < 1) d.addScaledVector(hv0.set(0, -0.25, 1).normalize().applyQuaternion(this.hull.hd.quaternion), (1 - l) * 0.26); } G.add(d.sub(tip)); } // 指尖不碰臉與護具
    const pw = this.pw = (this.pw ?? w) + (w - (this.pw ?? w)) * (on ? 1 - Math.exp(-22 * kd) : 1); hv5.copy(PALM).applyQuaternion(hq2).negate().add(G); hv6.set(0, -(ARM - WRIST), 0).applyQuaternion(qf).negate().add(G); hv5.lerpVectors(hv6, hv5, pw);
    arm(up, lo, hv4.copy(hv5), gp, this.hull, this.sw, gi, false, WRIST); hb.quaternion.copy(up.quaternion).multiply(lo.quaternion).invert().multiply(hq2); { const y = hv0.set(0, 1, 0).applyQuaternion(hb.quaternion), b = Math.acos(Math.max(-1, Math.min(1, y.y))); if (b > BEND) { hb.quaternion.premultiply(hq4.setFromAxisAngle(hv6.crossVectors(y, hv7.set(0, 1, 0)).normalize(), b - BEND)); hq2.copy(up.quaternion).multiply(lo.quaternion).multiply(hb.quaternion); } } // 手肘調整後再確認一次手腕
    // 傳球手：進到手套範圍就停在掌心前面
    const wr = this.elbow(up, hv2).add(hv3.set(0, -WRIST, 0).applyQuaternion(hq3.copy(up.quaternion).multiply(lo.quaternion))), qi = hq4.copy(hq2).invert(), L = hv0.copy(H).sub(wr).applyQuaternion(qi), r = Math.hypot(L.x / 0.2, (L.y + 0.1) / 0.21); if (r < 1 && L.z < 0.098 && L.z > -0.2) { const q = sm01((1 - r) / 0.25) * tog; L.x += (-0.2 * sx - L.x) * (1 - sm01((tog - 0.55) / 0.45)) * sm01((1 - r) / 0.25); L.z += (0.098 - L.z) * q; L.x += (0 - L.x) * q * 0.55; L.y += (-0.085 - L.y) * q * 0.55; H.copy(L.applyQuaternion(hq2).add(wr)); }
    this.grab(o, H, null, hp, gi ? 0 : 1);
  }
  // 接手另一個模型的姿勢（打者變跑者），避免畫面跳一下
  adopt(o) { blend(o.cur, o.cur, 0, this.cur); this.cur.bat = null; this.anim = ''; this.soft = true; this.started = true; this.lastAt = 0; if (o.sw.nv) this.sw.nv = o.sw.nv.map(v => v.clone()); }
  // 球棒整支平移，讓握把處的雙手與棒身都在身體外側
  clearBat(pos, d, gap, toChest, hip, ch) {
    if (!Character.solid) return; this.hull.pose(ch, this.bones[2]); const move = V(), rot = new THREE.Quaternion().copy(hip.quaternion).multiply(ch.quaternion);
    for (let n = 0; n < 6; n++) { let big = 0; for (const [y, r] of [[0, 0.055], [gap, 0.055], [0.3, 0.03], [0.45, 0.035], [0.6, 0.045], [0.75, 0.045]]) { const a = w6.copy(pos).addScaledVector(d, y).applyMatrix4(toChest), o = a.clone(); this.hull.push(a, r); const q = a.sub(o); if (q.length() > big) { big = q.length(); move.copy(q); } } if (big < 0.002) break; pos.add(move.applyQuaternion(rot)); }
  }
  // 雙手搆不到握把時，把球棒往身體拉回來；拉回後再確認沒有插進身體
  reachBat(pos, d, gap, toChest, hip, ch, mir) {
    if (!Character.solid) return; const rot = hq0.copy(hip.quaternion).multiply(ch.quaternion), D = hv0.copy(d).applyQuaternion(hq1.copy(rot).invert()), max = (ARM + WRIST) * 0.985, P = hv1.copy(pos).applyMatrix4(toChest), o = hv5.copy(P);
    for (let n = 0; n < 14; n++) { let ok = true; for (const [i, y] of [[mir ? 1 : 0, 0], [mir ? 0 : 1, gap]]) { const S = hv2.copy(this.bones[i ? 5 : 3].position), at = hv3.copy(P).addScaledVector(D, y), u = hv4.subVectors(S, at); u.addScaledVector(D, -u.dot(D)).normalize(); at.addScaledVector(u, 0.066); const l = u.subVectors(S, at).length(); if (l > max) { P.addScaledVector(u, (l - max) / l); ok = false; } }
      for (const y of [0, gap]) { const a = hv3.copy(P).addScaledVector(D, y), b = hv4.copy(a); this.hull.push(a, 0.055); P.add(a.sub(b)); } if (ok) break; }
    pos.add(P.sub(o).applyQuaternion(rot));
  }
  // 手中球位置（世界座標）
  hand(which, out) { const b = this.bones[which === 'L' ? 15 : 16], g = (this.role === 'f' || this.role === 'c') && (which === 'L') !== this.lefty; b.updateWorldMatrix(true, false); return (g ? out.set(0, PALM.y - 0.004, 0.066) : out.set(0, -0.08, 0.04)).applyMatrix4(b.matrixWorld); }
  throwHand(out) { return this.hand(this.lefty ? 'L' : 'R', out); } gloveHand(out) { return this.hand(this.lefty ? 'R' : 'L', out); }
  batTip(out, k = 0.8) { const b = this.bones[13]; b.updateWorldMatrix(true, false); return out.set(0, k, 0).applyMatrix4(b.matrixWorld); }
  dispose() { for (const g of Object.values(this.geos)) g.dispose(); this.tex.dispose(); this.decal.material.dispose(); this.decal.geometry.dispose(); this.crest?.geometry.dispose(); this.mesh.skeleton.dispose(); this.group.removeFromParent(); }
}
Character.solid = true;
// 壘包有厚度：腳落在壘包範圍內就抬到壘包上面，兩腳都在上面時整個人一起墊高
const LYING = new Set(['slide', 'dive', 'out']), BAG = 0.1, BAGR = 0.2;
function stepOn(p, b) {
  const c = Math.cos(b.a + Math.PI / 4), n = Math.sin(b.a + Math.PI / 4), up = f => { const x = f[0] - b.x, z = f[2] + 0.05 - b.z, d = Math.max(Math.abs(x * c + z * n), Math.abs(z * c - x * n)), k = Math.max(0, Math.min(1, (BAGR + 0.13 - d) / 0.09)), h = (k * k * (3 - 2 * k) * BAG) / b.k, y = 0.04 + h; if (f[1] < y) f[1] = y; return h; };
  const l = up(p.fL), r = up(p.fR); p.hip[1] += Math.min(l, r) + Math.abs(l - r) * 0.3;
}
const PALM = V(0, -0.098, 0.05), BEND = 0.95, TIPS = [[0, -0.13], [-0.13, -0.05], [0.1, -0.07]], sm01 = u => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
// 各動作的掌心方向 [左右, 上下, 前後, 手指順著前臂, 幾秒後才把球收回懷裡（0=一直朝前）]
const PALMS = { ready: [0, 0.5, 1], under: [0, 0.75, 0.65], low: [0, 0.6, 1], field: [0, 0.6, 1, 0, 0.12], stretch: [0, 0.1, 1, 0, 0.14], catch: [0, 0.1, 1, 0, 0.14], dive: [0, 1, 0.45, 1], jump: [0, 0.15, 1], tag: [0, 0.1, 1], tagset: [0, 0.1, 1], taglo: [0, 0.3, 1], crouch: [0, 0.05, 1], mitt: [0, 0.05, 1, 0, 0.2] };
const hd0 = V(), hv0 = V(), hv1 = V(), hv2 = V(), hv3 = V(), hv4 = V(), hv5 = V(), hv6 = V(), hv7 = V(), hv8 = V(), hq0 = new THREE.Quaternion(), hq1 = new THREE.Quaternion(), hq2 = new THREE.Quaternion(), hq3 = new THREE.Quaternion(), hq4 = new THREE.Quaternion(), hm = new THREE.Matrix4();
const v5 = V(), v6 = V(), v7 = V(), v8 = V(), v9 = V(), pL = V(0.55, -0.5, -0.65), pR = V(-0.55, -0.5, -0.65), pLa = V(0.34, -1, -0.12), pRa = V(-0.34, -1, -0.12), eu = new THREE.Euler();
