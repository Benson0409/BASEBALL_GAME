// 大招道具：Blender 做的模型（art/blender/models.py）解碼後加上卡通描邊
import * as THREE from 'three'; import SKILL from '../assets/skill-models.json' with { type: 'json' }; import REALM from '../assets/realm-models.json' with { type: 'json' };
const data = { ...SKILL, ...REALM };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), cache = {};
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
function geo(name) {
  if (cache[name]) return cache[name]; const M = data[name]; if (!M) throw new Error('沒有模型 ' + name); const [lo, hi] = Array.isArray(M.box[0]) ? M.box : [M.box.slice(0, 3), M.box.slice(3)], q = new Uint16Array(bytes(M.p).buffer), n8 = new Int8Array(bytes(M.n).buffer), c8 = bytes(M.c), N = q.length / 3, p = new Float32Array(N * 3), c = new Float32Array(N * 3), e = new Float32Array(N), n = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = lo[k] + (q[i * 3 + k] / 65535) * (hi[k] - lo[k]); n[i * 3 + k] = n8[i * 3 + k] / 127; c[i * 3 + k] = LIN[c8[i * 4 + k]]; } e[i] = c8[i * 4 + 3] / 255; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(M.i).buffer), 1));
  // 描邊要沿「共用位置」的平均法線推出，硬邊才不會裂開
  const at = new Map(), sm = new Float32Array(N * 3), key = i => `${q[i * 3]},${q[i * 3 + 1]},${q[i * 3 + 2]}`; for (let i = 0; i < N; i++) { const k = key(i), a = at.get(k) || [0, 0, 0]; for (let j = 0; j < 3; j++) a[j] += n[i * 3 + j]; at.set(k, a); } for (let i = 0; i < N; i++) { const a = at.get(key(i)), l = Math.hypot(...a) || 1; for (let j = 0; j < 3; j++) sm[i * 3 + j] = a[j] / l; } g.setAttribute('aS', new THREE.BufferAttribute(sm, 3));
  const names = Object.keys(M.m || {}); if (names.length) { g.morphTargetsRelative = true; g.morphAttributes.position = names.map(k => { const d = new Int16Array(bytes(M.m[k]).buffer), f = new Float32Array(d.length); for (let i = 0; i < d.length; i++) f[i] = d[i] / 1000; return new THREE.BufferAttribute(f, 3); }); g.userData.morphs = names; }
  g.computeBoundingBox(); return (cache[name] = g);
}
// 模型＋描邊。morph('名稱', 0~1) 控制變形；tint 可整體染色；glow 控制自發光強度
export function prop(name, { line = 0.03, rough = 0.6, color = '#15110f', opacity } = {}) {
  const g = geo(name), glow = { value: 1.2 }, tint = { value: new THREE.Color() }, tk = { value: 0 }, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, transparent: opacity !== undefined, opacity: opacity ?? 1 });
  m.onBeforeCompile = s => { s.uniforms.uG = glow; s.uniforms.uT = tint; s.uniforms.uK = tk; s.vertexShader = 'attribute float aE; varying float vE;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vE=aE;'); s.fragmentShader = 'varying float vE; uniform float uG, uK; uniform vec3 uT;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += mix(diffuseColor.rgb,uT,uK)*vE*uG;'); };
  const w = { value: line }, lm = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }); lm.onBeforeCompile = s => { s.uniforms.uW = w; s.vertexShader = 'attribute vec3 aS; uniform float uW;\n' + s.vertexShader.replace('#include <project_vertex>', 'transformed += aS*uW;\n#include <project_vertex>'); };
  const o = new THREE.Group(), b = new THREE.Mesh(g, m), l = new THREE.Mesh(g, lm); b.castShadow = b.receiveShadow = true; b.frustumCulled = l.frustumCulled = false; o.add(b, l); o.visible = false; o.userData = { mat: m, glow, line: w, body: b };
  o.glow = c => { tint.value.set(c); tk.value = 1; };
  o.morph = (k, v) => { const i = (g.userData.morphs || []).indexOf(k); if (i >= 0) b.morphTargetInfluences[i] = l.morphTargetInfluences[i] = v; }; return o;
}
export const propSize = n => geo(n).boundingBox;
export const propGeo = geo; export const REALM_NAMES = Object.keys(REALM);
