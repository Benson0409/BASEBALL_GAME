// 逐格特效：Blender 算好的 4×4 灰階圖（art/blender/flipbooks.py），用技能顏色染色後播放
import * as THREE from 'three';
const URLS = { boom: new URL('../assets/fx-boom.webp', import.meta.url), smoke: new URL('../assets/fx-smoke.webp', import.meta.url), shock: new URL('../assets/fx-shock.webp', import.meta.url), bolt: new URL('../assets/fx-bolt.webp', import.meta.url), aura: new URL('../assets/fx-aura.webp', import.meta.url), vortex: new URL('../assets/fx-vortex.webp', import.meta.url), slash: new URL('../assets/fx-slash.webp', import.meta.url), ground: new URL('../assets/fx-ground.webp', import.meta.url) };
const MAX = 24, G = new THREE.PlaneGeometry(1, 1);
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
// 相鄰兩格交叉淡化，低格數也不會跳
const FS = 'varying vec2 u; uniform sampler2D m; uniform float f, a, o; uniform vec3 c0, c1; vec4 g(float i){ i=mod(i,16.); vec2 q=(vec2(mod(i,4.),3.-floor(i/4.))+clamp(u,.004,.996))*.25; return texture2D(m,q); } void main(){ float i=floor(f), k=f-i; vec4 A=g(i), B=o>.5||i<15.?g(i+1.):vec4(A.rgb,0.); vec4 t=mix(A,B,smoothstep(.35,1.,k)); float l=t.r; vec3 c=l<.55?mix(c0,c1,l/.55):mix(c1,vec3(1.),(l-.55)/.45*.8); float al=t.a*a; if(al<.01) discard; gl_FragColor=vec4(c,al); }';
export class Flip {
  constructor(scene) { this.g = new THREE.Group(); scene.add(this.g); this.tex = {}; this.p = []; }
  // 開啟特殊能力模式時先載入，第一次放招才不會空白
  load() { if (this.ready) return; this.ready = true; const L = new THREE.TextureLoader(); for (const k in URLS) { const t = (this.tex[k] = L.load(URLS[k].href)); t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; } }
  get() { let o = this.p.find(q => !q.visible); if (o) return o; if (this.p.length >= MAX) return this.p.reduce((a, b) => (a.userData.t / a.userData.life > b.userData.t / b.userData.life ? a : b)); o = new THREE.Mesh(G, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VS, fragmentShader: FS, uniforms: { m: { value: null }, f: { value: 0 }, a: { value: 1 }, o: { value: 0 }, c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() } } })); o.frustumCulled = false; this.g.add(o); this.p.push(o); return o; }
  // k：哪一張圖；s：大小（公尺）；flat：平貼地面；c0 暗部、c1 主色；vy：往上飄；grow：放大倍率
  play(k, p, s, c1, c0, { life = 0.6, flat = false, a = 1, rot = Math.random() * 6.28, grow = 0, vy = 0, order = 6, loop = 0, delay = 0, w = 1, top = false } = {}) {
    this.load(); const o = this.get(), U = o.material.uniforms; U.m.value = this.tex[k]; U.c1.value.set(c1); U.c0.value.set(c0); U.o.value = loop ? 1 : 0; o.renderOrder = order; o.material.depthTest = !top; o.position.set(p.x, p.y, p.z); o.userData = { t: -delay, life, s, flat, a, rot, grow, vy, loop, w }; o.visible = true; U.a.value = 0; if (flat) o.rotation.set(-Math.PI / 2, 0, rot); return o;
  }
  // 持續存在的特效（氣焰、渦流）：on 為真時跟著 p，關掉後淡出
  hold(id, on, k, p, s, c1, c0, { fps = 14, a = 0.85, y = 0, back = 0, rot = 0, w = 1, order = 3 } = {}, cam) {
    const H = (this.h ||= {}); let o = H[id]; if (!on) { if (o) o.userData.on = false; return; } if (!o || !o.visible || o.userData.id !== id) { o = H[id] = this.play(k, p, s, c1, c0, { loop: fps, life: 1e6, rot, w, order }); o.userData.id = id; o.userData.ha = 0; } const u = o.userData; u.on = true; u.s = s; u.a = a; o.position.set(p.x, p.y + y, p.z); if (back && cam) { const dx = p.x - cam.position.x, dz = p.z - cam.position.z, l = Math.hypot(dx, dz) || 1; o.position.x += (dx / l) * back; o.position.z += (dz / l) * back; }
  }
  update(dt, cam) {
    for (const o of this.p) if (o.visible) { const u = o.userData, U = o.material.uniforms; u.t += dt; if (u.t < 0) continue; const k = u.t / u.life; if (k >= 1) { o.visible = false; continue; } U.f.value = u.loop ? (u.t * u.loop) % 16 : k * 16; if (u.id) { u.ha = Math.max(0, Math.min(1, u.ha + dt * (u.on ? 6 : -5))); if (!u.on && u.ha <= 0) { o.visible = false; u.id = null; continue; } U.a.value = u.a * u.ha; } else U.a.value = u.a * (u.loop ? Math.min(1, k * 6, (1 - k) * 4) : 1); o.position.y += u.vy * dt; const s = u.s * (1 + u.grow * k); o.scale.set(s * u.w, s, 1); if (!u.flat) { o.quaternion.copy(cam.quaternion); if (u.rot) o.rotateZ(u.rot); } }
  }
  clear() { for (const o of this.p) { o.visible = false; o.userData.id = null; } }
}
