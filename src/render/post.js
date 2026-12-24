// 後製：半解析度景深、泛光、調色與暗角。低畫質時完全略過，直接畫到螢幕。
import * as THREE from 'three';
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Post {
  constructor(r) {
    this.r = r; const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }); this.h1 = new THREE.WebGLRenderTarget(4, 4, o); this.h2 = new THREE.WebGLRenderTarget(4, 4, o); this.q1 = new THREE.WebGLRenderTarget(4, 4, o); this.q2 = new THREE.WebGLRenderTarget(4, 4, o);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    const M = (fs, un) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;\n' + fs, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false });
    this.copy = M('uniform sampler2D t; uniform vec2 px; void main(){ gl_FragColor = 0.25*(texture2D(t,u+px*vec2(-.5,-.5))+texture2D(t,u+px*vec2(.5,-.5))+texture2D(t,u+px*vec2(-.5,.5))+texture2D(t,u+px*vec2(.5,.5))); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.blur = M('uniform sampler2D t; uniform vec2 d; void main(){ vec4 c = texture2D(t,u)*.227; c += (texture2D(t,u+d*1.385)+texture2D(t,u-d*1.385))*.316; c += (texture2D(t,u+d*3.231)+texture2D(t,u-d*3.231))*.0705; gl_FragColor = c; }', { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.bright = M('uniform sampler2D t; void main(){ vec3 c = min(texture2D(t,u).rgb, vec3(4.)); float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c*smoothstep(1.55,3.,l),1.); }', { t: { value: null } });
    this.final = M(`uniform sampler2D t, tb, tg, td; uniform vec4 foc; uniform vec2 nf; uniform float glow, sat; 
      float lin(float d){ return nf.x*nf.y/(nf.y-d*(nf.y-nf.x)); }
      void main(){ vec3 c = texture2D(t,u).rgb; if(foc.z>0.){ float z = lin(texture2D(td,u).r); c = mix(c, texture2D(tb,u).rgb, smoothstep(foc.x,foc.y,z)*foc.z); }
        c += texture2D(tg,u).rgb*glow; c *= .95; vec3 k = max(c-.62,0.); c = min(c,.62)+k/(1.+k*2.7); // 亮部柔和收斂
        float l = dot(c,vec3(.2126,.7152,.0722)); c = max(mix(vec3(l),c,sat),0.); c *= mix(vec3(.985,.995,1.03), vec3(1.02,1.,.975), smoothstep(.05,.7,l)); vec2 q = u-.5; c *= 1.-dot(q,q)*.34; gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`, { t: { value: this.main.texture }, tb: { value: this.h1.texture }, tg: { value: this.q1.texture }, td: { value: this.main.depthTexture }, foc: { value: new THREE.Vector4(30, 50, 0, 0) }, nf: { value: new THREE.Vector2(0.1, 900) }, glow: { value: 0.06 }, sat: { value: 0.94 } });
  }
  size(w, h) { w = Math.max(4, Math.round(w)); h = Math.max(4, Math.round(h)); if (this.w === w && this.h === h) return; this.w = w; this.h = h; const a = w >> 1, b = h >> 1; this.main.setSize(w, h); this.h1.setSize(a, b); this.h2.setSize(a, b); this.q1.setSize(a >> 1, b >> 1); this.q2.setSize(a >> 1, b >> 1); }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  soft(a, b, k) { const U = this.blur.uniforms; U.t.value = a.texture; U.d.value.set(k / a.width, 0); this.pass(this.blur, b); U.t.value = b.texture; U.d.value.set(0, k / a.height); this.pass(this.blur, a); }
  render(scene, cam, foc) {
    const r = this.r; r.setRenderTarget(this.main); r.render(scene, cam); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.copy.uniforms.t.value = this.main.texture; this.copy.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.copy, this.h1); this.bright.uniforms.t.value = this.h1.texture; this.pass(this.bright, this.q1); this.soft(this.q1, this.q2, 1); this.soft(this.q1, this.q2, 2.2); if (foc.z > 0) this.soft(this.h1, this.h2, 1.15);
    this.final.uniforms.foc.value.copy(foc); this.final.uniforms.nf.value.set(cam.near, cam.far); this.pass(this.final, null); r.shadowMap.autoUpdate = auto;
  }
  dispose() { for (const t of [this.main, this.h1, this.h2, this.q1, this.q2]) t.dispose(); }
}
// 反射環境：天空、地面與兩盞柔光箱，讓頭盔、皮革有光澤
export function makeEnv(r, sky, ground, night) {
  const s = new THREE.Scene(), g = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(sky) }, b: { value: new THREE.Color(ground) } }, vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float h; uniform vec3 a, b; void main(){ gl_FragColor = vec4(mix(b, a, smoothstep(-.12,.2,h))*(.75+.45*max(h,0.)),1.); }' })); s.add(g);
  const lamp = (x, y, z, w, h, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 0.95), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; lamp(-9, 11, -3, 6, 3.5, night ? 9 : 14); lamp(9, 9, 7, 5, 2.5, night ? 9 : 6); if (night) { lamp(-8, 9, 9, 4, 2, 7); lamp(8, 10, -8, 4, 2, 7); }
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0.03).texture; p.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}
