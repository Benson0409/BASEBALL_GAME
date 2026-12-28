// 球場的遠景、旗桿與天氣畫面
import * as THREE from 'three'; import { fenceDist } from '../engine/field.js';
const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z), C = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex(), CS = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
// 依天氣調整球場顏色與光線；室內不變
export function weatherStyle(s, w) {
  if (!w || s.indoor || w === 'sun') return s; const n = s.night;
  if (w === 'cloud') return { ...s, sky: CS(s.sky, n ? '#1a2433' : '#8ea4b2', 0.75), horizon: CS(s.horizon, n ? '#3b4c5e' : '#d2dadd', 0.75), fog: C(s.fog, n ? 0x2b3a4a : 0xc3cfd4, 0.7), sunPower: s.sunPower * 0.74, ambientPower: s.ambientPower * 1.05, cloud: 0.35 };
  if (w === 'rain') return { ...s, sky: CS(s.sky, n ? '#141c28' : '#5f707b', 0.88), horizon: CS(s.horizon, n ? '#2d3b49' : '#97a6ad', 0.88), fog: C(s.fog, n ? 0x26333f : 0x93a2a9, 0.88), fogNear: 85, fogFar: 290, sunPower: s.sunPower * 0.52, ambientPower: s.ambientPower * 1.02, grass: C(s.grass, 0x4f7a44, 0.45), clay: C(s.clay, 0x6b4334, 0.6), track: C(s.track, 0x6b4334, 0.5), cloud: 0.8 };
  if (w === 'snow') return { ...s, sky: CS(s.sky, n ? '#222c3b' : '#a5b5bf', 0.85), horizon: CS(s.horizon, n ? '#51606f' : '#e1e8eb', 0.85), fog: C(s.fog, n ? 0x455462 : 0xd6dfe3, 0.88), fogNear: 60, fogFar: 260, sunPower: s.sunPower * 0.7, ambientPower: s.ambientPower * 1.08, grass: C(s.grass, 0xe6eef0, 0.5), clay: C(s.clay, 0xe2dcd6, 0.3), track: C(s.track, 0xe6e6e6, 0.45), apron: C(s.apron, 0xf0f4f5, 0.6), cloud: 0.45, snow: true };
  return { ...s, horizon: CS(s.horizon, '#e3dccb', n ? 0.12 : 0.4), sunPower: s.sunPower * 0.95 };
}
const quadStrip = (B, pts, y0, color) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; B.quad(V(a.x, y0, a.z), V(b.x, y0, b.z), b, a, color); } };
// 山稜：幾層起伏的剪影，越遠越淡
export function addMountains(ctx, B, random, { near, far, snow }) {
  for (let L = 0; L < 3; L++) { const pts = [], R = 285 - L * 34, H = 74 - L * 21, p = random() * 9; for (let i = 0; i <= 90; i++) { const a = (i / 90) * TAU, y = H * (0.42 + 0.3 * Math.abs(Math.sin(a * (3 + L) + p)) + 0.22 * Math.abs(Math.sin(a * (7 + L * 2) + p * 2)) + 0.07 * random()); pts.push(V(Math.sin(a) * R, y, -40 - Math.cos(a) * R)); } const col = C(far, near, L / 2); quadStrip(B, pts, -2, col); if (snow && L < 2) for (let i = 0; i < 90; i++) { const a = pts[i], b = pts[i + 1]; if (a.y > H * 0.62 && b.y > H * 0.62) { const m = v => v.clone().setY(v.y - (v.y - H * 0.6) * 0.62).multiplyScalar(0.998); B.quad(m(a), m(b), b.clone().multiplyScalar(0.998), a.clone().multiplyScalar(0.998), 0xeef4f6); } } }
}
// 樹林：kind = pine 松樹、cherry 櫻花、palm 椰子樹
export function addTrees(ctx, B, random, kind, { n = 90, r0 = 150, r1 = 185, colors }) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + random() * 0.06, r = r0 + random() * (r1 - r0), x = Math.sin(a) * r, z = -45 - Math.cos(a) * r, h = 13 + random() * 9, col = colors[(random() * colors.length) | 0];
    if (kind === 'pine') { B.add(new THREE.CylinderGeometry(0.7, 0.9, h * 0.3, 6).translate(x, h * 0.15, z), 0x5d4433); for (let k = 0; k < 3; k++) B.add(new THREE.ConeGeometry(4.6 - k * 1.1, h * 0.42, 7).translate(x, h * (0.36 + k * 0.24), z), C(col, 0xffffff, k * 0.05)); }
    else if (kind === 'cherry') { B.add(new THREE.CylinderGeometry(0.5, 0.95, h * 0.62, 6).translate(x, h * 0.31, z), 0x6a4a44); for (let k = 0; k < 5; k++) { const b = (k / 5) * TAU; B.add(new THREE.SphereGeometry(1, 8, 6).scale(4.4, 3.3, 4.4).translate(x + Math.cos(b) * 3.4 * (k ? 1 : 0), h * 0.74 + (k % 2) * 2.1, z + Math.sin(b) * 3.4), C(col, 0xffffff, (k % 3) * 0.16)); } }
    else { const q = random() * 0.5 - 0.25; B.beam(V(x, 0, z), V(x + q * 9, h, z), 0.75, 0x8a6a4a); for (let k = 0; k < 7; k++) { const b = (k / 7) * TAU, t = V(x + q * 9, h, z), e = V(t.x + Math.cos(b) * 6, h - 2.4, t.z + Math.sin(b) * 6), m = t.clone().lerp(e, 0.5).setY(h + 1.1), sx = -Math.sin(b) * 0.9, sz = Math.cos(b) * 0.9; B.quad(V(t.x - sx * 0.3, h, t.z - sz * 0.3), V(t.x + sx * 0.3, h, t.z + sz * 0.3), V(m.x + sx, m.y, m.z + sz), V(m.x - sx, m.y, m.z - sz), col); B.quad(V(m.x - sx, m.y, m.z - sz), V(m.x + sx, m.y, m.z + sz), e, e, C(col, 0x000000, 0.12)); } }
  }
}
// 峽谷：平頂岩山
export function addMesas(ctx, B, random) {
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU + random() * 0.14, r = 205 + random() * 55, x = Math.sin(a) * r, z = -45 - Math.cos(a) * r, h = 22 + random() * 38, w = 13 + random() * 19; let y = 0; for (let k = 0; k < 4; k++) { const H = h * [0.34, 0.26, 0.22, 0.18][k], R = w * (1 - k * 0.1); B.add(new THREE.CylinderGeometry(R * 0.95, R, H, 9).rotateY(random()).translate(x, y + H / 2, z), [0xb4583a, 0xcf7a4c, 0xa74c36, 0xdc9560][k]); y += H; } }
  for (let i = 0; i < 40; i++) { const a = random() * TAU, r = 152 + random() * 30, x = Math.sin(a) * r, z = -45 - Math.cos(a) * r, h = 5 + random() * 7; B.add(new THREE.CapsuleGeometry(0.9, h, 3, 7).translate(x, h / 2, z), 0x5d8150); for (const s of [-1, 1]) if (random() < 0.7) { B.add(new THREE.CapsuleGeometry(0.55, h * 0.3, 3, 6).translate(x + s * 2.1, h * 0.66, z), 0x5d8150); B.beam(V(x, h * 0.5, z), V(x + s * 2.1, h * 0.5, z), 0.9, 0x5d8150); } }
}
export const addWater = (B, color, z = -225, glint = 0xffffff, random = Math.random) => { B.box(0, -0.3, z, 620, 0.42, 130, color); for (let i = 0; i < 320; i++) { const x = -280 + random() * 560, d = z + 60 - random() * 118, w = 2 + random() * 9; B.quad(V(x, 0, d), V(x + w, 0, d), V(x + w, 0, d - 0.5), V(x, 0, d - 0.5), glint); } };

// ---------- 旗桿 ----------
function flagCanvas(kind, T) {
  const c = document.createElement('canvas'); c.width = 360; c.height = 240; const x = c.getContext('2d'), R = (f, a, b, w, h) => { x.fillStyle = f; x.fillRect(a, b, w, h); };
  if (kind === 'tw') { R('#fe0000', 0, 0, 360, 240); R('#000095', 0, 0, 180, 120); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = i % 2 ? 22.5 : 45; x.lineTo(90 + Math.sin(a) * r, 60 - Math.cos(a) * r); } x.fill(); x.fillStyle = '#000095'; x.beginPath(); x.arc(90, 60, 25.5, 0, TAU); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(90, 60, 22.5, 0, TAU); x.fill(); }
  else if (kind === 'jp') { R('#fff', 0, 0, 360, 240); x.fillStyle = '#bc002d'; x.beginPath(); x.arc(180, 120, 72, 0, TAU); x.fill(); }
  else if (kind === 'us') { for (let i = 0; i < 13; i++) R(i % 2 ? '#fff' : '#b22234', 0, (i * 240) / 13, 360, 240 / 13 + 0.6); R('#3c3b6e', 0, 0, 150, (240 * 7) / 13); x.fillStyle = '#fff'; for (let r = 0; r < 9; r++) for (let q = 0; q < (r % 2 ? 5 : 6); q++) { const X = (r % 2 ? 25 : 12.5) + q * 25, Y = 13 + r * 12.9; x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, p = i % 2 ? 2.2 : 5.6; x.lineTo(X + Math.sin(a) * p, Y - Math.cos(a) * p); } x.fill(); } }
  else if (kind === 'ca') { R('#fff', 0, 0, 360, 240); R('#d80621', 0, 0, 82, 240); R('#d80621', 278, 0, 82, 240); x.save(); x.translate(180, 122); x.scale(0.044, 0.044); x.fillStyle = '#d80621'; x.fill(new Path2D('M-90 2030l45-863a95 95 0 0 0-111-98l-859 151 116-320a65 65 0 0 0-20-73l-941-762 212-99a65 65 0 0 0 34-79l-186-572 542 115a65 65 0 0 0 73-38l105-247 423 454a65 65 0 0 0 111-57l-204-1052 327 189a65 65 0 0 0 91-27l332-652 332 652a65 65 0 0 0 91 27l327-189-204 1052a65 65 0 0 0 111 57l423-454 105 247a65 65 0 0 0 73 38l542-115-186 572a65 65 0 0 0 34 79l212 99-941 762a65 65 0 0 0-20 73l116 320-859-151a95 95 0 0 0-111 98l45 863z')); x.restore(); }
  else { const p = '#' + new THREE.Color(T?.colors?.p || '#335c70').getHexString(), s = '#' + new THREE.Color(T?.colors?.s || '#ffffff').getHexString(); R(p, 0, 0, 360, 240); R(s, 0, 196, 360, 16); x.font = '900 104px "Arial Black","Noto Sans TC",sans-serif'; x.textAlign = 'center'; x.lineWidth = 12; x.strokeStyle = 'rgba(0,0,0,.4)'; const t = (T?.abbr || T?.name || '').slice(0, 4); x.strokeText(t, 180, 140, 310); x.fillStyle = '#fff'; x.fillText(t, 180, 140, 310); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const POLES = [{ x: -26.5, z: -119, h: 15.5 }, { x: -21.5, z: -120, h: 18 }, { x: -31.5, z: -117.5, h: 15.5 }]; // 主隊、國旗、客隊
// 旗桿跟著外野牆的位置走；中外野偏左、記分板旁
export const placePoles = () => { for (const [i, p] of POLES.entries()) { const a = [-0.2175, -0.177, -0.262][i], r = fenceDist(a) + 1.6; p.x = Math.sin(a) * r; p.z = -Math.cos(a) * r; } };
export class Flags {
  constructor(group, kinds, teams, textures) {
    this.up = 1; this.f = []; const pm = new THREE.MeshLambertMaterial({ color: '#dfe4e6' });
    POLES.forEach((p, i) => { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, p.h, 8).translate(0, p.h / 2, 0), pm), ball = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8).translate(0, p.h + 0.15, 0), new THREE.MeshLambertMaterial({ color: '#f2c14e' })); pole.add(ball); pole.position.set(p.x, 0, p.z); const t = flagCanvas(kinds[i], teams[i]); textures.add(t); const w = i === 1 ? 5.4 : 4.4, h = w / 1.5, g = new THREE.PlaneGeometry(w, h, 14, 6).translate(w / 2 + 0.12, 0, 0), m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.28 })); pole.add(m); if (kinds[i] === 'team') m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec2 fu = gl_FrontFacing ? vMapUv : vec2(1. - vMapUv.x, vMapUv.y); diffuseColor *= texture2D(map, fu);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= texture2D(emissiveMap, fu).rgb;'); }; m.frustumCulled = false; /* 隊旗正反面的字都是正的 */ this.f.push({ m, g, w, h, p, b: g.attributes.position.array.slice() }); group.add(pole); });
  }
  // up：升到幾成；風越大旗子越直
  update(t, wind) {
    const v = wind ? Math.hypot(wind.x, wind.z) : 1.2, a = wind && v > 0.8 ? Math.atan2(-wind.z, wind.x) : 0.25, lift = Math.min(1, 0.3 + v / 9);
    for (const f of this.f) { f.m.position.y = 1.7 + f.h / 2 + (f.p.h - f.h - 1.9) * this.up; f.m.rotation.y = a; const P = f.g.attributes.position.array, sp = 2.4 + v * 0.75; for (let i = 0; i < P.length; i += 3) { const x = f.b[i], k = x / f.w; P[i] = x * (0.45 + 0.55 * lift); P[i + 1] = f.b[i + 1] - k * k * (1 - lift) * 2.3 + Math.sin(x * 1.3 - t * sp) * 0.07 * k; P[i + 2] = Math.sin(x * 1.7 - t * sp + f.p.x) * (0.16 + 0.32 * lift) * k; } f.g.attributes.position.needsUpdate = true; f.g.computeVertexNormals(); }
  }
}

// ---------- 雨、雪、風、花瓣 ----------
const BOX = V(46, 22, 46);
const wrapGLSL = 'uniform vec3 cam, vel, box; uniform float t, dry; vec3 wrap(vec3 s, float k){ vec3 p = s*box + vel*t*k; return mod(p - cam + box*.5, box) - box*.5 + cam; }';
export class Sky {
  constructor(scene) { this.scene = scene; this.o = []; }
  clear() { for (const o of this.o) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); } this.o = []; this.w = null; }
  set(w, petals, low) {
    this.clear(); this.w = w; const U = (this.u = { cam: { value: V(0, 0, 0) }, t: { value: 0 }, dry: { value: 1e4 } }), k = low ? 0.45 : 1; if (w?.kind === 'rain') this.rain(Math.round(2300 * k), w, U), this.splash(Math.round(420 * k), U); if (w?.kind === 'snow') this.flake(Math.round(1700 * k), U, V(w.x * 0.45, -2.1, w.z * 0.45), ['#ffffff'], 0.085, 1, 0.9); if (w?.kind === 'gale') this.flake(Math.round(130 * k), U, V(w.x * 1.15, -0.5, w.z * 1.15), ['#a9b85a', '#c98f4a', '#8d9c4d'], 0.13, 0.55, 0.95); if (petals) this.flake(Math.round(420 * k), U, V((w?.x || 1) * 0.6 + 0.4, -0.9, (w?.z || 0) * 0.6), ['#ffc9d8', '#ffe3ea', '#f7aec4'], 0.1, 1, 0.95);
  }
  // 轉播室有屋頂，窗內不下雨
  roof(z = 1e4) { if (this.u) this.u.dry.value = z; }
  add(o) { o.frustumCulled = false; o.renderOrder = 5; this.scene.add(o); this.o.push(o); }
  rain(n, w, U) {
    const p = new Float32Array(n * 6), e = new Float32Array(n * 2), r = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; r[i * 2] = r[i * 2 + 1] = 0.85 + Math.random() * 0.3; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1)); g.setAttribute('k', new THREE.BufferAttribute(r, 1));
    this.add(new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, vel: { value: V(w.x * 0.9, -24, w.z * 0.9) }, box: { value: BOX } }, vertexShader: `${wrapGLSL} attribute float e, k; varying float a; void main(){ vec3 p = wrap(position, 1.) - normalize(vel)*e*.62*k; a = (1.-e)*.42 + .06; if (p.y < 0. || p.z > dry) a = 0.; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.82,.9,.96,a); }' })));
  }
  flake(n, U, vel, cols, size, up, alpha) {
    const p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n), q = new THREE.Color(); for (let i = 0; i < n; i++) { p.set([Math.random(), Math.random(), Math.random()], i * 3); q.set(cols[i % cols.length]); c.set([q.r, q.g, q.b], i * 3); s[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('col', new THREE.BufferAttribute(c, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    this.add(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, vel: { value: vel }, box: { value: V(BOX.x, BOX.y * up, BOX.z) }, size: { value: size }, h: { value: 700 }, al: { value: alpha } }, vertexShader: `${wrapGLSL} uniform float size, h; attribute vec3 col; attribute float s; varying vec3 c; varying float a, sp; void main(){ vec3 p = wrap(position, .8+s*.4); p.x += sin(t*1.3+s*40.)*.35; p.z += cos(t*1.1+s*31.)*.35; vec4 m = viewMatrix*vec4(p,1.); c = col; sp = t*(1.5+s*3.)+s*20.; a = step(p.z, dry)*smoothstep(.0,.15,p.y)*smoothstep(1.2,3.,-m.z); gl_PointSize = min(26., size*(.6+s*.8)*h/max(.5,-m.z)); gl_Position = projectionMatrix*m; }`, fragmentShader: `uniform float al; varying vec3 c; varying float a, sp; void main(){ vec2 q = gl_PointCoord*2.-1.; ${size > 0.09 ? 'float r = sin(sp), o = cos(sp); q = vec2(q.x*o-q.y*r, q.x*r+q.y*o); q.y *= 1.9;' : ''} float d = 1.-smoothstep(.55,1.,length(q)); if (d < .02) discard; gl_FragColor = vec4(c, d*a*al); }` })));
  }
  splash(n, U) {
    const p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([Math.random(), 0, Math.random()], i * 3); s[i] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    this.add(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, h: { value: 700 } }, vertexShader: 'uniform vec3 cam; uniform float t, h; attribute float s; varying float k; void main(){ float q = t*2.2+s*7.; k = fract(q); vec2 r = fract(position.xz + floor(q)*vec2(.37,.61)); vec2 b = r*30.-15.; vec3 p = vec3(cam.x+b.x, .05, cam.z+b.y); vec4 m = viewMatrix*vec4(p,1.); gl_PointSize = min(40., (.08+k*.3)*h/max(.5,-m.z)); gl_Position = projectionMatrix*m; }', fragmentShader: 'varying float k; void main(){ vec2 q = gl_PointCoord*2.-1.; q.y *= 2.6; float d = length(q), a = smoothstep(.55,.8,d)*(1.-smoothstep(.8,1.,d)); if (a < .02) discard; gl_FragColor = vec4(.86,.93,.97,a*(1.-k)*.5); }' })));
  }
  update(dt, cam, look, px) { if (!this.o.length) return; this.u.t.value += dt; const c = this.u.cam.value, d = this.d || (this.d = V(0, 0, 0)); d.subVectors(look, cam).normalize(); c.copy(cam).addScaledVector(d, 15); c.y = Math.max(c.y, 9); for (const o of this.o) if (o.material.uniforms.h) o.material.uniforms.h.value = px; }
}
