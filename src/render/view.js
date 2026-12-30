// 將引擎狀態擷取成影格，再由影格畫出畫面。即時與重播走同一條路。
import { vp } from '../screen.js';
import * as THREE from 'three';
import { createStadium } from './stadium.js';
import { Character, cadence, setDecal } from './characters.js'; import { FINE } from './realm-ground.js';
import { FX } from './fx.js';
import { Post, makeEnv } from './post.js';
import { MOUND, BASES } from '../engine/field.js';
import { PITCH } from '../engine/pitches.js';
import { SQUAD, Towels } from './cheer.js';
import { Stage } from './shows.js';
import { SkillFX, skillState } from './skillfx.js';
import { umpFrames } from '../umpires.js';
import { Sky } from './scenery.js';
import { Realm, Magic, wearHat } from './realm.js';
import { isMage } from '../engine/signature.js';
export const CASTT = { id: 'cast', name: '', abbr: '', league: 'cast', colors: { p: '#27375c', s: '#e8773a' }, players: Object.fromEntries([['cast0', { p: '#2b3f6e', s: '#e8773a' }, { beard: 0, cut: 0, glass: 0, hair: '#2a1c16', skin: '#f2c59f', brow: -0.05, mouth: 0, belly: 0, wide: 0.93, face: 0, tall: 1, under: true, eye: 0, black: false }], ['cast1', { p: '#6b4a3a', s: '#4a90d9' }, { beard: 2, cut: 0, glass: 1, hair: '#8b8a88', skin: '#efbf98', brow: -0.1, mouth: 0, belly: 0.7, wide: 1.06, face: 0.7, tall: 0.98, under: true, eye: 0, black: false }]].map(([id, suit, look]) => [id, { id, name: '', num: '', throws: 'R', bats: 'R', r: { pow: 45 }, suit, look }])) };
const UMP = { id: 'ump', name: '裁判', abbr: '', league: 'ump', colors: { p: '#26324c', s: '#0f1522' }, players: {} };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
// 畫質分級。auto 從高開始，跟不上就自動往下調
// hi＝人物在畫面上超過幾像素高就用精細模型；show＝燈光秀與特效等級（0 簡單、1 標準、2 華麗）
const GFX = { ultra: { post: true, shadow: 4096, hi: 40, show: 2 }, high: { post: true, shadow: 2048, hi: 120, show: 1 }, mid: { post: true, shadow: 1024, hi: 200, show: 1 }, low: { post: false, shadow: 1024, hi: 420, show: 0 } }, MODEL = { fine: 40, std: 130, lite: 420 };
const groundY = (x, z) => { const d = Math.hypot(x - MOUND.x, z - MOUND.z); return MOUND.y * clamp(1.35 - d / 2.0, 0, 1); };

// 領域與長效魔法的畫面資料；施放者的位置只在第一次記下
export function domState(m) { const q = m.dom; if (!q) return null; if (q.x === undefined) { const f = q.S.t === 'f' && m.play.F.find(o => o.pid === q.pid); q.x = f ? f.x : 0; q.z = f ? f.z : q.S.t === 'p' ? MOUND.z : 0; } return { id: q.id, c: q.S.c, c2: q.S.c2, x: q.x, z: q.z }; }
export const magicState = m => (m.spells.length ? m.spells.filter(q => m.active(q)).map(q => ({ id: q.id, t: q.S.t, c: q.S.c, at: q.at, hit: q.id === 'golem' && m.play.golem?.hit ? m.play.t - m.play.golem.hit : undefined, pop: q.popT !== undefined ? m.time - q.popT : undefined })) : null);
const mageAt = (m, s, pid) => m.skillOn && isMage(m.T[s].players[pid]);
export function capture(m, st) {
  const p = m.play, e = [], D = 1 - m.half, live = m.phase === 'live' || (m.phase === 'after' && !!m.contact), hr = p.log.hr;
  const sk = m.skillOn ? skillState(m) : null, gi = sk?.b === 'giant';
  for (const f of p.F) e.push({ ...(f.lift > 0 ? { y: f.lift } : f.blown !== undefined && p.t - f.blown < 0.75 && live ? { tb: p.t - f.blown, y: Math.sin(((p.t - f.blown) / 0.75) * Math.PI) * 2.2 } : null), k: 'f' + D + f.pid, s: D, pid: f.pid, role: f.pos === 'C' ? 'c' : 'f', x: f.x, z: f.z, r: f.pos === 'P' && ['set', 'pitch'].includes(f.anim) ? 0 : f.anim === 'crouch' || f.anim === 'mitt' ? Math.PI : f.rot, a: f.anim, t: f.at, pos: f.pos });
  if (sk?.p === 'shadow') { const f = p.f('P'), s = e.find(q => q.pos === 'P'); [-1, 1, -2, 2].forEach((k, i) => e.push({ ...s, k: 'c' + D + i + f.pid, pos: undefined, cl: true, x: f.x + k * 1.15, z: f.z - Math.abs(k) * 0.35 })); }
  // 分身疊羅漢：分身跟著跑，到落點疊成高塔
  if (sk?.f === 'pile' && m.phase === 'live' && p.big) { const g = p.big.plan, f = p.big.f, s = e.find(q => q.pid === f.pid && q.role !== 'r'), N = Math.min(7, Math.max(2, Math.ceil((g.y - 0.6) / 1.75))), k = clamp(1 - (g.i - p.pi) / 45, 0, 1), u = k * k * (3 - 2 * k), H = Math.max(0, (g.y - 1.9) / (N - 1)); for (let i = 0; i < N; i++) { const a = (i / N) * 6.28, r = (1 - u) * 1.7; e.push({ ...s, k: 'c' + D + i + f.pid, pos: undefined, cl: true, tw: true, x: f.x + (g.x - f.x) * u + Math.cos(a) * r, z: f.z + (g.z - f.z) * u + Math.sin(a) * r, y: Math.min(H, 1.95) * i * u + (H > 1.95 ? (H - 1.95) * i * u : 0), a: u > 0.25 ? 'under' : s.a }); } }
  if (live) for (const f of p.F) if (f.stun && f.react > 0) { const q = e.find(o => o.pid === f.pid && !o.cl); if (q) q.stun = true; }
  // 觸殺：手套要碰到的位置（滑壘時碰腿，跑步時碰身體）
  { const h = p.holder; if (h && (h.anim === 'tagset' || (h.anim === 'tag' && h.at < 0.42))) { const r = p.R.find(q => q.pid === h.tagP), q = e.find(o => o.pid === h.pid && !o.cl); if (r && q) { const lo = r.anim === 'slide'; q.tg = { x: r.x, y: lo ? 0.42 : 0.84, z: r.z }; if (lo) q.a = 'taglo'; } } }
  // 等球時先舉手套或蹲低，不要球到了才突然變姿勢
  if (m.phase === 'live' && p.ball.mode === 'free' && !p.holder && p.primary) { const f = p.primary, q = e.find(o => o.pid === f.pid), h = Math.hypot(p.ball.x - f.x, p.ball.z - f.z), y = p.ball.y; if (q && ['ready', 'idle'].includes(q.a)) { if (p.inAir && y > 1.6 && h < 14) { q.a = 'under'; q.r = Math.atan2(p.ball.x - f.x, p.ball.z - f.z); } else if (!p.inAir && y < 1 && h < 6) { q.a = 'low'; q.r = Math.atan2(p.ball.x - f.x, p.ball.z - f.z); } } }
  const bat = p.battery, bs = m.batSide(), bx = (bs === 'L' ? 1.08 : -1.08) * (gi ? 2.05 : 1); let swinging = false;
  if (m.phase !== 'over') {
    const swT = st.swingT >= 0 ? m.time - st.swingT : -1;
    if (!bat || (live && bat.delay > 0) || (live && swT >= 0 && swT < 0.5 && p.t < 0.5)) { swinging = !!bat; let a = 'stance', t = m.time; if (m.buntShow || m.swingIn?.type === 'bunt' || m.contact?.type === 'bunt') { a = 'bunt'; t = m.phase === 'windup' ? Math.max(0, m.pt - 0.55) : 1; if (m.phase === 'set') a = 'stance'; } else if (swT >= 0) { a = 'swing'; t = swT < m.LEAD ? (swT / m.LEAD) * 0.14 : swT - m.LEAD + 0.14; } else if (m.phase === 'windup' && m.pt > 0.85) { a = 'load'; t = m.pt - 0.85; } else if (m.phase === 'flight') { a = 'load'; t = m.pt + 0.25; }
      const gone = m.phase === 'after' && m.nextBatter && !bat; if (!gone || m.pt < 0.9) e.push({ k: 'b' + m.half + m.batterPid(), s: m.half, pid: m.batterPid(), role: 'b', ld: m.phase === 'flight' ? clamp((m.pt - Math.max(0, m.pitch.T - 0.72)) / 0.5, 0, 1.4) : 0, x: bx, z: 0.1, r: bs === 'L' ? -Math.PI / 2 : Math.PI / 2, a, t, side: bs, sc: gi ? 2.5 : undefined, bs: sk?.b === 'bat' ? 3.6 : undefined, aim: (m.pitch ? m.pitch.loc.y : 0.85) / (gi ? 2.3 : 1) }); }
  }
  for (const r of p.R) { if (st.leave?.has(r)) continue; if ((r === bat && swinging) || (r.out && r.at > 1.6 && r.anim === 'out' && st.rv?.pid !== r.pid)) continue; if (r.scored && !r.home && r.at > 2.4) continue; let { x, z } = r; if (r === bat && r.s < 0.14) { const k = 1 - r.s / 0.14; x += bx * k; z += 0.1 * k; } e.push({ k: 'r' + m.half + r.pid, s: m.half, pid: r.pid, role: 'r', x, z: z + (r.scored && !r.home ? 1.5 + r.at * 0.8 : 0), r: r.anim === 'lead' ? Math.atan2(-x, -z - 18) : r.rot, a: hr && r.anim === 'run' ? 'trot' : r.anim, t: r.at, fist: r === bat, jet: r.jet, sc: gi && r === bat ? 2.5 : undefined }); }
  if (st.leave) e.push(...st.leave.frames());
  let star = null; const ce = st.cel; if (ce && m.phase === 'after') { const q = e.find(x => x.pid === ce.pid && x.role === ce.role); if (q) { q.y = undefined; q.a = ce.a; q.t = m.time - ce.t0; if (ce.r !== undefined) q.r = ce.r; q.cel = true; offBag(q, m.time - ce.t0 + 0.12); star = ce.cam && m.pt > 0.3 ? q : null; } }
  if (st.rv?.out && !st.rv.call) { const q = e.find(x => x.pid === st.rv.pid && x.role === 'r'); if (q && q.a === 'out') { q.a = 'lead'; q.t = m.time; } } // 判決還沒定案，先不演出局
  if (st.umps) e.push(...umpFrames(st.umps)); if (star) front(e, star, m.pt);
  const b = m.ballPos({}); let hold = null, hand = 0; if (m.phase === 'set' || m.phase === 'windup') { hold = 'f' + D + p.f('P').pid; hand = m.phase === 'windup' && m.pt > 0.55 ? 1 : 0; } else if (p.holder && p.ball.mode === 'held' && (m.phase === 'live' || m.phase === 'after') && m.live !== undefined && (m.phase === 'live' || m.contact)) { hold = 'f' + D + p.holder.pid; hand = p.holder.anim === 'throw' ? 1 : 0; }
  if (hold && !e.some(q => q.k === hold)) b.hide = true;
  if (m.skillOn) for (const q of e) if (!q.cl && (q.role === 'b' || q.pos === 'P') && mageAt(m, q.s, q.pid)) q.mage = true;
  return { dom: domState(m), mg: magicState(m), vine: p.vine && p.t - p.vine.t < 0.7 ? { ...p.vine, k: (p.t - p.vine.t) / 0.7 } : null, b, hold, hand, e, ph: m.phase, tr: st.trail || 0, th: m.phase === 'flight' && m.pitch?.g > 0 ? 1 + m.pitch.g * 0.45 : 1, col: st.trailCol, t: m.time, fp: !!(m.pitch?.fire && ['windup', 'flight'].includes(m.phase)), sk, bh: !!b.hide, fb: m.fire[m.half] || !!(m.contact?.fire && m.phase === 'live') };
}

// 在壘上慶祝：往前跨一步離開壘包，腳才有地方踩
function offBag(q, t) { const B = BASES.find((b, i) => i && Math.hypot(b.x - q.x, b.z - q.z) < 0.7); if (!B) return; const k = clamp(t / 0.4, 0, 1), u = k * k * (3 - 2 * k), d = 0.78 - ((q.x - B.x) * Math.sin(q.r) + (q.z - B.z) * Math.cos(q.r)); if (d > 0) { q.x += Math.sin(q.r) * d * u; q.z += Math.cos(q.r) * d * u; } }
// 專屬慶祝的近景：把擋在鏡頭前、或貼在主角身上的人先請出畫面
export const celCam = (q, t) => { const fx = Math.sin(q.r), fz = Math.cos(q.r), k = t * 0.35 - 0.5; return [q.x + fx * 4.7 + fz * k, q.z + fz * 4.7 - fx * k]; };
function front(e, q, t) {
  const [cx, cz] = celCam(q, t), dx = q.x - cx, dz = q.z - cz, L = Math.hypot(dx, dz);
  for (let i = e.length - 1; i >= 0; i--) { const o = e[i]; if (o === q) continue; const u = ((o.x - cx) * dx + (o.z - cz) * dz) / (L * L), w = Math.abs((o.x - cx) * dz - (o.z - cz) * dx) / L; if (Math.hypot(o.x - q.x, o.z - q.z) < 1.15 || (u > -0.25 && u < 1.05 && w < 0.75 + u * 0.5)) e.splice(i, 1); }
}
// 兩個 60Hz 影格之間補間，螢幕更新率不同步時也不會一頓一頓
export function lerpFrame(A, B, u) {
  if (!A || A === B || u >= 1) return B; const L = (a, b) => a + (b - a) * u, far = Math.hypot(B.b.x - A.b.x, B.b.y - A.b.y, B.b.z - A.b.z) > 3.5, b = A.hold !== B.hold || far ? B.b : { x: L(A.b.x, B.b.x), y: L(A.b.y, B.b.y), z: L(A.b.z, B.b.z) };
  const e = B.e.map((q, i) => { let p = A.e[i]; if (!p || p.k !== q.k || p.role !== q.role) p = A.e.find(o => o.k === q.k && o.role === q.role); if (!p || Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > 3) return q; const d = Math.atan2(Math.sin(q.r - p.r), Math.cos(q.r - p.r)); return { ...q, y: q.y || p.y ? L(p.y || 0, q.y || 0) : undefined, x: L(p.x, q.x), z: L(p.z, q.z), r: p.r + d * u, t: p.a === q.a && q.t >= p.t ? L(p.t, q.t) : Math.max(0, q.t - (1 - u) / 60) }; });
  return { ...B, b, e, t: L(A.t, B.t) };
}
// 腳邊有壘包時，把壘包位置換成人物自己的座標，腳就會踩在上面
const bagOut = { x: 0, z: 0, a: 0, k: 1 };
function bagAt(x, z, r, sc) { for (let i = 1; i < 4; i++) { const dx = BASES[i].x - x, dz = BASES[i].z - z; if (dx * dx + dz * dz < 1.2) { const s = Math.sin(r), c = Math.cos(r); bagOut.x = (dx * c - dz * s) / sc; bagOut.z = (dx * s + dz * c) / sc; bagOut.a = r; bagOut.k = sc; return bagOut; } } return null; }
const W = 11; // 慣性回彈速率

export class View {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.foc = new THREE.Vector4(30, 50, 0, 0); this.squadReady = true; this.gfx = GFX.high; this.tier = 'high'; this.auto = true; this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.NoToneMapping;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, 1, 0.1, 900); this.cam.position.set(0, 30, 60); this.look = V(0, 0, -30); this.chars = new Map(); this.dpr = Math.min(devicePixelRatio || 1, 1.5); this.shake = 0; this.t = 0; this.ft = 16; this.fx = new FX(this.scene); this.sk = new SkillFX(this);
    this.hemi = new THREE.HemisphereLight('#eaf4ff', '#7d9a62', 1.25); this.scene.add(this.hemi); this.fill = new THREE.DirectionalLight('#ffffff', 0.5); this.fill.position.set(-20, 30, 60); this.scene.add(this.fill);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fbfaf4'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#d3372c'; x.lineWidth = 4; for (const o of [10, 54]) { x.beginPath(); x.moveTo(o, 0); x.bezierCurveTo(o + 14, 20, o - 14, 44, o, 64); x.stroke(); } const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshToonMaterial({ map: tx, emissive: '#555555' })); this.ball.renderOrder = 3; this.halo = new THREE.Mesh(new THREE.SphereGeometry(1.22, 14, 10), new THREE.MeshBasicMaterial({ color: '#141a24', side: THREE.BackSide })); this.ball.add(this.halo); this.scene.add(this.ball);
    const sm = new THREE.MeshBasicMaterial({ color: '#0a1410', transparent: true, opacity: 0.3, depthWrite: false }); this.sh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.42, 18).rotateX(-Math.PI / 2), sm, 34); this.sh.frustumCulled = false; this.sh.renderOrder = 1; this.scene.add(this.sh);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb23e', transparent: true, opacity: 0.9, depthWrite: false })); this.mark.visible = false; this.scene.add(this.mark);
    this.you = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffb23e' })); this.you.visible = false; this.scene.add(this.you);
    if (canvas.after) { const s = (this.sn = document.createElement('canvas')); s.id = 'snap'; s.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;opacity:0'; canvas.after(s); this.snx = s.getContext('2d', { alpha: false }); }
    this.stage = new Stage(this); this.realm = new Realm(this); this.magic = new Magic(this); this.post = new Post(this.r); this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() { const w = vp.w, h = vp.h; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.scene.userData.h = (h * this.dpr) / 2; if (this.gfx.post) this.post.size(w * this.dpr, h * this.dpr); }
  setQuality(q = 'auto') { const auto = q === 'auto'; if (this.q === q) return; this.q = q; this.auto = auto; this.locked = false; this.ups = 0; this.slow = this.good = 0; this.tryFrom = null; { const r = devicePixelRatio || 1; this.dpr = q === 'ultra' ? Math.min(2.5, Math.max(r, 1.5)) : Math.min(r, q === 'high' ? 2 : 1.5); } this.setTier(auto ? (this.phone ? 'mid' : 'high') : q); }
  glow(k) { this.post.final.uniforms.glow.value = 0.06 * k; }
  // 人物模型與燈光秀可以單獨指定，沒指定就跟著畫質
  setDetail(model = '', show = '') { this.mq = model; this.sq = show; this.applyShow(); }
  get hiPx() { return MODEL[this.mq] ?? this.gfx.hi; }
  get show() { return this.sq ? +this.sq : this.gfx.show; }
  applyShow() { this.fx.k = [0.45, 1, 1.4][this.show]; }
  setTier(t) { this.tier = t; this.gfx = GFX[t]; FINE.value = t === 'low' ? 0 : 1; setDecal(t === 'low' || t === 'mid' ? 2 : 3); this.applyTier(); this.applyShow(); this.resize(); }
  applyTier() { const s = this.stad, g = this.gfx; if (!s) return; if (s.sun.shadow.mapSize.x !== g.shadow) { s.sun.shadow.mapSize.set(g.shadow, g.shadow); s.sun.shadow.map?.dispose(); s.sun.shadow.map = null; } }
  setStadium(theme, home, away, weather = null) {
    if (this.stad) { this.scene.remove(this.stad.group); this.stad.dispose(); } this.theme = theme; const s = (this.stad = createStadium({ theme, homeColors: home.colors, awayColors: away.colors, near: this.hiPx < 400, homeName: home.name, awayName: away.name, homeAbbr: home.abbr, awayAbbr: away.abbr, flag: home.abbr === 'TOR' ? 'ca' : { cpbl: 'tw', npb: 'jp', mlb: 'us' }[home.league] || 'tw', weather })); this.sky ||= new Sky(this.scene); this.wx = s.indoor ? null : weather; this.sky.set(this.wx, s.petals && !s.style.snow, this.tier === 'low' || this.phone); this.scene.add(s.group); this.scene.background = s.background; this.scene.fog = s.fog;
    this.hemi.intensity = s.indoor || s.style.night ? 0.8 : 0.84; const E = { classic: ['#b9dcf5', '#6f7f4c'], dome: ['#a9c2cf', '#6b7f68'], night: ['#33507a', '#33473f'], star: ['#5a68b4', '#46506a'], sunset: ['#e8a98c', '#77684c'], sakura: ['#d6dff2', '#7b8a5c'], canyon: ['#c9dcee', '#8f7a50'], mountain: ['#b4d9f6', '#66803f'] }[theme] || s.style.env || ['#b9dcf5', '#6f7f4c'], G = { rain: '#7d8a93', snow: '#c9d4da', cloud: '#b3c2ca' }[this.wx?.kind]; this.scene.environment?.dispose(); this.scene.environment = makeEnv(this.r, G && !s.style.night ? G : E[0], E[1], !!s.style.night); this.applyTier(); this.stage.bind(); this.realm.bind(); this.magic.reset();
  }
  setTeams(m) { for (const c of this.chars.values()) c.dispose(); this.chars.clear(); this.m = m; this.sk.reset(); }
  char(e) { let c = this.chars.get(e.k + e.role); if (!c) { const T = e.role === 'u' ? UMP : e.role === 'a' ? CASTT : this.m.T[e.s]; c = new Character(T.players[e.pid] || { id: e.pid + T.id, name: '', num: '', throws: 'R', bats: 'R', r: { pow: 45 } }, T, { role: e.role, home: e.s === 1 && e.role !== 'u' }); this.chars.set(e.k + e.role, c); this.scene.add(c.group); if (['f', 'b', 'r'].includes(e.role) && !e.cl && mageAt(this.m, e.s, e.pid)) wearHat(c); if (e.cl) this.trimClones(); } return c; }
  // 分身最多留 16 個，舊的先丟
  trimClones() { const L = [...this.chars].filter(([k]) => k[0] === 'c'); for (let i = 0; i < L.length - 16; i++) { L[i][1].dispose(); this.chars.delete(L[i][0]); } }
  // 換局時預先建立，避免比賽中卡頓
  warm(m) { const list = []; for (const f of m.play.F) list.push({ k: 'f' + (1 - m.half) + f.pid, s: 1 - m.half, pid: f.pid, role: f.pos === 'C' ? 'c' : 'f' }); const o = m.T[m.half].order; for (const q of o) for (const r of 'br') list.push({ k: r + m.half + q.pid, s: m.half, pid: q.pid, role: r }); for (let i = 0; i < SQUAD; i++) list.push({ k: 'd' + (1 - m.half) + i, s: 1 - m.half, pid: 'cheer' + i, role: 'd' }); list.push({ k: 'm' + (1 - m.half), s: 1 - m.half, pid: 'coach', role: 'm' }); for (let i = 0; i < 4; i++) list.push({ k: 'u' + i, s: 0, pid: 'ump' + i, role: 'u' }); this.queue = list; }
  draw(F, dt, { hideC = false, trailScale = 1 } = {}) {
    this.t += dt; if (this.queue?.length) { const c = this.char(this.queue.shift()); c.group.visible = false; }
    for (const c of this.chars.values()) c.used = false; const bp = this.bp || (this.bp = V()), M = new THREE.Matrix4(); bp.set(F.b.x, F.b.y, F.b.z); let n = 0, holder = null, built = 0; const S = this.apart(F.e), kpx = (vp.h * this.dpr * 1.75) / (2 * Math.tan((this.cam.fov * Math.PI) / 360));
    for (const [ei, e0] of F.e.entries()) {
      const e = e0, c = this.char(e); const [px, pz, dg] = this.follow(c, e, S[ei][0], S[ei][1], dt); c.used = true; const y = groundY(px, pz) + (e.y || 0), sc = e.sc || 1; c.group.position.set(px, y, pz); c.sc = c.rot === undefined ? (e.cl ? 0.15 : sc) : Math.abs(sc - (c.sc || 1)) < 0.004 ? sc : damp(c.sc || 1, sc, 7, dt); c.group.scale.setScalar(c.sc);
      if (!(hideC && e.role === 'c')) { const big = kpx / Math.max(1, Math.hypot(this.cam.position.x - px, this.cam.position.y - 1, this.cam.position.z - pz)), hp = this.hiPx, want = e.role === 'd' ? hp < 400 : c.hi ? big > hp * 0.75 : big > hp; if (want !== c.hi && (c.geos[want ? 1 : 0] || !built++)) c.detail(want); } if (c.rot === undefined) c.rot = e.r; let d = e.r - c.rot; d = Math.atan2(Math.sin(d), Math.cos(d)); c.rot += d * (1 - Math.exp(-({ dive: 26, throw: 22, slide: 24, jump: 20, field: 18, catch: 18 }[e.a] || 13) * dt)); c.group.rotation.y = c.rot; c.group.rotation.x = e.tb ? -e.tb * 14 : 0;
      const reach = e.role === 'c' || e.role === 'f' ? (e.tg ? (this._tg ||= V()).set(e.tg.x, e.tg.y, e.tg.z) : F.hold ? null : bp) : null; c.apply({ anim: e.a, at: e.t, dt: dg, v: c.v, ph: c.ph, batSide: e.side, ld: e.ld, aimY: e.aim, bag: bagAt(px, pz, c.rot, c.sc), ball: reach, reach: e.role === 'c' ? 2.4 : 2.0, fist: e.fist }); if (e.role === 'b') { c.bz = damp(c.bz || 1, e.bs || 1, 7, dt); if (c.bz > 1.01) c.bones[13].scale.set(c.bz, 1 + (c.bz - 1) * 0.22, c.bz); } if (F.hold === e.k && (e.role === 'f' || e.role === 'c')) holder = c;
      if (e.role === 'b' && e.a === 'swing' && e.t > 0.02 && e.t < 0.34) { c.group.updateMatrixWorld(true); this.fx.swoosh(c.batTip(this._b1 ||= V(), 0.86), c.batTip(this._b2 ||= V(), 0.42), F.fb); }
      c.group.visible = !(hideC && (e.role === 'c' || e.k === 'u0')); if (c.group.visible && n < 32) this.sh.setMatrixAt(n++, M.makeScale(c.sc, 1, c.sc).setPosition(px, y - (e.role === 'd' ? 0 : e.y || 0) + 0.025, pz));
      if (e.a === 'slide' && Math.random() < 0.5) this.fx.dust(e, 1, 0.8); if (e.a === 'dive' && e.t < 0.6 && e.t > 0.25 && Math.random() < 0.5) this.fx.grass(e, 2);
    }
    for (const c of this.chars.values()) if (!c.used) { c.group.visible = false; c.rot = undefined; c.lx = undefined; }
    if (holder) { holder.group.updateMatrixWorld(true); F.hand ? holder.throwHand(bp) : holder.gloveHand(bp); }
    (this.tw ||= new Towels(this.scene)).update(F, this.chars, this.m?.T || []); this.realm.update(F, dt, F.domU); this.sk.update(F, dt, bp); this.magic.update(F, dt, bp); this.easeBall(F, bp, dt); this.dropBat(F, dt);
    const dist = this.cam.position.distanceTo(bp), tanF = Math.tan((this.cam.fov * Math.PI) / 360), R = F.hold ? 0.05 : clamp(dist * tanF * (F.ph === 'flight' ? 0.0125 : 0.0118), 0.046, 0.34); this.ball.position.copy(bp); this.ball.scale.setScalar(R); this.ball.visible = !F.bh && !(F.sk?.p === 'melon' && F.ph === 'flight'); this.ball.rotation.x += dt * 22; this.ball.rotation.z += dt * 7; if (n < 34 && !F.hold && this.ball.visible) { const k = clamp(1.1 - bp.y * 0.02, 0.45, 1) * clamp(R * 6, 0.3, 1.3); this.sh.setMatrixAt(n++, M.makeScale(k, 1, k).setPosition(bp.x, 0.035 + groundY(bp.x, bp.z), bp.z)); }
    if (F.fp && (F.ph === 'flight' || F.hand)) for (let i = 0; i < 3; i++) this.fx.spawn({ x: bp.x + (Math.random() - 0.5) * 0.12, y: bp.y + (Math.random() - 0.5) * 0.12, z: bp.z, vx: (Math.random() - 0.5) * 0.8, vy: Math.random() * 0.9, vz: -1.5, g: -1.2, drag: 1, c: new THREE.Color(['#ff5a2a', '#ffb23e', '#fff0a0'][i]), life: 0.25 + Math.random() * 0.3, size: 0.16 + Math.random() * 0.2, a: 0.85 });
    if (F.fb) { const b = F.e.find(e => e.role === 'b'), p = b || (F.ph === 'live' ? { x: bp.x, z: bp.z, y: bp.y } : null); if (p) for (let i = 0; i < 2; i++) this.fx.spawn({ x: p.x + (Math.random() - 0.5) * (b ? 0.9 : 0.2), y: b ? Math.random() * 1.7 : p.y, z: p.z + (Math.random() - 0.5) * (b ? 0.8 : 0.2), vx: 0, vy: b ? 1.6 : 0, vz: 0, g: -1.5, drag: 0.6, c: new THREE.Color(['#ff5a2a', '#ffb23e', '#ffe58a'][(Math.random() * 3) | 0]), life: 0.3 + Math.random() * 0.45, size: b ? 0.1 + Math.random() * 0.14 : 0.4, shape: b ? 1 : 0, a: 0.8 }); }
    this.sh.count = n; this.sh.instanceMatrix.needsUpdate = true; this.fx.setTrail(!!F.tr && !F.hold && !F.bh, F.col || '#ffffff', F.tr === 2 ? 0.95 : 0.6); this.fx.update(dt, this.cam, bp, R * (F.tr === 2 ? 1.6 : 1) * (F.th || 1) * trailScale); this.stad?.update(dt, this.t); this.sky?.update(dt, this.cam.position, this.look, kpx / 1.75);
    if (this.you.visible) { this.you.rotation.y += dt * 3; } this.mark.material.opacity = 0.55 + Math.sin(this.t * 9) * 0.3;
    if (this.calm) this.shake = 0; if (this.shake > 0.001) { this.cam.position.x += (Math.random() - 0.5) * this.shake; this.cam.position.y += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-9 * dt); }
    if (this.gfx.post) this.post.render(this.scene, this.cam, this.foc); else this.r.render(this.scene, this.cam); this.drawn = true; this.perf(dt);
  }
  // 慣性：引擎裡的起步、急停、接球位移是瞬間的，畫面上用彈簧把落差平順吃掉
  follow(c, e, x, z, dt) {
    const same = c.la === e.a && e.t >= c.lt, dg = same ? Math.min(0.1, e.t - c.lt) : Math.min(0.05, dt); c.la = e.a; c.lt = e.t;
    if (c.lx === undefined) { c.ox = c.oz = c.ux = c.uz = c.vx = c.vz = 0; c.v = 0; c.ph ??= 0; if (e.role === 'r') { const b = this.chars.get('b' + e.k.slice(1) + 'b'); if (b?.group.visible && b.lx !== undefined && Math.hypot(b.lx - x, b.lz - z) < 2.5) { c.adopt(b); c.rot = b.rot; c.ox = b.group.position.x - x; c.oz = b.group.position.z - z; } } }
    else if (dg > 0.0005) {
      let dx = x - c.lx, dz = z - c.lz; const d = Math.hypot(dx, dz); if (d > 4) { c.ox = c.oz = c.ux = c.uz = c.vx = c.vz = 0; dx = dz = 0; }
      else { if (d > 0.1 + 11 * dg) { const k = 1 - Math.min(d, Math.hypot(c.vx, c.vz) * dg) / d; c.ox -= dx * k; c.oz -= dz * k; dx *= 1 - k; dz *= 1 - k; } // 位置跳動
        const vx = dx / dg, vz = dz / dg; if (c.on) { c.ux += c.vx - vx; c.uz += c.vz - vz; } c.vx = vx; c.vz = vz; const E = Math.exp(-W * dg), px = (c.ux + W * c.ox) * dg, pz = (c.uz + W * c.oz) * dg; c.ux = (c.ux - W * px) * E; c.uz = (c.uz - W * pz) * E; c.ox = (c.ox + px) * E; c.oz = (c.oz + pz) * E; const o = Math.hypot(c.ox, c.oz); if (o > 1.9) { c.ox *= 1.9 / o; c.oz *= 1.9 / o; } }
      const sp = Math.min(10, Math.hypot(c.vx + c.ux, c.vz + c.uz)); c.v += (sp - c.v) * (1 - Math.exp(-14 * dg)); c.ph += cadence(c.v) * (e.a === 'trot' ? 0.8 : 1) * dg;
    }
    c.on = true; c.lx = x; c.lz = z; return [x + c.ox, z + c.oz, dg];
  }
  // 球進手套、離手時由原位置滑過去，不瞬移
  easeBall(F, bp, dt) {
    const o = (this.bo ||= V()), l = (this.bl ||= V()); if (this.bh !== F.hold && this.bh !== undefined) { o.subVectors(l, bp); if (o.length() > 2.2 || (F.ph === 'flight' && !F.hold) || F.ph === 'set') o.set(0, 0, 0); } this.bh = F.hold; if (o.lengthSq() > 1e-6) { o.multiplyScalar(Math.exp(-22 * dt)); bp.add(o); } l.copy(bp);
  }
  // 打者起跑後把球棒甩在地上
  dropBat(F, dt) {
    const b = F.e.find(e => e.role === 'b'), q = (this.bt ||= { on: false }); if (!q.g) { q.g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: '#d9a861', roughness: 0.5 }), k = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.8 }); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.55, 12).translate(0, 0.28, 0), m), h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.42, 10).translate(0, -0.2, 0), k); a.castShadow = h.castShadow = true; q.g.add(a, h); q.g.visible = false; this.scene.add(q.g); }
    if (b) { q.was = b; q.on = false; const c = this.chars.get(b.k + 'b'); if (c) { q.col = c.look.bat; c.batTip(q.p ||= V(), 0.42); c.bones[13].getWorldQuaternion(q.r ||= new THREE.Quaternion()); } } else if (q.was) { const r = F.e.find(e => e.role === 'r' && e.pid === q.was.pid); q.was = null; if (r && q.p) { q.on = true; q.g.position.copy(q.p); q.g.quaternion.copy(q.r); q.g.children[0].material.color.set(q.col || '#d9a861'); { const ox = q.p.x - r.x, oz = q.p.z - r.z, l = Math.hypot(ox, oz) || 1; q.v = V((ox / l) * 2.6, -0.4, (oz / l) * 2.6 + 0.5); } q.w = V(3 + Math.random() * 3, 2, 5); } }
    if (q.on && ['set', 'windup', 'show', 'flight'].includes(F.ph)) q.on = false; q.g.visible = q.on; if (!q.on) return; const y0 = 0.055; if (q.g.position.y > y0 || q.v.y > 0) { q.v.y -= 9.8 * dt; q.g.position.addScaledVector(q.v, dt); q.g.rotateOnWorldAxis(this._x1 ||= V(1, 0, 0), q.w.x * dt); q.g.rotateOnWorldAxis(this._z1 ||= V(0, 0, 1), q.w.z * dt); if (q.g.position.y <= y0) { q.g.position.y = y0; q.v.y = 0; q.a = q.g.quaternion.clone(); const d = V(0, 1, 0).applyQuaternion(q.a); d.y = 0; if (d.lengthSq() < 0.01) d.set(1, 0, 0.2); q.z = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()); } } else if (q.z) q.g.quaternion.slerp(q.z, 1 - Math.exp(-16 * dt));
  }
  // 切鏡（重播、換場）後位置重新起算，不要從上一個鏡頭滑過來
  cutMotion() { this.realmCut = true; for (const c of this.chars.values()) { c.lx = c.rot = undefined; } this.bh = undefined; if (this.bt) { this.bt.was = null; this.bt.on = false; if (this.bt.g) this.bt.g.visible = false; } }
  // 兩名球員靠太近時稍微分開，避免身體互相穿過
  apart(E) {
    const P = (this._ap ||= []); P.length = 0; for (const e of E) P.push([e.x, e.z]); for (let it = 0; it < 2; it++) for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { if (E[i].role === 'd') continue; const a = P[i], b = P[j]; let dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz); const R = E[i].tg || E[j].tg ? 1 : E[i].a === 'cheer' ? 0.66 : 0.74; if (d >= R || (E[i].role === 'u' && E[j].role === 'u')) continue; if (d < 0.02) { dx = 0.7; dz = 0.7; d = 1; } let k = ((R - Math.min(d, R)) / 2) / d; const ui = E[i].role === 'u', uj = E[j].role === 'u'; if (ui || uj) { k *= 2; if (ui) { a[0] -= dx * k; a[1] -= dz * k; } else { b[0] += dx * k; b[1] += dz * k; } continue; } a[0] -= dx * k; a[1] -= dz * k; b[0] += dx * k; b[1] += dz * k; } return P;
  }
  // 自動調整解析度維持流暢
  perf(dt) {
    if (document.hidden || dt > 0.2 || this.locked) return; this.ft = this.ft * 0.98 + Math.min(dt * 1000, 40) * 0.02; // 單格卡頓（載入、編譯）不算慢
    this.pfT = (this.pfT || 0) + dt; if (this.pfT < 3) return; this.pfT = 0;
    if (this.tryFrom) { // 降了沒有變快：瓶頸不在像素，恢復畫質並停止調整
      if (this.ft > this.tryFrom.ft * 0.9) { this.dpr = this.tryFrom.dpr; this.locked = true; this.resize(); return; } this.tryFrom = null;
    }
    this.slow = this.ft > 19 ? (this.slow || 0) + 1 : 0; this.good = this.ft < 17.4 ? (this.good || 0) + 1 : 0; if (this.slow === 1) return; // 連續兩次都慢才降
    if (this.slow && this.auto && this.tier !== 'low') { this.setTier(this.tier === 'high' ? 'mid' : 'low'); this.ft = 16; this.slow = 0; return; }
    if (this.auto && this.good >= 6 && (this.ups || 0) < 2 && this.tier !== (this.phone ? 'mid' : 'high')) { this.ups = (this.ups || 0) + 1; this.good = 0; this.setTier(this.tier === 'low' ? 'mid' : 'high'); return; } // 順暢一陣子就升回來，最多試兩次
    if (this.ft > 20 && this.auto && this.dpr > 0.75) { this.tryFrom = { ft: this.ft, dpr: this.dpr }; this.dpr = Math.max(0.75, this.dpr * 0.8); this.resize(); }
  }
  setCam(pos, look, fov, k = 0, dt = 0) { if (!k) { if (!this.noSnap && this.jumped(pos, look, fov)) this.snap(); this.cam.position.copy(pos); this.look.copy(look); this.cam.fov = fov; } else { const a = 1 - Math.exp(-k * dt); this.cam.position.lerp(pos, a); this.look.lerp(look, a); this.cam.fov = damp(this.cam.fov, fov, k, dt); } this.cam.lookAt(this.look); this.cam.updateProjectionMatrix(); }
  // 換鏡頭時把上一個畫面留住再淡掉。hold 秒內完全蓋住（棒球轉場掃過前用），之後 fade 秒淡出
  snap(hold = 0, fade = 0.24) {
    if (!this.sn || !this.stad || document.hidden || !this.drawn) return; const now = performance.now(); if (now < (this.snT || 0)) return; this.snT = now + 90 + hold * 1000;
    if (this.gfx.post) this.post.render(this.scene, this.cam, this.foc); else this.r.render(this.scene, this.cam);
    const c = this.r.domElement, s = this.sn; if (s.width !== c.width || s.height !== c.height) { s.width = c.width; s.height = c.height; } this.snx.drawImage(c, 0, 0);
    const T = (hold + fade) * 1000; this.snA?.cancel(); this.snA = s.animate([{ opacity: 1 }, { opacity: 1, offset: hold / (hold + fade), easing: 'ease-in-out' }, { opacity: 0 }], { duration: T });
  }
  // 鏡頭瞬間跳到別處（不是平移）時自動淡接
  jumped(pos, look, fov) { const a = this.cam.position, d = a.distanceTo(pos); if (d > 2.5 || Math.abs(this.cam.fov - fov) > 9) return true; const u = (this._ju ||= V()).subVectors(this.look, a).normalize(), w = (this._jw ||= V()).subVectors(look, pos).normalize(); return u.dot(w) < 0.965; }
  // 常用機位（手機畫面小：鏡頭拉近，並把好球帶放在畫面中間）
  camBat(side, dt, cut, big) { this.foc.set(50, 135, 0.28, 0); const wide = clamp(1.6 / this.cam.aspect, 1, 1.4); this.setCam(big ? V(0, 2.1, 7.6) : V(0.0, 1.62, 5.3), V(0, big ? 1.9 : this.phone ? 0.36 : 1.02, -6), (big ? 32 : this.phone ? 22.5 : 27) * wide, cut ? 0 : 6, dt); }
  camPitch(dt, cut, lefty, big) { this.foc.set(31, 45, 0.8, 0); const s = lefty ? -1 : 1, wide = clamp(1.6 / this.cam.aspect, 1, 1.4); this.setCam(V(1.42 * s, 2.7, -26.5), V(-0.03 * s, big ? 1.95 : this.phone ? 0.86 : 0.93, 0), (big ? 11.5 : this.phone ? 5.3 : 6.7) * wide, cut ? 0 : 6, dt); }
  camPlay(F, dt, cut, focus) { this.foc.z = 0;
    const b = F.b, d = Math.hypot(b.x, b.z), hi = clamp(b.y, 0, 34), tgt = V(b.x * 0.72, Math.min(hi * 0.55, 13), Math.min(-9, b.z * 0.82)); if (focus) tgt.lerp(V(focus.x, 1, focus.z), 0.3); const Z = F.sk?.zm;
    if (Z) { const T = V(Z.x, Z.up ? Z.y : clamp(Z.y * 0.55, 1.2, 7), Z.z), l = Math.hypot(Z.x, Z.z + 6) || 1, R = Z.r || 21, q = V(Z.x - (Z.x / l) * R, Z.up ? Math.max(3, Z.y * 0.75) : 4.4 + Z.y * 0.25, Z.z - ((Z.z + 6) / l) * R); this.setCam(q, T, 38, cut ? 0 : 5.5, dt); return; } // 守備大招：鏡頭推近
    const pos = V(b.x * 0.16, 12.5 + d * 0.055, 15.5 - d * 0.16); const D = pos.distanceTo(tgt); this.setCam(pos, tgt, clamp(2 * Math.atan((11.5 + hi * 0.4) / D) * 57.3, 17, 58) * (this.phone ? 0.84 : 1), cut ? 0 : 3.6, dt);
  }
  // 界外球：鏡頭留在場內轉頭跟球，看球飛進看台。back=飛向本壘後方，改從投手丘前往回看
  camFoul(F, dt, cut, back) {
    this.foc.z = 0; const b = F.b, pos = back ? V(b.x * 0.05, 3.6, -21) : V(b.x * 0.04, 4.6, 9.5), tgt = V(b.x, Math.max(1.2, b.y * 0.94), b.z), D = Math.max(6, pos.distanceTo(tgt));
    this.setCam(pos, tgt, clamp(2 * Math.atan(8.5 / D) * 57.3, 17, 46), cut ? 0 : 7, dt);
  }
  camTitle() { this.foc.z = 0; const t = this.t * 0.05; this.setCam(V(Math.sin(t) * 46, 17 + Math.sin(t * 1.7) * 5, -38 + Math.cos(t) * 46), V(Math.sin(t) * -16, 5, -52 - Math.cos(t) * 12), 50); }
  project(x, y, z, o = {}) { const v = this._pv || (this._pv = V()); v.set(x, y, z).project(this.cam); o.x = (v.x + 1) * 0.5 * vp.w; o.y = (1 - v.y) * 0.5 * vp.h; o.vis = v.z < 1; return o; }
  // 螢幕座標 → 本壘板平面 (z=0)
  plate(mx, my) { const v = this._pw || (this._pw = V()); v.set((mx / vp.w) * 2 - 1, 1 - (my / vp.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position); const k = -this.cam.position.z / v.z; return { x: this.cam.position.x + v.x * k, y: this.cam.position.y + v.y * k }; }
}
export const trailColor = t => PITCH[t]?.color || '#ffffff';
