import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASES, MOUND, fenceDist, fenceH, setPark, parkInfo } from '../engine/field.js';
import { LAYOUT, NEW_PARKS, deckAt, dressWall, lawnDeck, parkScenery, deckTrim } from './parks.js';
import { placePoles, weatherStyle, addMountains, addTrees, addMesas, addWater, Flags } from './scenery.js';
import { realmGround, FINE } from './realm-ground.js';
import { addCrowd } from './crowd.js';

export const STADIUM_THEMES = [
  { id: 'classic', name: '紅磚球場' },
  { id: 'dome', name: '城市巨蛋', indoor: true },
  { id: 'night', name: '港灣夜戰' },
  { id: 'mountain', name: '山林球場' },
  { id: 'sakura', name: '櫻花球場' },
  { id: 'sunset', name: '夕陽海岸' },
  { id: 'canyon', name: '峽谷球場' },
  { id: 'star', name: '星光巨蛋', indoor: true },
  ...Object.entries(NEW_PARKS).map(([id, { name }]) => ({ id, name })),
].map((t) => ({ ...t, info: parkInfo(t.id) }));

const THEMES = {
  ...NEW_PARKS,
  classic: {
    name: '紅磚球場', grass: 0x77a94a, clay: 0xba704b, track: 0xaa5b46,
    apron: 0xafa48c, wall: 0x205a4b, trim: 0xf1dbaf, facade: 0xa95140,
    steps: 0xb6a299, seats: [0x37665e, 0x50796c, 0x447268, 0xa55745],
    sky: '#509ed8', horizon: '#d1ecf2', fog: 0xc4dce3, fogNear: 168, fogFar: 380,
    sunlight: 0xffebcb, sunPower: 2.05, ambient: 0xcfe9ff, ambientPower: 1.5,
  },
  dome: {
    indoor: true, name: '城市巨蛋', grass: 0x76ac64, clay: 0xbf8061, track: 0x9e6357,
    apron: 0x8d9ca5, wall: 0x284e68, trim: 0xd8efed, facade: 0x4d7184,
    steps: 0xa4b7bb, seats: [0x376b83, 0x41848e, 0x4b7695, 0x567b8d],
    sky: '#7896ab', horizon: '#b5d2d9', fog: 0xabc2ca, fogNear: 195, fogFar: 310,
    sunlight: 0xf3faff, sunPower: 1.8, ambient: 0xd4eeff, ambientPower: 1.55,
  },
  night: {
    night: true, name: '港灣夜戰', grass: 0x548c58, clay: 0xa76c57, track: 0x8b524d,
    apron: 0x536875, wall: 0x25566a, trim: 0xf7d195, facade: 0x304c65,
    steps: 0x647c91, seats: [0x376579, 0x316f73, 0x3f6683, 0x8c6057],
    sky: '#101b39', horizon: '#486b83', fog: 0x213651, fogNear: 170, fogFar: 405,
    sunlight: 0xd4eaff, sunPower: 2.2, ambient: 0x90bad9, ambientPower: 1.12,
  },
  mountain: {
    name: '山林球場', grass: 0x6ea348, clay: 0xb07048, track: 0x9b5d44,
    apron: 0xa39a83, wall: 0x2d5140, trim: 0xe8d6ab, facade: 0x7c5a3f,
    steps: 0xa89a88, seats: [0x3f6b4f, 0x547c56, 0x8a6a43, 0x496f5c],
    sky: '#4f9fe0', horizon: '#d9eef5', fog: 0xc7dfe6, fogNear: 180, fogFar: 470,
    sunlight: 0xfff0d2, sunPower: 2.1, ambient: 0xcfe9ff, ambientPower: 1.5,
  },
  sakura: {
    name: '櫻花球場', grass: 0x82b355, clay: 0xc07c58, track: 0xb0695a,
    apron: 0xb7a79a, wall: 0x31564f, trim: 0xfbe6e3, facade: 0x8e4a55,
    steps: 0xc0aeab, seats: [0x9b5a6b, 0xb87585, 0x58737a, 0x7d5566],
    sky: '#7fbde6', horizon: '#fbe4e6', fog: 0xeedfe2, fogNear: 170, fogFar: 400,
    sunlight: 0xfff0e2, sunPower: 2, ambient: 0xe4ecff, ambientPower: 1.5,
  },
  sunset: {
    name: '夕陽海岸', grass: 0x7d9b45, clay: 0xb9694a, track: 0xa3543f,
    apron: 0xab9080, wall: 0x3a4560, trim: 0xffdba6, facade: 0xa65a45,
    steps: 0xb59a90, seats: [0x4c5f7d, 0x8c5a5c, 0x5f6f86, 0xb97a55],
    sky: '#5c6fae', horizon: '#ffb473', fog: 0xeab08c, fogNear: 165, fogFar: 400,
    sunlight: 0xffc98f, sunPower: 2.15, ambient: 0xf3c9c4, ambientPower: 1.35,
  },
  canyon: {
    name: '峽谷球場', grass: 0x86a24b, clay: 0xc46f45, track: 0xb35c3c,
    apron: 0xc49a72, wall: 0x6b3f33, trim: 0xf6ddb0, facade: 0xb8623f,
    steps: 0xc7a589, seats: [0x9a4f3b, 0x4f7a80, 0xb97a4b, 0x6d5a55],
    sky: '#3f97dc', horizon: '#f6e3c4', fog: 0xecd6b8, fogNear: 180, fogFar: 430,
    sunlight: 0xfff0cf, sunPower: 2.2, ambient: 0xffe9d2, ambientPower: 1.4,
  },
  star: {
    indoor: true, name: '星光巨蛋', grass: 0x4f9a63, clay: 0xa96b5a, track: 0x7a4f63,
    apron: 0x5d6280, wall: 0x2b2f5e, trim: 0xbfd4ff, facade: 0x3c3f74,
    steps: 0x7880a6, seats: [0x3f4b8c, 0x5a4a94, 0x3a6a94, 0x7a4a86],
    roof: [0x232a55, 0x2b3364, 0x4a4f9a], sky: '#232a52', horizon: '#4a5590', fog: 0x3b447c, fogNear: 195, fogFar: 330,
    sunlight: 0xe6ecff, sunPower: 2, ambient: 0xaab6ff, ambientPower: 1.35,
  },
};

const TAU = Math.PI * 2;
const FOUL_ANGLE = Math.PI / 4;
const FENCE_SEGMENTS = 72;
const NET_OPACITY = 0.17;
const CHALK = 0xfff2d8;
const FOUL_YELLOW = 0xffce53;
const FONT = '"Microsoft JhengHei", "Noto Sans TC", system-ui, sans-serif';
const UP = new THREE.Vector3(0, 1, 0);

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function polar(angle, radius, y = 0) {
  return new THREE.Vector3(Math.sin(angle) * radius, y, -Math.cos(angle) * radius);
}

function fencePoint(angle, offset = 0, y = 0) {
  return polar(angle, fenceDist(angle) + offset, y);
}

function samples(count, getPoint) {
  return Array.from({ length: count }, (_, index) => getPoint(index));
}

function tint(color, amount) {
  return new THREE.Color(color).multiplyScalar(amount);
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function canvasTexture(ctx) {
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Build one mesh per material and shadow setting. Small shapes share vertex colors.
class GeometryBatch {
  constructor({ textured = false } = {}) {
    this.textured = textured;
    this.parts = [];
    this.positions = [];
    this.colors = [];
    this.uvs = [];
  }

  add(geometry, color = 0xffffff) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    if (!this.textured) part.deleteAttribute('uv');
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(part);
  }

  quad(a, b, c, d, color = 0xffffff, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const rgb = new THREE.Color(color);
    const points = [a, b, c, d];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...points[index].toArray());
      this.colors.push(rgb.r, rgb.g, rgb.b);
      if (this.textured) this.uvs.push(...uv[index]);
    }
  }

  box(x, y, z, width, height, depth, color, yaw = 0) {
    this.add(new THREE.BoxGeometry(width, height, depth).rotateY(yaw).translate(x, y, z), color);
  }

  beam(a, b, width, color, depth = width) {
    const direction = b.clone().sub(a);
    const rotation = new THREE.Quaternion().setFromUnitVectors(UP, direction.clone().normalize());
    const center = a.clone().lerp(b, 0.5);
    const matrix = new THREE.Matrix4().compose(center, rotation, new THREE.Vector3(1, 1, 1));
    this.add(new THREE.BoxGeometry(width, direction.length(), depth).applyMatrix4(matrix), color);
  }

  slab(a, b, centerY, height, depth, color) {
    const yaw = Math.atan2(a.z - b.z, b.x - a.x);
    this.box((a.x + b.x) / 2, centerY, (a.z + b.z) / 2, a.distanceTo(b) + 0.02, height, depth, color, yaw);
  }

  // 併入另一批零件（已上好色），整批套用位置
  merge(batch, matrix) {
    for (const part of batch.parts) this.parts.push(part.applyMatrix4(matrix));
    const v = new THREE.Vector3();
    for (let i = 0; i < batch.positions.length; i += 3) this.positions.push(...v.fromArray(batch.positions, i).applyMatrix4(matrix).toArray());
    this.colors.push(...batch.colors);
  }

  geometry() {
    if (this.positions.length) {
      const panels = new THREE.BufferGeometry();
      panels.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
      panels.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
      if (this.textured) panels.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
      panels.computeVertexNormals();
      this.parts.push(panels);
    }
    const geometry = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    return geometry;
  }
}

// 圓角軟墊：半邊長 a、高 h、圓角 r
function cushion(a, h, r) {
  const g = new THREE.ExtrudeGeometry((() => { const p = new THREE.Shape(), b = a - r, c = r * 0.9; p.moveTo(-b, -b + c); p.quadraticCurveTo(-b, -b, -b + c, -b); p.lineTo(b - c, -b); p.quadraticCurveTo(b, -b, b, -b + c); p.lineTo(b, b - c); p.quadraticCurveTo(b, b, b - c, b); p.lineTo(-b + c, b); p.quadraticCurveTo(-b, b, -b, b - c); p.closePath(); return p; })(), { depth: Math.max(0.002, h - r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 4, curveSegments: 5 });
  return g.rotateX(-Math.PI / 2);
}
function flatShape(points, y = 0, holes = []) {
  const contour = (ring) => ring.map((point) => new THREE.Vector2(point.x, -point.z));
  const outline = new THREE.Shape(contour(points));
  for (const hole of holes) outline.holes.push(new THREE.Path(contour(hole)));
  return new THREE.ShapeGeometry(outline).rotateX(-Math.PI / 2).translate(0, y, 0);
}

function curvedOutline(start, draw) {
  const path = new THREE.Shape();
  path.moveTo(...start);
  draw(path);
  return path.getPoints(40).map(({ x, y }) => new THREE.Vector3(x, 0, y));
}

function soilAndDiamond() {
  const first = BASES[1];
  const second = BASES[2];
  const third = BASES[3];
  const skin = curvedOutline([0, 4.4], (p) => {
    p.bezierCurveTo(3.9, 4.4, 5.9, 2.4, 5.7, -0.9);
    p.quadraticCurveTo(first.x * 0.58, first.z * 0.58, first.x + 3.7, first.z + 1.3);
    p.bezierCurveTo(first.x + 5, first.z - 7, 18, second.z - 5.6, second.x, second.z - 6.1);
    p.bezierCurveTo(-18, second.z - 5.6, third.x - 5, third.z - 7, third.x - 3.7, third.z + 1.3);
    p.quadraticCurveTo(third.x * 0.58, third.z * 0.58, -5.7, -0.9);
    p.bezierCurveTo(-5.9, 2.4, -3.9, 4.4, 0, 4.4);
  });
  const diamond = curvedOutline([0, -6.5], (p) => {
    p.quadraticCurveTo(1.5, -6.5, 3, -8);
    p.lineTo(first.x - 4.7, first.z - 0.3);
    p.quadraticCurveTo(first.x - 3.1, first.z - 1.9, first.x - 4.7, first.z - 3.5);
    p.lineTo(2.6, second.z + 4.1);
    p.quadraticCurveTo(0, second.z + 1.9, -2.6, second.z + 4.1);
    p.lineTo(third.x + 4.7, third.z - 3.5);
    p.quadraticCurveTo(third.x + 3.1, third.z - 1.9, third.x + 4.7, third.z - 0.3);
    p.lineTo(-3, -8);
    p.quadraticCurveTo(-1.5, -6.5, 0, -6.5);
  });
  return { skin, diamond };
}

function makeGrassTexture() {
  const ctx = makeCanvas(1024, 1024);
  const random = randomSequence(45);
  ctx.fillStyle = '#cbd6bd';
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 190; i++) { // 大塊深淺不一，去除塑膠感
    const x = random() * 1024, y = random() * 1024, r = 30 + random() * 110, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = random() < 0.5 ? '35,67,40' : '255,248,200';
    g.addColorStop(0, `rgba(${c},.028)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 52000; i++) { // 草葉筆觸
    const x = random() * 1024, y = random() * 1024, l = 4 + random() * 9, k = random();
    ctx.strokeStyle = k < 0.45 ? 'rgba(24,58,30,.20)' : k < 0.9 ? 'rgba(255,252,206,.20)' : 'rgba(196,170,96,.20)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (random() - 0.5) * 5, y - l); ctx.stroke();
  }
  const texture = canvasTexture(ctx);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 12;
  return texture;
}

// 地面加上世界座標雜訊：草皮有交叉割紋與色差，紅土有耙痕與深淺
const MOW = {
  check: 'float s1 = smoothstep(-.12,.12, sin((g.x+g.y)*.62)), s2 = smoothstep(-.12,.12, sin((g.x-g.y)*.62));',
  stripe: 'float s1 = smoothstep(-.12,.12, sin(g.x*.72)), s2 = .5;',
  ring: 'float s1 = smoothstep(-.12,.12, sin(length(g)*.72)), s2 = .5;',
  fan: 'float s1 = smoothstep(-.1,.1, sin(atan(g.x, 14.-g.y)*34.)), s2 = .5;',
  none: 'float s1 = .5, s2 = .5;',
};
function detailGround(material, kind, mow = 'check') {
  material.onBeforeCompile = (shader) => { shader.uniforms.fineK = FINE;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGround; uniform float fineK;
      float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 g = vGround.xz; float big = gn(g*.17)*.6 + gn(g*.71)*.4; float fw = max(length(fwidth(g)), .0005);
      ${kind === 'grass' ? `${MOW[mow]} diffuseColor.rgb *= .87 + .115*s1 + .115*s2;
        diffuseColor.rgb *= mix(vec3(.94,.97,.89), vec3(1.05,1.03,1.03), big); float nr = clamp(1.-fw*26.,0.,1.)*fineK;
        if (nr > 0.) { vec2 q = mat2(.8,.6,-.6,.8)*g; float t = texture2D(map, q*.43).g, u = texture2D(map, q*.43+vec2(.0035,.002)).g; diffuseColor.rgb *= 1. + ((t-.55)*.5 + (t-u)*.7)*nr; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.13,1.07,.82), smoothstep(.62,.85,t)*.4*nr); }`
    : `diffuseColor.rgb *= mix(vec3(.86,.83,.82), vec3(1.07,1.06,1.04), big); float rake = sin(length(g-vec2(0.,-18.44))*26. + gn(g*1.6)*5.); diffuseColor.rgb *= 1. + rake*.028*clamp(1.-fw*9.,0.,1.); float f = gn(g*38.); float nr = clamp(1.-fw*30.,0.,1.)*fineK; diffuseColor.rgb *= 1. + (f-.5)*.2*nr;
        vec2 hp = g-vec2(0.,-.4), mp = g-vec2(0.,-18.44); float busy = max(smoothstep(3.6,1.2,length(hp)), smoothstep(1.5,.5,length(mp*vec2(1.,.8)-vec2(0.,.35)))); // 本壘與投手板附近：澆過水、踩得比較深
        diffuseColor.rgb *= mix(vec3(1.), vec3(.87,.85,.85), busy*(.65+.35*gn(g*2.3)));
        float md = clamp(1.-fw*12.,0.,1.)*fineK; if (md > 0.) { float a = gn(g*vec2(7.,11.)), b = gn(g*vec2(7.,11.)+vec2(.35,.5)); diffuseColor.rgb *= 1. + (a-b)*(.10+.28*busy)*md; }
        if (nr > 0.) { vec2 q = mat2(.8,.6,-.6,.8)*g*.47; float s1 = texture2D(map, q).g, s2 = texture2D(map, q+vec2(.003,.0025)).g; diffuseColor.rgb *= 1. + ((s1-s2)*1.1 + (s1-.6)*.5)*nr; }`} }`);
  };
  material.customProgramCacheKey = () => 'ground-' + kind + mow;
  return material;
}

// 石灰線：粉末有濃淡，近看會透出底下的紅土
function chalkMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vChalk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvChalk = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vChalk; float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(ch(i), ch(i+vec2(1,0)), f.x), mix(ch(i+vec2(0,1)), ch(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 g = vChalk.xz; float nr = clamp(1.-max(length(fwidth(g)), .0005)*24., 0., 1.); if (nr > 0.) { float a = cn(g*62.)*.6 + cn(g*23.)*.4; if (a < .30*nr) discard; diffuseColor.rgb *= mix(1., .84 + .2*a, nr); } }`);
  };
  m.customProgramCacheKey = () => 'chalk';
  return m;
}

function terrainUV(geometry, size, angle) {
  const positions = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    uv.setXY(i, (x * cos + z * sin) / size, (-x * sin + z * cos) / size);
  }
  return geometry;
}

function makeClayTexture() {
  const ctx = makeCanvas(512, 512);
  const random = randomSequence(820);
  ctx.fillStyle = '#d9cbc2';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 15000; i++) {
    ctx.fillStyle = random() < 0.56 ? 'rgba(106,67,35,.10)' : 'rgba(255,248,226,.16)';
    ctx.fillRect(random() * 512, random() * 512, 1 + random() * 6, 1 + random());
  }
  for (let i = 0; i < 900; i++) { // 小碎石與陰影
    const x = random() * 512, y = random() * 512, r = 0.7 + random() * 1.5;
    ctx.fillStyle = 'rgba(80,44,26,.30)'; ctx.beginPath(); ctx.arc(x + 0.7, y + 0.8, r, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,240,222,.45)'; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, TAU); ctx.fill();
  }
  const texture = canvasTexture(ctx);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 12;
  return texture;
}

function strokeGround(batch, start, end, width, y, color) {
  const tangent = end.clone().sub(start).normalize();
  const offset = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(width / 2);
  const a = start.clone().setY(y);
  const b = end.clone().setY(y);
  batch.quad(a.clone().add(offset), b.clone().add(offset), b.sub(offset), a.sub(offset), color);
}

function groundOutline(batch, points, width, color) {
  for (let i = 0; i < points.length; i++) {
    strokeGround(batch, points[i], points[(i + 1) % points.length], width, 0.014, color);
  }
}

function addField(ctx, theme, outline, angles) {
  const { mesh, building, playing, textures } = ctx;
  const { skin, diamond } = soilAndDiamond();
  const turfMap = makeGrassTexture();
  const clayMap = makeClayTexture();
  textures.add(turfMap).add(clayMap);
  const grass = realmGround(detailGround(new THREE.MeshLambertMaterial({ color: theme.grass, map: turfMap }), 'grass', ctx.look.mow), 0);
  const clay = realmGround(detailGround(new THREE.MeshLambertMaterial({ color: theme.clay, map: clayMap }), 'clay'), 1);
  const track = realmGround(new THREE.MeshLambertMaterial({ color: theme.track, map: clayMap, vertexColors: true }), 1);

  const outerTurf = outline.map((point) => point.clone().multiplyScalar(0.994));
  const warningOutline = [...angles.map((angle) => fencePoint(angle)),
    ...angles.slice().reverse().map((angle) => fencePoint(angle, -4.8))];
  mesh('外野與界外草皮', terrainUV(flatShape(outerTurf, 0, [skin, warningOutline]), 6, 0.29), grass).receiveShadow = true;
  mesh('內野草皮', terrainUV(flatShape(diamond), 6, 0.29), grass).receiveShadow = true;
  mesh('內野紅土', terrainUV(flatShape(skin, 0, [diamond]), 5, 0.3), ctx.look.turf ? grass : clay).receiveShadow = true;
  if (!ctx.look.turf) { // 草皮邊緣：有厚度的草緣和一道土壤陰影，草和土不再像兩張紙拼起來
    const lip = new GeometryBatch(), soil = new THREE.Color(theme.clay).multiplyScalar(0.62).getHex(), leaf = new THREE.Color(theme.grass).multiplyScalar(0.42).getHex(), blade = new THREE.Color(theme.grass).multiplyScalar(0.62).getHex(), rnd = randomSequence(77);
    const edge = (ring, sign) => { const pts = []; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], d = a.distanceTo(b), n = Math.max(1, Math.round(d / 0.45)); if (d < 1e-4) continue; for (let k = 0; k < n; k++) pts.push(a.clone().lerp(b, k / n)); }
      let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.z - b.x * a.z; } const w = Math.sign(area) * sign, N = pts.length, j = pts.map(() => 0.75 + rnd() * 0.5);
      const at = (i, off, y) => { const p = pts[(i + N) % N], a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return new THREE.Vector3(p.x + ((b.z - a.z) / l) * off * w, y, p.z - ((b.x - a.x) / l) * off * w); };
      for (let i = 0; i < N; i++) for (const [o0, y0, o1, y1, c] of [[0.05, 0.004, 0, 0.005, soil], [0, 0.005, -0.03, 0.022, leaf], [-0.03, 0.022, -0.14, 0.003, blade]]) { const k = j[i], m = j[(i + 1) % N], q = [at(i, o0 * k, y0), at(i + 1, o0 * m, y0), at(i + 1, o1 * m, y1), at(i, o1 * k, y1)]; if (w > 0) q.reverse(); lip.quad(...q, c); } };
    if (!ctx.look.soil) edge(diamond, 1); edge(skin, -1);
    mesh('草皮邊緣', lip.geometry(), realmGround(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0)).receiveShadow = true;
  }
  if (ctx.look.soil) mesh('全紅土內野', terrainUV(flatShape(diamond, 0.004), 5, 0.3), clay).receiveShadow = true; // 內野不鋪草
  if (ctx.look.turf) { // 人工草皮：只有本壘與壘包旁挖開鋪土
    const ring = (x, z, r) => samples(36, (i) => new THREE.Vector3(x + Math.sin(i * TAU / 36) * r, 0, z - Math.cos(i * TAU / 36) * r)), pits = [flatShape(ring(0, -0.4, 4), 0.006)];
    for (const [i, { x, z }] of BASES.slice(1).entries()) { const c = new THREE.Vector3(x, 0, z), h = [[-1, 0], [0, 1], [1, 0]][i], n = new THREE.Vector3(h[0], 0, h[1]), m = c.clone().addScaledVector(n, 0.9), t = i === 1 ? 2.5 : 2.3; pits.push(flatShape([[-t, 0], [0, t], [t, 0], [0, -t]].map(([a, b]) => new THREE.Vector3(m.x + a * 1.2, 0, m.z + b * 1.2)), 0.006)); }
    for (const [i, g] of pits.entries()) mesh('滑壘區 ' + i, terrainUV(g, 5, 0.3), clay).receiveShadow = true;
  }

  const warning = new GeometryBatch({ textured: true });
  const edges = [-4.8, -4.57, -3.95, -0.17, 0];
  const bands = [0x956855, 0xebc1a0, 0xffffff, 0xc69378];
  for (let i = 0; i < angles.length - 1; i++) {
    const a = angles[i];
    const b = angles[i + 1];
    for (let lane = 0; lane < bands.length; lane++) {
      const inner = edges[lane];
      const outer = edges[lane + 1];
      const points = [fencePoint(a, inner), fencePoint(b, inner), fencePoint(b, outer), fencePoint(a, outer)];
      warning.quad(...points, bands[lane], points.map(({ x, z }) => [x / 7, z / 7]));
    }
  }
  mesh('外野紅土警戒區', warning.geometry(), track);

  // A circular clay slope ends at ground level, with a flat shelf for the pitching rubber.
  const mound = new GeometryBatch({ textured: true });
  const rings = [[0.001, MOUND.y], [0.58, MOUND.y], [1.16, MOUND.y * 0.86],
    [1.85, MOUND.y * 0.48], [2.46, MOUND.y * 0.12], [2.83, 0]];
  const moundPoint = (ring, angle) => polar(angle, ring[0], ring[1]).add(new THREE.Vector3(MOUND.x, 0, MOUND.z));
  for (let row = 0; row < rings.length - 1; row++) {
    for (let i = 0; i < 40; i++) {
      const a = i * TAU / 40;
      const b = (i + 1) * TAU / 40;
      const points = [moundPoint(rings[row], a), moundPoint(rings[row], b),
        moundPoint(rings[row + 1], b), moundPoint(rings[row + 1], a)];
      mound.quad(...points, 0xffffff, points.map(({ x, z }) => [x / 8, z / 8]));
    }
  }
  const cap = flatShape(samples(40, (i) => moundPoint([0.001, 0], i * TAU / 40)), MOUND.y);
  mound.add(terrainUV(cap, 8, 0), 0xffffff);
  const hill = mesh('投手丘', mound.geometry(), clay);
  hill.receiveShadow = true;
  hill.castShadow = true;

  const bases = new GeometryBatch();
  for (const { x, z } of BASES.slice(1)) {
    // 壘包：邊角圓滑、上緣微收，方向和壘線平行；四周一圈深色底座
    bases.add(cushion(0.2, 0.1, 0.035).rotateY(Math.PI / 4).translate(x, 0, z), CHALK); bases.add(cushion(0.212, 0.022, 0.01).rotateY(Math.PI / 4).translate(x, 0, z), 0xb9b2a2);
  }
  const plate = [[0, 0], [0.216, -0.216], [0.216, -0.432], [-0.216, -0.432], [-0.216, -0.216]];
  bases.add(flatShape(plate.map(([x, z]) => new THREE.Vector3(x, 0, z)), 0.019), CHALK);
  bases.box(MOUND.x, MOUND.y + 0.01, MOUND.z, 0.61, 0.02, 0.15, CHALK);
  const bags = mesh('壘包、本壘板與投手板', bases.geometry(), ctx.lambert);
  bags.castShadow = true;

  for (const sign of [-1, 1]) {
    const foul = sign * FOUL_ANGLE;
    const endOfSkin = polar(foul, Math.hypot(BASES[1].x, BASES[1].z) + 1.8);
    strokeGround(playing, new THREE.Vector3(sign * 0.25, 0, -0.25), endOfSkin, 0.091, 0.019, CHALK);
    strokeGround(building, endOfSkin, fencePoint(foul, -0.1), 0.091, 0.019, CHALK);
    const box = (left, right, near, far) => [[left, near], [right, near], [right, far], [left, far]]
      .map(([x, z]) => new THREE.Vector3(x * sign, 0, z));
    groundOutline(playing, box(0.36, 1.58, 0.72, -1.14), 0.053, CHALK);
    for (const p of [[20, -13], [8, 1.4]]) {
      const a = new THREE.Vector3(p[0] * sign, 0, p[1]);
      const b = a.clone().add(new THREE.Vector3(4.8 * sign, 0, -4.8));
      const c = b.clone().add(new THREE.Vector3(1.25 * sign, 0, 1.25));
      strokeGround(building, a, b, 0.08, 0.015, CHALK);
      strokeGround(building, b, c, 0.08, 0.015, CHALK);
    }
  }
  groundOutline(playing, [new THREE.Vector3(-0.55, 0, 0.74), new THREE.Vector3(0.55, 0, 0.74),
    new THREE.Vector3(0.55, 0, 2.17), new THREE.Vector3(-0.55, 0, 2.17)], 0.052, CHALK);

  const bowlCenter = new THREE.Vector3(0, 0, -45);
  const plaza = outline.map((point) => point.clone().addScaledVector(point.clone().sub(bowlCenter).normalize(), 21));
  building.add(flatShape(plaza, -0.012), theme.apron);
}

const WALL_ADS = [
  ['山雀便當', '吃飽才有力氣揮棒', '#a03d35', '#ffe6ae', 'sun'],
  ['滾滾洗衣', '再猛的滑壘也洗得掉', '#286682', '#d6f2f1', 'wave'],
  ['好球豆花', '甜在好球帶', '#855044', '#fff0cb', 'ball'],
  ['海風冰室', '兩出局也要透心涼', '#326b5d', '#fff0b2', 'wave'],
  ['月球米行', '粒粒打上月球', '#2d4d70', '#ffd888', 'sun'],
  ['飛毛腿修鞋', '盜壘也能踩穩', '#9b4f38', '#fff2ca', 'ball'],
  ['三振理髮廳', '俐落三下就出局', '#5b5540', '#f9e4b8', 'ball'],
  ['角落蘇打', '氣泡直衝外野', '#3a6179', '#fedeab', 'wave'],
];

function adTexture() {
  const ctx = makeCanvas(2048, 512);
  WALL_ADS.forEach(([title, copy, background, ink, icon], index) => {
    ctx.save();
    ctx.translate((index % 4) * 512, Math.floor(index / 4) * 256);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(15, 15, 482, 226);
    ctx.lineWidth = 7;
    ctx.beginPath();
    if (icon === 'wave') {
      ctx.moveTo(30, 120);
      ctx.bezierCurveTo(53, 76, 78, 164, 105, 112);
      ctx.moveTo(30, 139);
      ctx.bezierCurveTo(53, 95, 78, 183, 105, 131);
    } else {
      ctx.arc(68, 118, 30, 0, TAU);
      if (icon === 'ball') {
        ctx.moveTo(45, 99);
        ctx.quadraticCurveTo(71, 115, 45, 137);
        ctx.moveTo(91, 99);
        ctx.quadraticCurveTo(65, 115, 91, 137);
      } else {
        ctx.moveTo(68, 81);
        ctx.lineTo(68, 62);
        ctx.moveTo(68, 155);
        ctx.lineTo(68, 174);
        ctx.moveTo(31, 118);
        ctx.lineTo(18, 118);
        ctx.moveTo(105, 118);
        ctx.lineTo(118, 118);
      }
    }
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.textBaseline = 'middle';
    ctx.font = `900 63px ${FONT}`;
    ctx.fillText(title, 136, 102, 346);
    ctx.font = `600 33px ${FONT}`;
    ctx.fillText(copy, 140, 172, 332);
    ctx.restore();
  });
  return canvasTexture(ctx);
}

function addFence(ctx, theme, angles) {
  const { building, accents, mesh, textures } = ctx;
  for (let i = 0; i < angles.length - 1; i++) {
    const angle = angles[i];
    const next = angles[i + 1];
    const a = fencePoint(angle);
    const b = fencePoint(next);
    const aBack = fencePoint(angle, 0.35);
    const bBack = fencePoint(next, 0.35);
    const FENCE_H = fenceH((angle + next) / 2), before = i ? fenceH((angles[i - 1] + angle) / 2) : FENCE_H;
    if (before !== FENCE_H) building.quad(a.clone().setY(Math.min(before, FENCE_H)), aBack.clone().setY(Math.min(before, FENCE_H)), aBack.clone().setY(Math.max(before, FENCE_H)), a.clone().setY(Math.max(before, FENCE_H)), tint(theme.wall, 0.8)), building.quad(aBack.clone().setY(Math.min(before, FENCE_H)), a.clone().setY(Math.min(before, FENCE_H)), a.clone().setY(Math.max(before, FENCE_H)), aBack.clone().setY(Math.max(before, FENCE_H)), tint(theme.wall, 0.8));
    const face = (low, high, color) => building.quad(a.clone().setY(low), b.clone().setY(low),
      b.clone().setY(high), a.clone().setY(high), color);
    face(0, 0.27, tint(theme.wall, 0.65));
    face(0.27, FENCE_H - 0.13, tint(theme.wall, i % 3 === 0 ? 0.93 : 1.03));
    if (i % 2 === 0 && !['ivy', 'wood'].includes(ctx.look.style)) { // 護墊的直向接縫：一道暗縫加一道受光邊
      const e = b.clone().sub(a).normalize(), f0 = fencePoint(angle, -0.012), seam = (o, w, c) => { const p = f0.clone().addScaledVector(e, o), q = p.clone().addScaledVector(e, w); building.quad(p.clone().setY(0.27), q.clone().setY(0.27), q.clone().setY(FENCE_H - 0.13), p.clone().setY(FENCE_H - 0.13), c); };
      seam(0, 0.05, tint(theme.wall, 0.62)); seam(0.05, 0.035, tint(theme.wall, 1.22));
    }
    accents.quad(a.clone().setY(FENCE_H - 0.13), b.clone().setY(FENCE_H - 0.13),
      b.clone().setY(FENCE_H), a.clone().setY(FENCE_H), FOUL_YELLOW);
    accents.quad(a.clone().setY(FENCE_H), b.clone().setY(FENCE_H),
      bBack.clone().setY(FENCE_H), aBack.clone().setY(FENCE_H), FOUL_YELLOW);
    building.quad(bBack, aBack, aBack.clone().setY(FENCE_H), bBack.clone().setY(FENCE_H), theme.wall);
  }

  const plain = ['ivy', 'tall', 'wood'].includes(ctx.look.style), ads = new GeometryBatch({ textured: true });
  const centers = [-0.675, -0.515, -0.354, -0.192, 0.192, 0.354, 0.515, 0.675];
  for (const [i, center] of centers.entries()) {
    if (plain && !(ctx.look.style === 'tall' && center > 0.1)) continue;
    const u0 = (i % 4) / 4 + 0.001;
    const v0 = 1 - (Math.floor(i / 4) + 1) / 2 + 0.003;
    const u1 = u0 + 0.248;
    const v1 = v0 + 0.494;
    const left = Math.round((center - 0.062 + FOUL_ANGLE) * FENCE_SEGMENTS / (2 * FOUL_ANGLE));
    const right = left + 6;
    for (let j = left; j < right; j++) {
      const a = fencePoint(angles[j], -0.06, 0.5);
      const b = fencePoint(angles[j + 1], -0.06, 0.5);
      const u = THREE.MathUtils.lerp(u0, u1, (j - left) / (right - left));
      const uNext = THREE.MathUtils.lerp(u0, u1, (j + 1 - left) / (right - left));
      const top = Math.min(3.2, fenceH(center)) - 0.36;
      ads.quad(a, b, b.clone().setY(top), a.clone().setY(top),
        0xffffff, [[u, v0], [uNext, v0], [uNext, v1], [u, v1]]);
    }
  }
  const map = adTexture();
  textures.add(map);
  if (ads.positions.length) mesh('外野牆廣告', ads.geometry(), new THREE.MeshLambertMaterial({ map }));

  for (const sign of [-1, 1]) {
    const tip = fencePoint(sign * FOUL_ANGLE);
    accents.add(new THREE.CylinderGeometry(0.14, 0.18, 14.5, 8).translate(tip.x, 7.25, tip.z), FOUL_YELLOW);
    const side = tip.clone().multiplyScalar(1.009);
    accents.beam(side.clone().setY(4.2), side.clone().setY(12.1), 0.08, FOUL_YELLOW);
    for (let y = 4.2; y <= 12.2; y += 0.8) {
      accents.beam(tip.clone().setY(y), side.clone().setY(y), 0.08, FOUL_YELLOW);
    }
  }
}

function sectionEnds(angles) {
  const outfield = angles.filter((_, i) => i % 3 === 0).map((angle) => fencePoint(angle, 8.8));
  const right = [[74, -65], [69, -56], [62, -48], [55, -40], [48, -32], [42, -24],
    [37, -16], [33, -8], [29, 0], [25, 8], [20, 14.6], [14, 19], [7, 21], [0, 21.8]];
  const left = right.slice(0, -1).reverse().map(([x, z]) => [-x, z]);
  return [...outfield, ...[...right, ...left].map(([x, z]) => new THREE.Vector3(x, 0, z))];
}

// 啦啦隊舞台：一、三壘側看台前三排，休息區後上方。座標：沿看台 lat、往看台上方 depth
export const STAGE = { x: 35, z: -12, nx: 0.8944, nz: 0.4472, y: 2.38, floor: 1.25, tread: 0.88, rise: 0.51 };
const nearStage = p => Math.hypot(Math.abs(p.x) - STAGE.x, p.z - STAGE.z);
const OUT = 24; // 前 24 段是外野
function addGrandstands(ctx, theme, outline, random, palettes) {
  const { building, accents } = ctx;
  const fans = Array.from({ length: 6 }, () => []);
  const tiers = [
    { offset: 0, floor: 1.25, rows: 7, tread: 0.88, rise: 0.51 },
    { offset: 9.1, floor: 7.6, rows: 7, tread: 0.88, rise: 0.57 },
  ];
  const stepsDark = tint(theme.steps, 0.69);
  const rail = tint(theme.trim, 0.82);
  const makePoint = (point, normal, offset, y) => point.clone().addScaledVector(normal, offset).setY(y);
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i];
    const q = outline[(i + 1) % outline.length];
    const previous = outline[(i + outline.length - 1) % outline.length];
    const after = outline[(i + 2) % outline.length];
    const outward = (a, b) => new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
    const normal = outward(p, q);
    const pNormal = normal.clone().add(outward(previous, p)).normalize();
    const qNormal = normal.clone().add(outward(q, after)).normalize();
    pNormal.divideScalar(pNormal.dot(normal));
    qNormal.divideScalar(qNormal.dot(normal));
    const section = (offset, y) => [makePoint(p, pNormal, offset, y), makePoint(q, qNormal, offset, y)];
    const seats = theme.seats[Math.floor(i / 3) % theme.seats.length];
    const seatingGap = i % 4 === 0 ? 0.15 : 0.095;
    const bucket = fans[Math.floor(i * fans.length / outline.length)];
    const outer = i < OUT ? (i + 0.5) * 3.75 - 45 : null, deck = deckAt(ctx.id, outer);
    if (deck === 'none') continue;
    if (deck === 'lawn') { lawnDeck(ctx, theme, p, q, normal, random, bucket, Math.atan2(-normal.x, -normal.z)); continue; }

    const mid = p.clone().lerp(q, 0.5), stage = nearStage(mid) < 1, close = nearStage(mid) < 20;
    if (stage) {
      const [main, , bright] = palettes[mid.x > 0 ? 0 : 1], turn = Math.atan2(p.z - q.z, q.x - p.x), at = (lat, depth, y) => mid.clone().addScaledVector(q.clone().sub(p).normalize(), lat).addScaledVector(normal, depth).setY(y);
      const c = at(0, 1.15, 0); building.box(c.x, 1.55, c.z, 7.6, 1.5, 3, main, turn); building.box(c.x, STAGE.y - 0.05, c.z, 7.8, 0.1, 3.16, 0xc9a878, turn);
      const f = at(0, -0.38, 0); building.box(f.x, 2.12, f.z, 7.62, 0.16, 0.06, bright, turn); building.box(f.x, 1.02, f.z, 7.62, 0.12, 0.06, bright, turn);
      for (const s of [-1, 1]) { const d = at(s * 3.32, 2, 0); building.add(new THREE.CylinderGeometry(0.36, 0.36, 0.62, 20).translate(d.x, STAGE.y + 0.33, d.z), main); building.add(new THREE.CylinderGeometry(0.375, 0.375, 0.05, 20).translate(d.x, STAGE.y + 0.66, d.z), 0xf3ead6); building.add(new THREE.CylinderGeometry(0.385, 0.385, 0.06, 20).translate(d.x, STAGE.y + 0.55, d.z), bright); }
    }
    for (const tier of tiers) {
      if ((deck === 'low' && tier === tiers[1]) || (deck === 'high' && tier === tiers[0])) continue;
      const { offset, floor, rows, tread, rise } = tier;
      const [front, frontEnd] = section(offset, floor);
      const [back, backEnd] = section(offset + rows * tread + 0.75, floor + (rows - 1) * rise);
      const [fasciaA, fasciaB] = section(offset - 0.21, floor - 0.42);
      building.quad(fasciaA, fasciaB, frontEnd, front, theme.trim);
      building.quad(front.clone().setY(floor - 0.37), frontEnd.clone().setY(floor - 0.37),
        frontEnd.clone().setY(floor + 0.38), front.clone().setY(floor + 0.38), theme.facade);
      const [railA, railB] = section(offset - 0.12, floor + 0.65);
      building.beam(railA, railB, 0.065, rail);
      for (const amount of [0, 0.5]) {
        const top = railA.clone().lerp(railB, amount);
        building.beam(top.clone().setY(floor + 0.26), top, 0.062, rail);
      }
      for (let row = 0; row < rows; row++) {
        const y = floor + row * rise;
        const depth = offset + row * tread;
        const [a, b] = section(depth, y);
        const [c, d] = section(depth + tread, y);
        building.quad(a, b, d, c, theme.steps);
        if (row < rows - 1) {
          building.quad(c, d, d.clone().addScaledVector(UP, rise), c.clone().addScaledVector(UP, rise), stepsDark);
        }

        if (stage && tier === tiers[0] && row < 3) continue;
        const [seatA, seatB] = section(depth + 0.63, y + 0.28);
        const start = seatA.clone().lerp(seatB, seatingGap);
        const end = seatA.clone().lerp(seatB, 1 - seatingGap);
        const seatFront = start.clone().addScaledVector(normal, -0.18).setY(y + 0.24);
        const seatFrontEnd = end.clone().addScaledVector(normal, -0.18).setY(y + 0.24);
        const seatBack = start.clone().addScaledVector(normal, 0.17).setY(y + 0.24);
        const seatBackEnd = end.clone().addScaledVector(normal, 0.17).setY(y + 0.24);
        building.quad(seatFront, seatFrontEnd, seatBackEnd, seatBack, tint(seats, 1.08));
        building.quad(seatFront.clone().setY(y + 0.08), seatFrontEnd.clone().setY(y + 0.08), seatFrontEnd, seatFront, seats);
        building.quad(seatBack, seatBackEnd, seatBackEnd.clone().setY(y + 0.43), seatBack.clone().setY(y + 0.43), seats);

        const crowdSeats = 6;
        for (let seat = 0; seat < crowdSeats; seat++) {
          const edge = stage && tier === tiers[0] && seat % 5 === 0; if (random() < 0.13 && !edge) continue;
          const fraction = (seat + 0.5 + (random() - 0.5) * 0.38) / crowdSeats;
          const fan = start.clone().lerp(end, fraction).addScaledVector(normal, -0.18 + random() * 0.1);
          const detail = close && tier === tiers[0] ? nearStage(fan) < 8.5 ? 2 : 1 : 0; bucket.push({ fan, yaw: Math.atan2(-normal.x, -normal.z), size: 1, aisle: edge, detail });
        }
      }
      const [walkA, walkB] = section(offset + rows * tread, back.y);
      building.quad(walkA, walkB, backEnd, back, theme.steps);
      const soffit = tier === tiers[0] ? 0.02 : 5.28;
      building.quad(back, backEnd, backEnd.clone().setY(soffit), back.clone().setY(soffit), theme.facade);
      building.slab(back, backEnd, back.y + 0.15, 0.3, 0.35, theme.trim);
    }

    if (deck === 'low') continue;
    deckTrim(ctx, ctx.id, theme, section, mid, outer == null);
    const [concourseA, concourseB] = section(8.87, 5.53);
    const [concourseC, concourseD] = section(15.7, 5.53);
    building.quad(concourseA, concourseB, concourseD, concourseC, theme.steps);
    building.slab(concourseA, concourseB, 6.38, 0.29, 0.31, theme.trim);
    const [archA, archB] = section(6.7, 0);
    const width = archA.distanceTo(archB);
    const yaw = Math.atan2(archA.z - archB.z, archB.x - archA.x);
    const center = archA.clone().lerp(archB, 0.5);
    // Piers and recessed, stepped openings give the concourse a readable facade.
    building.slab(archA, archB, 1.86, 3.72, 0.54, theme.facade);
    const portal = center.clone().addScaledVector(normal, -0.288);
    building.box(portal.x, 1.04, portal.z, width * 0.49, 2.08, 0.08, tint(theme.facade, 0.23), yaw);
    building.box(portal.x, 2.14, portal.z, width * 0.38, 0.36, 0.09, tint(theme.facade, 0.23), yaw);
    building.box(portal.x, 2.43, portal.z, width * 0.22, 0.23, 0.1, tint(theme.facade, 0.23), yaw);
    building.slab(archA, archB, 3.65, 0.2, 0.65, theme.trim);
    const column = p.clone().lerp(q, 0.05).addScaledVector(normal, 8.55);
    building.box(column.x, 3.04, column.z, 0.5, 6.08, 0.54, theme.trim, yaw);
    if (i % 2 === 0) {
      const light = concourseA.clone().lerp(concourseB, 0.52).addScaledVector(normal, 0.16);
      accents.box(light.x, 6.9, light.z, 1.26, 0.15, 0.25, 0xffe2ae, yaw);
    }
  }
  return fans;
}

function addBackstop(ctx, theme) {
  const net = new GeometryBatch({ textured: true });
  const posts = samples(9, (i) => {
    const x = (i - 4) * 3.45;
    return new THREE.Vector3(x, 0, 17.7 - Math.abs(x) * 0.048);
  });
  const height = 7.85;
  for (const post of posts) {
    ctx.building.beam(post, post.clone().setY(height), 0.075, theme.wall);
  }
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i];
    const b = posts[i + 1];
    const topA = a.clone().setY(height);
    const topB = b.clone().setY(height);
    ctx.building.beam(topA, topB, 0.055, theme.wall);
    net.quad(b, a, topA, topB, 0xffffff, [[1, 0], [0, 0], [0, 2.25], [1, 2.25]]);
  }
  const canvas = makeCanvas(128, 128);
  canvas.strokeStyle = '#3b5157';
  canvas.lineWidth = 1.2;
  canvas.beginPath();
  for (let i = -128; i <= 256; i += 16) {
    canvas.moveTo(i, 0);
    canvas.lineTo(i + 128, 128);
    canvas.moveTo(i, 0);
    canvas.lineTo(i - 128, 128);
  }
  canvas.stroke();
  const map = canvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  ctx.textures.add(map);
  ctx.mesh('本壘後方護網', net.geometry(), new THREE.MeshBasicMaterial({
    map, opacity: NET_OPACITY, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
  }));
}

function teamPalette(colors, fallback) {
  return [colors?.p ?? fallback[0], colors?.s ?? fallback[1], colors?.a ?? fallback[2]].map((color) => {
    // 純黑屋頂在畫面上會變成一塊空洞，提亮成深灰
    const c = new THREE.Color(color), hsl = c.getHSL({});
    return hsl.l < 0.09 ? c.setHSL(hsl.h || 0.58, Math.min(hsl.s, 0.4), 0.09) : c;
  });
}

function addTeamAreas(ctx, theme, palettes) {
  for (const side of [-1, 1]) {
    const [primary, secondary, accent] = palettes[side === 1 ? 0 : 1];
    const wall = tint(theme.wall, 0.62);
    const dugout = (x, y, z) => new THREE.Vector3(x * side, y, z);
    const a = dugout(18, 0, -9.2);
    const b = dugout(28.5, 0, -19.7);
    const inset = new THREE.Vector3(side, 0, 1).normalize();
    const shifted = (point, offset, y) => point.clone().addScaledVector(inset, offset).setY(y);
    const aBack = shifted(a, 4, 0);
    const bBack = shifted(b, 4, 0);
    const midpoint = a.clone().lerp(b, 0.5);
    const yaw = Math.atan2(a.z - b.z, b.x - a.x);
    const length = a.distanceTo(b);
    ctx.building.slab(aBack, bBack, 1.2, 2.4, 0.28, wall);
    ctx.building.slab(a, aBack, 1.02, 2.04, 0.19, primary);
    ctx.building.slab(b, bBack, 1.02, 2.04, 0.19, primary);
    const roof = shifted(midpoint, 1.91, 0);
    ctx.building.box(roof.x, 2.5, roof.z, length + 0.88, 0.25, 4.55, theme.trim, yaw);
    ctx.building.box(roof.x, 2.67, roof.z, length + 0.63, 0.14, 4.36, secondary, yaw);
    ctx.building.slab(a, b, 2.42, 0.22, 0.22, primary);
    ctx.accents.slab(a, b, 2.55, 0.065, 0.32, accent);
    const bench = shifted(midpoint, 3.28, 0);
    ctx.building.box(bench.x, 0.49, bench.z, length - 1.85, 0.22, 0.76, theme.trim, yaw);
    ctx.building.box(bench.x, 0.36, bench.z, length - 2.5, 0.28, 0.5, theme.facade, yaw);
    const floor = shifted(midpoint, 2.05, 0);
    ctx.building.box(floor.x, -0.035, floor.z, length + 0.14, 0.092, 4.15, tint(theme.steps, 0.7), yaw);
    for (const fraction of [0.025, 0.33, 0.67, 0.975]) {
      const post = a.clone().lerp(b, fraction);
      ctx.building.beam(post, post.clone().setY(2.4), 0.12, wall);
    }
    const pt = (f, off, y = 0) => shifted(a.clone().lerp(b, f), off, y), dark = tint(wall, 0.72), line = (f0, f1, off, y, h, d, c) => ctx.building.slab(pt(f0, off), pt(f1, off), y, h, d, c);
    // 屋頂的壓條與收邊、背牆的壁柱與隊色帶（從場邊鏡頭看得到背面）
    for (let i = 0; i <= 8; i++) { const f = 0.01 + (i / 8) * 0.98; ctx.building.beam(pt(f, -0.2, 2.755), pt(f, 4.05, 2.755), 0.09, tint(secondary, 0.88), 0.05); }
    for (let i = 0; i <= 6; i++) ctx.building.beam(pt(i / 6, 4.17, 0), pt(i / 6, 4.17, 2.38), 0.2, dark, 0.12);
    line(0, 1, 4.16, 0.2, 0.4, 0.1, dark); line(0, 1, 4.16, 1.72, 0.3, 0.06, primary); line(0, 1, 4.16, 1.5, 0.05, 0.07, accent); line(0, 1, 4.16, 2.3, 0.12, 0.12, dark);
    for (const e of [a, b]) { const eb = shifted(e, 4, 0), o = e.clone().sub(midpoint).setY(0).normalize().multiplyScalar(0.1), p = e.clone().add(o), q = eb.clone().add(o); for (const [y, h, c] of [[0.13, 0.26, dark], [1.66, 0.1, accent], [1.8, 0.05, 0xf4efe2]]) ctx.building.slab(p, q, y, h, 0.04, c); } // 側牆踢腳與隊色飾條
    // 裡面：隊色背板、頭盔架、球棒架、飲水桶
    line(0.02, 0.98, 3.83, 1.2, 1.9, 0.03, tint(primary, 0.8)); line(0.06, 0.94, 3.68, 1.5, 0.045, 0.32, tint(theme.trim, 0.8));
    for (let i = 0; i < 10; i++) { const h = pt(0.1 + i * 0.088, 3.68); ctx.building.add(new THREE.SphereGeometry(0.135, 14, 8, 0, TAU, 0, Math.PI * 0.56).translate(h.x, 1.55, h.z), primary); ctx.building.box(h.x - inset.x * 0.13, 1.56, h.z - inset.z * 0.13, 0.17, 0.02, 0.1, secondary, yaw); }
    for (let i = 0; i < 9; i++) { const f = 0.035 + i * 0.011, c = [0x2b2622, 0xb98a55, 0x7d4a2a][i % 3]; ctx.building.beam(pt(f, 0.72, 0.1), pt(f, 0.86, 0.78), 0.055, c); ctx.building.beam(pt(f, 0.86, 0.78), pt(f, 0.91, 1.02), 0.03, c); }
    line(0.028, 0.13, 0.94, 0.62, 0.07, 0.07, dark); const jug = pt(0.94, 1.1); ctx.building.add(new THREE.CylinderGeometry(0.2, 0.18, 0.46, 18).translate(jug.x, 0.78, jug.z), 0xe08a3c); ctx.building.add(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 18).translate(jug.x, 1.04, jug.z), 0xf4efe2); ctx.building.box(jug.x, 0.28, jug.z, 0.5, 0.54, 0.5, dark, yaw);
    // 前緣護欄：上下兩根橫桿、中間細柱，頂端包護墊
    for (const [f0, f1] of [[0.06, 0.31], [0.69, 0.94]]) { line(f0, f1, 0, 0.12, 0.05, 0.05, dark); for (let i = 0; i <= 6; i++) { const f = f0 + (f1 - f0) * (i / 6); ctx.building.beam(pt(f, 0, 0), pt(f, 0, 0.84), 0.035, dark); } line(f0, f1, 0, 0.93, 0.1, 0.17, tint(primary, 1.12)); }
    ctx.building.slab(a.clone().lerp(b, 0.06), a.clone().lerp(b, 0.31), 0.86, 0.085, 0.095, primary);
    ctx.building.slab(a.clone().lerp(b, 0.69), a.clone().lerp(b, 0.94), 0.86, 0.085, 0.095, primary);

    const bullpen = (along, across, y = 0) => dugout(58 + (along + across) * 0.7071, y,
      -56 + (across - along) * 0.7071);
    const corners = [bullpen(-7.9, -1.3), bullpen(7.9, -1.3), bullpen(7.9, 5.5), bullpen(-7.9, 5.5)];
    ctx.building.add(flatShape(corners, 0.013), theme.track);
    for (const [index, p] of corners.entries()) {
      const q = corners[(index + 1) % corners.length];
      ctx.building.slab(p, q, 0.25, 0.5, 0.16, wall);
      ctx.accents.slab(p, q, 0.54, 0.08, 0.18, accent);
    }
    for (const lane of [0.8, 3.2]) {
      const hill = bullpen(-4, lane);
      ctx.building.add(new THREE.CylinderGeometry(0.58, 1.07, 0.16, 18).translate(hill.x, 0.08, hill.z), theme.clay);
      ctx.building.box(hill.x, 0.171, hill.z, 0.19, 0.025, 0.49, CHALK, side * FOUL_ANGLE);
      const line = bullpen(5.1, lane);
      strokeGround(ctx.building, line, bullpen(5.73, lane), 0.065, 0.025, CHALK);
    }
  }
}

function addTowers(ctx, theme, locations) {
  for (const [x, z, height] of locations) {
    const front = new THREE.Vector3(-x, 0, -34 - z).normalize();
    const across = new THREE.Vector3(front.z, 0, -front.x);
    const yaw = Math.atan2(front.x, front.z);
    const at = (offset, y, depth = 0) => new THREE.Vector3(x, y, z)
      .addScaledVector(across, offset).addScaledVector(front, depth);
    const frame = tint(theme.facade, 0.65);
    ctx.building.box(x, 0.54, z, 3.45, 1.08, 3.35, theme.steps, yaw);
    for (const side of [-1, 1]) {
      ctx.building.beam(at(side * 1.35, 0.4), at(side * 0.66, height - 1.15), 0.23, theme.trim);
    }
    for (let y = 2.2, row = 0; y < height - 4; y += 3.6, row++) {
      const sign = row % 2 ? 1 : -1;
      const width = 1.35 - 0.69 * y / height;
      ctx.building.beam(at(-width, y), at(width, y), 0.11, frame);
      ctx.building.beam(at(sign * width, y), at(-sign * (width - 0.07), y + 3.6), 0.13, frame);
    }
    ctx.building.box(x, height, z, 6.14, 3.14, 0.72, frame, yaw);
    for (let i = 0; i < 15; i++) {
      const lamp = at((i % 5 - 2) * 1.13, height + (Math.floor(i / 5) - 1) * 0.88, 0.39);
      ctx.accents.box(lamp.x, lamp.y, lamp.z, 0.91, 0.63, 0.13, i % 3 ? 0xfff1cf : 0xc8e6f5, yaw);
    }
    ctx.accents.box(x, height + 1.69, z, 0.22, 0.22, 0.22, 0xed795e);
  }
}

function addScoreboard(main, theme, palettes, names) {
  const [turn, back, size] = main.look.board || [0, 5.2, 1], spot = fencePoint(turn * Math.PI / 180, back), place = new THREE.Matrix4().compose(spot, new THREE.Quaternion().setFromAxisAngle(UP, -turn * Math.PI / 180), new THREE.Vector3(size, size, size));
  const ctx = { ...main, building: new GeometryBatch(), accents: new GeometryBatch() }, center = new THREE.Vector3();
  const screenY = 13.8;
  const charcoal = 0x20373a;
  for (const x of [-11, 11]) {
    ctx.building.box(x, 9.4, center.z - 0.43, 0.78, 18.8, 1.75, theme.facade);
    ctx.building.box(x, 9.7, center.z + 0.47, 0.27, 18, 0.2, theme.trim);
  }
  ctx.building.box(0, 3.18, center.z - 0.4, 20.8, 6.36, 0.54, tint(theme.wall, 0.56));
  for (let i = -12; i <= 12; i++) {
    ctx.building.box(i * 0.82, 3.14, center.z - 0.06, 0.083, 5.98, 0.19, tint(theme.wall, 0.82));
  }
  ctx.building.box(0, screenY, center.z - 0.28, 28.15, 13.3, 1.33, charcoal);
  ctx.building.box(0, screenY, center.z + 0.37, 27.5, 12.73, 0.36, theme.trim);
  ctx.building.box(0, screenY, center.z + 0.58, 26.46, 11.94, 0.18, charcoal);
  ctx.accents.box(0, 20.22, center.z + 0.33, 28.35, 0.21, 0.69, FOUL_YELLOW);
  ctx.accents.box(0, 7.44, center.z + 0.47, 28.1, 0.16, 0.43, theme.trim);

  const screen = makeCanvas(1024, 464);
  const map = canvasTexture(screen);
  map.anisotropy = 2;
  ctx.textures.add(map);
  main.building.merge(ctx.building, place); main.accents.merge(ctx.accents, place);
  const geometry = new THREE.PlaneGeometry(25.9, 11.74).translate(0, screenY, center.z + 0.692).applyMatrix4(place);
  ctx.mesh('中外野電子記分板', geometry, new THREE.MeshBasicMaterial({ map, toneMapped: false }));

  let score = { away: 0, home: 0, inning: 1, half: 'top', awayName: names[1], homeName: names[0], outs: 0 };
  let previousKey;
  function setScoreboard(change = {}) {
    score = { ...score, ...change };
    const bottom = ['bottom', 'bot', '下', '下半', '下半局', 1].includes(score.half);
    const inning = Math.max(1, Math.trunc(Number(score.inning) || 1));
    const outs = THREE.MathUtils.clamp(Math.trunc(Number(score.outs) || 0), 0, 3);
    const awayName = String(score.awayName || '客隊');
    const homeName = String(score.homeName || '主隊');
    const away = String(score.away ?? 0);
    const home = String(score.home ?? 0);
    const key = JSON.stringify([awayName, homeName, away, home, inning, bottom, outs]);
    if (key === previousKey) return;
    previousKey = key;

    screen.fillStyle = '#10272a';
    screen.fillRect(0, 0, 1024, 464);
    screen.fillStyle = '#223f40';
    screen.fillRect(0, 0, 1024, 108);
    screen.fillStyle = '#e8bd68';
    screen.fillRect(31, 103, 962, 4);
    screen.textBaseline = 'middle';
    screen.font = `900 53px ${FONT}`;
    screen.fillStyle = '#fff0ce';
    screen.fillText(theme.name, 43, 55, 535);
    screen.textAlign = 'right';
    screen.font = `700 35px ${FONT}`;
    screen.fillText('中外野記分板', 972, 58, 275);
    screen.font = `800 31px ${FONT}`;
    screen.fillText('得分', 671, 143);
    screen.textAlign = 'left';
    screen.fillStyle = '#3e5854';
    screen.fillRect(707, 132, 3, 302);

    for (const [index, label, value] of [[0, awayName, away], [1, homeName, home]]) {
      const y = 178 + index * 129;
      screen.fillStyle = '#1b3434';
      screen.fillRect(30, y, 650, 107);
      screen.fillStyle = palettes[1 - index][0].getStyle();
      screen.fillRect(30, y, 13, 107);
      screen.fillStyle = '#fff0d5';
      screen.font = `900 55px ${FONT}`;
      screen.fillText(label, 60, y + 54, 475);
      screen.textAlign = 'right';
      screen.fillStyle = '#ffdc80';
      screen.font = `900 74px ${FONT}`;
      screen.fillText(value, 659, y + 55, 120);
      screen.textAlign = 'left';
    }
    screen.fillStyle = '#ffdc80';
    const arrowX = 752;
    const tipY = bottom ? 211 : 180;
    const baseY = bottom ? 180 : 211;
    screen.beginPath();
    screen.moveTo(arrowX, tipY);
    screen.lineTo(arrowX - 17, baseY);
    screen.lineTo(arrowX + 17, baseY);
    screen.closePath();
    screen.fill();
    screen.fillStyle = '#fff0d5';
    screen.font = `900 49px ${FONT}`;
    screen.fillText(`${inning} 局`, 782, 196, 180);
    screen.font = `700 32px ${FONT}`;
    screen.fillText(bottom ? '下半局' : '上半局', 739, 262, 224);
    screen.fillStyle = '#49625b';
    screen.fillRect(737, 296, 245, 2);
    screen.fillStyle = '#fff0d5';
    screen.fillText('出局', 738, 347);
    for (let i = 0; i < 3; i++) {
      screen.fillStyle = i < outs ? '#f2ab59' : '#3f5752';
      screen.beginPath();
      screen.arc(842 + i * 46, 347, 13.5, 0, TAU);
      screen.fill();
    }
    map.needsUpdate = true;
  }
  setScoreboard();
  return setScoreboard;
}

function makeSky(theme, night) {
  const sky = makeCanvas(1024, 512);
  const gradient = sky.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, theme.sky);
  gradient.addColorStop(0.29, theme.sky);
  gradient.addColorStop(0.51, theme.horizon);
  gradient.addColorStop(1, theme.horizon);
  sky.fillStyle = gradient;
  sky.fillRect(0, 0, 1024, 512);
  if (night) {
    const random = randomSequence(595);
    for (let i = 0; i < 240; i++) {
      const width = random() < 0.1 ? 2 : 1;
      sky.fillStyle = random() < 0.22 ? '#d2e5eac5' : '#b9dafa74';
      sky.fillRect(random() * 1024, 35 + random() * 191, width, width);
    }
  }
  const texture = canvasTexture(sky);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

function addSkyline(ctx, random, night) {
  const skyline = new GeometryBatch();
  const facades = night ? [0x2d455e, 0x3d5268, 0x37506d, 0x495d79] : [0x8aaec5, 0x8fa6b4, 0xa8b8bd, 0xc8bcb0, 0x93aeb8];
  const glass = night ? [0xeec284, 0x93bec5, 0x53728b] : [0x82a5b7, 0xabcddb, 0xbed3db];
  const windows = night ? ctx.accents : skyline;
  for (let layer = 0; layer < 2; layer++) {
    for (let x = -232; x <= 232;) {
      const width = 6 + random() * 12;
      const top = 5 + random() * (layer ? 26 : 39) + (Math.abs(x) < 85 ? 6 : 0);
      const z = (layer ? -183 : -227) - random() * 12;
      const depth = 5.5 + random() * 5;
      const color = facades[Math.floor(random() * facades.length)];
      skyline.box(x, top / 2 - 0.2, z, width, top, depth, color);
      skyline.box(x, top - 0.15, z, width * 1.035, 0.3, depth + 0.12, tint(color, 0.82));
      if (random() < 0.61) {
        const roofHeight = 1 + random() * 4;
        skyline.box(x - 0.5, top + roofHeight / 2, z - 0.3, width * 0.54, roofHeight, depth * 0.64, color);
        if (random() < 0.41) skyline.box(x - 0.5, top + roofHeight + 0.95, z - 0.3, 0.16, 1.9, 0.17, color);
      }
      const face = z + depth / 2 + 0.027;
      for (let y = 5.2; y < top - 1.2; y += 3.15) {
        for (let offset = -width * 0.34; offset < width * 0.4; offset += 2.6) {
          if (random() < (night ? 0.51 : 0.13)) continue;
          const left = x + offset;
          const right = left + 1.18;
          windows.quad(new THREE.Vector3(left, y, face), new THREE.Vector3(right, y, face),
            new THREE.Vector3(right, y + 1.17, face), new THREE.Vector3(left, y + 1.17, face),
            glass[Math.floor(random() * glass.length)]);
        }
      }
      x += width + 1.8 + random() * 5;
    }
  }
  const city = skyline.geometry(); if (!night) { const P = city.attributes.position, C = city.attributes.color, haze = new THREE.Color(ctx.haze ?? 0xcfe0e8), c = new THREE.Color(); for (let i = 0; i < P.count; i++) { c.fromBufferAttribute(C, i).lerp(haze, 0.5 * (1 - THREE.MathUtils.smoothstep(P.getY(i), 2, 30)) + (P.getZ(i) < -205 ? 0.2 : 0)); C.setXYZ(i, c.r, c.g, c.b); } } // 越低、越遠越淡，有空氣感
  ctx.mesh('遠景天際線', city, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

function addClouds(ctx, random, grey = 0) {
  // 圓潤的積雲：頂部受光偏暖白、底部是柔和的藍灰，底面壓平
  const clouds = new GeometryBatch();
  const locations = [[-147, 46, -186], [-81, 71, -228], [-7, 50, -208], [77, 64, -220],
    [136, 46, -180], [170, 56, -90], [-181, 59, -94], [67, 45, 118], [-115, 52, 86]];
  const grim = new THREE.Color(0x76828b), top = new THREE.Color(0xfffaf0).lerp(grim, grey), low = new THREE.Color(0xbcd2e0).lerp(grim, Math.min(1, grey * 1.15)), c = new THREE.Color(); if (ctx.id === 'sunset') { top.set(0xffe0bd).lerp(grim, grey); low.set(0xd08f86).lerp(grim, grey); }
  for (const [x, y, z] of locations) {
    const size = 0.85 + random() * 0.4, puffs = [];
    for (let i = 0; i < 7; i++) { const u = i / 6 * 2 - 1, k = 1 - u * u * 0.62; puffs.push([u * 19 + (random() - 0.5) * 3, k * 2.4 * (0.7 + random() * 0.6), (random() - 0.5) * 5, 5 + k * 4.2 + random() * 1.6]); }
    for (let i = 0; i < 4; i++) puffs.push([(random() - 0.5) * 18, 5 + random() * 3.4, 1 + random() * 3, 4 + random() * 2.6]);
    const yaw = Math.atan2(-x, -z);
    for (const [px, py, pz, r] of puffs) {
      const g = new THREE.SphereGeometry(r * size, ctx.fine ? 20 : 14, ctx.fine ? 13 : 9), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { let h = P.getY(i) * 0.82 + py * size; if (h < -2.2) h = -2.2 + (h + 2.2) * 0.16; P.setXYZ(i, P.getX(i) + px * size, h, P.getZ(i) * 0.8 + pz * size); }
      clouds.add(g.rotateY(yaw).translate(x, y, z), 0xffffff);
      const q = clouds.parts[clouds.parts.length - 1], Q = q.attributes.position, C = q.attributes.color;
      for (let i = 0; i < Q.count; i++) { const h = THREE.MathUtils.smoothstep(Q.getY(i) - y, -2.6, 10 * size); c.copy(low).lerp(top, h ** 0.8); C.setXYZ(i, c.r, c.g, c.b); }
    }
  }
  return ctx.mesh('晴天積雲', clouds.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
}

function addDome(ctx, theme) {
  const { building, accents } = ctx;
  const panels = new GeometryBatch();
  const bands = [[1, 22.6], [0.94, 30.5], [0.82, 43], [0.66, 53.2],
    [0.47, 60.3], [0.25, 64.6], [0, 65.7]];
  const radius = (angle, r, y) => new THREE.Vector3(Math.sin(angle) * 110 * r, y, -53 - Math.cos(angle) * 111 * r);
  const count = 48;
  for (let i = 0; i < count; i++) {
    const a = i * TAU / count;
    const b = (i + 1) * TAU / count;
    const at = ([r, y]) => radius(a, r, y);
    const bt = ([r, y]) => radius(b, r, y);
    const rimA = at(bands[0]);
    const rimB = bt(bands[0]);
    panels.quad(rimA.clone().setY(0.03), rimB.clone().setY(0.03), rimB, rimA, tint(theme.facade, 0.77));
    building.beam(rimA.clone().setY(0), rimA, 0.5, theme.facade);
    for (const y of [17.2, 19.9]) {
      building.slab(rimA, rimB, y - 0.3, 0.22, 0.49, theme.trim);
      const paneA = rimA.clone().lerp(rimB, 0.09).setY(y).lerp(new THREE.Vector3(0, y, -53), 0.008);
      const paneB = rimA.clone().lerp(rimB, 0.91).setY(y).lerp(new THREE.Vector3(0, y, -53), 0.008);
      accents.slab(paneA, paneB, y + 0.74, 1.48, 0.27, i % 3 === 0 ? 0x97c5d7 : 0x6b9aaf);
    }
    for (let j = 0; j < bands.length - 1; j++) {
      // The retractable skylight leaves the space behind home plate vertically clear.
      if (j === 3 && Math.abs(i + 0.5 - count / 2) < 3) continue;
      const p = at(bands[j]);
      const q = bt(bands[j]);
      const r = bt(bands[j + 1]);
      const s = at(bands[j + 1]);
      const glazing = j === 4 || i % 8 === 2 && j === 2;
      const [paneA, paneB, pane] = theme.roof || [0x577185, 0x617e91, 0x8db4c6], color = glazing ? pane : i % 2 ? paneA : paneB;
      panels.quad(q, p, s, r, color);
      building.beam(p, q, j === 0 ? 0.83 : 0.27, j === 0 ? theme.trim : 0x3e5c70);
      const drop = j === 0 ? 0.75 : 1.5;
      const chordStart = p.clone().addScaledVector(UP, -drop);
      const chordEnd = s.clone().addScaledVector(UP, -1.5);
      if (i % 2 === 0) {
        building.beam(p, s, 0.34, theme.trim);
        building.beam(chordStart, chordEnd, 0.34, 0x365a70);
        const mid = p.clone().lerp(s, 0.5);
        const lower = chordStart.clone().lerp(chordEnd, 0.5);
        building.beam(chordStart, mid, 0.16, 0x7095a5);
        building.beam(lower, s, 0.16, 0x7095a5);
      }
    }
    if (i % 2 === 0) {
      const lamp = radius(a + 0.065, 0.82, 27.8);
      const roof = radius(a + 0.065, 0.82, 42.8);
      building.beam(lamp, roof, 0.1, 0x42647a);
      const yaw = Math.atan2(-lamp.x, -42 - lamp.z);
      building.box(lamp.x, lamp.y, lamp.z, 5.1, 0.36, 1.08, 0x304f63, yaw);
      for (let j = -1; j <= 1; j++) {
        const offset = j * 1.57;
        accents.box(lamp.x + offset * Math.cos(yaw), lamp.y - 0.23, lamp.z - offset * Math.sin(yaw),
          1.4, 0.13, 0.93, 0xe0faff, yaw);
      }
    }
  }
  if (theme.roof) { // 天花板的星空燈
    const random = randomSequence(88);
    for (let i = 0; i < 260; i++) { const a = random() * TAU, k = 1 + random() * 3.9, j = Math.floor(k), t = k - j, r = THREE.MathUtils.lerp(bands[j][0], bands[j + 1][0], t), y = THREE.MathUtils.lerp(bands[j][1], bands[j + 1][1], t), p = radius(a, r * 0.985, y - 0.9); accents.add(new THREE.OctahedronGeometry(random() < 0.16 ? 0.62 : 0.32).translate(p.x, p.y, p.z), [0xfff0c4, 0xcfe0ff, 0xf6c9e6][Math.floor(random() * 3)]); }
  }
  ctx.mesh('巨蛋屋面與採光帶', panels.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

function addHarbor(ctx, random) {
  const harbor = new GeometryBatch();
  const lightGold = 0xf6bb68;
  const lightBlue = 0x8ad6d6;
  const containers = [0x448081, 0x8d4d43, 0xae774f, 0x446681, 0x3b6178];
  harbor.box(0, -0.27, -212, 500, 0.42, 110, 0x243e56);
  for (let i = 0; i < 380; i++) {
    const x = -220 + random() * 440;
    const z = -169 - random() * 90;
    const width = 0.8 + random() * 7.7;
    const color = i % 5 === 0 ? 0x926c57 : i % 3 === 0 ? 0x4c7282 : 0x34576a;
    strokeGround(harbor, new THREE.Vector3(x, 0, z), new THREE.Vector3(x + width, 0, z), 0.1 + random() * 0.24, 0.001, color);
  }
  harbor.box(-106, 0.1, -197, 100, 0.5, 16, 0x43576b);
  harbor.box(119, 0.1, -196, 121, 0.5, 15, 0x43576b);

  for (const x of [-124, -75, 67, 117, 162]) {
    const height = 22 + random() * 11;
    const length = 14 + random() * 6;
    const z = -194 - random() * 9;
    const side = x < 0 ? 1 : -1;
    const crane = (offset, y, depth = 0) => new THREE.Vector3(x + side * offset, y, z + depth);
    const paint = x < 0 ? 0x8e5c54 : 0x597b88;
    for (const depth of [-1.7, 1.7]) {
      harbor.beam(crane(-2.8, 0.3, depth), crane(-1.6, height, depth), 0.65, paint);
      harbor.beam(crane(4.8, 0.3, depth), crane(2.7, height, depth), 0.65, paint);
      harbor.beam(crane(-1.6, height, depth), crane(length, height, depth), 0.61, paint);
      harbor.beam(crane(-1.6, height + 6.2, depth), crane(length, height, depth), 0.35, paint);
      harbor.beam(crane(-2, height - 9, depth), crane(2.7, height, depth), 0.32, paint);
    }
    harbor.beam(crane(-1.6, height, -1.7), crane(-1.6, height + 6.2, 1.7), 0.42, paint);
    harbor.beam(crane(length, height, 0), crane(length, height - 8, 0), 0.08, 0x192e42);
    harbor.box(x + side * length, height - 8.2, z, 1.7, 0.52, 1.4, paint);
    ctx.accents.box(x + side * length, height + 0.2, z + 1.85, 0.38, 0.32, 0.4, lightGold);
    ctx.accents.box(x - side * 1.6, height + 6.38, z, 0.31, 0.36, 0.31, 0xf28571);
    for (let j = 0; j < 11; j++) {
      const cargo = crane((j % 6 - 2.5) * 4.6, 1.19 + Math.floor(j / 6) * 1.7, 4.2);
      harbor.box(cargo.x, cargo.y, cargo.z, 4.5, 1.66, 2.64, containers[j % containers.length]);
      harbor.box(cargo.x, cargo.y + 0.69, cargo.z + 1.326, 4.3, 0.08, 0.05, 0x394e5c);
    }
  }

  const shipZ = -203;
  harbor.box(26, 1.15, shipZ, 40, 2.2, 8.8, 0x394b60);
  harbor.box(26, 2.39, shipZ, 40.55, 0.33, 9.04, 0xa45e54);
  harbor.box(12, 4.25, shipZ, 7.1, 3.6, 7.1, 0x759095);
  harbor.box(12, 6.36, shipZ, 7.8, 0.8, 6.7, 0x57777f);
  harbor.box(11.2, 8.2, shipZ, 0.15, 3.4, 0.15, 0x59777f);
  for (let j = 0; j < 6; j++) {
    ctx.accents.box(9.3 + j * 1.03, 5.76, shipZ + 3.6, 0.63, 0.58, 0.12, lightGold);
    harbor.box(20 + j * 4.55, 3.77, shipZ + 1.4, 4.4, 2.4, 3.7, containers[j % containers.length]);
  }
  const moon = new THREE.SphereGeometry(3.65, 20, 12).translate(-48, 54, -218);
  ctx.accents.add(moon, 0xffe6b0);
  for (let x = -150; x <= 160; x += 13) {
    if (x > -58 && x < 58) continue;
    harbor.box(x, 2.2, -187.2, 0.15, 4.4, 0.15, 0x526879);
    ctx.accents.box(x, 4.52, -187.2, 0.58, 0.28, 0.46, x % 2 ? lightGold : lightBlue);
  }
  ctx.mesh('港灣水面、貨輪與橋式起重機', harbor.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
}

export const isIndoor = id => !!THEMES[id]?.indoor;
export function createStadium({ near: fine = true, weather = null, flag = 'us', homeAbbr = '', awayAbbr = '', theme = 'classic', homeColors, awayColors, homeName = '', awayName = '' } = {}) {
  const id = Object.hasOwn(THEMES, theme) ? theme : 'classic';
  const style = weatherStyle(THEMES[id], weather?.kind);
  setPark(id); placePoles();
  const group = new THREE.Group();
  group.name = style.name;
  const random = randomSequence(1959);
  const textures = new Set();
  const ctx = {
    group, textures, id, fine, look: LAYOUT[id] || {},
    building: new GeometryBatch(),
    playing: new GeometryBatch(),
    accents: new GeometryBatch(),
    lambert: new THREE.MeshLambertMaterial({ vertexColors: true }),
    mesh(name, geometry, material) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      group.add(mesh);
      return mesh;
    },
  };
  const angles = samples(FENCE_SEGMENTS + 1, (i) => (i * 2 / FENCE_SEGMENTS - 1) * FOUL_ANGLE);
  const outline = sectionEnds(angles);
  const palettes = [teamPalette(homeColors, [0x629cb1, 0x335c70, 0xe5ba69]),
    teamPalette(awayColors, [0xc9745f, 0x744d52, 0xebc78a])];
  const uniforms = { time: { value: 0 }, cheer: { value: 0 }, towel: { value: 0 } };

  addField(ctx, style, outline, angles);
  addFence(ctx, style, angles);
  dressWall(ctx, id, style, random);
  const seats = addGrandstands(ctx, style, outline, random, palettes);
  addBackstop(ctx, style);
  addTeamAreas(ctx, style, palettes);
  if (!fine) for (const s of seats) for (const f of s) f.plain = true;
  addCrowd(ctx, seats, palettes, random, uniforms);
  const setScoreboard = addScoreboard(ctx, style, palettes, [homeName, awayName]);

  let background, clouds = null;
  const flags = new Flags(group, ['team', flag, 'team'], [{ colors: homeColors, abbr: homeAbbr }, null, { colors: awayColors, abbr: awayAbbr }], textures);
  if (style.indoor) {
    addDome(ctx, style);
    addTowers(ctx, style, [[-79, -98, 23], [79, -98, 23], [-48, 1, 22], [48, 1, 22]]);
    background = new THREE.Color(style.sky);
  } else {
    const lamp = (s) => { const p = fencePoint(s * 0.62, 31); return [p.x, p.z, 31]; };
    if (id !== 'corn') addTowers(ctx, style, [lamp(-1), lamp(1), [-49, 5, 29], [49, 5, 29]]);
    if (['classic', 'night', 'sakura', 'sunset', 'monster', 'avenue', 'river', 'market'].includes(id)) { ctx.haze = new THREE.Color(style.horizon).getHex(); addSkyline(ctx, random, style.night); }
    const far = new GeometryBatch(), haze = c => (style.snow ? 0xe8eff1 : c);
    if (id === 'night') addHarbor(ctx, random);
    if (id === 'mountain') { addMountains(ctx, far, random, { near: haze(0x4d7d56), far: 0x9fbccb, snow: true }); addTrees(ctx, far, random, 'pine', { n: 120, colors: style.snow ? [0xdfe9e8, 0xc3d5d0] : [0x2f6a45, 0x3a7a4c, 0x28583f] }); }
    if (id === 'sakura') addTrees(ctx, far, random, 'cherry', { n: 84, r0: 150, r1: 170, colors: [0xf6a9c0, 0xffc3d3, 0xf08fae] });
    if (id === 'sunset') { addWater(far, 0x6d6c98, -235, 0xffc98a, random); addTrees(ctx, far, random, 'palm', { n: 46, r0: 150, r1: 164, colors: [0x4d6b3c, 0x5f7a3f] }); far.add(new THREE.SphereGeometry(15, 24, 16).translate(-92, 24, -262), 0xffe2a4); }
    if (id === 'canyon') addMesas(ctx, far, random);
    if (id === 'cactus') addMountains(ctx, far, random, { near: haze(0xa9805c), far: 0xc9b6a4, snow: false });
    if (id === 'volcano') { addWater(far, 0x3f8ea6, -235, 0xc9ecef, random); addTrees(ctx, far, random, 'palm', { n: 40, r0: 152, r1: 166, colors: [0x4a7a3c, 0x5f8f3f] }); }
    if (id === 'ivy') addTrees(ctx, far, random, 'cherry', { n: 40, r0: 178, r1: 200, colors: [0x5f9a48, 0x79ac52] });
    parkScenery(ctx, id, style, random, far, style.night);
    if (!['corn', 'cactus'].includes(id)) far.add(new THREE.CircleGeometry(330, 48).rotateX(-Math.PI / 2).translate(0, -0.75, -60), new THREE.Color(style.apron).lerp(new THREE.Color(style.fog), 0.45).getHex()); // 場外地面
    if (far.parts.length || far.positions.length) ctx.mesh('遠景', far.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    if (!style.night) clouds = addClouds(ctx, random, style.cloud || 0);
    background = makeSky(style, style.night && !['rain', 'snow', 'cloud'].includes(weather?.kind));
    textures.add(background);
  }

  ctx.mesh('看台與球場設施', ctx.building.geometry(), realmGround(new THREE.MeshLambertMaterial({ vertexColors: true }), 2));
  ctx.mesh('內野白線', ctx.playing.geometry(), chalkMaterial()).receiveShadow = true;
  ctx.mesh('燈光、牆頂黃線與標竿', ctx.accents.geometry(), realmGround(new THREE.MeshBasicMaterial({ vertexColors: true }), 4));

  const sun = new THREE.DirectionalLight(style.sunlight, style.sunPower * 0.88);
  sun.name = '球場主光';
  sun.position.set(style.night ? 31 : id === 'sunset' ? -58 : -42, style.night ? 59 : id === 'sunset' ? 44 : 64, -6);
  sun.target.position.set(0, 0, -22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -31, right: 31, top: 30, bottom: -30, near: 1, far: 127 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.019;
  sun.shadow.bias = -0.00025;
  group.add(sun, sun.target, new THREE.HemisphereLight(style.ambient, style.clay, style.ambientPower * 0.92));

  const fog = new THREE.Fog(style.fog, style.fogNear, style.fogFar);
  let disposed = false;
  return {
    group, sun, background, fog, setScoreboard, flags, flag, style, indoor: !!style.indoor, petals: id === 'sakura',
    update(dt, t) {
      flags.update(Number.isFinite(t) ? t : 0, weather); if (clouds && weather) { clouds.position.x = Math.sin((t || 0) * 0.004 * (1 + weather.v)) * 45; }
      const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      uniforms.time.value = Number.isFinite(t) ? t : uniforms.time.value + elapsed;
      uniforms.towel.value *= Math.exp(-elapsed * 1.3); uniforms.cheer.value = Math.max(uniforms.cheer.value * Math.exp(-elapsed * 1.55), uniforms.towel.value * 0.62); if (ctx.towels) ctx.towels.visible = Math.max(uniforms.towel.value, uniforms.cheer.value) > 0.3;
    },
    wave(level = 1) { uniforms.towel.value += (level - uniforms.towel.value) * 0.07; },
    cheer(level) {
      if (Number.isFinite(level)) {
        uniforms.cheer.value = Math.max(uniforms.cheer.value, THREE.MathUtils.clamp(level, 0, 1));
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const geometries = new Set();
      const materials = new Set();
      group.traverse((object) => {
        if (!object.isMesh) return;
        if (object.isInstancedMesh) object.dispose();
        geometries.add(object.geometry);
        materials.add(object.material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      sun.shadow.dispose();
      group.removeFromParent();
      group.clear();
    },
  };
}
