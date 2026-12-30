// 選單用的 3D 球員肖像：離屏算圖後快取成圖片
import * as THREE from 'three';
import { Character, lineW } from './characters.js';
import { makeEnv } from './post.js';
let r, scene, cam, key0, amb, rim; const cache = new Map();
function init() { if (r) return; r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(360, 400, false); r.setClearColor(0, 0); scene = new THREE.Scene(); amb = new THREE.HemisphereLight('#ffffff', '#a3a08e', 1.9); scene.add(amb); const d = key0 = new THREE.DirectionalLight('#fff4dd', 2.3); d.position.set(3, 5, 6); scene.add(d); cam = new THREE.PerspectiveCamera(24, 0.9, 0.1, 30); scene.environment = makeEnv(r, '#c9e2f3', '#8a8468', false); }
const faceId = p => (p.mine ? `${p.id}${p.body}${p.num}${p.name}${p.bats}${p.throws}${p.seed}${p.mage}` : p.id); // 自製球員改過就重畫
export function portrait(player, team, { pose = player.p ? 'pitcher' : 'batter', flip = false, view = '', key: own } = {}) {
  const key = own || `${faceId(player)}|${view}|${team.colors.p}${team.colors.s}|${pose}${flip}${!!team.isHome}`; if (cache.has(key)) return cache.get(key);
  try {
    init(); const near = view === 'face' || view === 'side';
    const c = new Character(player, { ...team, league: team.league }, { role: pose === 'batter' && !near ? 'b' : 'f', home: !!team.isHome }); c.detail(true); const side = player.bats === 'L' ? 'L' : 'R', left = pose === 'batter' ? side === 'L' : player.throws === 'L';
    c.group.rotation.y = pose === 'batter' ? (left ? 0.45 : -0.45) : left ? 0.25 : -0.25; if (flip) c.group.rotation.y *= -1; for (let i = 0; i < 2; i++) c.apply(pose === 'batter' ? { anim: near ? 'stand' : 'stance', at: 0.4, batSide: side } : { anim: near ? 'stand' : 'hold', at: 0 }); scene.add(c.group);
    if (near) { // 製作球員用的近照
      c.group.rotation.y = view === 'side' ? -1.25 : -0.22; c.group.updateMatrixWorld(true); const P = c.bones[2].localToWorld(new THREE.Vector3(0, 0.2, 0)); cam.position.set(P.x * 0.6, P.y + 0.04, P.z + 2.15); cam.lookAt(P.x * 0.6, P.y - 0.02, P.z); lineW.value = 0.006;
    } else if (view === 'body') { cam.position.set(0, 1.2, 5.1); cam.lookAt(0, 0.92, 0); } else { cam.position.set(0, 1.55, 5.6); cam.lookAt(0, 1.24, 0); }
    r.render(scene, cam); lineW.value = 0.0095; const url = r.domElement.toDataURL('image/webp', 0.9); c.dispose(); if (cache.size > 160) cache.delete(cache.keys().next().value); cache.set(key, url); return url;
  } catch { return ''; }
}

// 大招特寫：怒吼的大頭，兩側打上技能顏色的光。回傳去背的畫布
const heroes = new Map();
export function hero(player, team, S, role = player.p ? 'f' : 'b', px = 1100, fierce = true) {
  const key = [faceId(player), team.id, role, S.c, px, fierce, S.dir, S.far, !!team.isHome].join('|'); if (heroes.has(key)) return heroes.get(key);
  try {
    init(); if (!rim) { rim = [new THREE.DirectionalLight('#fff', 0), new THREE.DirectionalLight('#fff', 0), new THREE.DirectionalLight('#fff', 0)]; rim[0].position.set(-4, 1.5, -2.2); rim[1].position.set(4, 0.5, -1.6); rim[2].position.set(0, -4, 2.5); scene.add(...rim); }
    const c = new Character(player, team, { role, home: !!team.isHome, fierce }), side = player.bats === 'L' ? 'L' : 'R'; for (let i = 0; i < 2; i++) c.apply(role === 'b' ? { anim: 'stance', at: 0.4, batSide: side } : { anim: 'hold', at: 0 });
    c.detail(2); scene.add(c.group); c.group.updateMatrixWorld(true); const H = c.bones[2], P = H.localToWorld(new THREE.Vector3(0, 0.2, 0)), D = new THREE.Vector3(0, 0, 1).transformDirection(H.matrixWorld), a = Math.atan2(D.x, D.z) - 0.42 * (S.dir || 1);
    r.setSize(px, px, false); cam.aspect = 1; cam.fov = 27; const f = S.far || 0, d = 2.05 + f * 0.8; cam.position.set(P.x + Math.sin(a) * d, P.y - 0.42 - f * 0.1, P.z + Math.cos(a) * d); cam.lookAt(P.x, P.y - 0.03 - f * 0.2, P.z); /* far：拉遠到看得見肩膀，頭在畫面上半 */ cam.updateProjectionMatrix();
    const v = [amb.intensity, key0.intensity, key0.position.clone()]; amb.intensity = 1.05; key0.intensity = 2.5; key0.position.set(Math.sin(a - 0.75) * 6, 5, Math.cos(a - 0.75) * 6); const q = new THREE.Vector3(), w = [[-1.95, 1.4, S.c, 5.5], [2.1, 0.6, '#ffffff', 2.6], [0.2, -3.6, S.c, 1.5]]; rim.forEach((l, i) => { q.set(Math.sin(a + w[i][0]) * 5, w[i][1], Math.cos(a + w[i][0]) * 5); l.position.copy(q); l.color.set(w[i][2]); l.intensity = w[i][3]; });
    lineW.value = 0.0042; r.render(scene, cam); lineW.value = 0.0095; const o = document.createElement('canvas'); o.width = o.height = px; o.getContext('2d').drawImage(r.domElement, 0, 0); c.dispose();
    for (const l of rim) l.intensity = 0; [amb.intensity, key0.intensity] = v; key0.position.copy(v[2]); r.setSize(360, 400, false); cam.aspect = 0.9; cam.fov = 24; cam.updateProjectionMatrix(); if (heroes.size > 5) heroes.delete(heroes.keys().next().value); heroes.set(key, o); return o;
  } catch (e) { console.warn(e); return null; }
}
