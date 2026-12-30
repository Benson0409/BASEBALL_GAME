// 領域展開時的地面與看台：同一組開關傳給所有球場材質，從施放點往外一圈圈換成另一個世界
import { Vector3, Color } from 'three';
export const KINDS = ['', 'lava', 'sea', 'market', 'space', 'candy', 'thunder', 'forest', 'ice'];
export const FINE = { value: 1 }; // 近看細節的開關：低畫質時關掉省電
export const RU = { rK: { value: 0 }, rR: { value: 0 }, rT: { value: 0 }, rO: { value: new Vector3() }, rC: { value: new Color('#fff') }, rTop: { value: 1e4 } };
const HEAD = `
  uniform int rK; uniform float rR, rT, rTop; uniform vec3 rO, rC; varying vec3 vRealm; vec3 rGlow = vec3(0.);
  float rh(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*37.); }
  float rn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(rh(i), rh(i+vec2(1,0)), f.x), mix(rh(i+vec2(0,1)), rh(i+vec2(1,1)), f.x), f.y); }
  float rf(vec2 p){ return rn(p)*.55 + rn(p*2.1+7.)*.3 + rn(p*4.3+3.)*.15; }
  vec3 rv(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; vec2 id = i; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) { vec2 g = vec2(x,y), o = vec2(rh(i+g), rh(i+g+57.)), d = g + o - f; float l = dot(d,d); if (l < a) { b = a; a = l; id = i+g; } else b = min(b, l); } return vec3(sqrt(a), sqrt(b), rh(id+11.)); }`;
// zone：0 草皮、1 紅土、2 看台、3 觀眾
const BODY = {
  0: `if (rK == 1) { vec2 q = g*.11 + vec2(rf(g*.09+rT*.05), rf(g*.09-rT*.04))*1.3; float m = rf(q*1.5+rT*.06); c = mix(vec3(.42,.035,.015), vec3(.86,.2,.035), smoothstep(.3,.75,m)); vec3 v = rv(g*.42+vec2(0.,rT*.05)); float r = .22+.2*v.z, o = smoothstep(r,r-.05,v.x); c = mix(c, vec3(.98,.52,.12), o*.55); c += vec3(.35,.2,.06)*smoothstep(.06,0.,abs(v.x-r)); float k = fract(rT*.5+v.z*7.); c = mix(c, vec3(.98,.42,.12), smoothstep(.05,0.,abs(v.x-k*.4))*(1.-k)*.6); rGlow = c*.3; }
    else if (rK == 2) { float w = sin(g.x*1.3+g.y*.5+rf(g*.3)*7.); c = mix(vec3(.10,.36,.42), vec3(.16,.50,.50), rf(g*.12)) + w*.022; float a = rv(g*.33+vec2(rT*.1,rT*.07)).x, b = rv(g*.47-vec2(rT*.09,-rT*.05)+5.).x; float s = pow(clamp(a*b*1.75,0.,1.),2.2); c += vec3(.32,.55,.5)*s*.75; }
    else if (rK == 3) { vec3 v = rv(g*1.7); c = mix(vec3(.13,.12,.17), vec3(.19,.17,.22), v.z) * (.75+.25*smoothstep(.02,.12,v.y-v.x)); vec2 h = fract(g/9.)-.5; vec2 id = floor(g/9.); float p = smoothstep(.52,.05,length(h)); vec3 L = rh(id) < .5 ? vec3(1.,.48,.16) : rh(id+3.) < .5 ? vec3(1.,.3,.35) : vec3(1.,.78,.3); c = c*(1.+p*1.6) + L*p*.3; }
    else if (rK == 4) { float m = rf(g*.16); c = mix(vec3(.25,.24,.38), vec3(.44,.42,.58), m); vec3 v = rv(g*.17), u = rv(g*.55+9.); float r = .16+.2*v.z; c *= mix(1., .62, smoothstep(r,r-.09,v.x)); c += vec3(.16,.15,.2)*smoothstep(.055,0.,abs(v.x-r)); c *= mix(1.,.78,smoothstep(.2,.12,u.x)); }
    else if (rK == 5) { float s = sin(length(g-vec2(0.,-36.))*.62 + atan(g.x,g.y+36.)*3. + rf(g*.13)*2.); c = mix(vec3(.93,.55,.70), vec3(.98,.78,.84), smoothstep(-.35,.35,s)); vec2 i = floor(g*1.15), f = fract(g*1.15)-.5; float a = rh(i)*6.28; f = mat2(cos(a),-sin(a),sin(a),cos(a))*f; float d = length(vec2(max(abs(f.x)-.16,0.), f.y)); vec3 k = rh(i+5.) < .33 ? vec3(.35,.75,.95) : rh(i+5.) < .66 ? vec3(1.,.83,.3) : vec3(.62,.4,.9); c = mix(c, k, smoothstep(.075,.05,d)*step(.35,rh(i+9.))*fade); }
    else if (rK == 6) { c = mix(vec3(.13,.14,.25), vec3(.24,.25,.40), rf(g*.13+rT*.03)); vec3 v = rv(g*.13+rf(g*.4)*.5); float e = smoothstep(.05,0.,v.y-v.x), on = pow(max(0.,sin(rT*3.2+v.z*40.)),8.); c += vec3(.42,.40,.2)*e*.4; rGlow = vec3(1.,.86,.3)*e*on*.75; }
    else if (rK == 7) { float m = rf(g*.3); c = mix(vec3(.10,.24,.09), vec3(.24,.42,.14), m); vec3 v = rv(g*.24+rf(g*.35)*.7); c = mix(c, vec3(.32,.21,.11), smoothstep(.09,.03,v.y-v.x)*.85); vec3 u = rv(g*.8+3.); float s = smoothstep(.12,.05,u.x)*step(.8,u.z); c = mix(c, vec3(.75,1.,.55), s*.8); rGlow = vec3(.5,.9,.35)*s*(.4+.35*sin(rT*2.+u.z*50.)); }
    else { float m = rf(g*.1); c = mix(vec3(.36,.62,.76), vec3(.56,.78,.87), m); vec3 v = rv(g*.2+rf(g*.5)*.35); c = mix(c, vec3(.86,.94,.97), smoothstep(.045,.0,v.y-v.x)*.8); vec3 u = rv(g*.62+4.); c = mix(c, vec3(.78,.9,.95), smoothstep(.035,.0,u.y-u.x)*.35*fade); }`,
  1: `if (rK == 1) { vec3 v = rv(g*2.2); c = mix(vec3(.78,.50,.22), vec3(.90,.66,.34), rf(g*1.1)) * (.86+.14*smoothstep(.05,.2,v.x)); }
    else if (rK == 2) { c = mix(vec3(.72,.66,.46), vec3(.84,.79,.6), rf(g*.6)) * (.94+.06*sin(g.x*4.+g.y*2.+rf(g)*5.)); float a = rv(g*.4+vec2(rT*.1,rT*.07)).x; c += vec3(.10,.16,.15)*pow(clamp(a*1.2,0.,1.),4.); }
    else if (rK == 3) { vec2 b = g*vec2(1.9,3.8); b.x += .5*mod(floor(b.y),2.); vec2 f = fract(b); float j = step(.05,f.x)*step(.09,f.y); c = mix(vec3(.24,.16,.15), mix(vec3(.52,.24,.17), vec3(.64,.33,.22), rh(floor(b))), mix(.75, j, fade)); }
    else if (rK == 4) { vec2 f = abs(fract(g*.5)-.5); float l = smoothstep(.47,.495,max(f.x,f.y)); c = mix(vec3(.15,.15,.32), vec3(.2,.2,.42), rf(g*.5)); c += vec3(.35,.45,.95)*l*.55; rGlow = vec3(.3,.4,.95)*l*.3; }
    else if (rK == 5) { vec2 f = abs(fract((g+g.yx*vec2(1.,-1.))*.42)-.5); float l = smoothstep(.36,.46,max(f.x,f.y)); c = mix(vec3(.66,.42,.22), vec3(.86,.62,.36), l) * (.94+.12*rf(g*3.)); }
    else if (rK == 6) { c = mix(vec3(.40,.31,.22), vec3(.54,.43,.28), rf(g*.7)); }
    else if (rK == 7) { float r = length(g-vec2(0.,-18.44)) + rf(g*.35)*1.6; c = mix(vec3(.46,.31,.17), vec3(.64,.46,.27), .5+.5*sin(r*5.5)) * (.92+.16*rf(g*2.4)); }
    else { c = mix(vec3(.70,.80,.87), vec3(.82,.89,.93), rf(g*.9)); c *= .97+.03*sin(g.x*6.+rf(g*2.)*6.); }`,
  2: `float l = dot(c, vec3(.3,.6,.1)); vec3 k = rK==1 ? vec3(.92,.34,.16) : rK==2 ? vec3(.26,.66,.74) : rK==3 ? vec3(.62,.36,.40) : rK==4 ? vec3(.44,.44,.80) : rK==5 ? vec3(1.,.64,.80) : rK==6 ? vec3(.36,.38,.62) : rK==7 ? vec3(.40,.56,.28) : vec3(.70,.88,.98); c = mix(c*k*1.1, k*l, .55); float n = rf(vRealm.xz*.35+vRealm.y*.7), pk = smoothstep(.44,.72,n)*.62*step(4.5, vRealm.y)*step(17., abs(vRealm.x)+step(-92., vRealm.z)*99.); if (rK == 7) c = mix(c, vec3(.05,.16,.035), pk); if (rK == 8) c = mix(c, vec3(.62,.76,.84), pk); if (rK == 5) c = mix(c, vec3(.88,.55,.66), pk); if (rK == 3 || rK == 4 || rK == 6) c *= .62;`,
  3: `vec3 k = rK==1 ? vec3(1.,.72,.6) : rK==2 ? vec3(.55,.85,.95) : rK==3 ? vec3(.62,.5,.5) : rK==4 ? vec3(.6,.6,.95) : rK==5 ? vec3(1.,.86,.94) : rK==6 ? vec3(.55,.56,.8) : rK==7 ? vec3(.74,.86,.62) : vec3(.86,.95,1.); c *= k;`,
};
// zone 決定要換成哪一種表面；inst：實體化物件要用世界座標
export function realmGround(material, zone, inst = false) {
  const was = material.onBeforeCompile, key = material.customProgramCacheKey?.() || '';
  material.onBeforeCompile = (s, r) => {
    was?.call(material, s, r); Object.assign(s.uniforms, RU);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRealm;').replace('#include <project_vertex>', `#include <project_vertex>\n vRealm = ${inst ? '(modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz' : '(modelMatrix * vec4(transformed, 1.)).xyz'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <color_fragment>', `#include <color_fragment>
      if (rR > 0.) { ${zone === 2 || zone === 4 ? 'if (vRealm.y > rTop) discard;' : ''} float rd = distance(vRealm, rO) + rf(vRealm.xz*.35)*3.5 - rR; if (rd < 0.) { ${zone === 4 ? '' : `vec2 g = vRealm.xz; float fade = clamp(1.-max(length(fwidth(g)), .0005)*5.,0.,1.); vec3 c = diffuseColor.rgb; ${BODY[zone]} diffuseColor.rgb = ${zone < 2 ? 'pow(max(c, 0.), vec3(1.65))' : 'c'};`} } float ed = smoothstep(2.2,0.,abs(rd)); rGlow += rC*ed*.9; }`)
      .replace('#include <opaque_fragment>', 'outgoingLight += rGlow;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => key + '|realm' + zone + inst; return material;
}
