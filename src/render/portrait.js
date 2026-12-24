// 選單用的 3D 球員肖像：離屏算圖後快取成圖片
import * as THREE from 'three';
import { Character } from './characters.js';
import { makeEnv } from './post.js';
let r, scene, cam; const cache = new Map();
export function portrait(player, team, { pose = player.p ? 'pitcher' : 'batter', flip = false } = {}) {
  const key = `${player.id}|${team.colors.p}${team.colors.s}|${pose}${flip}`; if (cache.has(key)) return cache.get(key);
  try {
    if (!r) { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(360, 400, false); r.setClearColor(0, 0); scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#ffffff', '#a3a08e', 1.9)); const d = new THREE.DirectionalLight('#fff4dd', 2.3); d.position.set(3, 5, 6); scene.add(d); cam = new THREE.PerspectiveCamera(24, 0.9, 0.1, 30); scene.environment = makeEnv(r, '#c9e2f3', '#8a8468', false); }
    const c = new Character(player, { ...team, league: team.league }, { role: pose === 'batter' ? 'b' : 'f', home: false }); const side = player.bats === 'L' ? 'L' : 'R', left = pose === 'batter' ? side === 'L' : player.throws === 'L';
    c.group.rotation.y = pose === 'batter' ? (left ? 0.45 : -0.45) : left ? 0.25 : -0.25; for (let i = 0; i < 2; i++) c.apply(pose === 'batter' ? { anim: 'stance', at: 0.4, batSide: side } : { anim: 'hold', at: 0 }); scene.add(c.group);
    cam.position.set(0, 1.55, 5.6); cam.lookAt(0, 1.24, 0); r.render(scene, cam); const url = r.domElement.toDataURL('image/webp', 0.9); c.dispose(); if (cache.size > 160) cache.delete(cache.keys().next().value); cache.set(key, url); return url;
  } catch { return ''; }
}
