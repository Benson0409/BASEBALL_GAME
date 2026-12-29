// 領域展開：天空、燈光、場外布景與氣氛，全部依影格資料 F.dom / F.mg 驅動，重播也會看到同樣的世界
import * as THREE from 'three';
import { fenceDist } from '../engine/field.js'; import { RU, KINDS } from './realm-ground.js'; import { prop, propGeo } from './props.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = THREE.MathUtils.clamp, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), ease = u => u * u * (3 - 2 * u);
const FAR = 265, C0 = V(0, 0, -45);
const MOOD = { // fog、陽光色與倍率、環境光色與倍率
  lava: ['#8a2a14', '#ffb27a', 0.82, '#ff9a6a', 1.0], sea: ['#1f6f8f', '#a8ecff', 0.8, '#7fd0ea', 1.05], market: ['#2c1a33', '#ffc48a', 0.62, '#a07a9a', 0.95], space: ['#1c1c44', '#cfd4ff', 0.85, '#7d84d8', 0.9],
  candy: ['#f3b7d0', '#ffe6d6', 0.88, '#ffcfe4', 0.95], thunder: ['#25264a', '#b9c0ff', 0.66, '#6f78b8', 0.95], forest: ['#3f6a3a', '#fff0b4', 0.8, '#9cc884', 0.95], ice: ['#a9d3e6', '#eaf6ff', 0.84, '#b4dcf2', 0.95] };
const SKY = `varying vec3 w; uniform int k; uniform float t, R; uniform vec3 o, c;
  float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*37.); }
  float h(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float n(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float f3(vec3 p){ return n(p)*.55+n(p*2.1+3.)*.29+n(p*4.4+9.)*.16; }
  float star(vec3 d, float s, float p){ vec3 q=d*s, i=floor(q); return pow(h(i),p)*smoothstep(.5,.1,length(fract(q)-.5)); }
  void main(){ vec3 d = normalize(w); float y = d.y; vec3 q; float e = distance(w+vec3(0.,0.,-45.), o) - R; if (e > 0.) discard; float T = t*.03;
    if (k==1) { float s=f3(vec3(d.x*3.,y*4.-T*3.,d.z*3.)); q=mix(vec3(.50,.12,.05),vec3(.16,.03,.04),smoothstep(-.02,.6,y)); q=mix(q,vec3(.86,.42,.24),smoothstep(.45,.78,s)*.62*(1.-smoothstep(.2,.9,y))); q+=vec3(.5,.16,.03)*pow(max(0.,1.-abs(y-.04)*5.),2.)*.5; }
    else if (k==2) { q=mix(vec3(.05,.27,.40),vec3(.16,.62,.74),smoothstep(-.05,.95,y)); float a=atan(d.z,d.x); float r=pow(.5+.5*sin(a*9.+sin(a*4.+t*.12)*2.),4.)*smoothstep(-.05,.8,y); q+=vec3(.16,.28,.26)*r; float z=f3(vec3(d.xz/(max(y,.12))*1.3,t*.18)); q+=vec3(.3,.4,.36)*smoothstep(.6,.8,z)*smoothstep(.45,.9,y); }
    else if (k==3) { q=mix(vec3(.30,.14,.19),vec3(.055,.045,.13),smoothstep(0.,.5,y)); q+=vec3(.9,.86,.7)*star(d,70.,60.)*.7; float a=atan(d.z,d.x)*22.; float b=.05+.10*h2(vec2(floor(a),3.)); float in1=step(y,b); vec2 wv=vec2(fract(a)*4.,y*150.); float lit=step(.62,h2(floor(wv)+floor(a)*7.))*step(.25,fract(wv.x))*step(.3,fract(wv.y)); q=mix(q,mix(vec3(.10,.07,.13),vec3(.95,.62,.28),lit*.75),in1); vec2 m=vec2(dot(d,normalize(vec3(.75,0.,-.4))),y-.55); vec3 md=normalize(vec3(-.45,.52,-.72)); q=mix(q,vec3(.96,.86,.6),smoothstep(.9965,.9972,dot(d,md))); }
    else if (k==4) { float s=f3(d*2.6+T*.4); q=mix(vec3(.018,.018,.07),vec3(.17,.08,.33),smoothstep(.38,.8,s)); q=mix(q,vec3(.10,.24,.42),smoothstep(.5,.85,f3(d*2.1-7.))*.75); q+=vec3(.9,.92,1.)*(star(d,60.,46.)+star(d,120.,70.)*.8)*(.75+.25*sin(t*2.+d.x*70.)); q+=vec3(.3,.34,.7)*pow(max(0.,1.-abs(y)*6.),3.)*.35; }
    else if (k==5) { q=mix(vec3(.98,.76,.80),vec3(.60,.74,.93),smoothstep(0.,.75,y)); float s=f3(vec3(d.x*4.+T,y*7.,d.z*4.)); q=mix(q,mix(vec3(.96,.66,.80),vec3(.98,.92,.94),smoothstep(.5,.8,s)),smoothstep(.46,.6,s)*smoothstep(.02,.14,y)*(1.-smoothstep(.5,.85,y))); }
    else if (k==6) { float a=atan(d.z,d.x)+y*2.2+t*.05; float s=f3(vec3(cos(a)*3.,y*5.+T,sin(a)*3.)); q=mix(vec3(.06,.065,.14),vec3(.27,.28,.45),smoothstep(.3,.8,s)); float fl=pow(max(0.,sin(t*1.7)*sin(t*2.9+1.)),14.); q+=vec3(.36,.36,.5)*fl*smoothstep(.45,.75,s); q+=vec3(.24,.22,.12)*pow(max(0.,1.-abs(y)*7.),2.); }
    else if (k==7) { q=mix(vec3(.50,.66,.38),vec3(.10,.22,.10),smoothstep(0.,.6,y)); float s=f3(d*5.); q=mix(q,vec3(.08,.18,.07),smoothstep(.42,.56,s)*smoothstep(.12,.4,y)); float g=smoothstep(.36,.2,s)*smoothstep(.3,.7,y); q+=vec3(.75,.85,.42)*g*.6; float a=atan(d.z,d.x); q+=vec3(.20,.24,.10)*pow(.5+.5*sin(a*11.+2.*sin(a*3.)),5.)*smoothstep(0.,.35,y)*(1.-smoothstep(.5,.9,y)); }
    else { q=mix(vec3(.62,.80,.88),vec3(.10,.22,.42),smoothstep(0.,.62,y)); float a=atan(d.z,d.x); float s=y-.34-.09*sin(a*3.+t*.12)-.05*sin(a*7.-t*.2); float b=smoothstep(0.,.02,s)*exp(-s*5.5)*(.55+.45*sin(a*60.+t*.6+sin(a*9.)*5.)); q+=mix(vec3(.16,.75,.52),vec3(.45,.3,.75),smoothstep(0.,.35,s))*b*.7; q+=vec3(.8)*star(d,75.,60.)*smoothstep(.3,.6,y); }
    q = pow(max(q, 0.), vec3(k==5||k==8 ? 1.7 : k==7 ? 1.4 : 1.2)); q += c*smoothstep(-3.5,0.,e)*.9; gl_FragColor = vec4(q,1.); }`;
// 一次畫很多個同樣的道具：本體與描邊各一次繪製
class Flock {
  constructor(name, n, line = 0.05) {
    const g = propGeo(name), glow = { value: 1.1 }, m = new THREE.MeshLambertMaterial({ vertexColors: true }), l = new THREE.MeshBasicMaterial({ color: '#15110f', side: THREE.BackSide }), w = (this.w = { value: line });
    m.onBeforeCompile = s => { s.uniforms.uG = glow; s.vertexShader = 'attribute float aE; varying float vE;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vE=aE;'); s.fragmentShader = 'varying float vE; uniform float uG;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb*vE*uG;'); }; m.customProgramCacheKey = () => 'flock';
    l.onBeforeCompile = s => { s.uniforms.uW = w; s.vertexShader = 'attribute vec3 aS; uniform float uW;\n' + s.vertexShader.replace('#include <project_vertex>', 'transformed += aS*uW/length(instanceMatrix[0].xyz);\n#include <project_vertex>'); }; l.customProgramCacheKey = () => 'flockline';
    this.a = new THREE.InstancedMesh(g, m, n); this.b = new THREE.InstancedMesh(g, l, n); this.b.instanceMatrix = this.a.instanceMatrix; this.a.frustumCulled = this.b.frustumCulled = false; this.o = new THREE.Object3D(); this.n = n;
  }
  put(i, x, y, z, s, ry = 0, rx = 0, rz = 0) { const o = this.o; o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.setScalar(Math.max(s, 1e-4)); o.updateMatrix(); this.a.setMatrixAt(i, o.matrix); }
  done() { this.a.instanceMatrix.needsUpdate = true; }
  dispose() { this.a.material.dispose(); this.b.material.dispose(); this.a.dispose(); }
}
const seed = q => () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646;
// 外野牆後面一圈、內野看台後面一圈
const back = (a, off) => { const r = fenceDist(a) + off; return [Math.sin(a) * r, -Math.cos(a) * r]; };
const side = (u, r = 80) => { const a = (u < 0.5 ? -1 : 1) * (0.95 + (u < 0.5 ? u * 2 : (1 - u) * 2) * 2.05); return [Math.sin(a) * r, -18 - Math.cos(a) * r]; };
const ringOf = (n, R, off = 11) => Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n, out = u < 0.56, a = (u / 0.56 - 0.5) * 1.5; let p = out ? back(Math.abs(a) < 0.15 ? Math.sign(a || 1) * (0.15 + R() * 0.05) : a, off + R() * 5) : side((u - 0.56) / 0.44, 78 + R() * 7); return { x: p[0], z: p[1], y: out ? 0 : 5, s: R(), p: R() * TAU, r: Math.atan2(-p[0], -30 - p[1]) }; });
// 每個領域的布景：[模型, 數量, 擺法(i, 時間, 出現程度)]
const SETS = {
  lava(W, R) {
    const big = ringOf(26, R), fly = Array.from({ length: 26 }, () => ({ a: R() * TAU, r: 34 + R() * 58, y: 19 + R() * 26, p: R() * TAU, s: 4 + R() * 3.4 }));
    ['chili', 'corn', 'skewer', 'mushroom'].forEach((name, j) => { const B = big.filter((_, i) => i % 4 === j), Q = fly.filter((_, i) => i % 4 === j), k0 = [13, 11, 11, 13][j], y0 = [0.62, 0.62, 0.95, 0][j]; W.flock(name, B.length + Q.length, 0.11, (f, t, up) => { B.forEach((q, i) => { const s = (k0 + q.s * 4) * up(q.x, q.z); f.put(i, q.x, q.y + s * (y0 - 0.12) + Math.sin(t * 0.9 + q.p) * 0.9, q.z, s, q.r + q.p, 0, Math.sin(t * 0.7 + q.p) * 0.16); }); Q.forEach((q, i) => { const a = q.a + t * 0.035, x = Math.sin(a) * q.r, z = -40 - Math.cos(a) * q.r; f.put(B.length + i, x, q.y + Math.sin(t * 0.8 + q.p) * 1.6, z, q.s * up(x, z), t * 0.3 + q.p, 0.5 + q.p, q.p); }); }); });
    // 巨大筷子夾著料，一上一下涮
    const G = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: '#c8462e' }), g = new THREE.CylinderGeometry(1.5, 0.75, 74, 12).translate(0, 37, 0), food = prop('skewer', { line: 0.018 }); food.visible = true; food.scale.setScalar(9); const A = new THREE.Mesh(g, m), B = new THREE.Mesh(g, m); A.rotation.z = -0.62; B.rotation.z = -0.5; A.position.x = -2.2; B.position.x = 2.2; food.rotation.z = 1.2; food.position.y = -1; G.add(A, B, food); W.add(G, (t, up) => { G.position.set(-36, 27 + Math.sin(t * 0.7) * 7, -132); G.scale.setScalar(Math.max(1e-3, up(-36, -132))); }, [g, m]);
  },
  sea(W, R) {
    const c = ringOf(30, R, 8); W.flock('coral', 30, 0.09, (f, t, up) => c.forEach((q, i) => f.put(i, q.x, q.y - 0.5, q.z, (8 + q.s * 6) * up(q.x, q.z), q.r, 0, Math.sin(t * 0.8 + q.p) * 0.05)));
    const L = Array.from({ length: 64 }, (_, i) => ({ g: i % 5, a: R() * 0.75, r: R() * 9, y: R() * 5, p: R() * TAU, s: 1.7 + R() * 1.5 })), S = [[52, 13, 0.17, 0], [66, 22, -0.13, 2], [38, 27, 0.2, 4], [84, 17, 0.11, 1], [30, 20, -0.22, 3]];
    W.flock('fish', 64, 0.05, (f, t, up) => L.forEach((q, i) => { const [r0, y0, v, p] = S[q.g], a = p + t * v + q.a * Math.sign(-v), r = r0 + q.r, x = Math.sin(a) * r, z = -42 - Math.cos(a) * r; f.put(i, x, y0 + q.y + Math.sin(t + q.p) * 0.6, z, q.s * up(x, z), Math.atan2(Math.cos(a) * v, Math.sin(a) * v) + Math.sin(t * 7 + q.p) * 0.2); }));
    const w = prop('whale', { line: 0.012 }); w.visible = true; W.add(w, (t, up) => { const a = t * 0.05 - 0.6, x = Math.sin(a) * 62, z = -72 - Math.cos(a) * 52; w.position.set(x, 43 + Math.sin(t * 0.5) * 2.5, z); w.rotation.set(Math.sin(t * 0.5) * 0.06, Math.atan2(Math.cos(a), Math.sin(a)), 0.05); w.scale.setScalar(Math.max(1e-3, 16 * up(x, z))); });
  },
  market(W, R) {
    const c = ringOf(28, R, 9); W.flock('stall', 28, 0.07, (f, t, up) => c.forEach((q, i) => f.put(i, q.x, q.y, q.z, (5.4 + q.s * 1.6) * up(q.x, q.z), q.r)));
    const b = [-0.62, -0.34, 0.33, 0.63, -1.5, 1.5].map((a, i) => { const p = i < 4 ? back(a, 21) : [Math.sin(a) * 88, -10]; return [p[0], p[1], Math.atan2(-p[0], -20 - p[1])]; }); W.flock('boba', 6, 0.12, (f, t, up) => b.forEach(([x, z, r], i) => f.put(i, x, 1, z, (17 + Math.sin(t * 1.6 + i) * 0.25) * up(x, z), r, 0, Math.sin(t * 0.8 + i) * 0.05)));
    // 橫跨球場的燈籠串
    const P = [], line = [], H = [[-62, -8, 62, -8, 25], [-72, -38, 72, -38, 28], [-78, -70, 78, -70, 30], [-66, -102, 66, -102, 31], [-40, 18, 40, 18, 23]]; for (const [x0, z0, x1, z1, y] of H) for (let i = 0; i <= 14; i++) { const u = i / 14, q = [x0 + (x1 - x0) * u, y - 7 * 4 * u * (1 - u) * 0.6, z0 + (z1 - z0) * u]; if (i) line.push(...P.at(-1).e, ...q); P.push({ e: q, p: R() * TAU }); }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(line, 3)), m = new THREE.LineBasicMaterial({ color: '#2a1a16' }), l = new THREE.LineSegments(g, m); W.add(l, (t, up) => { l.visible = up(0, -120) > 0.5; }, [g, m]); W.flock('lantern', P.length, 0.05, (f, t, up) => P.forEach((q, i) => f.put(i, q.e[0], q.e[1] - 1.1, q.e[2], 2.3 * up(q.e[0], q.e[2]), q.p, 0, Math.sin(t * 1.3 + q.p) * 0.12)));
  },
  space(W, R) {
    const ball = (r, a, b, band, ring) => { const m = new THREE.ShaderMaterial({ uniforms: { a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, t: { value: 0 }, s: { value: band } }, vertexShader: 'varying vec3 p, n; void main(){ p = position; n = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p, n; uniform vec3 a, b; uniform float t, s; void main(){ vec3 q = normalize(p); float w = sin(q.y*s+sin(q.x*4.+t*.1)*.9+sin(q.z*6.)*.5); vec3 c = mix(a, b, smoothstep(-.15,.25,w)); float l = dot(n, normalize(vec3(-.55,.6,.5))); c *= .38+.62*smoothstep(-.12,.18,l); gl_FragColor = vec4(c,1.); }' }), g = new THREE.SphereGeometry(r, 40, 28), o = new THREE.Group(), geos = [g, m]; o.add(new THREE.Mesh(g, m)); if (ring) { const rg = new THREE.RingGeometry(r * 1.35, r * 2, 64), rm = new THREE.MeshBasicMaterial({ color: ring, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }), k = new THREE.Mesh(rg, rm); k.rotation.x = 1.25; o.add(k); geos.push(rg, rm); } o.userData.m = m; return [o, geos]; };
    for (const [r, a, b, s, ring, x, y, z, v] of [[19, '#3f7fd0', '#5fae6a', 3.2, null, 46, 47, -118, 0.05], [11, '#e8a860', '#c8743f', 9, '#e6cfa0', -52, 40, -106, 0.03], [6, '#c86a8a', '#e8a0b0', 5, null, -8, 62, -110, 0.06], [13, '#8a7fd0', '#6a5cb0', 7, '#b0a8e8', -34, 44, 62, 0.04]]) { const [o, G] = ball(r, a, b, s, ring); W.add(o, (t, up) => { o.position.set(x, y + Math.sin(t * 0.3 + x) * 1.2, z); o.rotation.y = t * v; o.userData.m.uniforms.t.value = t; o.scale.setScalar(Math.max(1e-3, up(x, z))); }, G); }
    const L = Array.from({ length: 46 }, () => ({ a: R() * TAU, r: 46 + R() * 62, y: 11 + R() * 34, p: R() * TAU, s: 2 + R() * 7 })); W.flock('rock', 46, 0.08, (f, t, up) => L.forEach((q, i) => { const a = q.a + t * 0.02, x = Math.sin(a) * q.r, z = -42 - Math.cos(a) * q.r; f.put(i, x, over(x, z) + q.y + Math.sin(t * 0.5 + q.p) * 1.5, z, q.s * up(x, z), t * 0.15 + q.p, q.p, q.p); }));
    W.flock('rocket', 3, 0.07, (f, t, up) => { for (let i = 0; i < 3; i++) { const a = t * (0.16 + i * 0.05) + i * 2.1, r = 46 + i * 10, x = Math.sin(a) * r, z = -66 - Math.cos(a) * r; f.put(i, x, 34 + i * 6 + Math.sin(t * 0.6 + i) * 4, z, 5.5 * up(x, z), Math.atan2(Math.cos(a), Math.sin(a)), 1.35); } });
  },
  candy(W, R) {
    const c = ringOf(44, R, 9), T = ['lolly', 'cane', 'gummy']; T.forEach((name, j) => { const B = c.filter((_, i) => (i % 5 < 2 ? 0 : i % 5 < 4 ? 1 : 2) === j), k = [10, 9.5, 11][j], y = [1.32, 0, 0][j]; W.flock(name, B.length, 0.09, (f, t, up) => B.forEach((q, i) => { const s = (k + q.s * 3.5) * up(q.x, q.z); f.put(i, q.x, q.y + s * y + (j === 2 ? Math.abs(Math.sin(t * 2.2 + q.p)) * 1.2 : 0), q.z, s, q.r + (j === 1 ? (q.p - 3) * 0.3 : 0), 0, Math.sin(t * 0.9 + q.p) * 0.06); })); });
    const L = Array.from({ length: 14 }, () => ({ a: R() * TAU, r: 42 + R() * 50, y: 24 + R() * 20, p: R() * TAU, s: 6 + R() * 5 })); W.flock('donut', 14, 0.08, (f, t, up) => L.forEach((q, i) => { const a = q.a + t * 0.03, x = Math.sin(a) * q.r, z = -42 - Math.cos(a) * q.r; f.put(i, x, over(x, z) + q.y + Math.sin(t * 0.7 + q.p) * 1.4, z, q.s * up(x, z), t * 0.4 + q.p, 0.7 + Math.sin(t * 0.5 + q.p) * 0.3); }));
  },
  thunder(W, R) {
    const at = [[0, 41, -112, 23, 0], [0, 38, 44, 20, Math.PI]]; W.flock('drum', 24, 0.1, (f, t, up) => at.forEach(([x, y, z, r, ry], j) => { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + t * 0.12 * (j ? -1 : 1), beat = Math.max(0, Math.sin(t * 5 - i * TAU / 12)) ** 8; f.put(j * 12 + i, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.62, z, (6.4 + beat * 1) * up(x, z), ry); } }));
    const c = ringOf(18, R, 12); W.flock('rock', 18, 0.09, (f, t, up) => c.forEach((q, i) => f.put(i, q.x, q.y + 4 + Math.sin(t * 0.7 + q.p) * 1.4, q.z, (9 + q.s * 7) * up(q.x, q.z), q.p + t * 0.06, q.p, 0)));
  },
  forest(W, R) {
    const c = ringOf(34, R, 13); W.flock('tree', 34, 0.09, (f, t, up) => c.forEach((q, i) => f.put(i, q.x, q.y - 1, q.z, (9.5 + q.s * 5) * up(q.x, q.z), q.p, 0, Math.sin(t * 0.5 + q.p) * 0.015)));
    const m = ringOf(30, seed(77), 7); W.flock('mushroom', 30, 0.07, (f, t, up) => m.forEach((q, i) => f.put(i, q.x + 2, q.y, q.z, (3.6 + q.s * 4.5) * up(q.x, q.z) * (1 + Math.sin(t * 1.5 + q.p) * 0.02), q.p, 0, (q.s - 0.5) * 0.3)));
  },
  ice(W, R) {
    const c = ringOf(34, R, 12); W.flock('crystal', 34, 0.08, (f, t, up) => c.forEach((q, i) => f.put(i, q.x, q.y - 0.5, q.z, (8 + q.s * 8) * up(q.x, q.z), q.r + (q.s - 0.5), 0, 0)));
    const p = ringOf(26, seed(5), 5.5); for (const [name, j, k] of [['penguin', 0, 6], ['snowman', 1, 6.4]]) { const B = p.filter((_, i) => (i % 3 === 2 ? 1 : 0) === j); W.flock(name, B.length, 0.07, (f, t, up) => B.forEach((q, i) => { const hop = j ? 0 : Math.abs(Math.sin(t * 2.6 + q.p)) * 0.9; f.put(i, q.x, q.y + hop, q.z, (k + q.s * 1.6) * up(q.x, q.z), q.r, 0, j ? 0 : Math.sin(t * 2.6 + q.p) * 0.12); })); }
  },
};
const HIDE = ['遠景', '遠景天際線', '晴天積雲', '港灣水面、貨輪與橋式起重機', '巨蛋屋面與採光帶'];

// 飄浮物經過本壘後方時往上讓開，不擋住鏡頭
const over = (x, z) => { const k = Math.max(0, Math.min(1, (58 - Math.hypot(x, z - 10)) / 30)); return 34 * k * k * (3 - 2 * k); };
export class Realm {
  constructor(view) { this.v = view; this.id = null; this.r = 0; this.t = 0; this.parts = []; this.g = new THREE.Group(); view.scene.add(this.g); this.col = new THREE.Color(); }
  // ---- 布景 ----
  add(o, step, own = []) { this.g.add(o); this.parts.push({ o, step, own }); }
  flock(name, n, line, step) { const f = new Flock(name, n, line); this.g.add(f.a, f.b); this.parts.push({ f, step: (t, up) => { step(f, t, up); f.done(); } }); }
  clear() { for (const p of this.parts) { if (p.f) { this.g.remove(p.f.a, p.f.b); p.f.dispose(); } else { this.g.remove(p.o); for (const x of p.own) x.dispose(); } } this.parts.length = 0; }
  sky() { if (!this.dome) { this.dome = new THREE.Mesh(new THREE.SphereGeometry(142, 48, 28), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { k: { value: 0 }, t: { value: 0 }, R: { value: 0 }, o: RU.rO, c: RU.rC }, vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY })); this.dome.position.copy(C0); this.dome.renderOrder = -2; this.dome.frustumCulled = false; this.v.scene.add(this.dome); } return this.dome; }
  build(id) { this.clear(); this.id = id; if (id) SETS[id]?.(this, seed(id.length * 971 + 13)); }
  // 換球場後重新記住原本的光
  bind() { const s = this.v.stad; this.base = { sun: s.sun.color.clone(), sp: s.sun.intensity, hemi: this.v.hemi.color.clone(), hp: this.v.hemi.intensity, fog: s.fog.color.clone(), near: s.fog.near, far: s.fog.far }; this.far = s.group.children.filter(o => HIDE.includes(o.name)); this.r = 0; this.lit = 0; this.build(null); RU.rR.value = 0; RU.rTop.value = s.indoor ? 24 : 1e4; if (this.dome) this.dome.visible = false; }
  mood(k) {
    if (Math.abs(k - this.lit) < 1e-4 && k === this.lit) return; this.lit = k; const s = this.v.stad, b = this.base, M = MOOD[this.id] || MOOD.lava, c = this.col; s.sun.color.copy(b.sun).lerp(c.set(M[1]), k); s.sun.intensity = b.sp * (1 + (M[2] - 1) * k); this.v.hemi.color.copy(b.hemi).lerp(c.set(M[3]), k); this.v.hemi.intensity = b.hp * (1 + (M[4] * 1.15 - 1) * k); s.fog.color.copy(b.fog).lerp(c.set(M[0]), k); s.fog.near = b.near + (120 - b.near) * k; s.fog.far = b.far + (520 - b.far) * k;
    for (const o of this.far) o.visible = k < 0.75; if (s.blades) s.blades.visible = this.v.gfx.blades && k < 0.05;
  }
  // force：開場演出直接指定展開程度（0～1）
  update(F, dt, force) {
    const d = F.dom, v = this.v; this.t += dt; if (!v.stad) return; if (!this.base) this.bind();
    if (d && d.id !== this.id) { this.build(d.id); RU.rK.value = KINDS.indexOf(d.id); RU.rO.value.set(d.x || 0, 0, d.z || 0); this.u = v.realmCut ? 1 : 0; }
    if (d) RU.rC.value.set(d.c); this.u = force !== undefined && d ? force : cl((this.u || 0) + (d ? dt / 1.5 : -dt / 1.1), 0, 1); if (v.realmCut && force === undefined) this.u = d ? 1 : 0; v.realmCut = false;
    const u = this.u; if (!this.id) return; if (u <= 0 && !d) { this.build(null); this.mood(0); RU.rR.value = 0; if (this.dome) this.dome.visible = false; return; }
    const R = u >= 1 ? 1e3 : FAR * u ** 1.7 + 0.01, sky = this.sky(), U = sky.material.uniforms; RU.rR.value = R; RU.rT.value = this.t; sky.visible = true; U.k.value = RU.rK.value; U.R.value = R; U.t.value = this.t; this.mood(ease(cl(u * 1.25 - 0.15, 0, 1))); const o = RU.rO.value, up = (x, z) => { const k = cl((R - Math.hypot(x - o.x, z - o.z) - 6) / 34, 0, 1); return k >= 1 ? 1 : k * (1 + 0.5 * Math.sin(k * Math.PI)); };
    for (const p of this.parts) p.step(this.t, up); if (u > 0.8) this.air(dt);
  }
  // 空氣中的小東西，只撒在鏡頭前面
  air(dt) {
    const v = this.v, fx = v.fx, cam = v.cam.position, D = (this.dir ||= V()); v.cam.getWorldDirection(D); const n = Math.min(3, dt * 60) * [0.35, v.phone ? 0.5 : 1, 1.4][v.show], go = (q, f) => { for (let k = q * n; k > 0; k--) if (Math.random() < k) { const d = rnd(4, 34), x = cam.x + D.x * d + rnd(-0.55, 0.55) * d, z = cam.z + D.z * d + rnd(-0.55, 0.55) * d; f(x, z, d); } }, S = (x, y, z, o) => fx.spawn({ x, y, z, vx: rnd(-0.3, 0.3), vy: 0, vz: rnd(-0.3, 0.3), g: 0, drag: 0.3, ...o, c: new THREE.Color(o.c) }), H = cam.y;
    switch (this.id) {
      case 'lava': go(0.5, (x, z, d) => S(x, rnd(0, 2), z, { vy: rnd(0.8, 2), c: ['#ff9a4a', '#ffd08a', '#ff5a2a'][(Math.random() * 3) | 0], life: rnd(1, 2), size: rnd(0.04, 0.1) })); go(0.05, (x, z) => S(x, 0.3, z, { vy: 1.1, c: '#e8c0a8', life: 2.4, size: rnd(1.2, 2.4), grow: 0.7, a: 0.12 })); break;
      case 'sea': go(0.6, (x, z) => S(x, rnd(0, 3), z, { vy: rnd(0.7, 1.7), c: '#c8f4ff', life: rnd(1.5, 3), size: rnd(0.05, 0.16), a: 0.6 })); break;
      case 'market': go(0.1, (x, z) => S(x, rnd(0.2, 1.5), z, { vy: rnd(0.3, 0.8), c: '#ffc27a', life: 2.4, size: rnd(0.8, 1.8), grow: 0.5, a: 0.07 })); go(0.16, (x, z) => S(x, rnd(0.5, 4), z, { vy: 0.2, c: '#ffd48a', life: 2, size: rnd(0.04, 0.08) })); break;
      case 'space': go(0.45, (x, z) => S(x, rnd(0, 7), z, { vy: rnd(0.05, 0.3), c: ['#cfd4ff', '#a8c0ff', '#ffe6b0'][(Math.random() * 3) | 0], life: rnd(1.5, 3), size: rnd(0.04, 0.12), shape: 1 })); break;
      case 'candy': go(0.5, (x, z) => S(x, H + rnd(1, 6), z, { vy: rnd(-1.4, -0.6), c: ['#ff8ac6', '#7ad4ff', '#ffe27a', '#b48aff'][(Math.random() * 4) | 0], life: rnd(2, 3.6), size: rnd(0.06, 0.12), shape: 2 })); break;
      case 'thunder': go(0.5, (x, z) => S(x, H + rnd(0, 5), z, { vy: -13, vx: 1, vz: 0, c: '#8f98cc', life: 0.7, size: 0.05, a: 0.6 })); this.zT = (this.zT ?? 0.6) - dt; if (this.zT <= 0) { this.zT = rnd(0.35, 1.3); const a = rnd(-0.75, 0.75), [x, z] = back(a, rnd(2, 12)); v.sk.zap(V(x + rnd(-6, 6), 44, z), V(x, 2, z), '#ffe88a', 0.2, 3, 0.24); } break;
      case 'forest': go(0.3, (x, z) => S(x, rnd(0.3, 5), z, { vy: rnd(-0.1, 0.4), c: ['#d8ff8a', '#fff2a0', '#9affb0'][(Math.random() * 3) | 0], life: rnd(1.5, 3), size: rnd(0.05, 0.12) })); go(0.12, (x, z) => S(x, H + rnd(1, 6), z, { vy: rnd(-1.2, -0.6), c: ['#7ab84a', '#b8c85a', '#4f8a3a'][(Math.random() * 3) | 0], life: 3, size: 0.13, shape: 2 })); break;
      case 'ice': go(0.9, (x, z) => S(x, H + rnd(0, 6), z, { vy: rnd(-1.6, -0.8), vx: rnd(0.1, 0.8), c: '#ffffff', life: rnd(2, 3.6), size: rnd(0.04, 0.1), a: 0.85 })); break;
    }
  }
}

// ---- 長效魔法與魔法系球員 ----
const signTex = draw => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
export function wearHat(c, color) { const h = prop('hat', { line: 0.008 }); h.visible = true; h.position.set(0.02, 0.5, -0.05); h.rotation.set(-0.2, 0, -0.1); h.scale.setScalar(0.66); c.bones[2].add(h); c.hat = h; return h; }
export class Magic {
  constructor(view) { this.v = view; this.g = new THREE.Group(); view.scene.add(this.g); this.t = 0; this.k = {}; this._c = V(); }
  prop(id, name, o) { let q = this[id]; if (!q) { q = this[id] = prop(name, o); this.g.add(q); } return q; }
  ease(id, on, dt, up = 3, dn = 3) { const k = this.k[id] || 0; return (this.k[id] = on ? Math.min(1, k + dt * up) : Math.max(0, k - dt * dn)); }
  reset() { this.k = {}; for (const o of this.g.children) o.visible = false; }
  golem() { if (!this._go) { const G = (this._go = new THREE.Group()), b = prop('golem', { line: 0.012, rough: 0.9 }), L = prop('golem_arm', { line: 0.012, rough: 0.9 }), R = prop('golem_arm', { line: 0.012, rough: 0.9 }); for (const o of [b, L, R]) o.visible = true; L.position.set(0.73, 1.36, 0); R.position.set(-0.73, 1.36, 0); R.scale.x = -1; G.add(b, L, R); this.g.add(G); } return this._go; }
  // 森之領域：藤蔓把球拉回手套
  vine(F) {
    const q = F.vine, n = 12; let m = this._vi; if (!q) { if (m) m.visible = false; return; }
    if (!m) { m = this._vi = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.055, 0.22, 3, 8), new THREE.MeshStandardMaterial({ color: '#4f9a3c', roughness: 0.7 }), n * 2); m.frustumCulled = false; this.g.add(m); }
    const c = F.e.find(e => e.pid === q.pid && e.role !== 'b' && e.role !== 'r'); m.visible = !!c; if (!c) return; const k = 1 - Math.max(0, q.k - 0.25) / 0.75, A = V(c.x, 1.05 + (c.y || 0), c.z), B = V(q.x, q.y, q.z).sub(A).multiplyScalar(k).add(A), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), D = B.clone().sub(A), L = Math.max(0.01, D.length()), up = V(0, 1, 0);
    for (let i = 0; i < n * 2; i++) { const s = i < n ? 1 : -1, w = u => A.clone().addScaledVector(D, u).add(V(Math.sin(u * 11) * 0.07 * s, Math.cos(u * 11) * 0.07 * s + Math.sin(u * Math.PI) * 0.22, 0)), u = (i % n) / n, a = w(u), b = w(u + 1 / n), d = b.clone().sub(a), l = d.length(); Q.setFromUnitVectors(up, d.normalize()); m.setMatrixAt(i, M.compose(a.add(b).multiplyScalar(0.5), Q, V(1, Math.max(0.2, (L / n) / 0.22), 1).setY(Math.max(0.2, l / 0.24)))); } m.instanceMatrix.needsUpdate = true;
  }
  update(F, dt, bp) { this.vine(F);
    const v = this.v, fx = v.fx, sk = v.sk, L = F.mg || [], q = id => L.find(o => o.id === id); this.t += dt; const t = this.t, chance = k => Math.random() < k * Math.min(2, dt * 60); if (!L.length && !Object.values(this.k).some(x => x > 0) && !F.e.some(e => e.mage)) { if (this.on) { this.reset(); for (const s of ['p', 'b']) sk.circle('_mg' + s, 0); this.on = false; } return; } this.on = true;
    const pit = F.e.find(e => e.pos === 'P' && !e.cl), bat = F.e.find(e => e.role === 'b'), calm = !v.cutting && F.ph !== 'after';
    // 腳下的小魔法陣
    const S = [['p', pit, L.filter(o => 'pf'.includes(o.t) && o.id !== 'golem').at(-1)], ['b', bat, L.filter(o => o.t === 'b').at(-1)]]; for (const [s, e, o] of S) { const k = this.ease('c' + s, !!o && !!e && calm, dt); if (o) this['col' + s] = o.c; if (e) this['at' + s] = e; const a = this['at' + s]; if (a) sk.circle('_mg' + s, k * 0.5, a.x, a.z, 1.15 * (a.sc || 1), this['col' + s] || '#ffffff', s === 'p' ? 0.6 : -0.6, s === 'p' ? 0.32 : 0.05); }
    // 飄在旁邊的魔法書
    for (const [id, e] of [['_bk1', pit], ['_bk2', bat]]) { const on = !!e?.mage && calm && (id === '_bk2' || v.cam.position.distanceTo(this._c.set(e.x, 1.6, e.z)) > 10), k = this.ease(id, on, dt), o = this.prop(id, 'book', { line: 0.009 }); o.visible = k > 0.01; if (e?.mage) this[id + 'e'] = e; const a = this[id + 'e']; if (o.visible && a) { const sx = a.role === 'b' ? (a.x < 0 ? -0.95 : 0.95) : v.m?.pitcher().throws === 'L' ? 1.3 : -1.3; o.position.set(a.x + sx, (a.role === 'b' ? 0.95 : 1.55) + Math.sin(t * 1.8) * 0.07, a.z - (a.role === 'b' ? 1.0 : 0.95)); o.rotation.set(0.75, a.role === 'b' ? Math.PI * 0.86 * -Math.sign(sx) : -0.5, Math.sin(t * 1.3) * 0.06); o.scale.setScalar(0.85 * k); if (chance(0.12)) fx.spawn({ x: o.position.x + rnd(-0.25, 0.25), y: o.position.y + 0.1, z: o.position.z + rnd(-0.2, 0.2), vx: 0, vy: 0.5, vz: 0, g: -0.2, drag: 0.5, c: new THREE.Color(['#c8a8ff', '#ffe27a', '#8affea'][(Math.random() * 3) | 0]), life: 0.9, size: rnd(0.05, 0.1), shape: 1 }); } }
    // 衰神娃娃飄在打者旁邊
    { const k = this.ease('doll', !!q('doll') && !!bat && calm, dt), o = this.prop('_dl', 'doll', { line: 0.014 }); o.visible = k > 0.01; if (bat) this.dp = { x: bat.x + (bat.x < 0 ? -0.95 : 0.95), z: bat.z - 0.55, r: bat.x < 0 ? 0.6 : -0.6 }; if (o.visible && this.dp) { o.position.set(this.dp.x, 1.75 + Math.sin(t * 2) * 0.09, this.dp.z); o.rotation.set(0, this.dp.r + Math.sin(t * 1.1) * 0.4, Math.sin(t * 1.7) * 0.16); o.scale.setScalar(0.6 * k); if (chance(0.15)) fx.spawn({ x: this.dp.x + rnd(-0.3, 0.3), y: 2 + rnd(-0.3, 0.3), z: this.dp.z, vx: 0, vy: 0.4, vz: 0, g: -0.2, drag: 0.4, c: new THREE.Color('#8a5ac8'), life: 0.9, size: rnd(0.1, 0.22), a: 0.4 }); } }
    // 拉鍊咒：打者頭上的封口標誌
    { const k = this.ease('seal', !!q('seal') && !!bat && calm, dt), o = (this._sl ||= (() => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex(x => { x.translate(64, 64); x.fillStyle = '#ffcf4a'; x.strokeStyle = '#1a120c'; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 52, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#1a120c'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 19, -14, 6, 10, 0, 0, 7); x.fill(); } x.lineWidth = 5; x.beginPath(); x.moveTo(-30, 20); x.lineTo(30, 20); x.stroke(); x.lineWidth = 4; for (let i = -28; i <= 24; i += 8) { x.beginPath(); x.moveTo(i, 13); x.lineTo(i, 27); x.stroke(); } x.fillStyle = '#d8dde6'; x.fillRect(25, 13, 13, 20); x.strokeRect(25, 13, 13, 20); }), depthWrite: false })); this.g.add(m); return m; })()); o.visible = k > 0.01; if (bat && o.visible) { o.position.set(bat.x, 2.42 * (bat.sc || 1) + Math.sin(t * 3) * 0.05, bat.z); o.scale.setScalar(0.5 * k); } }
    // 加持與順風
    if (calm && bat && q('bless') && chance(0.35)) { const a = rnd(0, TAU); fx.spawn({ x: bat.x + Math.cos(a) * 0.6, y: rnd(0.1, 2), z: bat.z + Math.sin(a) * 0.6, vx: 0, vy: 0.7, vz: 0, g: -0.2, drag: 0.4, c: new THREE.Color(['#ffe27a', '#fff6cf'][(Math.random() * 2) | 0]), life: 0.9, size: rnd(0.07, 0.16), shape: 1 }); }
    if (q('regen') && calm && pit && chance(0.25)) fx.spawn({ x: pit.x + rnd(-0.5, 0.5), y: rnd(0.4, 1.8), z: pit.z + rnd(-0.4, 0.4), vx: 0, vy: 0.8, vz: 0, g: -0.2, drag: 0.4, c: new THREE.Color('#7af09a'), life: 0.9, size: rnd(0.08, 0.16), shape: 1 });
    if (q('wind') && F.ph === 'live') for (const e of F.e) if (e.role === 'r' && ['run', 'trot'].includes(e.a) && chance(0.4)) fx.spawn({ x: e.x - Math.sin(e.r) * 0.6 + rnd(-0.4, 0.4), y: rnd(0.2, 1.7), z: e.z - Math.cos(e.r) * 0.6 + rnd(-0.4, 0.4), vx: -Math.sin(e.r) * 2, vy: 0, vz: -Math.cos(e.r) * 2, g: 0, drag: 1, c: new THREE.Color('#a8ffe0'), life: 0.5, size: rnd(0.12, 0.3), a: 0.5 });
    // 九命怪貓：平常坐在本壘旁邊，救人時整隻跳出來
    { const c = q('cat'), pop = c?.pop ?? 9, k = this.ease('cat', !!c && (calm || pop < 2) && F.ph !== 'live', dt, 4, 4), o = this.prop('_ct', 'cat', { line: 0.014 }); if (bat) this.cs = bat.x < 0 ? 1 : -1; o.visible = k > 0.01; if (o.visible) { const j = pop < 1.5 ? Math.sin(cl(pop / 1.5, 0, 1) * Math.PI) : 0, sx = this.cs || 1; o.position.set(sx * (2.2 - j * 1.1), j * 0.75, -2.4 - j * 0.8); o.rotation.set(0, sx * -0.35 + j * sx * 0.3 + (pop < 1.5 ? pop * 8.4 : 0), Math.sin(t * 1.4) * 0.03); o.scale.set(1, 1 + Math.sin(t * 2.2) * 0.015, 1).multiplyScalar(0.82 * k * (1 + j * 0.75)); if (pop < 1.5 && !this.meow) { this.meow = true; sk.puff(o.position.x, 1, o.position.z, 18, 1.3, ['#ffc88a', '#ffffff']); fx.ring({ x: 0, y: 1, z: 0 }, '#ffa85a', 4, 0.5); } if (pop >= 1.5) this.meow = false; } }
    // 石巨人
    { const c = q('golem'), k = this.ease('golem', !!c?.at, dt, 1.5, 1.5); if (c?.at) this.ga = c.at; const G = k > 0.01 || this._go ? this.golem() : null; if (G) { G.visible = k > 0.01; const a = this.ga; if (G.visible && a) { const s = (a.R || 3.6) * 1.25, r = Math.atan2(-a.x, -a.z), hit = c?.hit ?? 9, d = Math.hypot(bp.x - a.x, bp.z - a.z), near = F.ph === 'live' && bp.y > 2 && hit > 5 ? cl(1 - (d - 4) / 24, 0, 1) : 0; G.position.set(a.x, -2.15 * s * (1 - ease(k)), a.z); G.rotation.y = r; G.scale.setScalar(s); G.scale.y *= 1 + Math.sin(t * 1.2) * 0.006;
        this.lift = (this.lift || 0) + (near - (this.lift || 0)) * Math.min(1, dt * 9); const sw = hit < 0.9 ? ease(cl(hit / 0.16, 0, 1)) * (1 - ease(cl((hit - 0.45) / 0.45, 0, 1))) : 0, up = hit < 0.9 ? 1 - ease(cl(hit / 0.16, 0, 1)) : this.lift; const [, A, B] = G.children; A.rotation.set(-2.7 * up - 0.7 * sw + Math.sin(t * 1.2) * 0.04, 0, 0.16 - 0.1 * up); B.rotation.set(-2.7 * up - 0.7 * sw + Math.sin(t * 1.2 + 1) * 0.04, 0, -0.16 + 0.1 * up);
        if (k < 0.98 && chance(0.7)) { fx.dust({ x: a.x + rnd(-3, 3), z: a.z + rnd(-3, 3) }, 5, 2.6); v.shake = Math.max(v.shake, 0.04); } if (hit < 0.3 && !this.bonk) { this.bonk = true; sk.slam({ x: a.x, z: a.z }, 1.3, '#e8d0a0', '#4a3a28', 9); fx.impact(bp, true); v.shake = 0.3; } if (hit > 1) this.bonk = false; } } }
  }
}
