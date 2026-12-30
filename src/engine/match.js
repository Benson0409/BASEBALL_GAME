// 比賽流程與規則。前端與無畫面模擬共用。
import { PITCH, ZONE, inZone, isFast, heftOf, makePitch, pitchPos, REL_Z } from './pitches.js';
import { Play, POS, alignment } from './play.js';
import { cpuPitch, cpuSwing, cpuManage, gauss } from './ai.js';
import { DT } from './flight.js';
import { BASES, setPark } from './field.js';
import { heatAt } from './heat.js';
import { SKILLS, REST, ASK, KNOCK, force, draw, wants, cpuPitchSkill, cpuBatSkill, cpuField } from './skills.js'; import { signature } from './signature.js';
const amp = (T, id, pw = 1) => (T[id] ? 1 + (T[id] - 1) * pw : 1);
// 打擊技把擊球圈與時機放寬多少
const WIDE = { giant: 1.8, bat: 2.2, split: 1.3, meteor: 1.15, combo: 1.7, dark: 1.2, boss: 1.15, frog: 1.2 }, LONG = { giant: 1.4, bat: 1.6, split: 1.25, jet: 1.15, meteor: 1.1, combo: 1.95, dark: 1.2, boss: 1.15, frog: 1.2 };
export { DT };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function makeRng(seed = (Math.random() * 2 ** 32) >>> 0) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const DIFF = {
  // humW=玩家時機容許倍率，pciK=玩家擊球圈倍率（電腦打者不受影響）
  rookie: { slow: 1.9, press: 0.6, timeW: 0.125, humW: 1.5, assist: 0.55, cpuSkill: 0.15, pciK: 1.6, name: '新秀' },
  pro: { slow: 1.62, press: 1, timeW: 0.1, humW: 1.45, assist: 0.4, cpuSkill: 0.5, pciK: 1.5, name: '職業' },
  legend: { slow: 1.32, press: 1.25, timeW: 0.08, humW: 1.25, assist: 0.12, cpuSkill: 0.85, pciK: 1.22, name: '傳奇' },
};
export const WIND = 1.35, RELEASE = 1.1;

class Side {
  constructor(L, scale) {
    Object.assign(this, { L, id: L.teamId, name: L.name, abbr: L.abbr, colors: L.colors, players: L.players }); this.order = L.order.map(o => ({ ...o })); this.idx = 0; this.scale = scale;
    this.bullpen = L.bullpen.filter(id => !this.order.some(o => o.pos !== 'DH' && o.pid === this.twin(id))); this.bench = L.bench.filter(id => this.twin(id) !== L.sp); this.used = new Set(); this.def = { infield: 'normal', outfield: 'normal', shift: 'none' };
    this.aggr = 0; this.steal = []; this.orderV = 'none'; this.order_ = 'none'; this.batStats = new Map(); this.pitStats = new Map(); this.batLog = []; this.pitLog = [];
    for (const o of this.order) this.addBat(o.pid, o.pos); this.setPitcher(L.sp);
  }
  // 二刀流：同一個人的另一筆資料。投球時只能兼任指定打擊，不會同時站在兩個守位
  twin(pid) { const id = pid.endsWith('p') ? pid.slice(0, -1) : pid + 'p'; return Object.hasOwn(this.players, id) ? id : null; }
  addBat(pid, pos) { if (!this.batStats.has(pid)) { this.batStats.set(pid, { pid, name: this.players[pid].name, pos, ab: 0, r: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, bb: 0, so: 0, sb: 0, pa: 0, gem: 0, err: 0 }); this.batLog.push(pid); } }
  setPitcher(pid) { this.used.add(pid); const p = this.players[pid], cap = (24 + p.p.sta * 0.86) * this.scale; this.pitcher = { pid, energy: 1, cap, inRuns: 0, faced: 0 }; this.pitStats.set(pid, { pid, name: p.name, outs: 0, h: 0, r: 0, bb: 0, so: 0, hr: 0, pitches: 0 }); this.pitLog.push(pid); }
  posOf(pos) { return pos === 'P' ? this.pitcher.pid : this.order.find(o => o.pos === pos)?.pid; }
  bs(pid) { this.addBat(pid, 'PR'); return this.batStats.get(pid); }
  ps() { return this.pitStats.get(this.pitcher.pid); }
}
// 讓 order（打序）與 order（戰術）不混淆：戰術以 tactic 存取
Object.defineProperty(Side.prototype, 'tactic', { get() { return this.order_; }, set(v) { this.order_ = v; } });

export class Match {
  constructor({ away, home, innings = 9, difficulty = 'pro', rng = makeRng(), human = null, fielding = 'auto', autoBat = false, autoPitch = false, superOn = true, pace = 1, askDive = false, skills = false, weather = null, park = 'classic' }) {
    setPark(park);
    this.weather = weather;
    this.rng = rng; this.innings = innings; this.opts = { ...DIFF[difficulty] }; this.human = human; this.fielding = fielding; this.autoBat = autoBat; this.autoPitch = autoPitch; this.LEAD = 0.09; this.askDive = askDive; this.superOn = superOn && !skills; this.skillOn = skills; this.cd = [new Map(), new Map()]; this.rest = [0, 1].map(() => ({ p: 0, b: 0, f: 0 })); this.offer = null; this.noP = 0; this.sk = { p: null, b: null, f: null }; this.skT = { p: 0, b: 0, f: 0 }; this.skS = {}; this.sig = [{}, {}]; this.dom = null; this.spells = []; this.pace = pace; this.visits = [innings > 5 ? 3 : 2, innings > 5 ? 3 : 2]; this.calm = 0; this.mo = [0, 0]; this.fire = [false, false];
    const sc = clamp(innings / 9, 0.55, 1); this.T = [new Side(away, sc), new Side(home, sc)]; this.score = [0, 0]; this.line = [[], []]; this.hits = [0, 0]; this.errs = [0, 0];
    this.inning = 1; this.half = 0; this.outs = 0; this.balls = 0; this.strikes = 0; this.bases = [null, null, null, null]; this.subs = []; this.phase = 'set'; this.time = 0; this.pt = 0; this.over = false; this.pitchNo = 0; this.lastPitch = null; this.walkoff = false; this.playLog = [];
    this.line[0][0] = 0; this.setup();
  }
  on(fn) { this.subs.push(fn); } emit(e) { for (const f of this.subs) f(e, this); }
  bat() { const s = this.T[this.half]; return s._v || (s._v = tacticView(s)); } fld() { return this.T[1 - this.half]; }
  isCpu(side) { return this.human === null || side !== this.human; }
  humanBats() { return this.human === this.half && !this.autoBat; } humanPitches() { return this.human === 1 - this.half && !this.autoPitch; }
  batterPid() { const s = this.T[this.half]; return s.order[s.idx].pid; } batter() { return this.T[this.half].players[this.batterPid()]; } pitcher() { const s = this.fld(); return s.players[s.pitcher.pid]; }
  batSide() { const b = this.batter(); return b.bats === 'S' ? (this.pitcher().throws === 'L' ? 'R' : 'L') : b.bats; }

  // ---- 氣勢必殺 ----
  addMo(side, v) { if (!this.superOn || this.fire[side]) return; const was = this.mo[side]; this.mo[side] = clamp(was + v, 0, 100); if (was < 100 && this.mo[side] >= 100) this.emit({ k: 'full', side }); }
  activate(side) { if (!this.superOn || this.mo[side] < 100 || this.fire[side] || !['set', 'windup'].includes(this.phase) || (this.phase === 'windup' && side !== this.half)) return false; this.mo[side] = 0; this.fire[side] = true; this.emit({ k: 'fire', side, bat: side === this.half }); return true; }

  // ---- 特殊能力 ----
  // 這一隊用這招時的資料：專屬技能有自己的名稱、威力與冷卻
  info(side, id) { const S = SKILLS[id], q = S && this.sig[side][S.t]; return q?.id === id ? q : S; }
  own(side, t, pl) { this.sig[side][t] = signature(pl)[t] || null; }
  // 還要冷卻幾球：這招自己的冷卻，與同類技能剛放完的休息
  cool(side, id) { const S = this.info(side, id); return Math.max(0, (this.cd[side].get(S.sig ? S.pid + S.t : id) || 0) - this.pitchNo, this.rest[side][S.t] - this.pitchNo); }
  // 某一類技能最快還要幾球才能用
  resting(side, t) { return Math.max(0, this.rest[side][t] - this.pitchNo); }
  owners() { this.own(this.half, 'b', this.batter()); this.own(1 - this.half, 'p', this.pitcher()); }
  // ---- 領域與長效魔法 ----
  // 魔法只在用得到的半局生效：打者的咒語在自己進攻時，其他在自己守備時；另一個半局先暫停
  active(q) { return q === this.dom || (q.S.t === 'b') === (q.side === this.half); }
  spell(id) { return this.spells.find(q => q.id === id && this.active(q)); }
  mod(k, base = 1) { let v = base; for (const q of [this.dom, ...this.spells]) { const x = q && this.active(q) ? q.m[k] : undefined; if (x !== undefined) v = base ? v * x : v + x; } return v; }
  open(side, id, S, pid) {
    const K = SKILLS[id], q = { id, side, S, pid, m: K.fx(S.pw || 1), left: K.dom || K.spell, max: K.dom || K.spell, t0: this.time };
    if (K.dom) { this.dom = q; this.emit({ k: 'dom', on: true, q }); return; }
    this.spells = this.spells.filter(o => !(o.side === side && o.id === id)); const mine = this.spells.filter(o => o.side === side); if (mine.length >= 2) this.spells.splice(this.spells.indexOf(mine[0]), 1);
    if (id === 'cat') q.lives = 2; if (id === 'regen') this.T[side].pitcher.energy = 1; this.spells.push(q);
  }
  closeDom() { const q = this.dom; if (!q) return; this.dom = null; this.emit({ k: 'dom', on: false, q }); }
  // 打完一名打者：持續時間減一
  tick() { if (!this.skillOn) return; if (this.dom && --this.dom.left <= 0) this.closeDom(); for (const q of this.spells) if (this.active(q)) q.left--; this.spells = this.spells.filter(q => q.left > 0 && !(q.lives <= 0)); }
  // 領域對領域：新的力量大才能蓋過去；舊的展開越久力量越弱
  domClash(id, S, side, pl) {
    const D = this.dom; if (!SKILLS[id].dom || !D || D.side === side) return null; const o = this.T[D.side].players[D.pid], r = () => gauss(this.rng) * 6, B = Math.round(force(D.id, D.S.pw, o?.ovr) * (0.72 + 0.28 * (D.left / D.max)) + r()), F = Math.round(force(id, S.pw, pl.ovr) + r()); return { b: B, f: F, win: F > B, bat: D.pid, id: D.id, S: D.S, dom: true };
  }
  // 打者換人：衰神娃娃讓他一上場就先吃一好球
  fresh() { if (this.skillOn && this.spell('doll')) { this.strikes = 1; this.emit({ k: 'doll', n: 1 }); } }
  // 不能用的原因；可以用時回傳空字串
  skillNo(side, id) {
    const S = SKILLS[id], bat = side === this.half; if (!this.skillOn || !S || this.over ) return '現在不能用'; if (S.t === 'b' ? !bat : bat) return '現在不能用'; if (this.sk[S.t]) return '已經發動'; if (bat && this.spell('seal')) return '被拉鍊咒封住了'; if (S.dom && this.dom?.side === side) return '領域已經展開'; if (S.spell && this.spells.some(q => q.side === side && q.id === id)) return '魔法還在生效'; const left = this.cool(side, id); if (left) return `冷卻中，還要 ${left} 球`;
    if (S.t === 'p') return this.phase === 'set' ? '' : '投球前才能用'; if (S.t === 'b') return this.phase === 'flight' && this.swung && this.res ? '' : '打到球的瞬間才能用'; return this.phase === 'live' && this.live === 'hit' ? this.play.skillNo(id, this.info(side, id)) : '球打出去才能用';
  }
  useSkill(side, id) {
    if (this.skillNo(side, id)) return false; const S = this.info(side, id), { t } = S, pid = t === 'p' ? this.pitcher().id : t === 'b' ? this.batterPid() : null; this.cd[side].set(S.sig ? S.pid + t : id, this.pitchNo + S.cd); this.rest[side][t] = this.pitchNo + REST; this.sk[t] = id; this.skS[t] = S; this.skT[t] = this.time;
    let vs = t === 'f' ? this.clash(id, S, true) : null; if (vs?.win) this.play.burn = 0; if (!vs || vs.win) { const by = this.T[side].players[pid || this.play.skillBy(id, S).pid], dv = this.domClash(id, S, side, by); if (dv) vs = dv; } const ok = !vs || vs.win; if (ok && (S.dom || S.spell)) this.open(side, id, S, pid || this.play.skillBy(id, S).pid);
    const who = t !== 'f' ? pid : !ok ? this.play.skillLost(id, S, KNOCK.has(id)) : this.play.skill(id, S); if (ok && t === 'f') this.live2(id); this.emit({ k: 'skill', id, t, side, pid: who, S, vs }); return true;
  }
  // 守備在球飛行途中展開的領域與魔法，這一球就要生效
  live2(id) { const p = this.play, q = this.dom?.id === id ? this.dom : this.spells.find(o => o.id === id); if (!q) return; if (id === 'forest') { p.grab = q.m.grab * 3; if (p.ball.mode === 'free') p.assign(); } if (id === 'ice') for (const r of p.R) r.max *= q.m.run; if (id === 'golem' && p.golem) q.at = { x: p.golem.x, z: p.golem.z, R: p.golem.R }; }
  // 打者與守備都放招：比力量。打者看招式、力量與打得準不準，守備看招式與守備；roll 時再加上臨場發揮
  clash(id, S, roll) {
    const c = this.contact, p = this.play; if (!c?.sk || this.live !== 'hit') return null; const b = this.batter(), f = p.skillBy(id, S), r = () => (roll ? gauss(this.rng) * 6 : 0);
    const B = Math.round(force(c.sk, c.S?.pw, b.r.pow) + (c.perfect ? 7 : 0) + r()), F = Math.round(force(id, S?.pw, f.r.fld) + r()); return { b: B, f: F, win: F > B, bat: b.id, id: c.sk, S: c.S || SKILLS[c.sk] };
  }
  // 詢問玩家要不要發動。詢問期間比賽停住，時間到就當作不用
  ask(t, id, extra) { // who：會放招的人，介面先準備特寫
    const side = t === 'b' ? this.half : 1 - this.half; this.offer = { t, id, side, S: this.info(side, id), left: ASK, max: ASK, ...extra }; const T = this.T[side], p = t === 'p' ? this.pitcher() : t === 'b' ? T.players[this.batterPid()] : null; if (p) this.offer.who = [p, T, this.offer.S, t === 'b' ? 'b' : 'f']; this.emit({ k: 'offer', offer: this.offer }); }
  answer(yes) {
    const o = this.offer; if (!o) return false; this.offer = null; this.emit({ k: 'answer', yes, t: o.t });
    if (o.t === 'p') { if (yes) this.useSkill(o.side, o.id); else this.noP = this.pitchNo + 3; this.throwPitch({ ...o.info, asked: true }); } else if (o.t === 'b') { if (yes) this.batSkill(o.id); } else if (yes) this.useSkill(o.side, o.id); return true;
  }
  // 球棒碰到球的瞬間（或揮空、但抽到能救回來的招）
  batOffer() {
    const r = this.res, side = this.half, hit = r.kind === 'hit'; if (r.type === 'bunt' || (!hit && this.pitch.out)) return;
    const ok = id => { if (hit) return true; if (!SKILLS[id].save) return false; const pw = this.info(side, id).pw || 1; return id === 'magic' || (r.d / amp(WIDE, id, pw) <= 1 && Math.abs(r.u) / amp(LONG, id, pw) <= 1); }, id = draw(this, side, 'b', ok); if (!id) return;
    if (!this.isCpu(side)) { if (hit || id !== 'magic' || this.rng() < 0.6) this.ask('b', id); } else if (cpuBatSkill(this, hit)) this.batSkill(id);
  }
  // 發動打擊技：重算這一擊，並把球往回退一點，讓演出接著完整的揮擊
  batSkill(id) { if (!this.useSkill(this.half, id)) return; this.res = this.resolve(this.swingIn); this.res.at = this.pitch.T; this.back = this.pt; this.pt = Math.max(0.05, Math.min(this.pt, this.pitch.T - 0.55)); this.again = this.pitch.T - 0.16; } // 定格時球棒正好碰到球
  askField() { const p = this.play, L = this.sk.f ? [] : wants(this), key = L[0]; if (!key || (p.asked ||= new Set()).has(p.log.hr ? 'hr' : 'x')) return; const id = draw(this, 1 - this.half, 'f', q => L.includes(q), q => (q === 'undo' && L.length > 1 ? 0.15 : 1)); if (!id) return; p.asked.add(p.log.hr ? 'hr' : 'x'); this.ask('f', id, { vs: this.clash(id, this.info(1 - this.half, id)) }); }
  // 投球技能：在球路算好之後改寫
  pitchSkill(P, id) {
    const { rng } = this, s = rng() < 0.5 ? -1 : 1, pw = this.skS.p?.pw || 1; P.sk = id; P.pw = pw; P.S = this.skS.p;
    if (id === 'sonic') { P.T *= Math.max(0.42, 1 - 0.45 * pw); P.show = 1225 + Math.floor(rng() * 90); } else if (id === 'melon') P.T *= 1.12;
    else if (id === 'clock') { P.out = false; P.loc.x = clamp(P.loc.x, -ZONE.x * 0.8, ZONE.x * 0.8); P.loc.y = clamp(P.loc.y, ZONE.lo + 0.06, ZONE.hi - 0.06); }
    else if (id === 'lost') P.warp = { x: clamp(P.loc.x + s * (0.45 + rng() * 0.2) * pw, -0.8, 0.8), y: clamp(P.loc.y + (rng() - 0.5) * 1.1, 0.3, 1.6), a: 0.36, b: 0.6 };
    else if (id === 'domain') { P.out = false; P.loc.x = clamp(P.loc.x, -ZONE.x * 0.92, ZONE.x * 0.92); P.loc.y = clamp(P.loc.y, ZONE.lo + 0.04, ZONE.hi - 0.04); }
    else if (id === 'rubber') P.T *= Math.max(0.5, 1 - 0.32 * pw); else if (id === 'spiral') P.cork = { a: 0.2 + 0.1 * pw, p: rng() * 6.28 }; else if (id === 'almost') { P.T *= 1.1 + 0.12 * pw; P.ease = 1.5 + 0.5 * pw; }
    else if (id === 'shadow') P.fakes = [-1, 1, -2, 2].map(k => ({ ...P, sk: null, wob: null, rel: { x: P.rel.x + k * 1.15, y: P.rel.y }, loc: { x: clamp(P.loc.x + Math.sign(k) * (0.16 + rng() * 0.32), -0.75, 0.75), y: clamp(ZONE.midY + (rng() - 0.5) * 0.9, 0.25, 1.5) } }));
  }
  // ---- 每球準備 ----
  setup() {
    if (this.skillOn) { this.sk = { p: null, b: null, f: null }; this.sig = [{}, {}]; this.owners(); } this.offer = null; this.again = this.back = 0;
    this.phase = 'set'; this.pt = 0; this.pitch = null; this.swingIn = null; this.swung = false; this.contact = null; this.waitT = (0.7 + this.rng() * 0.5) * this.pace + (this.skillOn ? 0.7 : 0); this.managed = false; this.buntShow = false; this.play = this.makePlay(null);
  }
  fielders() { const D = this.fld(), o = {}; for (const p of POS) { const pid = D.posOf(p), q = D.players[pid]; const natural = p === 'P' || q.pos === p || q.alt.includes(p) || (['LF', 'CF', 'RF'].includes(p) && ['LF', 'CF', 'RF'].includes(q.pos)); o[p] = { pid, throws: q.throws, r: natural ? q.r : { ...q.r, fld: Math.max(20, q.r.fld - 18) } }; } return o; }
  env() { const g = this.mod('g'); return g === 1 ? this.weather : { x: 0, z: 0, roll: 1, keep: 1, ...this.weather, g }; }
  makePlay(batterRunner) {
    const O = this.T[this.half], rs = []; for (let b = 3; b >= 1; b--) if (this.bases[b]) rs.push({ pid: this.bases[b].pid, rp: this.bases[b].rp, r: O.players[this.bases[b].pid].r, base: b, lead: b === 3 ? 0.09 : 0.115 });
    if (batterRunner) rs.push(batterRunner);
    const p = new Play({ rng: this.rng, fielders: this.fielders(), spots: alignment(this.fld().def, this.batSide()), runners: rs, outs: this.outs, opts: { env: this.env(), lag: this.mod('lag', 0), grab: this.mod('grab', 0), golem: this.spell('golem')?.at, aggr: O.aggr, manualThrow: this.human === 1 - this.half && this.fielding === 'manual', askDive: this.human === 1 - this.half && this.fielding !== 'manual' && this.askDive && !this.autoPitch }, emit: e => this.emit(e) });
    const ks = this.mod('spd'), kr = this.mod('run') * (this.weather?.run || 1); if (ks !== 1) for (const f of p.F) f.spd *= ks; if (kr !== 1) for (const r of p.R) r.max *= kr; for (const r of p.R) if (r.start > 0) { r.s = r.start + (r.start === 3 ? 0.09 : 0.115); p.placeRunner(r); r.anim = 'lead'; } p.f('C').anim = 'crouch'; p.f('P').anim = 'set'; return p;
  }

  // ---- 玩家/電腦指令 ----
  // 投手壓力：壘上越多人、體力越低，集氣條就跑得越快（電腦與自動投球則是控球變差）
  pressure() {
    const b = this.bases, en = this.fld().pitcher.energy, run = (b[1] ? 0.1 : 0) + (b[2] ? 0.15 : 0) + (b[3] ? 0.15 : 0), tired = 0.5 * clamp((0.75 - en) / 0.75, 0, 1), calm = this.calm > 0 ? 0.5 : 1;
    const why = []; if (b[1] && b[2] && b[3]) why.push('滿壘'); else if (b[2] || b[3]) why.push('得點圈有人'); else if (b[1]) why.push('壘上有人'); if (tired > 0.12) why.push(en < 0.25 ? '體力見底' : '體力下降'); if (calm < 1 && run + tired > 0) why.push('已安撫');
    return { k: 1 + (run + tired) * calm * this.opts.press, why };
  }
  throwPitch({ type, x, y, power = 1, acc = 0, out = false, asked = false }) {
    if (this.phase !== 'set' || this.over || this.offer) return false;
    if (this.skillOn && !asked && !out && this.humanPitches() && !this.sk.p && this.pitchNo >= this.noP && this.rng() < 0.5 + this.strikes * 0.15) { const id = draw(this, 1 - this.half, 'p'); if (id) { this.ask('p', id, { info: { type, x, y, power, acc } }); return true; } }
    this.lockGhost(); const D = this.fld(), p = this.pitcher(), st = D.pitcher, info = p.p.pitches.find(q => q.t === type) || p.p.pitches[0], { rng } = this;
    const tired = clamp((0.35 - st.energy) / 0.35, 0, 1), P = PITCH[info.t], ctl = p.p.ctl * (1 - tired * 0.3);
    const hot = this.fire[1 - this.half], base = info.v ? info.v + 1 : p.p.velo * P.spd; const velo = Math.round(base * (0.965 + 0.035 * clamp(power, 0, 1.1)) * (1 - tired * 0.045) * this.mod('velo') + gauss(rng) * 0.9 + (hot ? 7 : 0));
    const e = (hot ? 0.55 : 1) * this.mod('ctl') * (this.calm > 0 ? 0.8 : 1) * (0.2 - ctl * 0.0014) * (this.humanPitches() ? 1 : 1 + (this.pressure().k - 1) * 0.35) * (0.55 + Math.abs(acc) * 1.15 + (power > 1.03 ? 0.4 : 0));
    const loc = out ? { x: this.batSide() === 'L' ? -0.85 : 0.85, y: 1.1 } : { x: x + gauss(rng) * e + acc * 0.05, y: Math.max(0.08, y + gauss(rng) * e - (acc > 0.6 ? 0.08 : 0)) };
    this.pitch = makePitch({ type: info.t, velo, loc, lefty: p.throws === 'L', q: clamp(info.q * (1 - tired * 0.2) + (hot ? 22 : 0), 10, 120), slow: this.opts.slow, rng, heft: heftOf(p.p, info.t) * (1 - tired * 0.22) + (clamp(power, 0.55, 1.1) - 0.95) * 34 + (hot ? 18 : 0) }); this.pitch.target = { x, y }; this.pitch.out = out; this.pitch.fire = hot; this.fire[1 - this.half] = false; if (this.sk.p) this.pitchSkill(this.pitch, this.sk.p);
    st.energy = Math.max(0, st.energy - (1 / st.cap) * (power > 1.03 ? 1.4 : 1)); D.ps().pitches++; this.pitchNo++; if (this.calm > 0) this.calm--; this.phase = 'windup'; this.pt = 0; this.play.setAnim(this.play.f('P'), 'pitch');
    const O = this.bat(); this.going = new Set(O.steal); if (['hitrun', 'squeeze'].includes(O.order)) for (let b = 1; b <= 3; b++) if (this.bases[b] && (O.order === 'hitrun' || b === 3)) this.going.add(b);
    for (const b of [...this.going]) if (b < 3 && this.bases[b + 1] && !this.going.has(b + 1)) this.going.delete(b);
    if (O.order === 'bunt' || O.order === 'squeeze') this.buntShow = true;
    this.emit({ k: 'windup' }); return true;
  }
  // 於 flight 階段由玩家呼叫
  swing({ type, pci }) { if (this.phase !== 'flight' || this.swingIn || this.swung) return false; if (this.pitch.sk === 'clock') { if (!this.froze) this.emit({ k: 'frozen' }); this.froze = true; return false; } this.swingIn = { type, pci: { ...pci }, tPress: this.pt, human: true }; this.emit({ k: 'swing', type }); return true; }
  steal(side, bases) { this.T[side].steal = bases; }
  setTactic(side, v) { this.T[side].tactic = v; }
  setDef(side, d) { Object.assign(this.T[side].def, d); if (this.phase === 'set' && side === 1 - this.half) this.refresh(); }
  refresh() { if (this.phase === 'set') { if (this.skillOn) this.owners(); const old = this.play; this.play = this.makePlay(null); this.play.F.forEach((f, i) => { f.tx0 = f.x; f.tz0 = f.z; f.x = old.F[i].x; f.z = old.F[i].z; }); } }
  walkIntentional() { if (this.phase !== 'set') return; this.lockGhost(); this.emit({ k: 'call', text: '故意四壞' }); this.doWalk(); this.phase = 'after'; this.pt = 0; this.afterT = 1; }
  // 突破僵局跑者的失分責任，在該半局第一個動作時由場上投手承擔
  lockGhost() { const g = this.bases.find(b => b?.ghost); if (!g) return; g.ghost = false; g.rp = this.pitcher().id; for (const r of this.play.R) if (r.pid === g.pid) r.rp = g.rp; }
  // 球已出手才切到自動打擊：由球員接手這一球
  takeOver() { if (this.phase !== 'flight' || this.swingIn || this.swung || this.humanBats()) return; const s = cpuSwing(this, this.pitch); if (s && s.tPress > this.pt) this.cpuS = s; }
  pickoff(b) {
    if (this.phase !== 'set' || !this.bases[b]) return false; this.lockGhost(); const p = this.play, goer = this.T[this.half].steal.includes(b); p.stealSide = 'R'; p.batted = false; p.holdStart('P'); p.f('P').busy = 0.05; p.cmdThrow = b; for (const r of p.R) { r.goal = r.start; r.v = 0; r.delay = r.start === b ? 0.2 + this.rng() * 0.22 + (goer ? 0.28 : 0) : 0; }
    this.live = 'pickoff'; this.phase = 'live'; this.pt = 0; this.emit({ k: 'pickoff', base: b }); return true;
  }
  pinchHit(side, pid) { const s = this.T[side], o = s.order[s.idx]; if (!s.bench.includes(pid) || side !== this.half || this.phase !== 'set') return false; s.bench = s.bench.filter(x => x !== pid); if (o.pos !== 'DH') s.bullpen = s.bullpen.filter(x => x !== s.twin(pid)); const old = o.pid; if (this.strikes === 2) this.soPid ||= old; o.pid = pid; s.addBat(pid, o.pos); if (this.skillOn) this.owners(); this.emit({ k: 'sub', text: `代打 ${s.players[pid].name}（換下 ${s.players[old].name}）`, side }); return true; }
  pinchRun(side, base, pid) { const s = this.T[side], r = this.bases[base]; if (!r || !s.bench.includes(pid) || side !== this.half || this.phase !== 'set') return false; const o = s.order.find(q => q.pid === r.pid); if (!o) return false; s.bench = s.bench.filter(x => x !== pid); if (o.pos !== 'DH') s.bullpen = s.bullpen.filter(x => x !== s.twin(pid)); this.emit({ k: 'sub', text: `代跑 ${s.players[pid].name}（換下 ${s.players[r.pid].name}）`, side }); o.pid = pid; r.pid = pid; s.addBat(pid, o.pos); this.refresh(); return true; }
  // 教練上丘：恢復一點體力、接下來六球控球更穩、打斷對手氣勢
  moundVisit(side) { if (side === this.half || this.phase !== 'set' || this.visits[side] <= 0 || this.visitAt === this.pitchNo) return false; this.visits[side]--; this.visitAt = this.pitchNo; const st = this.T[side].pitcher; st.energy = Math.min(1, st.energy + 0.12); this.calm = 6; if (!this.fire[this.half]) this.mo[this.half] = Math.max(0, this.mo[this.half] - 20); this.emit({ k: 'visit', side }); return true; }
  changePitcher(side, pid) { const s = this.T[side]; if (!s.pitcher.faced || s.used.has(pid) || side === this.half || this.phase !== 'set' || !s.players[pid]?.p) return false; if (this.balls >= 2 && !(this.balls === 2 && this.strikes === 2)) this.bbRp ||= s.pitcher.pid; s.setPitcher(pid); this.calm = 0; s.bullpen = s.bullpen.filter(x => x !== pid); s.bench = s.bench.filter(x => x !== s.twin(pid)); this.lastPitch = null; this.emit({ k: 'sub', text: `更換投手 ${s.players[pid].name}`, side, pitcher: true }); this.refresh(); return true; }

  // ---- 主迴圈 60Hz ----
  step() {
    if (this.over) return; if (this.offer) { if ((this.offer.left -= DT) <= 0) this.answer(false); return; } this.time += DT; this.pt += DT; const p = this.play;
    switch (this.phase) {
      case 'set':
        for (const f of p.F) { f.at += DT; if (f.tx0 !== undefined) { const dx = f.tx0 - f.x, dz = f.tz0 - f.z, d = Math.hypot(dx, dz); if (d > 0.1) { f.x += (dx / d) * Math.min(d, 7 * DT); f.z += (dz / d) * Math.min(d, 7 * DT); f.rot = Math.atan2(dx, dz); p.setAnim(f, 'run'); } else { f.tx0 = undefined; f.rot = Math.atan2(-f.x, -f.z); p.setAnim(f, f.pos === 'P' ? 'set' : f.pos === 'C' ? 'crouch' : 'ready'); } } }
        for (const r of p.R) r.at += DT;
        if (!this.managed) { this.managed = true; this.froze = false; cpuManage(this); if (this.skillOn && this.phase === 'set') cpuPitchSkill(this); }
        if (this.phase === 'set' && !this.humanPitches() && this.pt > this.waitT && !this.hold) this.throwPitch(cpuPitch(this));
        break;
      case 'windup':
        this.idle(p); if (this.pt > RELEASE - 1.0) this.runGoing(p, 1);
        if (this.pt >= RELEASE) { this.phase = 'flight'; this.pt = 0; this.emit({ k: 'release', pitch: this.pitch }); if (!this.humanBats()) { const s = cpuSwing(this, this.pitch); if (s) { s.tPress = Math.max(0.02, s.tPress); this.cpuS = s; } else this.cpuS = null; } else this.cpuS = null; }
        break;
      case 'flight': this.stepFlight(p); break;
      case 'live': if (this.skillOn && this.live === 'hit' && !p.done && Math.round(p.t * 60) % 10 === 0) { if (this.isCpu(1 - this.half)) cpuField(this); else { this.askField(); if (this.offer) break; } } p.step(); if (this.contact && p.log.hr && !p.hrT) p.hrT = p.t; if (p.hrT && p.t > p.hrT + 4.2) this.finishHR(p); if (this.walkOffNow(p)) p.endT = p.t + 0.7; if (p.done) this.endLive(); break;
      case 'after': this.idle(p); if (p.log.foul && this.contact) p.coast(); for (const r of p.R) { r.at += DT; if (r.out) p.coastOut(r); if (this.live !== null && p.moving) p.moveRunner(r); } if (this.pt >= this.afterT) this.next(); break;
    }
  }
  idle(p) { for (const f of p.F) f.at += DT; }
  runGoing(p, k) { for (const r of p.R) if (this.going.has(r.start)) { if (!r.go) { r.go = true; r.goal = r.start + 1; r.delay = this.rng() * 0.12; this.emit({ k: 'steal', base: r.start }); } const s = r.max, d = r.delay; r.max *= k; p.moveRunner(r); r.max = s; if (k < 1 && d > 0) r.delay = d - DT * k; } else r.at += DT; }
  stepFlight(p) {
    const P = this.pitch, T = P.T; this.idle(p); if (this.pt > this.back) this.runGoing(p, 1 / this.opts.slow); if (this.again && this.pt >= this.again) { this.again = 0; this.emit({ k: 'swing', type: this.swingIn.type }); }
    if (this.cpuS && (this.swingIn || this.humanBats())) this.cpuS = null;
    if (this.cpuS && this.pt >= this.cpuS.tPress) { this.swingIn = this.cpuS; this.cpuS = null; this.emit({ k: 'swing', type: this.swingIn.type }); }
    if (this.swingIn && !this.swung && this.pt >= Math.min(this.swingIn.tPress + this.LEAD, T + 0.05)) { this.swung = true; this.res = this.resolve(this.swingIn); if (this.res.kind !== 'miss') { this.res.at = clamp(this.swingIn.tPress + this.LEAD, T * 0.95, T * 1.03); } if (this.skillOn) { this.batOffer(); if (this.offer) return; } }
    if (this.res && this.swung && this.res.kind !== 'miss' && this.pt >= this.res.at) { this.launch(this.res); return; }
    if (this.pt >= T * 1.06) this.caughtByC();
  }
  // 擊球圈半徑（公尺），畫面與判定共用
  reach(type, human) { const c = 0.135 + this.batter().r.con * 0.00095; return c * (type === 'contact' ? 1.28 : type === 'power' ? 0.8 : type === 'bunt' ? 1.1 : 1) * (human ? this.opts.pciK : 1) * (this.fire[this.half] ? 1.25 : 1) * amp(WIDE, this.sk.b, this.skS.b?.pw) * this.mod('reach') * (human && this.phase === 'flight' && this.pitch ? 1 - 0.1 * this.pitch.g : 1) * (this.pitch?.sk === 'melon' ? 1.5 : this.pitch?.sk === 'domain' ? 0.82 : 1); }
  resolve({ type, pci, tPress, human }) {
    const sb = this.sk.b, bw = this.skS.b?.pw || 1, magic = sb === 'magic'; if (magic) type = 'normal';
    const { rng } = this, P = this.pitch, b = this.batter(), o = this.opts, W = o.timeW * (human ? o.humW : 1) * (type === 'power' ? 0.85 : type === 'contact' ? 1.12 : type === 'bunt' ? 1.6 : 1) * (this.fire[this.half] ? 1.3 : 1) * (P.fire ? 0.82 : 1) * (human ? 1 - 0.09 * P.g : 1) * amp(LONG, sb, bw) * this.mod('win') * (P.sk === 'domain' ? 1 - 0.3 * P.pw : 1), u = magic ? (rng() - 0.5) * 0.3 : (tPress + this.LEAD - P.T) / W, L = P.loc;
    const c = human ? { x: pci.x + (L.x - pci.x) * o.assist * 0.7, y: pci.y + (L.y - pci.y) * o.assist * 0.7 } : pci;
    const hotB = this.fire[this.half], heat = type === 'bunt' ? 0 : heatAt(b, this.batSide(), L.x, L.y), rO = this.reach(type, human) * (P.fire ? 0.86 : 1) * (1 + heat * 0.09);
    if (magic) { c.x = L.x + (rng() - 0.5) * 0.02; c.y = L.y - rO * (0.02 + rng() * 0.2); }
    const dx = L.x - c.x, dy = L.y - c.y, d = Math.hypot(dx * 0.72, dy) / rO, out = { type, u, d, dx, dy, human, timing: Math.abs(u) < 0.22 ? '完美' : u < -0.6 ? '太早' : u > 0.6 ? '太晚' : u < 0 ? '稍早' : '稍晚' };
    if (sb) { out.sk = sb; out.S = this.skS.b; }
    if (Math.abs(u) > 1 || d > 1 || (P.out && !magic)) return { ...out, kind: 'miss' };
    const side = this.batSide() === 'L' ? -1 : 1; let ev, la, ang;
    if (type === 'bunt') { ev = 23 + rng() * 16 + d * 15; la = (dy / rO) * 48 - 14 + gauss(rng) * 9; ang = (c.x * 30 + (rng() < 0.5 ? -1 : 1) * (22 + rng() * 14) + gauss(rng) * 10 + u * 12) * (Math.PI / 180); }
    else {
      if (!sb && d > 0.5 && rng() < (d - 0.5) * 1.6 + 0.32 + P.g * 0.07) { ev = 46 + rng() * 60; la = 40 + rng() * 45; ang = Math.PI * (rng() < 0.5 ? 1 : -1) * (0.55 + rng() * 0.45); if (rng() < 0.15) { la = 58 + rng() * 22; ev = 88 + rng() * 38; ang = (rng() - 0.5) * 1.5; } /* 擠出界內小飛球 */ }
      else {
        const q = Math.max(sb ? 0.6 : 0, (1 - 0.6 * d ** 1.7) * (1 - 0.42 * Math.abs(u) ** 1.8)), perfect = Math.abs(u) < 0.22 && d < 0.34;
        ev = (129.3 + b.r.pow * 0.54 + (type === 'power' ? 8 : type === 'contact' ? -13 : 0)) * (0.4 + 0.6 * q) + (P.velo - 140) * 0.12 + gauss(rng) * 4.5; ev += heat * 5; if (perfect) ev += 4; { const g = P.g * (isFast(P.type) ? 1 : 0.72); ev *= 1 - 0.055 * g * (perfect ? 0.6 : 1) * (g > 0 ? 1.18 - clamp((b.r.pow - 40) / 60, 0, 1) * 0.45 : 1); out.heft = g; } // 球威重，打出去就不遠；力量好的打者比較扛得住
        if (hotB) ev += 13; out.fire = hotB;
        la = 12 + (dy / rO) * 46 + ({ SI: -6, FF: 3, CH: -2, FS: -4 }[P.type] || 0) + (type === 'power' ? 5 : type === 'contact' ? -2 : 0) + gauss(rng) * (perfect ? 4 : 8);
        ang = side * u * 78 + side * P.loc.x * 14 + gauss(rng) * (perfect ? 7 : 15); ang *= Math.PI / 180; out.perfect = perfect; if (sb) { ang = clamp(ang, -0.68, 0.68); la = clamp(la, 7, 38); } // 技能打擊一定打進場內
      }
    }
    if (type !== 'bunt') { if (sb === 'giant') { ev += 42 * bw; la = Math.max(la, 17 + rng() * 14); } else if (sb === 'meteor') ev += 14 * bw; else if (sb === 'dark') { ev += (Math.abs(u) < 0.6 && d < 0.75 ? 30 : 16) * bw; la = clamp(la, 12, 31); out.black = true; } else if (sb === 'combo' || sb === 'boss' || SKILLS[sb]?.dom || SKILLS[sb]?.spell) ev += 5 * bw; else if (magic) { ev = Math.max(ev + 8, 150 + rng() * 26 * bw); la = 11 + rng() * 21; } }
    ev *= this.mod('ev'); if (P.sk === 'spiral') ev *= 1 - 0.2 * P.pw;
    if (P.sk === 'melon') { ev = Math.min(ev * (0.55 / Math.sqrt(P.pw)), sb === 'giant' ? 112 : 74); la = la * 0.5 - 3; } // 西瓜太重，打中也飛不遠
    la = clamp(la, -55, 86); const v = ev / 3.6, a = (la * Math.PI) / 180, h = v * Math.cos(a);
    return { ...out, kind: 'hit', ev, la, ang, v0: [h * Math.sin(ang), v * Math.sin(a), -h * Math.cos(ang)] };
  }
  launch(res) {
    const P = this.pitch, pos = pitchPos(P, clamp(res.at / P.T, 0.9, 1)), going = this.going, old = this.play; this.contact = res; this.lastPitch = P;
    const b = this.batter(), pl = this.makePlay({ pid: b.id, rp: this.pitcher().id, r: b.r, base: 0, delay: res.type === 'bunt' ? 0.28 : 0.42 - (this.batSide() === 'L' ? 0.07 : 0) });
    for (const r of pl.R) if (r.start > 0) { const q = old.R.find(k => k.start === r.start); if (q) { r.s = q.s; r.v = q.v; r.go = q.go; r.goal = q.goal; pl.placeRunner(r); } }
    pl.opts.squeeze = this.bat().order === 'squeeze'; this.play = pl; this.res = null; pos.y = Math.max(0.25, pos.y); this.sk.b = null; if (res.sk === 'jet') for (const r of pl.R) { r.max *= 1 + 0.75 * (res.S?.pw || 1); r.jet = true; } if (res.sk === 'meteor') pl.burn = Math.round(2 * (res.S?.pw || 1)); if (res.sk === 'split') pl.opts.confuse = res.v0; if (['boss', 'frog', 'split'].includes(res.sk)) pl.opts.scare = { id: res.sk, pw: res.S?.pw || 1 }; this.phase = 'live'; this.live = 'hit'; this.pt = 0; this.emit({ k: 'contact', res, pitch: P }); pl.hit(pos, res.v0, { bunt: res.type === 'bunt' }); if (this.skillOn && pl.primary) this.own(1 - this.half, 'f', this.fld().players[pl.primary.pid]); // 去追球的人用自己的守備技
  }
  caughtByC() {
    const P = this.pitch, swung = this.swung || this.swingIn, S = P.sk === 'cousin' || inZone(P.loc.x, P.loc.y); if (swung) this.sk.b = null; this.lastPitch = P; this.res = null; const going = this.play.R.filter(r => r.go), c = this.play.f('C'); this.play.setAnim(c, 'mitt'); this.emit({ k: 'mitt' });
    const bs = this.batSide() === 'L' ? 1 : -1;
    if (!swung && P.sk !== 'cousin' && P.loc.x * bs > 0.62 && P.loc.y > 0.3 && P.loc.y < 1.9) { this.emit({ k: 'call', text: '觸身球' }); this.doWalk(true); this.wait(1.6); return; }
    let done = false;
    if (swung || S) {
      this.strikes++; this.emit({ k: 'strike', swung: !!swung, n: this.strikes }); const cat = this.strikes >= 3 && this.skillOn && this.spell('cat'); if (cat?.lives > 0) { cat.lives--; cat.popT = this.time; this.strikes = 2; this.emit({ k: 'cat', left: cat.lives }); this.emit({ k: 'call', text: '九命怪貓！再給一次機會' }); }
      if (this.strikes >= 3) { const bt = this.T[this.half].bs(this.soPid || this.batterPid()); bt.so++; bt.ab++; bt.pa++; this.fld().ps().so++; this.fld().ps().outs++; this.outs++; this.addMo(1 - this.half, 24); this.emit({ k: 'so', swung: !!swung }); this.emit({ k: 'call', text: swung ? '揮棒落空三振！' : '站著不動三振！' }); done = true; }
    } else { this.balls++; this.emit({ k: 'ball', n: this.balls }); if (this.balls >= 4) { this.emit({ k: 'call', text: '四壞球保送' }); const must = b => { for (let i = 1; i < b; i++) if (!this.bases[i]) return false; return true; };
      if (!going.some(r => !must(r.start))) { this.doWalk(); this.wait(1.4); return; }
      this.doWalk(false, true); done = true; const q = this.play, b = this.batter(); for (const r of q.R) if (must(r.start)) r.safe = true;
      const nr = new Play({ rng: this.rng, fielders: this.fielders(), spots: alignment(this.fld().def, this.batSide()), runners: [{ pid: b.id, rp: this.bbRp || this.pitcher().id, r: b.r, base: 0, delay: 0.3 }], outs: this.outs, opts: {} }).R[0]; nr.safe = true; q.R.push(nr); q.battery = nr; } }
    if (going.length && this.outs < 3) { // 盜壘攻防
      if (done) { this.pendNext = true; } const p = this.play; p.outs = this.outs; p.outs0 = this.outs; p.batted = false; p.stealSide = this.batSide() === 'L' ? 'L' : 'R'; p.ball.x = P.loc.x; p.ball.y = P.loc.y; p.ball.z = 1; p.holdStart('C'); const lead = going.filter(r => !r.safe).sort((a, b) => b.start - a.start)[0]; p.cmdThrow = lead.start + 1; this.live = 'steal'; this.phase = 'live'; this.pt = 0; this.soPA = done; return;
    }
    if (done) this.nextBatter = true; this.wait((done ? 1.5 : 0.95) * (1 + (this.pace - 1) * 0.6));
  }
  wait(t) { this.phase = 'after'; this.pt = 0; this.afterT = t; }
  addRun(pid, rbiPid, rp) { const h = this.half; this.score[h]++; this.line[h][this.inning - 1] = (this.line[h][this.inning - 1] || 0) + 1; this.T[h].bs(pid).r++; if (rbiPid) this.T[h].bs(rbiPid).rbi++; const D = this.fld(); (D.pitStats.get(rp) || D.ps()).r++; D.pitcher.inRuns++; this.addMo(h, 5); this.emit({ k: 'run', side: h }); }
  // liveBall：四壞時有未受迫的跑者在盜壘，打者與受迫跑者安全進壘，其餘照常攻防
  doWalk(hbp, liveBall) {
    const pid = this.batterPid(), B = this.bases, s = this.T[this.half].bs(pid), D = this.fld(), rp = (!hbp && this.bbRp) || this.pitcher().id; s.pa++; if (!hbp) { s.bb++; D.pitStats.get(rp).bb++; } if (liveBall) { this.emit({ k: 'walk', pid }); return; }
    if (B[1]) { if (B[2]) { if (B[3]) this.addRun(B[3].pid, pid, B[3].rp); B[3] = B[2]; } B[2] = B[1]; } B[1] = { pid, rp }; this.nextBatter = true; this.emit({ k: 'walk', pid });
  }
  canWalkOff() { return this.half === 1 && this.inning >= this.innings; } runsToWin() { return this.score[0] - this.score[1] + 1; }
  // 致勝分已踩本壘，且沒有封殺或回壘申訴的可能，比賽就結束
  walkOffNow(p) { return this.live === 'hit' && !p.log.hr && !p.endT && p.outs < 3 && this.canWalkOff() && p.runs.length >= this.runsToWin() && p.live().every(r => !r.tag && !(p.forced(r) && r.s < r.start + 1 - 1e-3)); }
  finishHR(p) { for (const r of p.live().sort((a, b) => b.s - a.s)) { r.s = r.goal = 4; r.scored = true; p.runs.push({ r, t: p.t }); }
    p.R.filter(r => r.scored).sort((a, b) => a.start - b.start).forEach((r, i) => { r.over = 0; r.x = [0, 1.25, -1.25, 2.4][i]; r.z = i ? 0.6 : 0; r.rot = Math.PI; r.anim = 'cheer'; r.at = i * 0.13; r.home = true; }); // 回本壘慶祝
    p.done = true; }

  // ---- 活球結算 ----
  endLive() {
    const p = this.play, g = p.log, O = this.T[this.half], D = this.fld(), hs = this.half;
    if (p.undone) { this.emit({ k: 'call', text: '剛剛那球不算！' }); this.wait(0.5); return; }
    if (this.live === 'hit' && g.foul && !g.caught) { const bunt = this.contact.type === 'bunt'; if (this.strikes < 2 || bunt) this.strikes++; this.emit({ k: 'call', text: '界外球' });
      if (this.strikes >= 3) { const bt = O.bs(this.soPid || this.batterPid()); bt.so++; bt.ab++; bt.pa++; D.ps().so++; D.ps().outs++; this.outs++; this.nextBatter = true; this.emit({ k: 'so', swung: true }); }
      this.wait(0.9); return; }
    const newOuts = p.outs - p.outs0; this.outs = p.outs; D.ps().outs += newOuts; let runs = p.validRuns(), cap = 4; if (this.live === 'hit' && !g.hr && this.canWalkOff() && runs.length >= this.runsToWin()) { runs = [...runs].sort((a, b) => a.t - b.t).slice(0, this.runsToWin()); cap = 4 - runs.at(-1).r.start; } this.errs[1 - hs] += g.errors; if (g.errPid) D.bs(g.errPid).err++;
    for (const x of g.gems) D.bs(x.pid).gem++;
    const nb = [null, null, null, null]; for (const r of p.R) if (!r.out && !r.scored) { let b = clamp(Math.round(r.s), Math.max(1, r.start), 3); while (b < 4 && nb[b]) b++; if (b > 3) { b = 3; while (b > 0 && nb[b]) b--; } nb[b] = { pid: r.pid, rp: r.rp }; }
    let label = '', type = 'out', pid = null;
    if (this.live === 'hit') {
      const me = p.battery, st = O.bs(me.pid); pid = me.pid; st.pa++; const other = g.outsBy.filter(o => o.pid !== me.pid), fc = other.some(o => o.force), base = me.scored ? 4 : me.out ? Math.floor(me.s) : clamp(Math.round(me.s), 1, 4);
      const sac = me.out && g.caught && runs.length > 0 && p.outs0 < 2, sacB = this.contact.type === 'bunt' && me.out && newOuts === 1 && nb.some((b, i) => b && i > 1); if (!sac && !sacB) st.ab++;
      if (g.hr) { st.h++; st.hr++; D.ps().h++; D.ps().hr++; this.hits[hs]++; type = 'hr'; label = ['', '陽春全壘打', '兩分全壘打', '三分全壘打', '滿貫全壘打'][runs.length] || '全壘打'; }
      else if (!g.caught && base >= 1 && !(me.out && me.s < 1) && !fc && !(g.errors && !g.throwsTo.length) && !(g.errors && base === 1)) { const n = Math.min(cap, g.grd ? 2 : Math.max(1, Math.min(base, g.errors ? 1 : 4))); st.h++; if (n === 2) st.d++; if (n === 3) st.t++; if (n === 4) st.hr++; D.ps().h++; if (n === 4) D.ps().hr++; this.hits[hs]++; type = 'hit'; label = ['', this.contact.type === 'bunt' ? '短打安打' : '一壘安打', g.grd && n === 2 ? '場地規則二壘安打' : '二壘安打', '三壘安打', '場內全壘打'][n]; g.bases = n; }
      else if (g.ifly && !g.caught) label = '內野高飛必死球'; else if (g.errors && !me.out) { type = 'error'; label = '守備失誤'; } else if (fc && !me.out) label = '野手選擇';
      else if (newOuts >= 3) label = '三殺！'; else if (newOuts === 2) label = '雙殺守備'; else if (sac) label = '高飛犧牲打'; else if (sacB) label = '犧牲短打'; else if (g.caught) label = p.path.apex > 5 ? '飛球接殺' : '平飛球接殺'; else label = '滾地球出局';
      if (g.gems.length && newOuts) { type = 'gem'; label = `美技${{ dive: '飛撲', jump: '躍起', rob: '沒收全壘打', warp: '瞬移接球', glove: '巨無霸手套', stretch: '伸縮神手', pile: '分身疊羅漢' }[g.gems[0].type]}`; }
      if (fc && !me.out) { const b = nb.find(q => q?.pid === me.pid), o = other.find(q => q.force); if (b && o.rp) b.rp = o.rp; } // 野手選擇：接替被封殺跑者的責任投手
      this.nextBatter = true;
    } else {
      const go = p.R.filter(r => (r.go && !r.safe) || this.live === 'pickoff'); type = newOuts ? 'cs' : this.live === 'steal' ? 'sb' : 'none'; label = newOuts ? (this.live === 'steal' ? '盜壘失敗' : '牽制出局') : this.live === 'steal' ? (go.some(r => r.s >= r.start + 0.99) ? '盜壘成功' : '退回原壘') : '牽制'; if (label === '退回原壘') type = 'none';
      if (this.live === 'steal' && !newOuts) for (const r of go) if (!r.out && r.s >= r.start + 0.99) O.bs(r.pid).sb++; if (this.pendNext) { this.nextBatter = true; this.pendNext = false; }
    }
    this.bases = nb; const rbi = this.live === 'hit' && !g.errors && label !== '雙殺守備' ? this.batterPid() : null; for (const x of runs) this.addRun(x.r.pid, rbi, x.r.rp);
    this.lastResult = { type, label, pid, runs: runs.length, gems: g.gems, dist: g.hr || type === 'hit' ? g.dist : 0, ev: this.contact?.ev, la: this.contact?.la, perfect: this.contact?.perfect, outs: newOuts, half: hs, inning: this.inning, bases: g.bases || 0, gemPid: g.gems[0]?.pid };
    this.addMo(1 - hs, newOuts * 7 + g.gems.length * 18); this.addMo(hs, type === 'hr' ? 34 : type === 'hit' ? 10 + g.bases * 7 : 0);
    if (g.timeout) this.timeouts = (this.timeouts || 0) + 1; this.playLog.push(this.lastResult); this.live = null; this.wait(g.hr ? 2 : 1.3); this.emit({ k: 'result', r: this.lastResult });
  }
  next() {
    const O = this.T[this.half]; this.live = null; if (this.nextBatter || this.outs >= 3) { this.fld().pitcher.faced++; this.soPid = this.bbRp = null; } const was = this.nextBatter; if (was) this.tick(); if (this.outs >= 3) this.closeDom();
    if (this.nextBatter) { O.idx = (O.idx + 1) % 9; this.balls = this.strikes = 0; this.nextBatter = false; this.fire[this.half] = false; O.tactic = 'none'; this.lastPitch = null; }
    O.steal = []; if (O.tactic === 'hitrun' || O.tactic === 'squeeze') O.tactic = 'none'; this.contact = null; this.swingIn = null;
    if (this.half === 1 && this.inning >= this.innings && this.score[1] > this.score[0]) { this.walkoff = this.outs < 3; return this.finish(); }
    if (this.outs >= 3) {
      this.fire = [false, false]; this.calm = 0; this.balls = this.strikes = 0; this.outs = 0; this.bases = [null, null, null, null]; for (const s of this.T) s.pitcher.inRuns = 0; this.lastPitch = null;
      if (this.half === 0) { if (this.inning >= this.innings && this.score[1] > this.score[0]) return this.finish(); this.half = 1; }
      else { if (this.inning >= this.innings && this.score[0] !== this.score[1]) return this.finish(); if (this.inning >= this.innings + 3) return this.finish(); this.half = 0; this.inning++; }
      this.line[this.half][this.inning - 1] = 0; if (this.inning > this.innings) { const s = this.T[this.half]; this.bases[2] = { pid: s.order[(s.idx + 8) % 9].pid, ghost: true }; }
      this.fresh(); this.setup(); this.emit({ k: 'half' }); return;
    }
    if (was) this.fresh(); this.setup(); this.emit({ k: 'next' });
  }
  finish() { this.over = true; this.phase = 'over'; this.emit({ k: 'over' }); }

  // ---- 給畫面 ----
  ballPos(o = {}) {
    const p = this.play, P = this.pitch; if (this.phase === 'live') { o.x = p.ball.x; o.y = p.ball.y; o.z = p.ball.z; return o; }
    if (this.phase === 'flight' && P) return pitchPos(P, this.pt / P.T, o);
    if (this.phase === 'after' && !this.lastResult?._now && P && !this.contact) { const c = p.f('C'); if (this.pt > 0.45) { const s = Math.min(1, (this.pt - 0.45) / 0.45); o.x = P.loc.x * (1 - s); o.y = 1 + 0.8 * s + 2.2 * s * (1 - s); o.z = 0.9 + (-17.6 - 0.9) * s; return o; } o.x = P.loc.x; o.y = Math.max(0.2, P.loc.y); o.z = 0.95; return o; }
    if (this.phase === 'after' && p.ball) { o.x = p.ball.x; o.y = p.ball.y; o.z = p.ball.z; return o; }
    const f = p.f('P'); o.x = f.x + 0.25; o.y = 1.35; o.z = f.z + 0.2; return o;
  }
  innText() { return `${this.inning}局${this.half ? '下' : '上'}`; }
  box() {
    const f = s => ({ bat: s.batLog.map(id => s.batStats.get(id)).filter(b => b.pa || b.r || b.sb || s.order.some(o => o.pid === b.pid)), pit: s.pitLog.filter(id => s.pitStats.get(id).pitches || id === s.pitcher.pid).map(id => { const q = s.pitStats.get(id); return { ...q, ip: `${Math.floor(q.outs / 3)}${q.outs % 3 ? '.' + (q.outs % 3) : ''}` }; }) }); return { away: f(this.T[0]), home: f(this.T[1]) };
  }
  mvp() {
    const w = this.score[0] === this.score[1] ? null : this.score[0] > this.score[1] ? 0 : 1; let best = null;
    this.T.forEach((s, i) => { if (w !== null && i !== w) return; for (const b of s.batStats.values()) { const v = b.h * 1.2 + b.d * 0.8 + b.t * 1.6 + b.hr * 3 + b.rbi * 1.1 + b.r * 0.6 + b.bb * 0.5 + b.sb * 0.6 + b.gem * 1.2; if (!best || v > best.v) best = { v, name: b.name, pid: b.pid, line: `${b.ab}打數${b.h}安打${b.hr ? ` ${b.hr}轟` : ''} ${b.rbi}打點${b.gem ? ` ${b.gem}美技` : ''}` }; }
      for (const p of s.pitStats.values()) { const v = p.outs * 0.32 + p.so * 0.45 - p.r * 1.6 - p.h * 0.3 - p.bb * 0.3; if (!best || v > best.v) best = { v, name: p.name, pid: p.pid, line: `${Math.floor(p.outs / 3)}${p.outs % 3 ? '.' + (p.outs % 3) : ''}局 ${p.so}K 失${p.r}分` }; } }); return best;
  }
}
// AI 模組以 .order 讀寫戰術；打序仍在 Side.order
function tacticView(s) { return new Proxy(s, { get: (t, k) => (k === 'order' ? t.order_ : k === 'lineup' ? t.order : Reflect.get(t, k, t)), set: (t, k, v) => { if (k === 'order') t.order_ = v; else t[k] = v; return true; } }); }
