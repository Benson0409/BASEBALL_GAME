// 觀眾：身材比例跟場上人物一致的坐姿模型。十二種造型，再隨機搭配膚色、體型、臉型、眼鏡、鬍子與衣服
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { realmGround } from './realm-ground.js';
const PI = Math.PI, NECK = 0.47, HY = 0.74, HR = 0.262;
// 顏色代碼：0 衣服 1 皮膚 2 頭髮 3 深色 4 帽子 5 白 6 褲子 7 嘴 8 袖子 9 鞋；部位：0 身體 1 頭 2 手臂 3 腿；選配：1 眼鏡 2 鬍子 3 八字鬍 4 微笑 5 張嘴
const STYLES = [
  { k: 'short' }, { k: 'side' }, { k: 'spiky' }, { k: 'bald', old: 1 }, { k: 'short', hat: 'cap' }, { k: 'short', hat: 'bucket' }, { k: 'spiky', hat: 'band' },
  { k: 'bob', f: 1 }, { k: 'long', f: 1 }, { k: 'pony', f: 1 }, { k: 'bun', f: 1 }, { k: 'curly', f: 1 }, { k: 'long', f: 1, hat: 'cap' }, { k: 'pony', f: 1, hat: 'cap' },
];
const FAR = [0, 4, 8, 11, 12], FAR_OF = [0, 0, 0, 0, 1, 1, 0, 2, 2, 0, 0, 3, 4, 1]; // 遠處只分五種輪廓

function fanGeometry(style, near) {
  const parts = [], up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Quaternion(), M = new THREE.Matrix4();
  const add = (g, code, zone, opt = 0) => { const p = g.index ? g.toNonIndexed() : g; if (p !== g) g.dispose(); p.deleteAttribute('uv'); const n = p.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = code; a[i * 3 + 1] = zone; a[i * 3 + 2] = opt; } p.setAttribute('part', new THREE.BufferAttribute(a, 3)); parts.push(p); };
  const sph = (r, x, y, z, s = [1, 1, 1], n = 10, m = 7) => new THREE.SphereGeometry(r, near === 2 ? n : near ? Math.max(5, Math.round(n * 0.62)) : Math.max(4, n >> 1), near === 2 ? m : near ? Math.max(4, Math.round(m * 0.6)) : Math.max(3, m >> 1)).scale(...s).translate(x, y, z);
  const limb = (a, b, r, n = 8) => { A.set(...a); B.set(...b); const L = A.distanceTo(B), g = new THREE.CapsuleGeometry(r, L, r < 0.02 ? 1 : near === 2 ? 3 : 1, near === 2 ? n : near ? Math.min(n, 5) : 3); q.setFromUnitVectors(up, B.clone().sub(A).normalize()); return g.applyMatrix4(M.makeRotationFromQuaternion(q).setPosition(A.lerp(B, 0.5))); };
  const { k, f, hat } = style;
  // 身體與四肢
  add(new THREE.LatheGeometry([[0.001, -0.03], [0.17, -0.02], [0.212, 0.06], [0.206, 0.2], [0.186, 0.32], [0.12, 0.41], [0.08, 0.44]].filter((_, i) => near || i % 2 === 0).map(p => new THREE.Vector2(...p)), near === 2 ? 14 : near ? 9 : 6).scale(1, 1, 0.82), 0, 0);
  add(new THREE.CylinderGeometry(0.075, 0.08, 0.12, near ? 10 : 5, 1, true).translate(0, 0.47, 0), 1, 0);
  for (const s of [-1, 1]) {
    add(limb([s * 0.19, 0.355, 0], [s * 0.262, 0.215, 0.1], 0.06), 8, 2); add(limb([s * 0.262, 0.205, 0.11], [s * 0.2, 0.15, 0.27], 0.043), 1, 2);
    if (near) { add(sph(0.056, s * 0.192, 0.145, 0.3, [1, 1, 1], 8, 6), 1, 2); add(limb([s * 0.095, 0.06, 0.02], [s * 0.105, 0.06, 0.31], 0.083), 6, 3); add(limb([s * 0.105, 0.03, 0.33], [s * 0.105, -0.17, 0.35], 0.06), 6, 3); add(sph(0.075, s * 0.108, -0.225, 0.39, [0.85, 0.65, 1.35], 8, 6), 9, 3); }
  }
  // 頭與臉
  add(sph(HR, 0, HY, 0, [1, 0.97, 0.97], 16, 12), 1, 1); const ey = f ? 1.16 : 1;
  for (const s of [-1, 1]) {
    if (!near) { add(new THREE.CircleGeometry(0.04, 5).scale(0.8, 1.2, 1).rotateY(s * 0.34).translate(s * 0.09, HY, 0.25), 3, 1); continue; }
    add(sph(0.05, s * 0.258, HY - 0.02, -0.005, [0.5, 1, 0.8], 7, 5), 1, 1);
    add(sph(0.05, s * 0.092, HY + 0.005, 0.226, [0.88 * ey, 1.14 * ey, 0.42], 9, 7).applyMatrix4(M.makeRotationY(s * 0.04)), 5, 1);
    add(sph(0.036, s * 0.088, HY, 0.24, [0.88 * ey, 1.15 * ey, 0.34], 8, 6), 3, 1); add(sph(0.011, s * 0.088 + 0.012, HY + 0.021, 0.255, [1, 1, 0.5], 5, 4), 5, 1);
    if (f) add(limb([s * 0.05, HY + 0.063, 0.244], [s * 0.138, HY + 0.05, 0.218], 0.0075, 5), 3, 1);
    add(limb([s * 0.055, HY + (f ? 0.108 : 0.092), 0.234], [s * 0.132, HY + (f ? 0.1 : 0.088), 0.212], f ? 0.009 : 0.015, 5), style.old ? 5 : 2, 1);
    add(new THREE.TorusGeometry(0.062, 0.008, near === 2 ? 5 : 3, near === 2 ? 14 : 8).scale(1.06, 0.92, 1).rotateY(s * 0.24).translate(s * 0.093, HY, 0.262), 3, 1, 1); add(limb([s * 0.155, HY + 0.01, 0.245], [s * 0.262, HY + 0.01, 0.04], 0.0065, 4), 3, 1, 1);
  }
  if (near) {
    add(limb([-0.03, HY, 0.272], [0.03, HY, 0.272], 0.0065, 4), 3, 1, 1); add(sph(0.026, 0, HY - 0.055, 0.252, [1.05, 0.9, 0.9], 7, 5), 1, 1);
    add(new THREE.TorusGeometry(0.052, 0.0075, near === 2 ? 4 : 3, near === 2 ? 9 : 5, PI * 0.72).rotateZ(PI * 1.14).rotateX(0.32).translate(0, HY - 0.07, 0.246), 3, 1, 4);
    add(new THREE.SphereGeometry(0.052, 10, 5, 0, PI * 2, PI / 2, PI / 2).scale(1.05, 0.95, 0.4).rotateX(0.3).translate(0, HY - 0.094, 0.241), 7, 1, 5);
    if (!f) { // 落腮鬍與八字鬍
      const g = new THREE.SphereGeometry(HR * 1.022, near === 2 ? 14 : 8, near === 2 ? 5 : 3, 0, PI, PI * 0.585, PI * 0.36).scale(1.01, 1, 0.955).translate(0, HY, 0.0); add(g, 2, 1, 2); for (const s of [-1, 1]) add(limb([s * 0.235, HY - 0.02, 0.11], [s * 0.222, HY - 0.1, 0.12], 0.03, 6), 2, 1, 2);
      for (const s of [-1, 1]) add(limb([s * 0.012, HY - 0.084, 0.252], [s * 0.062, HY - 0.096, 0.236], 0.0125, 5), 2, 1, 3);
    }
  }
  // 頭髮：殼蓋住頭頂，前面留出臉
  const n = near === 2 ? 16 : near ? 10 : 7, hv = near === 2 ? 7 : near ? 5 : 3, cap = (r, low, tilt, code = 2) => add(new THREE.SphereGeometry(r, n, hv, 0, PI * 2, 0, low).rotateX(tilt).translate(0, HY + 0.006, -0.004), code, 1);
  const back = (r, low, high = 0.3) => add(new THREE.SphereGeometry(r, n, hv, PI * 0.93, PI * 1.14, high, low - high).translate(0, HY + 0.006, 0), 2, 1);
  const fringe = (N, y, tw) => { if (near) for (let i = 0; i < N; i++) { const u = i / (N - 1) - 0.5; add(sph(0.062, u * 0.36, y - u * u * 0.12, 0.205 - u * u * 0.28, [0.8, 1.05, 0.55], 7, 5).applyMatrix4(M.makeRotationZ(u * tw)), 2, 1); } };
  const u0 = hat && hat !== 'band' ? 0.012 : 0; // 戴帽子時頭髮貼著頭，不會從帽子透出來
  if (k === 'short') { cap(0.279 - u0, PI * 0.5, -0.42); if (!hat) fringe(5, HY + 0.178, 0.1); }
  else if (k === 'side') { cap(0.281, PI * 0.5, -0.4); if (near) for (const [x, y, z, r] of [[-0.09, 0.2, 0.17, 0.085], [0.0, 0.22, 0.165, 0.09], [0.09, 0.21, 0.15, 0.085], [0.165, 0.165, 0.12, 0.07]]) add(sph(r, x, HY + y, z, [1.15, 0.7, 0.75], 8, 6), 2, 1); }
  else if (k === 'spiky') { cap(0.277, PI * 0.5, -0.4); if (near) for (let i = 0; i < 9; i++) { const a = i * 0.698, r = i % 2 ? 0.1 : 0.17; add(new THREE.ConeGeometry(0.062, 0.15, 6).rotateX(0.35).rotateY(a).translate(Math.sin(a) * r, HY + 0.262 - r * 0.32, Math.cos(a) * r - 0.01), 2, 1); } }
  else if (k === 'bald') { add(new THREE.SphereGeometry(0.276, n, near ? 5 : 3, PI * 0.96, PI * 1.08, PI * 0.42, PI * 0.26).translate(0, HY, 0), 5, 1); }
  else { // 長髮系
    cap(0.283 - u0 * 1.4, PI * 0.5, -0.36); if (!hat) fringe(k === 'curly' ? 4 : 6, HY + 0.17, k === 'bob' ? 0 : 0.18);
    if (k === 'bob' || k === 'long') { back(0.292 - u0 * 1.6, k === 'bob' ? PI * 0.76 : PI * 0.82, 0.5); for (const s of [-1, 1]) add(limb([s * 0.262, HY + 0.02, 0.05], [s * 0.25, HY - (k === 'bob' ? 0.13 : 0.2), 0.045], 0.05), 2, 1); }
    if (k === 'long') add(sph(0.2, 0, HY - 0.27, -0.165, [1.12, 1.15, 0.42], 10, 7), 2, 1);
    if (k === 'pony') { add(sph(0.05, 0, HY + (hat ? 0.05 : 0.14), -0.275, [1, 1, 1], 7, 5), 4, 1); add(sph(0.095, 0, HY + (hat ? -0.02 : 0.06), -0.335, [0.85, 1.2, 0.8]), 2, 1); add(sph(0.068, 0, HY - (hat ? 0.15 : 0.09), -0.345, [0.85, 1.4, 0.8]), 2, 1); }
    if (k === 'bun') { add(sph(0.105, 0, HY + 0.3, -0.05, [1.05, 0.9, 1.05]), 2, 1); add(new THREE.TorusGeometry(0.075, 0.018, 5, near ? 12 : 6).rotateX(PI / 2).translate(0, HY + 0.25, -0.045), 4, 1); }
    if (k === 'curly') for (let i = 0, m = near ? 15 : 7; i < m; i++) { const u = i / (m - 1), a = u * 7.6 + 1.9, y = 0.2 - u * 0.36, r = 0.2 + Math.sin(u * PI) * 0.06; if (Math.cos(a) > 0.45 && y < 0.14) continue; add(sph(0.105, Math.sin(a) * r, HY + y, Math.cos(a) * r - 0.03, [1, 1, 1], 8, 6), 2, 1); }
  }
  if (hat === 'cap') { cap(0.299, PI * 0.45, -0.2, 4); add(new THREE.CylinderGeometry(0.155, 0.16, 0.022, near ? 14 : 7, 1, false, -PI / 2, PI).scale(1.12, 1, 1.05).rotateX(0.16).translate(0, HY + 0.106, 0.225), 4, 1); if (near) add(sph(0.022, 0, HY + 0.292, 0.055, [1, 0.6, 1], 6, 4), 4, 1); }
  if (hat === 'bucket') { cap(0.3, PI * 0.43, -0.06, 4); add(new THREE.CylinderGeometry(0.285, 0.37, 0.085, near === 2 ? 18 : near ? 11 : 7, 1, true).translate(0, HY + 0.075, 0), 4, 1); add(new THREE.CylinderGeometry(0.365, 0.28, 0.08, near === 2 ? 18 : near ? 11 : 7, 1, true).translate(0, HY + 0.07, 0), 4, 1); }
  if (hat === 'band') { add(new THREE.CylinderGeometry(0.283, 0.289, 0.055, near === 2 ? 18 : near ? 11 : 7, 1, true).rotateX(-0.12).translate(0, HY + 0.115, -0.004), 4, 1); if (near) for (const s of [-1, 1]) add(limb([0, HY + 0.08, -0.29], [s * 0.07, HY - 0.05, -0.325], 0.019, 5), 4, 1); }
  const m = mergeGeometries(parts), g = mergeVertices(m, 1e-4); m.dispose(); for (const p of parts) p.dispose(); return g; // 共用頂點，顯示卡少算很多
}

function crowdMaterial(uniforms) {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.stadiumTime = uniforms.time; shader.uniforms.stadiumCheer = uniforms.cheer; shader.uniforms.stadiumTowel = uniforms.towel;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 part, fanSkin, fanHair, fanHat; attribute vec4 fanShape, fanLook;
        uniform float stadiumTime, stadiumCheer, stadiumTowel; varying vec3 vFan, vAccent; varying vec2 vWear;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vec3 seat = instanceMatrix[3].xyz; float phase = dot(seat.xz, vec2(0.43, 0.71)), code = part.x, zone = part.y, own = fract(phase * 7.31);
        vFan = position; vAccent = fanHat; vWear = vec2(code < 0.5 ? 1.0 : code > 7.5 && code < 8.5 ? 2.0 : 0.0, fanLook.w);
        vec3 pants = own < 0.3 ? vec3(0.035, 0.055, 0.12) : own < 0.55 ? vec3(0.09, 0.15, 0.28) : own < 0.75 ? vec3(0.42, 0.33, 0.21) : own < 0.9 ? vec3(0.05) : vec3(0.5, 0.49, 0.46);
        if (code > 8.5) vColor.rgb = own < 0.5 ? vec3(0.75) : vec3(0.07);
        else if (code > 7.5) vColor.rgb = vColor.rgb;
        else if (code > 6.5) vColor.rgb = vec3(0.34, 0.035, 0.04);
        else if (code > 5.5) vColor.rgb = pants;
        else if (code > 4.5) vColor.rgb = vec3(0.86);
        else if (code > 3.5) vColor.rgb = fanHat;
        else if (code > 2.5) vColor.rgb = vec3(0.022, 0.016, 0.014);
        else if (code > 1.5) vColor.rgb = fanHair;
        else if (code > 0.5) vColor.rgb = fanSkin;
        if (zone < 0.5 || zone > 1.5) vColor.rgb *= mix(0.66, 1.0, smoothstep(-0.1, 0.34, position.y));`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float aptitude = 0.72 + 0.28 * sin(phase * 1.79), bounce = max(0.0, sin(stadiumTime * (7.5 + aptitude) + phase));
        float lift = clamp(max(stadiumCheer * 1.5 * aptitude, stadiumTowel * 1.9), 0.0, 1.0), side = sign(position.x), turn = 0.0;
        if (zone > 1.5 && zone < 2.5) { turn = lift * (1.95 + 0.25 * bounce); float c = cos(turn), s = sin(turn); objectNormal.yz = vec2(objectNormal.y * c + objectNormal.z * s, objectNormal.z * c - objectNormal.y * s); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (zone > 0.5 && zone < 1.5) { transformed = vec3(0.0, ${NECK}, 0.0) + (transformed - vec3(0.0, ${NECK}, 0.0)) * vec3(fanShape.y, fanShape.z, 1.0) * fanShape.w; }
        else if (zone > 1.5 && zone < 2.5) { // 歡呼時手臂從肩膀往上舉
          vec2 j = transformed.yz - vec2(0.355, 0.0); float c = cos(turn), s = sin(turn), far = length(j); j = vec2(j.x * c + j.y * s, j.y * c - j.x * s) * (1.0 + lift * 0.45);
          transformed.yz = vec2(0.355, 0.0) + j; transformed.x += side * (lift * far * 0.42 + 0.19 * (fanShape.x - 1.0)); }
        else if (zone < 0.5) transformed.xz *= vec2(fanShape.x, mix(1.0, fanShape.x, 0.85));
        float opt = part.z; bool off = (opt > 0.5 && opt < 1.5 && fanLook.x < 0.5) || (opt > 1.5 && opt < 2.5 && fanLook.y != 1.0) || (opt > 2.5 && opt < 3.5 && fanLook.y != 2.0) || (opt > 3.5 && opt < 4.5 && fanLook.z > 0.5) || (opt > 4.5 && fanLook.z < 0.5);
        if (off) transformed = vec3(0.0, 0.6, 0.0);
        transformed.y += bounce * bounce * aptitude * stadiumCheer * 0.26;
        float sway = max(0.0, transformed.y); transformed.x += sin(stadiumTime * 2.9 + phase) * sway * (0.014 + stadiumCheer * 0.07);
        if (zone < 1.5 && zone > 0.5) transformed.x += sin(stadiumTime * 0.7 + phase * 3.0) * (transformed.y - ${NECK}) * 0.05;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vFan, vAccent; varying vec2 vWear;')
      .replace('#include <color_fragment>', `
        if (vWear.x > 0.5) { float w = vWear.y, k = 0.0; vec3 to = vAccent; // 衣服款式
          if (w > 0.5 && w < 1.5) k = step(0.0, sin(vFan.y * 78.0));
          else if (w > 1.5 && w < 2.5) k = step(1.5, vWear.x);
          else if (w > 2.5 && w < 3.5) { k = step(vWear.x, 1.5) * step(abs(vFan.x), 0.035 + max(0.0, vFan.y) * 0.12) * step(0.0, vFan.z); to = vec3(0.8); }
          else if (w > 3.5 && w < 4.5) { k = step(vWear.x, 1.5) * step(0.72, sin(vFan.x * 95.0)); }
          else if (w > 4.5 && w < 5.5) k = step(vWear.x, 1.5) * step(abs(vFan.y - 0.21), 0.052);
          else if (w > 5.5) { k = step(vWear.x, 1.5) * step(length(vFan.xy - vec2(0.0, 0.23)), 0.07) * step(0.0, vFan.z); }
          diffuseColor.rgb = mix(diffuseColor.rgb, to / max(vColor.rgb, vec3(0.02)), k); }
        #include <color_fragment>`);
  };
  material.customProgramCacheKey = () => 'stadium-crowd-v3';
  return realmGround(material, 3, true);
}

const SKIN = [0xffd2ab, 0xf5c49a, 0xf5c49a, 0xf0b98c, 0xf0b98c, 0xe2a274, 0xe2a274, 0xc98a5c, 0x9a6440, 0x6f452e], HAIR = [0x1b1512, 0x1b1512, 0x2a1d16, 0x3a261a, 0x5a3b22, 0x8a6234, 0xb98a4a, 0x6a2c22, 0x8d8a86];
const PLAIN = [0xece6d6, 0xd9c9a0, 0x7fa3b8, 0x4d6a8c, 0xb6b9a4, 0xc97a58, 0x5e7f63, 0x3b404b, 0xd98f9c, 0x8a76a8, 0xe0b35a];
export function addCrowd(ctx, sections, palettes, random, uniforms) {
  const material = crowdMaterial(uniforms), C = new Map(), shapes = new Map(), pose = new THREE.Object3D(), pick = a => a[Math.floor(random() * a.length)], color = v => new THREE.Color(v);
  const shape = (s, near) => { const key = s * 3 + near; if (!shapes.has(key)) shapes.set(key, fanGeometry(STYLES[near ? s : FAR[s]], near)); return shapes.get(key); };
  // 本壘後方是投球視角的背景，舞台附近會拍近景：這兩區用完整模型
  for (const [i, section] of sections.entries()) for (const f of section) { const near = f.plain ? 0 : f.detail === 2 ? 2 : f.detail || (f.fan.z > 9 && f.fan.y < 6) ? 1 : 0; let s; do s = Math.floor(random() * STYLES.length); while (s === f.beside); if (section[section.indexOf(f) + 1]) section[section.indexOf(f) + 1].beside = s; f.st = s; const key = `${i}/${near}/${near ? s : FAR_OF[s]}`; if (!C.has(key)) C.set(key, []); C.get(key).push(f); }
  for (const [key, list] of C) {
    const [, near, s] = key.split('/').map(Number), g = shape(s, near).clone(), n = list.length, crowd = new THREE.InstancedMesh(g, material, n); crowd.name = '觀眾 ' + key;
    const V = { fanSkin: 3, fanHair: 3, fanHat: 3, fanShape: 4, fanLook: 4 }; for (const k in V) V[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * V[k]), V[k]);
    list.forEach(({ fan, yaw, size, st }, i) => {
      const S = STYLES[st], own = palettes[Math.abs(fan.x) < 12 ? (random() < 0.5 ? 0 : 1) : fan.x > 0 ? 0 : 1], kid = !S.old && random() < 0.14, fanOf = random(), r = random();
      const k = kid ? 0.76 + random() * 0.08 : (S.f ? 0.93 : 0.99) + random() * 0.12; pose.position.copy(fan); pose.rotation.y = yaw + (random() - 0.5) * 0.5; pose.scale.setScalar(k * size); pose.updateMatrix(); crowd.setMatrixAt(i, pose.matrix);
      const top = color(fanOf < 0.55 ? own[random() < 0.75 ? 0 : 2] : pick(PLAIN)).multiplyScalar(0.86 + random() * 0.2); crowd.setColorAt(i, top); const sk = Math.floor(random() * SKIN.length); color(SKIN[sk]).toArray(V.fanSkin.array, i * 3);
      color(S.old ? 0xc9c6c0 : HAIR[Math.floor(random() * (sk < 3 ? HAIR.length : 4))]).toArray(V.fanHair.array, i * 3); color(random() < 0.6 ? own[random() < 0.5 ? 0 : 2] : pick(PLAIN)).multiplyScalar(0.92).toArray(V.fanHat.array, i * 3);
      const wide = kid ? 0.84 : S.f ? 0.82 + random() * 0.24 : 0.9 + random() ** 2 * 0.46; V.fanShape.setXYZW(i, wide, 0.93 + random() * 0.13, 0.94 + random() * 0.12, kid ? 1.12 : 0.97 + random() * 0.07);
      V.fanLook.setXYZW(i, random() < (S.old ? 0.6 : 0.24) ? 1 : 0, kid || S.f ? 0 : r < 0.16 ? 1 : r < 0.36 ? 2 : 0, random() < 0.5 ? 1 : 0, random() < 0.28 ? 0 : 1 + Math.floor(random() * 6));
    });
    for (const k in V) g.setAttribute(k, V[k]); crowd.instanceMatrix.needsUpdate = true; crowd.instanceColor.needsUpdate = true; crowd.computeBoundingSphere(); crowd.boundingSphere.radius += 0.7; ctx.group.add(crowd);
  }
  for (const g of shapes.values()) g.dispose(); addTowels(ctx, sections.flat(), palettes, random, uniforms);
}

// 觀眾的應援毛巾：歡呼或啦啦隊帶動時舉過頭左右揮，平常收起來
function addTowels(ctx, fans, palettes, random, uniforms) {
  const pick = fans.filter(({ detail, aisle }) => !aisle && random() < (detail ? 0.62 : 0.2)), g = new THREE.PlaneGeometry(0.88, 0.25, 6, 1).translate(0, 1.13, 0.05); if (!pick.length) { g.dispose(); return; }
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.stadiumTime = uniforms.time; shader.uniforms.stadiumCheer = uniforms.cheer; shader.uniforms.stadiumTowel = uniforms.towel;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        uniform float stadiumTime; uniform float stadiumCheer; uniform float stadiumTowel; varying float vBand;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 seat = instanceMatrix[3].xyz; float phase = dot(seat.xz, vec2(0.43, 0.71)); vBand = position.y;
        float lift = smoothstep(0.3, 0.62, max(stadiumTowel, stadiumCheer)), beat = sin(stadiumTime * 6.9 + phase * 0.35);
        transformed.y += sin(position.x * 7.0 + stadiumTime * 9.0 + phase) * 0.035; transformed.z += cos(position.x * 6.0 + stadiumTime * 8.0 + phase) * 0.05;
        transformed.x += beat * 0.17; transformed.y += abs(beat) * 0.07 + position.x * beat * 0.2; transformed = mix(vec3(0.0, 0.4, 0.0), transformed, lift) * step(0.01, lift);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n varying float vBand;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n if (abs(vBand - 1.13) > 0.083) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), 0.82);');
  };
  material.customProgramCacheKey = () => 'stadium-towel-v2'; realmGround(material, 3, true);
  const mesh = new THREE.InstancedMesh(g, material, pick.length), pose = new THREE.Object3D(); mesh.name = '觀眾毛巾'; mesh.frustumCulled = false;
  pick.forEach(({ fan, yaw, size }, i) => { const own = palettes[Math.abs(fan.x) < 12 ? i % 2 : fan.x > 0 ? 0 : 1]; pose.position.copy(fan); pose.rotation.y = yaw; pose.scale.setScalar(size); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); mesh.setColorAt(i, new THREE.Color(own[random() < 0.7 ? 0 : 2]).multiplyScalar(0.95)); });
  ctx.group.add(mesh); ctx.towels = mesh; mesh.visible = false;
}
