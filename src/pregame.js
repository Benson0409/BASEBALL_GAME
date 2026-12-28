// 賽前典禮：主播台、升旗唱國歌、兩隊對戰。每一段都能跳過，也能在設定裡整個關掉
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hero, portrait } from './render/portrait.js';
import { anthemOf } from './music.js';
import { audio } from './audio.js';
import { POLES } from './render/scenery.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = u => { const k = cl(u); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const H0 = 13.6, Z0 = 26.5, CASTER = [['阿翔', '主播'], ['老游', '球評']];

// ---------- 轉播台 ----------
function booth(T) {
  const g = new THREE.Group(), parts = [], add = (geo, c, x, y, z, r = 0) => { const q = geo.index ? geo.toNonIndexed() : geo; q.deleteAttribute('uv'); q.rotateY(r); q.translate(x, y, z); const col = new THREE.Color(c), a = new Float32Array(q.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) col.toArray(a, i); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(q); }, box = (w, h, d, c, x, y, z, r) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z, r);
  const p = T.colors.p, dark = '#1b2433', wood = '#c99a5f';
  box(7.6, 0.2, 5, '#3a4356', 0, -0.1, 0.4); // 地板
  box(7.7, 0.09, 0.95, wood, 0, 0.98, 0.95); box(7.7, 0.05, 0.04, '#e3bb84', 0, 0.99, 1.43); box(7.6, 0.92, 0.12, dark, 0, 0.5, 1.28); box(7.6, 0.1, 0.03, '#ffb23e', 0, 0.84, 1.352); box(7.6, 0.06, 0.03, p, 0, 0.12, 1.352);
  for (const s of [1, -1]) { box(0.22, 3.6, 0.22, dark, s * 3.7, 1.8, -1.5); box(0.1, 3.6, 0.04, '#ffb23e', s * 3.7, 1.8, -1.37); } box(7.7, 0.34, 0.3, dark, 0, 3.55, -1.5); box(7.6, 0.72, 0.1, dark, 0, 0.36, -1.5); box(7.6, 0.06, 0.12, '#ffb23e', 0, 0.75, -1.5); // 觀景窗
  for (const s of [1, -1]) { add(new THREE.CylinderGeometry(0.1, 0.12, 0.03, 14), '#20242c', s * 0.5, 1.04, 1.12); add(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), '#20242c', s * 0.5, 1.18, 1.12); add(new THREE.SphereGeometry(0.055, 12, 9), '#3b4252', s * 0.5, 1.36, 1.12); add(new THREE.TorusGeometry(0.05, 0.012, 6, 16), '#ffb23e', s * 0.5, 1.33, 1.12, 0); box(0.36, 0.012, 0.26, '#f7f3e8', s * 1.45, 1.03, 1.0, s * 0.2); add(new THREE.CylinderGeometry(0.05, 0.042, 0.13, 12), s > 0 ? '#e85d4a' : '#4a90d9', s * 1.92, 1.09, 1.02); }
  add(new THREE.SphereGeometry(0.11, 18, 12), '#fbf7ea', 0, 1.13, 0.98); add(new THREE.CylinderGeometry(0.07, 0.09, 0.03, 14), '#8a6a3a', 0, 1.03, 0.98); // 桌上的比賽球
  const geo = mergeGeometries(parts), m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); for (const q of parts) q.dispose(); g.add(m);
  g.position.set(0, H0, Z0);
  g.userData.free = () => { geo.dispose(); m.material.dispose(); }; return g;
}
const avg = L => Math.round(L.reduce((a, b) => a + b, 0) / Math.max(1, L.length));
export const teamPower = T => { const O = T.order.map(o => T.players[o.pid]), S = Object.values(T.players).filter(p => p.p).map(p => p.ovr).sort((a, b) => b - a).slice(0, 6), D = O.filter((_, i) => T.order[i].pos !== 'DH'); return { bat: avg(O.map(p => (p.r.con + p.r.pow + p.r.eye) / 3)), pit: avg([T.players[T.pitcher.pid].ovr, ...S]), spd: avg(O.map(p => p.r.spd)), fld: avg(D.map(p => (p.r.fld + p.r.arm) / 2)) }; };
const star = T => T.order.map(o => T.players[o.pid]).sort((a, b) => b.r.con + b.r.pow * 1.15 - a.r.con - a.r.pow * 1.15)[0];

// 主播要說的話，全部來自這場比賽的真實資料
export function script(m, park, anthem) {
  const [A, B] = m.T, w = m.weather, pa = A.players[A.pitcher.pid], pb = B.players[B.pitcher.pid], sa = star(A), sb = star(B), L = [];
  L.push({ w: 0, t: `各位球迷大家好！歡迎來到${park}，今天是${A.name}作客挑戰${B.name}。`, k: 'game' });
  const wind = !w ? '' : w.v < 1.5 ? '幾乎沒有風' : `風${w.dir}，風速 ${w.v} 公尺`, eff = !w || w.v < 5 ? '' : Math.cos(w.a) > 0.6 ? '，高飛球會飛得比平常更遠' : Math.cos(w.a) < -0.6 ? '，高飛球會被吹回來' : '，高飛球會被吹偏，外野手要小心';
  L.push({ w: 1, t: !w ? '這裡是室內球場，風和雨都影響不到比賽，就看兩隊的真本事。' : { sun: `今天天氣很好，${wind}${eff}。`, cloud: `今天雲比較多，${wind}${eff}。`, rain: `現在下著雨，草地又濕又重，滾地球會變慢。${wind}${eff}。`, snow: `場上飄著雪，球落地後彈不高，也滾不遠。${wind}${eff}。`, gale: `今天風非常大！${wind}${eff}。` }[w.kind], k: 'wx' });
  L.push({ w: 0, t: `先發投手，客隊是${pa.name}，主隊是${pb.name}。`, k: 'sp' }); L.push({ w: 1, t: `打線要特別注意${A.name}的${sa.name}，還有${B.name}的${sb.name}。`, k: 'star' });
  L.push({ w: 0, t: m.skillOn ? '而且今天是特殊能力大亂鬥，每位球員都有專屬招式，千萬別眨眼！' : anthem ? '接下來是升旗典禮，請全場起立。' : '兩隊準備好了，比賽馬上開始！', k: m.skillOn ? 'game' : '' }); return L;
}
export const wxIcon = k => ({ sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.200 4.200l2.100 2.100M17.700 17.700l2.100 2.100M4.200 19.800l2.100-2.100M17.700 6.300l2.100-2.100"/>', cloud: '<path d="M7 18a4.500 4.500 0 0 1 0-9 6 6 0 0 1 11.500 1.500A3.800 3.800 0 0 1 18 18z"/>', rain: '<path d="M7 14a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.200A3.500 3.500 0 0 1 17 14z"/><path d="M8 17l-1 4M12.500 17l-1 4M17 17l-1 4"/>', snow: '<path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M9 3.500l3 2.500 3-2.500M9 20.500l3-2.500 3 2.500"/>', gale: '<path d="M2 9h12a3 3 0 1 0-3-3M2 13h17a3 3 0 1 1-3 3M2 17h9a2.500 2.500 0 1 1-2.500 2.500"/>' })[k];
export const wxSvg = k => `<svg class="wx-i wx-${k}" viewBox="0 0 24 24" aria-hidden="true">${wxIcon(k) || ''}</svg>`;

export class Pregame {
  constructor(game, kind) {
    const m = game.m, v = game.v; this.g = game; this.m = m; this.v = v; this.i = -1; this.t = 0; this.done = false;
    this.flag = v.stad.flag || 'tw'; this.A = anthemOf(this.flag); this.S = [0, 1].map(i => ({ c: this.lit(m.T[i].colors.p), c2: '#10131c' }));
    this.L = script(m, v.stad.style.name, kind === 'full'); let t = 0.5; for (const l of this.L) { l.at = t; t += 1.3 + [...l.t].length / 8.2; } this.deskT = t + 0.3;
    this.seg = kind === 'full' ? ['desk', 'flag', 'vs'] : ['vs']; const e = (this.el = document.createElement('section')); e.className = 'pg'; e.setAttribute('aria-label', '賽前典禮'); game.h.el.append(e); game.h.el.classList.add('prem');
    if (kind === 'full') { v.queue = [...this.line().map(({ k, s, pid, role }) => ({ k, s, pid, role })), ...(v.queue || [])]; this.pre = setTimeout(() => this.heroes(), 900); } else this.heroes(); this.next();
  }
  lit(c) { const q = new THREE.Color(c), h = {}; q.getHSL(h); if (h.l < 0.3) q.setHSL(h.h, h.s, 0.34); return '#' + q.getHexString(); }
  heroes() { if (this.h) return; this.h = [0, 1].map(i => { const T = this.m.T[i], p = T.players[T.pitcher.pid], k = `vs${i}`; try { return hero(p, T, { ...this.S[i], k, dir: i ? -1 : 1, far: 1 }, 'f', 1000); } catch { return null; } }); }
  // 兩隊沿著壘線列隊，面向國旗
  line() {
    if (this.E) return this.E; const m = this.m, E = [], fl = POLES[1], put = (s, k, pid, role, x, z) => E.push({ k, s, pid, role, x, z, r: Math.atan2(fl.x - x, fl.z - z), a: 'salute', t: E.length * 0.37 });
    for (const s of [1, 0]) { const T = m.T[s], sg = s ? 1 : -1, ids = [...T.order.map(o => o.pid)]; if (!ids.includes(T.pitcher.pid)) ids.push(T.pitcher.pid); put(s, 'm' + s, 'coach', 'm', sg * 2.9, -2.4); ids.forEach((id, i) => { const d = 4.9 + i * 1.32; put(s, 'f' + s + id, id, 'f', sg * d * 0.72, -d * 0.72 + 0.9); }); }
    for (let i = 0; i < 4; i++) put(0, 'u' + i, 'ump' + i, 'u', (i - 1.5) * 1.05, 0.7); return (this.E = E);
  }
  hint() { return `<div class="pg-k"><button data-a="preskip" data-now><kbd>空白鍵</kbd>跳過這段</button>${this.i < this.seg.length - 1 ? '<button data-a="preall" data-now><kbd>V</kbd>直接開打</button>' : ''}</div>`; }
  next() {
    const g = this.g, v = this.v; if (this.done) return; if (this.i >= 0) this.leave(); this.i++; this.t = 0; this.cam = -1; this.at = -1; if (this.i >= this.seg.length) return this.end(); const k = this.seg[this.i], e = this.el; v.snap?.(0.12, 0.3); v.foc.set(9, 60, 0, 0); this.tune = false; e.className = 'pg ' + k;
    if (k === 'desk') { this.tune = true; v.sky?.roof(Z0 - 1.6); this.b = booth(this.m.T[1]); v.scene.add(this.b); e.innerHTML = `<header><i>直播</i><b>棒球大亂鬥 賽前轉播</b><span>${esc(v.stad.style.name)}</span></header><aside></aside><div class="pg-l" aria-live="polite"></div>${this.hint()}`; }
    if (k === 'flag') { v.stad.flags.up = 0; audio.anthem(this.flag); e.innerHTML = `<div class="pg-a"><small>升旗典禮</small><b>${esc(this.A.zh)}</b><span>全場起立</span></div>${this.hint()}`; }
    if (k === 'vs') { this.heroes(); this.vs(); audio.play('whoosh'); v.stad.cheer(1); }
  }
  leave() { const k = this.seg[this.i]; if (k === 'desk') this.free(); if (k === 'flag') { audio.anthem(null); this.v.stad.flags.up = 1; } }
  free() { if (!this.b) return; this.v.sky?.roof(); this.v.scene.remove(this.b); this.b.userData.free(); this.b = null; }
  // 暫停時停奏，回來把這一段重新開始，音樂和旗子才會同步
  pause(on) { this.el.hidden = on; if (this.seg[this.i] !== 'flag') return; if (on) audio.anthem(null); else { this.t = 0; this.cam = -1; audio.anthem(this.flag); } }
  end(quit) { if (this.done) return; if (this.i >= 0 && this.i < this.seg.length) this.leave(); this.done = true; clearTimeout(this.pre); this.free(); audio.anthem(null); if (this.v.stad?.flags) this.v.stad.flags.up = 1; this.el.remove(); this.g.h.el.classList.remove('prem'); if (!quit) this.g.preDone(); }
  card(k) {
    const m = this.m, [A, B] = m.T, w = m.weather, img = (p, T) => { const u = portrait(p, T); return u ? `<img src="${u}" alt="">` : ''; }, who = (p, T, s) => `<div style="--c:${T.colors.p}">${img(p, T)}<p><small>${esc(T.name)}</small><b>${esc(p.name)}</b><span>${esc(s)}</span></p></div>`;
    if (k === 'game') return `<h3>今日對戰</h3>${[A, B].map((T, i) => `<div class="t" style="--c:${T.colors.p}"><i>${esc(T.abbr)}</i><p><small>${i ? '主隊' : '客隊'}</small><b>${esc(T.name)}</b></p></div>`).join('')}`;
    if (k === 'wx') return `<h3>球場天氣</h3><div class="w">${w ? wxSvg(w.kind) : ''}<p><b>${w ? w.zh : '室內球場'}</b><span>${w ? (w.v < 1.5 ? '幾乎無風' : `${w.dir}　${w.v} 公尺`) : '不受天氣影響'}</span>${w && w.roll > 1 ? `<span>${w.kind === 'snow' ? '滾地球明顯變慢、彈跳變低' : '滾地球變慢'}</span>` : ''}</p></div>`;
    if (k === 'sp') return `<h3>先發投手</h3>${[A, B].map(T => { const p = T.players[T.pitcher.pid]; return who(p, T, p.stat || `球速 ${p.p.velo}`); }).join('')}`; if (k === 'star') return `<h3>焦點打者</h3>${[A, B].map(T => { const p = star(T); return who(p, T, p.stat || `力量 ${p.r.pow}`); }).join('')}`; return '';
  }
  vs() {
    const m = this.m, P = m.T.map(teamPower), side = i => { const T = m.T[i], p = T.players[T.pitcher.pid], O = T.order.slice(0, 5).map((o, j) => `<li style="--i:${j}"><i>${j + 1}</i>${esc(T.players[o.pid].name)}<small>${o.pos}</small></li>`).join(''); return `<div class="pv s${i}" style="--c:${this.S[i].c}"><div class="pv-f"></div><div class="pv-t"><small>${i ? '主隊' : '客隊'}</small><h2 class="${[...T.name].length > 6 ? 'ln' : ''}">${esc(T.name)}</h2><p>先發 <b>${esc(p.name)}</b></p><ol>${O}</ol></div></div>`; };
    this.el.innerHTML = `${side(0)}${side(1)}<i class="pv-vs">VS</i><div class="pv-p">${[['bat', '打擊'], ['pit', '投手'], ['spd', '速度'], ['fld', '守備']].map(([k, n], j) => `<div style="--i:${j};--a:${this.S[0].c};--b:${this.S[1].c}"><b class="${P[0][k] >= P[1][k] ? 'up' : ''}">${P[0][k]}</b><u><i style="--w:${cl((P[0][k] - 25) / 70) * 100}%"></i></u><span>${n}</span><u><i style="--w:${cl((P[1][k] - 25) / 70) * 100}%"></i></u><b class="${P[1][k] >= P[0][k] ? 'up' : ''}">${P[1][k]}</b></div>`).join('')}</div><div class="pv-go">比賽開始！</div><div class="pv-w"></div>${this.hint()}`;
    this.el.querySelectorAll('.pv-f').forEach((f, i) => { const h = this.h?.[i]; if (!h) return; const c = document.createElement('canvas'); c.width = h.width; c.height = h.height; c.getContext('2d').drawImage(h, 0, 0); f.append(c); });
  }
  frame(dt) {
    const v = this.v, k = this.seg[this.i], was = this.t; this.t += dt; const t = this.t, hit = q => was < q && t >= q, F = { b: { x: 0, y: -6, z: 0 }, hold: null, hand: 0, e: [], ph: 'show', tr: 0, col: '#fff', t };
    if (k === 'desk') {
      let i = -1; this.L.forEach((l, j) => { if (t >= l.at) i = j; }); const l = this.L[i], sp = l ? l.w : 0; if (i !== this.at) { this.at = i; const q = this.el.querySelector('.pg-l'), a = this.el.querySelector('aside'); if (l) { q.innerHTML = `<p style="--c:${sp ? '#4a90d9' : '#e8773a'}"><i>${CASTER[sp][1]} ${CASTER[sp][0]}</i><span>${esc(l.t)}</span></p>`; const c = this.card(l.k); if (this.ck !== l.k) { this.ck = l.k; a.innerHTML = c ? `<div>${c}</div>` : ''; } audio.play('move'); } }
      for (const s of [0, 1]) F.e.push({ k: 'a' + s, s: 0, pid: 'cast' + s, role: 'a', x: s ? 0.92 : -0.92, z: Z0 + 0.1, y: H0, r: (s ? -0.2 : 0.2) + (l && sp !== s ? (s ? -0.35 : 0.35) : 0), a: l && sp === s ? 'talk' : 'listen', t: t + s * 0.8 });
      const wide = cl(1.7 / v.cam.aspect, 0.8, 1.25), o = ease(t / 2.2), x = 0.75; v.foc.set(4.2, 13, 0.5, 0); v.setCam(V(x + lerp(2.6, 0, o) + Math.sin(t * 0.18) * 0.12, H0 + lerp(3.1, 1.95, o), Z0 + lerp(8.4, 5.3 * wide, o)), V(x, H0 + 1.42, Z0), 34); if (t >= this.deskT) return this.next();
    } else if (k === 'flag') {
      const E = this.line(), S = this.A.sec, q = t / S, fl = POLES[1], up = ease((t - S * 0.05) / (S * 0.84)); this.n = Math.min(E.length, (this.n || 0) + 2); F.e = E.slice(0, this.n); for (const e of E) e.t += dt; v.stad.flags.up = up; const fy = 1.7 + (fl.h - 1.9) * up;
      const row = (s, u) => { const sg = s ? 1 : -1, d = lerp(3.4, 16.5, u) * 0.72, dx = fl.x, dz = fl.z, n = Math.hypot(dx, dz), px = sg * d, pz = -d + 0.9; v.foc.set(6, 20, 0.7, 0); v.setCam(V(px + (dx / n) * 3.3 + 0.5 * sg, 1.55, pz + (dz / n) * 3.3), V(px, 1.28, pz), 42); };
      if (q < 0.2) { const u = q / 0.2; v.foc.set(9, 60, 0, 0); v.setCam(V(7 - u * 3, 9 - u * 3, 15 - u * 2), V(-3 - u * 4, 4 + u * 1.5, -40), 46); } else if (q < 0.4) row(1, (q - 0.2) / 0.2); else if (q < 0.58) { v.foc.set(9, 60, 0, 0); v.setCam(V(-13, 5, -66), V(-25, Math.max(4.5, fy - 0.8), -119), 24); } else if (q < 0.77) row(0, (q - 0.58) / 0.19); else { const u = (q - 0.77) / 0.23; v.foc.set(9, 60, 0, 0); v.setCam(V(5 - u * 1.5, 2 + u * 0.9, 9 - u), V(-15, 6.6, -119), 40 - u * 5); }
      if (hit(S - 1.5)) { audio.cheer(1); v.stad.cheer(1); } if (t >= S + 0.9) return this.next();
    } else {
      const a = -0.5 + t * 0.11; v.setCam(V(Math.sin(a) * 34, 13 + t * 0.4, -30 + Math.cos(a) * 34), V(0, 3, -34), 48); if (hit(0.32)) audio.play('boom'); if (hit(0.75)) { audio.play('boom'); audio.cheer(0.9); } for (let j = 0; j < 4; j++) if (hit(1.75 + j * 0.22)) audio.play('move'); if (hit(5.6)) { audio.play('organ'); audio.cheer(1); v.stad.cheer(1); } if (t >= 7.2) return this.next();
    }
    this.F = F; v.draw(F, dt); this.g.h.clearOv();
  }
}
