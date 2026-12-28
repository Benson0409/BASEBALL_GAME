// 場間演出：教練上投手丘、終結者登場燈光秀。人物位置與運鏡都由時間決定。
import * as THREE from 'three';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = u => { const k = cl(u); return k * k * (3 - 2 * k); }, V = (x, y, z) => new THREE.Vector3(x, y, z), MZ = -18.44;
export const VISIT_T = 6.2, CLOSER_T = 9.6;

export function visitFrame(s, v, m) {
  const D = 1 - m.half, P = Object.fromEntries(m.play.F.map(f => [f.pos, f])), e = [], out = s.t - (VISIT_T - 1.0);
  const spot = { P: [0, MZ - 0.05], C: [-1.02, MZ + 0.72], '1B': [1.5, MZ - 0.95], '3B': [-1.55, MZ - 0.9], SS: [-0.72, MZ - 1.75], '2B': [0.68, MZ - 1.8] };
  for (const f of m.play.F) { const q = spot[f.pos]; if (!q) { e.push({ k: 'f' + D + f.pid, s: D, pid: f.pid, role: 'f', x: f.x, z: f.z, r: Math.atan2(-f.x, -f.z), a: 'idle', t: s.t }); continue; }
    const u = f.pos === 'P' ? 1 : cl(s.t / 1.5), far = Math.min(1, 7 / Math.hypot(f.x - q[0], f.z - q[1])), x = q[0] + (f.x - q[0]) * far * (1 - u), z = q[1] + (f.z - q[1]) * far * (1 - u), face = f.pos === 'P' ? 0.5 : Math.atan2(-q[0], MZ - q[1] + 0.2); e.push({ k: 'f' + D + f.pid, s: D, pid: f.pid, role: f.pos === 'C' ? 'c' : 'f', x, z, r: u < 1 ? Math.atan2(q[0] - f.x, q[1] - f.z) : face, a: u < 1 ? 'run' : out > 0 ? 'cheer' : 'idle', t: s.t + q[0] }); }
  const w = cl(s.t / 1.7), side = D === 1 ? 1 : -1, tx = 1.05, tz = MZ + 0.78, sx = tx + side * 5.5, sz = tz + 5; e.push({ k: 'm' + D, s: D, pid: 'coach', role: 'm', x: sx + (tx - sx) * w, z: sz + (tz - sz) * w, r: w < 1 ? Math.atan2(tx - sx, tz - sz) : Math.atan2(-tx, MZ - tz - 0.1), a: w < 1 ? 'walk' : out > 0 ? 'cheer' : 'talk', t: s.t });
  const k = s.t / VISIT_T, cut = s.t < 1.75; v.foc.set(9, 24, 0.75, 0); if (cut) v.setCam(V(-side * 3.4, 1.7, MZ + 7.2 - k * 2), V(side * 0.7, 1.15, MZ + 0.7), 40); else v.setCam(V(-0.4 + k * 1.3, 1.62, MZ + 5.6 - k * 0.7), V(0.12, 1.28, MZ), 36);
  return { b: { x: 0, y: -6, z: 0 }, hold: null, hand: 0, e, ph: 'show', tr: 0, col: '#fff', t: s.t };
}

export function closerFrame(s, v, m, cele) {
  const D = 1 - m.half, p = m.play.f('P'), e = [], t = s.t, A = 2.7, B = 5.6, from = [46, -72]; let x, z, a = 'run', r, at = t;
  for (const f of m.play.F) if (f.pos !== 'P') e.push({ k: 'f' + D + f.pid, s: D, pid: f.pid, role: f.pos === 'C' ? 'c' : 'f', x: f.pos === 'C' ? -2.2 : f.x, z: f.pos === 'C' ? MZ + 5 : f.z, r: Math.atan2(-f.x, MZ - f.z), a: 'idle', t });
  const run = cl(t / B); if (t < B) { const k = run; x = from[0] * (1 - k) + 1.2 * k; z = from[1] * (1 - k) + (MZ - 2.4) * k; r = Math.atan2(-from[0], MZ - from[1]); a = t < 0.7 ? 'stand' : 'trot'; } else { x = 0; z = MZ; r = 0; const u = t - B; a = u < 1.15 ? 'set' : cele; at = u < 1.15 ? u : u - 1.15; }
  e.push({ k: 'f' + D + p.pid, s: D, pid: p.pid, role: 'f', x, z, r, a, t: at }); v.foc.set(10, 60, t < A ? 0 : 0.5, 0);
  if (t < A) v.setCam(V(-13 + t * 2, 8.5 + t * 0.6, 0), V(13 + t, 9, -78), 54); else if (t < B) { const dx = Math.sin(r), dz = Math.cos(r), q = (t - A) / (B - A); v.setCam(V(x + dx * 5.4 + dz * (1.8 - q * 2.6), 0.9 + q * 0.5, z + dz * 5.4 - dx * (1.8 - q * 2.6)), V(x, 1.35, z), 40); } else { const q = (t - B) / (CLOSER_T - B); v.setCam(V(-1.9 + q * 2.6, 0.75 + q * 0.35, MZ + 5.4 - q * 0.9), V(0, 1.5, MZ), 42); }
  return { b: { x: 0, y: -6, z: 0 }, hold: null, hand: 0, e, ph: 'show', tr: 0, col: '#fff', t, star: { x, z }, dark: ease(t / 0.9) * (1 - ease((t - CLOSER_T + 0.6) / 0.6)), lock: ease((t - B + 0.5) / 0.6) };
}

// 舞台燈：壓暗全場、搖頭燈光束、地面光圈、觀眾手機燈海
export class Stage {
  constructor(view) {
    this.v = view; this.k = 0; const g = (this.g = new THREE.Group()); g.visible = false; view.scene.add(g);
    const cone = new THREE.CylinderGeometry(0.06, 1, 1, 28, 1, true).translate(0, -0.5, 0), VS = 'varying vec3 n, e; varying float h, z; void main(){ h = -position.y; vec4 m = modelViewMatrix*vec4(position,1.); z = -m.z; n = normalize(normalMatrix*normal); e = normalize(-m.xyz); gl_Position = projectionMatrix*m; }', FS = 'varying vec3 n, e; varying float h, z; uniform vec3 c; uniform float o; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 1.8); gl_FragColor = vec4(c, o*f*mix(.85,.1,h)*smoothstep(1.,.9,h)*smoothstep(7.,30.,z)); }', O = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
    const disc = new THREE.RingGeometry(0.001, 1, 40, 12).rotateX(-Math.PI / 2), DV = 'varying vec2 q; void main(){ q = position.xz; vec4 w = modelMatrix*vec4(position,1.); w.y += .27*(1.-smoothstep(.5,2.9,distance(w.xz, vec2(0.,-18.44)))); gl_Position = projectionMatrix*viewMatrix*w; }', DF = 'varying vec2 q; uniform vec3 c; uniform float o; void main(){ gl_FragColor = vec4(c, o*smoothstep(1.,.35,length(q))); }';
    this.beams = [[-80, 29, -112], [80, 29, -112], [-49, 27, 5], [49, 27, 5], [-80, 29, -112], [80, 29, -112], [-49, 27, 5], [49, 27, 5], [-15, 19, -121], [15, 19, -121], [-62, 13, -78], [62, 13, -78], [-42, 13, 16], [42, 13, 16]].map((p, i) => { const mk = (geo, vs, fs, side) => { const u = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...O, side, vertexShader: vs, fragmentShader: fs, uniforms: { c: { value: new THREE.Color('#fff') }, o: { value: 0 } } })); u.frustumCulled = false; u.renderOrder = 7; g.add(u); return u; }; const b = mk(cone, VS, FS, THREE.DoubleSide), d = mk(disc, DV, DF, THREE.FrontSide); d.renderOrder = 2; b.position.set(...p); d.position.y = 0.09 + i * 0.004; return { b, d, p: V(...p), i }; });
    this.phone = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ ...O, uniforms: { t: { value: 0 }, o: { value: 0 }, h: { value: 800 } }, vertexShader: 'attribute float s; varying float a; uniform float t, h; void main(){ a = .45+.55*sin(t*(1.5+s*2.)+s*40.); vec4 m = modelViewMatrix*vec4(position + vec3(sin(t*1.7+s*3.)*.22,0.,0.),1.); gl_Position = projectionMatrix*m; gl_PointSize = clamp(h*.55/max(1.,-m.z), 2., 16.); }', fragmentShader: 'varying float a; uniform float o; void main(){ float r = length(gl_PointCoord*2.-1.); gl_FragColor = vec4(1.,.97,.86, smoothstep(1.,.1,r)*a*o); }' })); this.phone.frustumCulled = false; this.phone.renderOrder = 6; g.add(this.phone);
  }
  // 換球場時重新蒐集燈具、材質與觀眾位置
  bind() {
    const v = this.v; this.dim(0); this.L = [[v.hemi, 0.3], [v.fill, 1.9]]; this.M = new Map(); const pts = [], sd = [], m4 = new THREE.Matrix4(); let crowd = [];
    v.stad.group.traverse(o => { if (o.isLight) this.L.push([o, 0.07]); if (o.isInstancedMesh && o.name !== '草葉' && o.position.lengthSq() === 0 && o !== v.stad.blades) crowd.push(o); if (o.isMesh && o.material?.isMeshBasicMaterial) this.M.set(o.material, o.material.color.clone()); }); this.L = this.L.map(([l, k]) => [l, l.intensity, k]);
    for (const c of crowd) for (let i = 0; i < c.count; i += 3) { c.getMatrixAt(i, m4); const y = m4.elements[13]; if (y > 1.5) { pts.push(m4.elements[12], y + 1.15, m4.elements[14]); sd.push((i * 0.618) % 1); } }
    this.phone.geometry.dispose(); this.phone.geometry = new THREE.BufferGeometry(); this.phone.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); this.phone.geometry.setAttribute('s', new THREE.Float32BufferAttribute(sd, 1)); this.fogC = v.scene.fog?.color.clone(); this.bg = v.scene.background?.isColor ? v.scene.background.clone() : null;
  }
  dim(k) {
    const v = this.v; if (k === this.k) return; this.k = k; if (v.realm) v.realm.lit = -1; this.g.visible = k > 0.001; if (!this.L) return; for (const [l, i, q] of this.L) l.intensity = i * (1 + (q - 1) * k); for (const [m, c] of this.M) m.color.copy(c).multiplyScalar(1 - k * 0.8);
    v.scene.environmentIntensity = 1 - k * 0.65; v.scene.backgroundIntensity = 1 - k * 0.86; const dark = this._d || (this._d = new THREE.Color('#0a1226')); if (this.fogC) v.scene.fog.color.copy(this.fogC).lerp(dark, k); if (this.bg) v.scene.background.copy(this.bg).lerp(dark, k * 0.9);
  }
  update(F, team) {
    const t = F.t, k = F.dark; this.dim(k); const P = this.phone.material.uniforms; P.t.value = t; P.o.value = k; P.h.value = this.v.scene.userData.h || 800; const col = [team.colors.p, '#ffffff', team.colors.s, '#ffe2a8'];
    const lv = this.v.show, N = [4, 8, 14][lv]; this.phone.visible = lv > 0; for (const { b, d, p, i } of this.beams) { b.visible = i < N; d.visible = i < N && (i < 8 || i % 2 === 0); if (i >= N) continue; const w = t * (1.1 + (i % 3) * 0.22) + i * 1.7, sweep = V(Math.sin(w) * 34, 0, -46 + Math.cos(w * 0.8) * 32), star = V(F.star.x, 0, F.star.z), lead = i % 2 === 0 && i < 4 ? 1 : F.lock * (i < 6 ? 1 : 0), tg = sweep.lerp(star, lead), dir = tg.clone().sub(p), len = dir.length(), rad = 3.2 + (1 - lead) * 2; b.quaternion.setFromUnitVectors(V(0, -1, 0), dir.normalize()); b.scale.set(rad, len, rad); d.position.x = tg.x; d.position.z = tg.z; d.scale.set(rad * 1.15, 1, rad * 1.15); const c = b.material.uniforms.c.value.set(lead > 0.5 && i < 2 ? '#fff6dc' : col[i % 4]); const l = Math.max(c.r, c.g, c.b); if (l < 0.55) c.lerp(new THREE.Color('#7fb0ff'), 0.55); d.material.uniforms.c.value.copy(c); const pulse = 0.8 + 0.2 * Math.sin(t * 13 + i); const q = i < 8 ? 1 : 0.62; b.material.uniforms.o.value = k * 0.42 * pulse * q; d.material.uniforms.o.value = k * 0.4 * pulse * q * (1 - F.lock * 0.62); }
  }
}
