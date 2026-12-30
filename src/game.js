// 一場比賽的前端主控：輸入、運鏡、事件表現、重播
import { vp, pt } from './screen.js';
import { Match, DT, RELEASE } from './engine/match.js';
import { PITCH, ZONE, heftRank, isFast } from './engine/pitches.js';
// 打擊回饋：這一球的球威對結果的影響
const heftSay = (q, r) => { const g = r.heft; if (g === undefined || q.sk) return []; const k = heftRank(q.heft); return [['球威', `${k}${r.perfect ? '' : g > 0.45 ? '　被壓制' : g < -0.45 ? '　球太輕' : ''}`]]; };
import { heatOf } from './engine/heat.js';
import { capture, domState, lerpFrame, trailColor, celCam } from './render/view.js';
import { Leave } from './leave.js';
import { cheerFrame, CHEER_T } from './render/cheer.js';
import { visitFrame, closerFrame, VISIT_T, CLOSER_T } from './render/shows.js';
import { celeOf } from './render/celebrate.js';
import { Recorder, ReplayDirector } from './replay.js';
import { audio } from './audio.js';
import { loadSettings, saveSettings } from './ui/settings.js'; import { makeWeather } from './engine/weather.js'; import { isIndoor } from './render/stadium.js'; import { Pregame, wxSvg } from './pregame.js'; import { DIFF } from './engine/match.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
import { newUmps, stepUmps, gesture, makeReview, ReviewDirector, CLOSE, BASE_ZH } from './umpires.js';

// 投球節奏：meter=集氣指針速度倍率，wait=兩球之間的停頓倍率
export const PACE = { slow: { meter: 0.48, wait: 1.8 }, normal: { meter: 0.64, wait: 1.4 }, fast: { meter: 1, wait: 1 } };

const CUT = { full: [1.35, 2.75], quick: [0.95, 0.95], live: [1.1, 2.05] } /* [特寫秒數, 全長] */, REW = 1.3, SND = { sonic: 'whoosh', clock: 'tick', magic: 'spell', giant: 'quake', meteor: 'boom', warp: 'warp', glove: 'gem', heavy: 'quake', gum: 'gum', express: 'sonic', undo: 'rewind', melon: 'gum', lost: 'warp', bat: 'perfect', cousin: 'perfect', shadow: 'warp', split: 'spell', jet: 'firework', domain: 'quake', rubber: 'gum', spiral: 'whoosh', almost: 'tick', boss: 'quake', combo: 'perfect', frog: 'boom', dark: 'sonic', stretch: 'gum', pile: 'warp', wall: 'quake', swap: 'warp', lava: 'quake', sea: 'warp', market: 'spell', space: 'warp', candy: 'gum', thunder: 'boom', forest: 'quake', ice: 'sonic', doll: 'spell', regen: 'spell', seal: 'gum', bless: 'spell', wind: 'whoosh', cat: 'spell', golem: 'quake' };
// 每一招的出招動作
const CAST = { shadow: 'seal', sonic: 'burst', lost: 'seal', melon: 'sky', clock: 'clap', cousin: 'point', domain: 'seal', rubber: 'burst', spiral: 'sky', almost: 'point', giant: 'lift', magic: 'seal', split: 'seal', bat: 'lift', jet: 'burst', meteor: 'sky', boss: 'roar', combo: 'spin', frog: 'slam', dark: 'draw', warp: 'seal', glove: 'sky', heavy: 'slam', gum: 'clap', express: 'draw', undo: 'clap', stretch: 'burst', pile: 'seal', wall: 'lift', swap: 'clap', lava: 'seal', sea: 'seal', market: 'clap', space: 'sky', candy: 'clap', thunder: 'sky', forest: 'slam', ice: 'slam', doll: 'point', regen: 'sky', seal: 'point', bless: 'sky', wind: 'lift', cat: 'clap', golem: 'slam' };
// 球打在球棒的哪裡（以打者視角的棒頭、握把與球心上下緣）
const hitSpot = (r, side) => { if (r.d < 0.34) return '甜蜜點'; const a = r.dx * 0.72, b = r.dy; if (Math.abs(b) > Math.abs(a)) return b > 0 ? '球棒上緣' : '球棒下緣'; return a * (side === 'L' ? 1 : -1) > 0 ? '握把端' : '棒頭端'; };
export class Game {
  constructor(view, hud, onEnd) { this.v = view; this.h = hud; this.onEnd = onEnd; this.set = loadSettings(); this.active = false; this.mouse = { x: vp.w / 2, y: vp.h / 2 }; this.keys = new Set(); this.tab = 0; this.raw = { x: 0, y: ZONE.midY }; this.aid = 0; this.phone = false; this.bind(); }
  buzz(ms) { if (this.phone && this.set.buzz && this.human === this.m.half) globalThis.navigator?.vibrate?.(ms); }
  start(cfg) {
    this.cfg = cfg; this.set.autoBat = ''; this.set.autoPitch = ''; this.set.fielding = cfg.fielding || this.set.fielding; const human = cfg.watch ? null : cfg.userSide === 'home' ? 1 : 0; this.human = human;
    const m = (this.m = new Match({ away: cfg.away, home: cfg.home, innings: cfg.innings, difficulty: cfg.difficulty, human, fielding: this.set.fielding, superOn: !!this.set.superOn, pace: this.pace().wait, askDive: this.set.dive === 'ask', skills: !!cfg.skills, park: cfg.theme, weather: isIndoor(cfg.theme) ? null : makeWeather(cfg.weather) })); m.T[1].isHome = true; m.T[0].isHome = false; this.set.skillOn = m.skillOn; this.sel = null; this.cutQ = []; this.cutS = null; this.rw = null; this.v.setTeams(m); this.v.setQuality?.(this.set.gfx); this.v.setStadium(cfg.theme, { ...m.T[1], league: { c: 'cpbl', n: 'npb' }[String(cfg.home.order[0].pid)[0]] || 'mlb' }, m.T[0], m.weather); this.v.warm(m); this.v.fx.clear();
    this.fly = null; this.ramp = 0; this.rec = new Recorder(); this.st = { swingT: -1, trail: 0, trailCol: '#fff', cel: null, umps: newUmps(), rv: null, leave: new Leave() }; this.rv = null; this.rvd = null; this.chal = [2, 2]; this.h.review?.(null); this.h.challenge?.(null); this.cel = null; this.h.badge?.(null); this.h.reset?.(); this.acc = 0; this.speed = 1; this.stop = 0; this.mode = 'play'; this.past = []; this.high = []; this.pend = null; this.type = null; this.aim = { x: 0, y: ZONE.midY }; this.meter = null; this.shot = null; this.show = null; this.bunt = false; this.board = false; this.camK = ''; this.overT = 0; this.party = null; this.F = null; this.score = ''; this.fw = 0; m.on(e => this.event(e)); this.active = true; this.h.show(true); this.h.replay(false); this.h.pause(false); this.h.tactics(null); this.h.feedback(null); m.hold = true; this.introT = 2.4; this.v.stad.cheer(0.7); audio.ambient(m.weather?.kind, m.weather?.v); this.h.weather?.(m.weather, m.weather && wxSvg(m.weather.kind)); this.pre = null; const pg = cfg.pregame ?? this.set.pregame; if (pg) { this.mode = 'pre'; this.pre = new Pregame(this, cfg.again && pg === 'full' ? 'short' : pg); cfg.again = true; } else { this.h.intro(m); audio.play('organ'); audio.cheer(0.6); }
  }
  preDone() { this.pre = null; this.mode = 'play'; this.introT = 0.05; this.camK = ''; this.F0 = null; this.acc = 0; this.F = capture(this.m, this.st); this.wipe(); }
  // 轉場：先留住舊畫面，等棒球蓋滿螢幕才換過去
  wipe() { this.v.snap?.(0.31, 0.08); this.h.wipe(); }
  pace() { return PACE[this.set.pace] || PACE.normal; }
  stopGame() { this.active = false; this.pre?.end(true); this.pre = null; audio.ambient(null); this.v.cutting = false; audio.ouen(null); audio.stopSong?.(); this.v.stage?.dim(0); this.h.cheer(null); this.np = null; this.h.npit?.(null); this.h.badge(null); this.h.review(null); this.h.challenge(null); this.h.show(false); this.h.pause(false); this.h.tactics(null); this.v.mark.visible = this.v.you.visible = false; this.v.fx.clear(); }

  // ---------- 輸入 ----------
  bind() {
    addEventListener('mousemove', e => { Object.assign(this.mouse, pt(e)); }); addEventListener('contextmenu', e => { if (this.active) e.preventDefault(); });
    addEventListener('mousedown', e => { if (!this.active || e.target.closest?.('.pan,.hud button,.mn-root:not([hidden])')) return; audio.unlock(); if (this.offering()) return; Object.assign(this.mouse, pt(e)); if (this.mode === 'pre') return this.pre.next(); if (this.mode === 'replay') return this.endReplay(); if (this.mode === 'show') return this.np ? undefined : this.endShow(); if (this.mode === 'cut') return this.skipCut(); if (this.mode === 'review') return this.rvd?.skip(); if (this.mode === 'rvask') return; this.syncAim(); if (e.button === 0) this.primary('normal'); else if (e.button === 2) this.primary('power'); });
    addEventListener('wheel', e => { if (this.active && this.m?.phase === 'live') this.act(e.deltaY < 0 ? 'go' : 'back'); }, { passive: true });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); if (this.active && this.mode === 'play' && this.human !== null && this.m.phase === 'flight') this.act('pause'); });
    addEventListener('keydown', e => { if (!this.active || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.code; if (e.repeat) { if (k === 'Space') e.preventDefault(); return; } audio.unlock(); this.keys.add(k); if (k === 'Escape') { e.preventDefault(); return this.board ? this.act('tactics') : this.act('pause'); } if (this.mode === 'paused') return; if (this.mode === 'pre') { if (k === 'Space' || k === 'Enter') { e.preventDefault(); this.act('preskip'); } else if (k === 'KeyV') this.act('preall'); return; } if (k === 'KeyV' && this.mode === 'replay') return this.endReplay(); if (this.mode === 'show' && this.np) { const n = /^(?:Digit|Numpad)([1-9])$/.exec(k)?.[1], id = this.np.list[n - 1]; if (id) return this.pickP(id); if (k === 'Space' || k === 'Enter') { e.preventDefault(); return this.goP(); } } if (this.mode === 'show' && this.np) return; if (this.mode === 'show' && (k === 'KeyV' || k === 'Space')) { e.preventDefault(); return this.endShow(); } if (this.mode === 'cut') { if (k === 'Space') e.preventDefault(); return this.skipCut(); } if (this.mode === 'review') { if (k === 'Space') e.preventDefault(); if (k === 'Space' || k === 'KeyV') this.rvd?.skip(); return; } if (this.mode === 'rvask') { if (k === 'Space') { e.preventDefault(); this.act('chal'); } else if (k === 'KeyS') this.act('nochal'); return; } if (this.mode !== 'play') return; if (this.offering()) { if (k === 'Space') { e.preventDefault(); this.act('use'); } else if (k === 'KeyS' || k === 'KeyX') this.act('skip'); return; } if (k === 'KeyQ') return this.act('tactics'); if (this.board) return; if (k === 'KeyF') return this.act('speed'); const pk = { KeyZ: 1, KeyX: 2, KeyC: 3 }[k]; if (pk && this.canPitch() && this.m.bases[pk]) return this.act('pick', pk); const n = /^(?:Digit|Numpad)([1-5])$/.exec(k)?.[1]; if (n) { if (this.canPitch()) { const q = this.m.pitcher().p.pitches[n - 1]; if (q) this.act('pitch', q.t); } else if (n <= 4) this.act('t' + n); return; } if (k === 'Space') { e.preventDefault(); if (this.m.phase === 'live') { this.act('dive'); } else this.primary('contact'); } if (k === 'KeyT' && this.canPitch()) return this.act('visit'); if (k === 'KeyB') this.toggleBunt(); if (k === 'KeyG' && !this.m.skillOn) this.act('fire'); if (k === 'KeyS' && this.asking()) this.act('safe'); if (k === 'KeyE') this.act('go'); if (k === 'KeyR') this.act('back'); });
    addEventListener('visibilitychange', () => { audio.mute(document.hidden); if (document.hidden && this.active && this.mode === 'play') this.act('pause'); });
  }
  canPitch() { return this.m.humanPitches() && this.m.phase === 'set' && !this.m.over; } manual() { return this.human === 1 - this.m.half && this.set.fielding === 'manual'; }
  // 技能打擊碰到球的那一下：鏡頭停在原處放慢看清楚，再切到球場
  smash() { const m = this.m; return m.phase === 'live' && !!m.contact?.sk && m.play.t < 0.36; }
  offering() { return this.m?.offer && !this.m.isCpu(this.m.offer.side) ? this.m.offer : null; }
  asking() { return !this.m?.offer && this.m?.phase === 'live' && this.m.play.dive1?.st === 'ask'; }
  toggleBunt() { const m = this.m; if (!m.humanBats() || !['set', 'windup', 'flight'].includes(m.phase)) return; this.bunt = !this.bunt; m.setTactic(m.half, this.bunt ? 'bunt' : 'none'); m.buntShow = this.bunt && m.phase !== 'set'; audio.play('move'); }
  primary(type) {
    if (this.mode !== 'play' || this.board || this.offering()) return; const m = this.m; if (this.introT > 0) { this.introT = 0.001; return; } if (this.cel?.cam && m.phase === 'after') { m.afterT = Math.min(m.afterT, m.pt); if (this.pend) this.pend.t = 0; return; }
    if (m.humanBats() && m.phase === 'flight') { if (!this.bunt) m.swing({ type, pci: this.aim }); return; }
    if (this.canPitch() && type !== 'power') { if (!this.meter) { this.meter = { v: 0, dir: 1, tx: this.aim.x, ty: this.aim.y }; audio.play('ui'); } else if (!this.meter.power) { if (this.meter.v < 0.35) return; this.meter.power = this.meter.v; this.meter.dir = -1; audio.play('meter'); } else this.throwNow(cl((this.meter.v - 0.12) / 0.16, -1, 1)); }
  }
  throwNow(acc) { const k = this.meter; this.meter = null; this.shot = { power: k.power, v: 0.12 + acc * 0.16, acc, t: 0.9 }; if (Math.abs(acc) < 0.2) { audio.play('perfect'); this.h.toast('控球完美'); } this.m.throwPitch({ type: this.type, x: k.tx, y: k.ty, power: k.power, acc }); }
  // 主畫面與暫停選單共用：改設定、立刻套用並存檔
  setOpt(k, v) {
    const m = this.active ? this.m : null, num = k === 'volume' || k === 'mvol'; this.set[k] = num ? +v : v; saveSettings(this.set); this.applySet(); if (num) { if (k === 'volume') audio.setVolume(+v); else audio.setMusic(+v); return; } audio.play('ui'); if (!m) return;
    if (k === 'diff') { Object.assign(m.opts, DIFF[v]); this.cfg.difficulty = v; } m.autoBat = !!this.set.autoBat; if (k === 'autoBat') m.takeOver(); m.autoPitch = !!this.set.autoPitch; m.fielding = this.set.fielding; m.askDive = this.set.dive === 'ask'; m.superOn = !!this.set.superOn && !m.skillOn; m.pace = this.pace().wait; if (!m.superOn) { m.mo = [0, 0]; m.fire = [false, false]; } m.play.opts.manualThrow = this.manual(); this.meter = null; this.h.pause(true, this.set, this.tab);
  }
  applySet() { const s = this.set, v = this.v; if (v.q !== s.gfx) v.setQuality?.(s.gfx); v.setDetail?.(s.model, s.lights); v.calm = !s.shake; v.glow?.({ full: 1, soft: 0.45, off: 0 }[s.glow] ?? 1); }
  act(a, v) {
    const m = this.m; if (!m) return; const me = m.T[this.human ?? 0], O = m.half === this.human; audio.unlock(); if (this.mode === 'paused' && !['pause', 'quit', 'tab'].includes(a) && !a.startsWith('s:')) return;
    if (a === 'tab') { this.tab = +v; audio.play('move'); this.h.pause(true, this.set, this.tab); return; } if (a.startsWith('s:')) { this.setOpt(a.slice(2), v); return; }
    switch (a) {
      case 'pause': if (this.mode === 'paused') { this.mode = this.was; this.h.pause(false); if (this.mode === 'pre') this.pre.pause(false); } else if (['play', 'pre', 'replay', 'show', 'cut', 'rew', 'review', 'rvask'].includes(this.mode) && !m.over) { if (this.board) this.act('tactics'); this.was = this.mode; if (this.mode === 'pre') this.pre.pause(true); this.mode = 'paused'; this.set.confirmQuit = false; this.h.pause(true, this.set, this.tab); } audio.play('ui'); return;
      case 'quit': if (!this.set.confirmQuit) { this.set.confirmQuit = true; this.h.pause(true, this.set, this.tab); return; } this.stopGame(); this.onEnd(null); return;
      case 'speed': this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; if (this.human !== null && this.speed === 4) this.speed = 1; audio.play('ui'); return;
      case 'tactics': if (this.human === null || this.mode !== 'play') return; this.board = !this.board; if (this.board && m.phase !== 'set') { this.board = false; this.h.toast('請在投手準備投球時開戰術板'); return; } this.meter = null; m.hold = this.board || this.introT > 0; this.h.tactics(this.board ? m : null, this.human); audio.play('ui'); return;
      case 'npick': this.pickP(v); return; case 'nkeep': this.pickP(null); return; case 'ngo': this.goP(); return;
      case 'ndef': if (this.np) { const [k, q] = v.split('|'); m.setDef(this.human, { [k]: q }); audio.play('move'); this.h.npit(m, this.human, this.np); } return;
      case 'preskip': if (this.mode === 'pre') this.pre.next(); return; case 'preall': if (this.mode === 'pre') this.pre.end(); return;
      case 'fire': if (this.human !== null && !m.over) m.activate(this.human); return;
      case 'use': case 'skip': { const o = this.offering(); if (this.mode !== 'play' || !o || o.max - o.left < 0.15) return; audio.play(a === 'use' ? 'confirm' : 'ui'); m.answer(a === 'use'); return; }
      case 'chal': case 'nochal': if (this.mode === 'rvask' && this.rv.wait < 6.6) { this.h.challenge(null); audio.play(a === 'chal' ? 'confirm' : 'ui'); a === 'chal' ? this.startReview(this.human) : this.declined(); } return;
      case 'pitch': if (this.canPitch() && !this.meter) { this.type = v; audio.play('move'); } return;
      case 'go': case 'back': if (O && m.phase === 'live') { m.play.order = a; m.play.orderT = 0.9; m.play.orderPid = this.sel; audio.play('move'); } return;
      case 'sel': if (O && m.phase === 'live') { this.sel = this.sel === v ? null : v; audio.play('ui'); } return;
      case 'dive': if (m.phase !== 'live') return; if (this.asking()) m.play.gamble(true); else if (this.manual()) m.play.dive(); return;
      case 'safe': if (this.asking()) m.play.gamble(false); return;
      case 'sw': this.syncAim(); this.primary(v); return;
      case 'bunt': this.toggleBunt(); return;
      case 't1': case 't2': case 't3': case 't4': if (!O && this.human !== null && m.phase === 'live') { m.play.cmdThrow = +a[1] % 4; audio.play('move'); } return;
    }
    if (m.phase !== 'set') return; let close = false;
    if (a === 'tac') { m.setTactic(this.human, v); this.bunt = v === 'bunt' || v === 'squeeze'; } if (a === 'steal') { const b = +v; let s = me.steal.includes(b) ? me.steal.filter(q => q !== b) : [...me.steal, b]; s = s.filter(q => q === 3 || !m.bases[q + 1] || s.includes(q + 1)); m.steal(this.human, s); } if (a === 'aggr') me.aggr = +v;
    if (a === 'ph') m.pinchHit(this.human, v); if (a === 'pr') { const [b, id] = v.split('|'); m.pinchRun(this.human, +b, id); } if (['infield', 'outfield', 'shift'].includes(a)) m.setDef(this.human, { [a]: v }); if (a === 'pc') { m.changePitcher(this.human, v); this.type = null; }
    if (a === 'visit') { if (O || this.human === null) return; if (m.visits[this.human] <= 0) { this.h.toast('教練暫停已用完'); return; } if (!m.moundVisit(this.human)) this.h.toast('投完一球後才能再叫暫停'); return; }
    if (a === 'pick') { if (O) return; this.meter = null; close = m.pickoff(+v); } if (a === 'pitchout') { const p = m.pitcher().p.pitches; m.throwPitch({ type: (p.find(q => PITCH[q.t].spd > 0.92) || p[0]).t, x: 0, y: 1, out: true }); close = true; } if (a === 'ibb') { m.walkIntentional(); close = true; }
    audio.play('confirm'); if (close) { this.board = false; m.hold = false; this.h.tactics(null); } else if (this.board) this.h.tactics(m, this.human);
  }

  // ---------- 引擎事件 → 表現 ----------
  event(e) {
    const m = this.m, h = this.h, v = this.v, st = this.st, b = m.play.ball, R = this.rec; this.umpire(e);
    switch (e.k) {
      case 'full': if (e.side === this.human) { h.toast(h.touch ? '氣勢全滿！可以發動必殺' : '氣勢全滿！按 G 發動必殺'); audio.play('perfect'); } break;
      case 'fire': h.call(e.bat ? '必殺打擊！' : '火焰魔球！', 'hot', m.T[e.side].players[e.bat ? m.batterPid() : m.T[e.side].pitcher.pid].name, 1600); h.zoom(); audio.play('gem'); audio.cheer(0.8); v.stad.cheer(0.9); break;
      case 'offer': audio.play('perfect'); break; case 'skill': if (e.t === 'b') { st.swingT = -1; R.trim(35); } this.cutQ.push(e); if (this.mode === 'play') this.beginCut(); break; case 'frozen': h.toast('時間停住了，揮不了棒！'); audio.play('tick'); break; case 'undo': this.fw = 0; h.call('', '', '', 1); this.pend = null; this.rw = this.rec.since(); break; case 'blown': h.call('被轟飛了！', 'sm bad', m.fld().players[e.pid].name, 1200); audio.play('boom'); audio.cheer(0.6); break;
      case 'release': if (e.pitch.sk) { st.trail = 2; st.trailCol = e.pitch.S.c; audio.play(e.pitch.sk === 'sonic' ? 'sonic' : 'whoosh'); break; } st.trail = e.pitch.fire ? 2 : 1; st.trailCol = e.pitch.fire ? '#ff5a2a' : trailColor(e.pitch.type); audio.play('whoosh'); break;
      case 'swing': st.swingT = m.time; audio.play('whoosh'); break;
      case 'contact': { this.buzz(e.res.perfect ? 45 : 22); const r = e.res, k = cl((r.ev - 70) / 100, 0.1, 1), p = m.ballPos({}); st.trailCol = r.perfect ? '#ffb23e' : '#ffffff'; st.trail = r.perfect || r.ev > 165 ? 2 : 1; audio.play(r.ev > 95 ? 'hit' : 'tip', k); if (m.pitch.sk === 'melon') audio.play('splat'); if (r.sk) { st.trail = 2; st.trailCol = r.S.c; h.zoom(); h.flash(); audio.play(r.sk === 'magic' ? 'spell' : ['giant', 'meteor', 'frog', 'boss'].includes(r.sk) || r.black ? 'boom' : 'perfect'); } R.mark('contact', { side: m.batSide(), p: { x: 0, y: m.pitch.loc.y, z: -0.1 }, perfect: r.perfect && !r.sk, ev: r.ev }); if (!r.sk) v.fx.impact({ x: m.pitch.loc.x, y: m.pitch.loc.y, z: -0.1 }, r.perfect); v.shake = k * 0.16; this.stop = r.perfect ? 0.11 : k > 0.6 ? 0.06 : 0; if (r.perfect || r.fire) { h.zoom(); h.flash(); } if (r.fire) v.fx.burst({ x: 0, y: m.pitch.loc.y, z: -0.1 }, 40, { color: ['#ff5a2a', '#ffb23e', '#fff0a0'], v: [3, 14], life: [0.3, 0.9], size: [0.15, 0.4], g: 1, drag: 3 }); if (r.ev > 130) { audio.cheer(0.45); v.stad.cheer(0.5); }
        if (r.type !== 'bunt') h.feedback({ title: r.perfect ? '完美擊球！' : m.humanBats() ? `時機${r.timing}` : '擊球數據', rows: [['初速', `${Math.round(r.ev)} km/h`], ['仰角', `${Math.round(r.la)}°`], ['球種', PITCH[m.pitch.type].zh], ...heftSay(m.pitch, r), ...(m.humanBats() ? [['擊中', hitSpot(r, m.batSide())]] : [])] }); this.camK = ''; this.sel = null; break; }
      case 'diveask': this.h.ask?.(m.fld().players[e.pid], m.fld(), e.pr); audio.play('perfect'); break; case 'divepick': this.h.ask?.(null); audio.play(e.yes ? 'whoosh' : 'ui'); break; case 'divemiss': h.call('撲空！', 'sm bad', '', 1100); audio.play('bounce'); v.fx.dust(b, 10, 1); break; case 'stands': break;
      case 'bounce': audio.play('bounce'); v.fx.dust(b, 6, 0.8); if (st.trail === 2) st.trail = 1; break; case 'wall': audio.play('wall'); v.fx.burst(b, 14, { color: ['#d9c9a0', '#fff'], v: [1, 4], life: [0.3, 0.6] }); v.shake = 0.15; audio.cheer(0.5); break;
      case 'mitt': { const q = m.pitch; audio.play('mitt', cl(((q?.velo || 135) - 105) / 50 + (q?.g || 0) * 0.22, 0.2, 1.15)); if (q?.g > 0.6 && isFast(q.type)) v.shake = Math.max(v.shake || 0, 0.07); st.trail = 0; const sw = m.swingIn; this.past.push({ x: q.loc.x, y: q.loc.y, c: PITCH[q.type].color, n: this.past.length + 1 }); h.feedback({ title: PITCH[q.type].zh, rows: [['球速', `${q.show || q.velo} km/h`], ['球威', heftRank(q.heft)], ...(sw && m.humanBats() ? [['時機', m.res?.timing || this.miss || '落空']] : [])] }); break; }
      case 'strike': v.fx.ring({ x: m.pitch.loc.x, y: Math.max(0.3, m.pitch.loc.y), z: 0.6 }, '#ff6a4a', 0.7, 0.3); if (e.n < 3) { h.call(e.swung ? '揮空' : '好球', 'sm bad', '', 800); audio.play('strike'); } break; case 'ball': if (e.n < 4) h.call('壞球', 'sm', '', 700); audio.play('ball'); break;
      case 'ifly': h.call('內野高飛必死球', 'sm', '打者出局', 1600); break;
      case 'visit': this.beginShow('visit'); break;
      case 'so': this.celebrate1(m.fld().pitcher.pid, 'f', { r: 0, cam: m.outs >= 3 || !!m.pitch?.fire, sec: m.outs >= 3 ? 2.5 : 1.7 }); audio.play('out'); audio.cheer(0.55); v.stad.cheer(0.6); break; case 'call': h.call(e.text, /三振/.test(e.text) ? 'bad' : 'sm', '', 1400); break; case 'foul': if (m.play.path?.stand < 0) st.trail = 0; else { audio.cheer(0.3); v.stad.cheer(0.45); } break;
      case 'glove': audio.play('glove'); st.trail = 0; break; case 'catch': R.mark('out', {}); if (Math.hypot(b.x, b.z) > 82) audio.play('aww'); break; case 'throw': audio.play('whoosh'); st.trail = 1; st.trailCol = '#ffffff'; break;
      case 'gem': { const f = m.play.F.find(q => q.pid === e.pid); R.mark('gem', { pid: e.pid, type: e.type, p: { x: f.x, y: 1, z: f.z } }); audio.play('gem'); audio.cheer(0.9); v.stad.cheer(1); v.fx.burst({ x: b.x, y: b.y, z: b.z }, 26, { color: ['#7fe3d0', '#ffffff', '#ffd84a'], v: [2, 8], life: [0.3, 0.8], size: [0.1, 0.3], shape: 1, g: 2 }); v.fx.ring(b, '#7fe3d0', 2.6, 0.45); this.stop = 0.07; break; }
      case 'out': R.mark('out', {}); audio.play('out'); break; case 'error': h.call(e.wild ? '暴傳！' : '失誤！', 'sm bad', '', 1100); break; case 'steal': h.toast(`${'一二三'[e.base - 1]}壘跑者起跑！`); break; case 'score': R.mark('score', {}); audio.play('run'); audio.cheer(0.8); v.stad.cheer(0.9); break;
      case 'hr': R.mark('hr', {}); st.trail = 2; st.trailCol = '#ffb23e'; { const n = m.play.R.length, w = m.canWalkOff() && n >= m.runsToWin(); if (this.set.ann !== '') audio.play('ann', w ? 4 : n === 4 ? 3 : m.play.log.dist > 128 ? 2 : 1, 0.12); audio.play('hr', undefined, this.set.ann !== '' ? 2.1 : 0); } audio.cheer(1.3); v.stad.cheer(1); h.call('全壘打！', 'hr', `${Math.round(m.play.log.dist)} 公尺`, 3400); h.flash(); this.fw = 4.2; this.fwAt = { x: b.x, z: b.z }; v.shake = 0.25; break;
      case 'result': if (this.rv) this.review(e.r); else this.result(e.r); break; case 'sub': if (e.pitcher && m.T[e.side].players[m.T[e.side].pitcher.pid].p.role === 'CL' && this.set.cheer && v.squadReady) { v.warm(m); this.type = null; this.beginShow('closer'); break; } h.toast(e.text); if (e.side !== this.human) h.call(e.pitcher ? '更換投手' : '選手更換', 'sm', e.text, 1800); v.warm(m); this.type = null; break;
      case 'next': h.shrink?.(false); if (m.nextBatter || m.contact || this.camK !== (m.humanBats() ? 'bat' : 'pitch')) v.snap?.(0, 0.32); this.celOff(); st.swingT = -1; st.trail = 0; if (!m.balls && !m.strikes) this.past = []; if (!m.balls && !m.strikes) this.bunt = false; this.camK = ''; break;
      case 'half': h.shrink?.(false); st.leave.reset(); this.celOff(); st.swingT = -1; st.trail = 0; this.past = []; this.bunt = false; this.camK = ''; this.type = null; v.warm(m); m.waitT = 2.2; { const np = this.canSwap(); if (this.set.cheer && v.squadReady) this.beginShow(); else if (np) this.beginShow('break'); else this.halfCall(); if (np && this.mode === 'show') { this.np = np; h.npit(m, this.human, np); if (this.show.kind === 'break') this.ui(); } } break;
      case 'walk': audio.cheer(0.2); break;
      case 'over': { h.shrink?.(false); const w = m.score[0] === m.score[1] ? '平手' : `${m.T[m.score[0] > m.score[1] ? 0 : 1].name} 獲勝`; h.call(m.walkoff ? '再見勝利！' : '比賽結束', m.walkoff ? 'hr' : '', `${w}　${m.score[0]} : ${m.score[1]}`, 5000); audio.play('hr'); audio.cheer(1.3); v.stad.cheer(1); this.overT = 5; this.fw = 4; this.fwAt = { x: 0, z: -110 }; break; }
    }
  }
  // ---------- 裁判 ----------
  umpire(e) {
    const m = this.m, U = this.st.umps, b = m.play.ball; if (!U) return;
    switch (e.k) {
      case 'strike': if (e.n < 3) gesture(U[0], 'u_strike', 1.05, Math.PI); else gesture(U[0], 'u_k', 1.5, Math.PI); break;
      case 'walk': gesture(U[0], 'u_point', 1.2, Math.PI); break; case 'visit': gesture(U[0], 'u_foul', 1.35, Math.PI); break;
      case 'foul': gesture(U[0], 'u_foul', 1.35, Math.PI); gesture(b.x > 0 ? U[1] : U[3], 'u_foul', 1.35, b.x > 0 ? -1.2 : 1.2); break;
      case 'hr': for (const i of [1, 2, 3]) gesture(U[i], 'u_hr', 2.6, Math.atan2(-U[i].x, 2 - U[i].z)); break;
      case 'catch': { let k = U[1]; for (const u of U.slice(1)) if (Math.hypot(u.x - b.x, u.z - b.z) < Math.hypot(k.x - b.x, k.z - b.z)) k = u; gesture(k, 'u_out', 1.4); break; }
      case 'contact': case 'next': case 'half': case 'over': this.rv = this.st.rv = null; break;
      case 'near': { // 壘上判決：接近的球裁判也可能看走眼
        if (!e.out && e.d > 0.7) return; const u = U[e.base % 4], B = m.play; if (!this.rv && this.set.review && e.d < CLOSE && !B.log.hr && !B.undone) this.rv = this.st.rv = makeReview(e, m.half, this.rec.base + this.rec.f.length); const rv = this.rv?.pid === e.pid && this.rv.base === e.base ? this.rv : null, out = rv ? rv.call : e.out; gesture(u, out ? 'u_out' : 'u_safe', out ? 1.4 : 1.65); if (e.d < 0.3) this.h.toast(`${BASE_ZH[e.base]}審：${out ? '出局' : '安全'}！`); break; }
    }
  }
  // 球停了才處理：對自己不利的一方可以挑戰；真的判錯又沒人挑戰，裁判組會主動複查
  review(r) {
    const rv = this.rv, m = this.m; rv.r = r; const harm = rv.call ? rv.half : 1 - rv.half; if (harm === this.human && this.chal[harm] > 0) { this.mode = 'rvask'; rv.wait = 7; this.F = this.F || capture(m, this.st); this.h.challenge({ base: BASE_ZH[rv.base], out: rv.call, left: this.chal[harm] }); audio.play('perfect'); return; }
    if (rv.wrong) return this.startReview(harm !== this.human && this.chal[harm] > 0 ? harm : null); if (harm !== this.human && this.chal[harm] > 0 && rv.d < 0.08 && Math.random() < 0.4) return this.startReview(harm); this.endReview();
  }
  declined() { if (this.rv.wrong) this.startReview(null); else this.endReview(); }
  startReview(by) {
    const rv = this.rv, R = this.rec, U = this.st.umps, u = U[rv.base % 4], ni = rv.i - R.base; rv.by = by; rv.seen = true; if (ni < 20) return this.endReview(); u.a = 'u_stand'; u.r = Math.atan2(-u.x * 0.6, -18 - u.z); this.wipe(); this.celOff(); audio.play('replay'); audio.play('whistle'); this.mode = 'review'; this.rvd = new ReviewDirector(rv, R.f.slice(Math.max(0, ni - 80)), Math.min(80, ni), U); this.v.fx.clear(); this.v.mark.visible = this.v.you.visible = false; this.h.call('', '', '', 1); this.h.feedback(null); this.rvs = -1;
  }
  reviewFrame(dt) {
    const d = this.rvd, rv = this.rv, v = this.v, { F, cut, stage, slow } = d.step(dt, v, lerpFrame); if (cut) { v.fx.clear(); v.cutMotion?.(); } if (stage !== this.rvs) { this.rvs = stage; if (stage === 2) audio.play('meter'); this.h.review({ stage, base: BASE_ZH[rv.base], call: rv.call, out: rv.out, d: rv.d, by: rv.by === null ? '裁判組主動複查' : `${this.m.T[rv.by].name} 提出挑戰` }); }
    if (d.tell) { d.tell = false; audio.play(rv.out ? 'out' : 'run'); audio.cheer(rv.wrong ? 1 : 0.5); v.stad.cheer(rv.wrong ? 1 : 0.5); if (!rv.wrong && rv.by !== null) this.chal[rv.by]--; this.h.review({ stage: 4, wrong: rv.wrong, out: rv.out, note: rv.by === null ? '' : rv.wrong ? '挑戰成功，次數保留' : `挑戰失敗，還剩 ${this.chal[rv.by]} 次` }); }
    v.draw(F, dt * slow, { trailScale: 0.7 }); this.h.clearOv(); if (d.done) this.endReview();
  }
  endReview() { const rv = this.rv, r = rv.r, seen = rv.seen && this.mode === 'review'; this.rv = this.st.rv = this.rvd = null; if (seen) { this.wipe(); this.v.fx.clear(); this.v.cutMotion?.(); this.camK = 'cel'; } this.h.review(null); this.h.challenge(null); this.mode = 'play'; this.F0 = null; this.acc = 0; this.result(r); if (seen && this.pend && !['hr', 'gem'].includes(this.pend.clip.kind)) this.pend = null; }
  // ---------- 特殊能力 ----------
  beginCut() {
    const e = this.cutQ.shift(), m = this.m; if (!e) return; const T = m.T[e.side], live = e.t === 'f', p = T.players[e.pid] || T.players[T.pitcher.pid]; this.mode = 'cut'; if (this.board) { this.board = false; this.h.tactics(null); m.hold = this.introT > 0; } const od = this.F?.dom || null, og = this.F?.mg || null; this.F = capture(m, this.st); this.F0 = null; const nw = (!e.vs || e.vs.win) && (e.S.dom || e.id === 'golem') ? { dom: this.F.dom, mg: this.F.mg } : null; if (nw) { this.F.dom = od; this.F.mg = og; } const who = this.F.e.find(q => q.pid === p.id && (e.t === 'b' ? q.role === 'b' : q.role !== 'b')) || this.F.e[0]; const [sp, T1] = !this.set.cutin ? CUT.quick : live ? CUT.live : CUT.full; this.cutS = { nw, e, t: -sp, t0: -sp, T: T1 - sp, p, team: T, who, live, side: (m.pitchNo + (live ? 1 : 0)) % 2 ? 1 : -1 }; if (!live || (e.vs && !e.vs.win) || !(who.y > 0 || who.a === 'dive')) { who.a = 'cast_' + (CAST[e.id] || 'burst'); who.t = 0; } if (e.t === 'b') who.r = -0.55 * (who.x < 0 ? -1 : 1);
    this.h.overlay(this.v, null); this.h.cut(e.S, p, T, { role: e.t === 'b' ? 'b' : 'f', small: live }); if (e.vs) { const B = m.T[1 - e.side]; this.cutS.vs = { ...e.vs, bp: B.players[e.vs.bat], BT: B, fp: p, FT: T, FS: e.S }; this.h.clashReady(this.cutS.vs); } audio.play('whoosh'); this.v.mark.visible = this.v.you.visible = false; this.camK = 'cut'; if (e.id === 'shadow' || e.id === 'pile') this.v.queue = [...this.F.e.filter(q => q.cl), ...(this.v.queue || [])];
  }
  skipCut() { const c = this.cutS; if (c?.wt !== undefined) { if (c.wt > 0.35) { c.wt = c.WT; if (c.e.S.dom) this.F.domU = 1; } return; } if (c?.vt !== undefined) { if (c.vt > 0.3) c.vt = 9; return; } if (this.cutS && this.cutS.t - this.cutS.t0 > 0.3) this.cutS.t = this.cutS.T; }
  cutFrame(dt) {
    const c = this.cutS, v = this.v, w = c.who, sc = w.sc || 1; if (c.wt !== undefined) return this.wideFrame(dt); if (c.vt !== undefined) return this.clashFrame(dt); if (c.t < 0) { const q = c.t; c.t += dt; v.cutting = true; this.h.clearOv(); if (q < c.t0 + 0.34 && c.t >= c.t0 + 0.34) { audio.play('cast'); audio.play(SND[c.e.id], undefined, 0.4); audio.cheer(0.5); } if (c.t < 0) return; c.t = 0; if (c.T > 0.05) this.h.open(); }
    const k = c.T > 0 ? c.t / c.T : 1, was = c.t; c.t += dt; v.cutting = true; if (c.T <= 0.05) v.sk.cast(c.e.S, w, sc, c.e.id, false); if (!c.live) for (const e of this.F.e) e.t += dt; else if (w.a.startsWith('cast_')) w.t += dt; { const hit = c.T < 1 ? 0.12 : 0.34; if (was < hit && c.t >= hit) { v.sk.cast(c.e.S, w, sc, c.e.id, CAST[c.e.id] === 'slam' && !w.y); this.h.flash(); } }
    const a = w.r + c.side * (0.55 - k * 0.22), d = (4.9 - k * 0.7) * (0.35 + sc * 0.65), y = w.y || 0; v.foc.set(9, 40, 0.6, 0); const P = v.cam.position.clone().set(w.x + Math.sin(a) * d, y + 0.55 + sc * 0.5, w.z + Math.cos(a) * d); v.setCam(P, v.look.clone().set(w.x, y + sc * 0.58, w.z), 40, was ? 14 : 0, dt); this.hideC = false; v.draw(this.F, dt, { hideC: c.e.t === 'b' }); this.h.clearOv();
    if (c.t >= c.T) { if (c.vs) { c.vt = 0; this.h.clash(c.vs, !this.set.cutin); audio.play('whoosh'); return; } if (c.nw) return this.beginWide(); this.cutDone(); }
  }
  // 兩招對撞：先亮出雙方力量，再由比較強的一邊推過去
  clashFrame(dt) {
    const c = this.cutS, q = this.set.cutin ? 1 : 0.62, was = c.vt, hit = 0.95 * q; c.vt += dt; this.v.cutting = true; this.v.draw(this.F, 0.0001); this.h.clearOv();
    if (was < 0.32 * q && c.vt >= 0.32 * q) audio.play('hit', 0.8); if (was < hit && c.vt >= hit && c.vt < 9) { audio.play('boom'); audio.cheer(0.7); } if (c.vt < 2.15 * q) return;
    const e = c.e, win = c.vs.win; if (c.nw) return this.beginWide(); this.cutDone(); if (!win) { this.v.shake = 0.35; this.v.stad.cheer(0.8); if (this.mode === 'play') this.h.call(c.vs.dom ? '領域被壓過去了！' : '守備技被打破了！', 'sm bad', c.p.name, 1200); }
  }
  // 領域展開、石巨人登場：拉到高處，看整座球場變樣
  beginWide() { const c = this.cutS; this.h.offer?.(null); c.vt = undefined; c.wt = 0; c.WT = this.set.cutin ? 2.5 : 1.25; this.h.cut(null); this.h.flash(); Object.assign(this.F, c.nw); this.v.fx.clear(); audio.play('quake'); audio.cheer(0.9); this.v.stad.cheer(0.9); this.v.shake = 0.3; this.h.call(c.e.S.zh, 'hot', c.e.S.d, c.WT * 1000 - 150); }
  wideFrame(dt) {
    const c = this.cutS, v = this.v, was = c.wt; c.wt += dt; const k = Math.min(1, c.wt / c.WT), s = k * k * (3 - 2 * k), V = v.cam.position, g = c.e.id === 'golem' && this.F.mg?.find(q => q.at)?.at; v.cutting = true; for (const e of this.F.e) e.t += dt; if (c.e.S.dom) this.F.domU = Math.min(1, c.wt / (c.WT * 0.72));
    if (g) { const l = Math.hypot(g.x, g.z) || 1, x = g.x / l, z = g.z / l; v.setCam(V.clone().set(g.x - x * (19 - s * 3) - z * 5, 2.4 + s * 1.2, g.z - z * (19 - s * 3) + x * 5), v.look.clone().set(g.x, 4.6, g.z), 50); if (k < 0.6) v.shake = Math.max(v.shake, 0.08); }
    else v.setCam(V.clone().set(-5 + s * 7, 13 + s * 5, 9 + s * 3), v.look.clone().set(0, 5 - s, -62), 62); v.foc.set(40, 300, 0, 0); this.hideC = false; v.draw(this.F, dt); this.h.clearOv(); if (was < 0.8 && c.wt >= 0.8) audio.cheer(0.7); if (c.wt >= c.WT) { this.F.domU = undefined; this.cutDone(); }
  }
  cutDone() {
    const c = this.cutS, v = this.v; v.cutting = false; this.cutS = null; this.mode = 'play'; this.camK = ''; this.fly = { t: 0, T: c.live ? 0.6 : 0.5, p: v.cam.position.clone(), l: v.look.clone(), f: v.cam.fov }; this.ramp = c.live ? 0.75 : 0.35; this.h.cut(null); this.acc = 0; if (c.e.id === 'undo' && (!c.vs || c.vs.win) && this.rw?.length) { this.mode = 'rew'; this.rt = 0; this.h.rewind(true); } else if (this.cutQ.length) this.beginCut();
  }
  // 剛剛不算：把剛才的影格倒著播
  rewFrame(dt) { const L = this.rw, v = this.v; const first = !this.rt; this.rt += dt; const k = Math.min(1, this.rt / REW), i = Math.max(0, Math.round((L.length - 1) * (1 - k * k * (3 - 2 * k)))); this.F = L[i]; v.camPlay(this.F, dt, first, null); v.draw(this.F, dt); this.h.clearOv(); if (k >= 1) { this.rw = null; this.mode = 'play'; this.h.rewind(false); this.st.swingT = -1; this.st.trail = 0; this.F0 = null; this.camK = ''; v.cutMotion?.(); } }
  // ---------- 專屬慶祝 ----------
  celebrate1(pid, role, { r, cam = false, sec = 1.6 } = {}) {
    const m = this.m, T = m.T.find(t => t.players[pid]); if (!this.set.cele || !T) return; const c = celeOf(T.players[pid]); this.st.cel = { pid, role, a: c.a, t0: m.time + 0.12, r, cam }; this.cel = { pid, cam, sec }; if (cam) this.h.badge(T.players[pid], T, c.zh);
  }
  celOff() { this.st.cel = null; this.cel = null; this.h.badge(null); }
  result(r) {
    const M = this.m, bat = M.play.battery;
    if (r.type === 'hr' || r.type === 'hit') { const big = r.type === 'hr' || r.bases > 1 || r.runs > 0; if (bat && !bat.out) { this.celebrate1(r.pid, 'r', { cam: big, sec: r.type === 'hr' ? 3.3 : big ? 2.6 : 1.5, r: r.type === 'hr' ? undefined : Math.atan2(-bat.x, -18 - bat.z) }); if (this.cel) M.afterT = Math.max(M.afterT, this.cel.sec); } }
    else if (r.type === 'gem' && r.gemPid) this.celebrate1(r.gemPid, 'f');
    if (r.type !== 'none' && r.type !== 'hr') { const sub = [r.runs ? `${r.runs}分打點` : '', r.dist > 60 && r.type === 'hit' ? `${Math.round(r.dist)} 公尺` : ''].filter(Boolean).join('　'); this.h.call(r.label, r.type === 'gem' ? 'gem' : r.type === 'hit' ? '' : 'sm', sub, 1700); } if (r.type === 'hit') { audio.cheer(0.7); this.v.stad.cheer(0.8); }
    const kind = r.type === 'hr' ? 'hr' : r.type === 'gem' || (r.gems.length && r.outs) ? 'gem' : r.type === 'hit' ? 'hit' : null; if (!kind) return; const T = this.m.T, name = kind === 'gem' ? T[1 - r.half].players[r.gemPid]?.name : T[r.half].players[r.pid]?.name;
    const clip = this.rec.clip(`${name}　${r.label}`, kind, r); if (!clip) return; const w = (kind === 'hr' ? 10 : kind === 'gem' ? 7 : r.bases * 1.5) + r.runs * 2; clip.w = w; clip.when = `${r.inning}局${r.half ? '下' : '上'}`; if (w >= 3) { this.high.push(clip); if (this.high.length > 8) this.high.splice(this.high.reduce((a, c, i, q) => (c.w < q[a].w ? i : a), 0), 1); }
    if (this.set.replay === 'all' || (this.set.replay === 'big' && (kind !== 'hit' || r.bases > 1))) this.pend = { clip, t: this.cel?.cam ? this.cel.sec - 0.35 : kind === 'hr' ? 1.75 : 1.05 };
  }
  // ---------- 換局啦啦隊 ----------
  halfCall() { const m = this.m; this.h.call(m.innText(), '', `${m.T[m.half].name} 進攻${m.inning > m.innings ? '，突破僵局制' : ''}`, 1900); audio.play('organ'); }
  beginShow(kind = 'cheer') {
    const m = this.m; if (this.mode === 'show') return; if (kind !== 'cheer' && kind !== 'break' && !(this.set.cheer && this.v.squadReady)) { if (kind === 'visit') this.visitDone(); return; }
    if (this.board) { this.board = false; this.h.tactics(null); } this.fly = null; m.hold = this.introT > 0; this.meter = null; this.mode = 'show'; this.show = { kind, t: 0, side: m.half, seed: m.inning * 2 + m.half }; this.wipe(); audio.ouen(null); this.h.call('', '', '', 1); this.h.overlay(this.v, null); if (kind !== 'break') this.h.cheer(m, kind); this.v.fx.clear(); this.v.mark.visible = this.v.you.visible = false;
    if (kind === 'break') return; if (kind === 'visit') { audio.cheer(0.15); audio.play('whistle'); return; } this.v.stad.cheer(1); audio.cheer(0.8); audio.play(kind === 'closer' ? 'closer' : 'cheer');
  }
  // 局間就能決定下半局由誰投：回傳目前投手與牛棚名單，不用換時回傳 null
  canSwap() { const m = this.m, D = m.T[1 - m.half]; if (this.human !== 1 - m.half || !this.h.npit) return null; return { list: D.pitcher.faced ? [...D.bullpen] : [], sel: null, wait: !!this.set.swap || !this.set.cheer || D.pitcher.energy < 0.5, over: false }; }
  // 局間面板：先選投手與布陣，按「開始守備」才生效
  pickP(id) { const n = this.np; if (!n || (id && !n.list.includes(id))) return; n.sel = n.sel === id ? null : id; audio.play('move'); this.h.npit(this.m, this.human, n); }
  goP() { const id = this.np?.sel; if (!this.np) return; audio.play('confirm'); this.endShow(); if (id && this.m.changePitcher(this.human, id)) this.type = null; }
  visitDone() { const m = this.m, D = 1 - m.half; this.h.toast(`${m.T[D].abbr} 教練暫停：體力 +12%，六球內控球更穩`); }
  endShow() {
    if (this.mode !== 'show') return; const k = this.show.kind; this.mode = 'play'; this.show = null; if (this.np) { this.np = null; this.h.npit(null); } this.wipe(); this.h.cheer(null); this.v.fx.clear(); this.v.stage?.dim(0); audio.stopSong?.(); this.F = capture(this.m, this.st); this.F0 = null; this.camK = ''; this.acc = 0;
    if (k === 'cheer' || k === 'break') this.halfCall(); else { this.m.waitT = this.m.pt + 1.6; if (k === 'visit') this.visitDone(); }
  }
  showFrame(dt) {
    const s = this.show, m = this.m, was = s.t, beat = q => Math.floor(s.t / q) !== Math.floor(was / q), at = q => was < q && s.t >= q, fx = this.v.fx; s.t += dt * Math.min(2, this.speed);
    if (s.kind === 'visit') { this.F = visitFrame(s, this.v, m); this.F.dom = domState(m); this.v.draw(this.F, dt); this.h.clearOv(); if (at(VISIT_T - 1)) audio.cheer(0.5); if (s.t >= VISIT_T) this.endShow(); return; }
    if (s.kind === 'closer') {
      const T = m.fld(), p = m.pitcher(); this.F = closerFrame(s, this.v, m, celeOf(p).a); this.F.dom = domState(m); this.v.stage.update(this.F, T); this.v.draw(this.F, dt); this.h.clearOv(); if (beat(1.1)) audio.cheer(0.9);
      if (s.t > 5.6 && s.t < 8.8 && beat(0.09)) for (const x of [-3.2, 3.2]) fx.burst({ x, y: 0.1, z: -20.2 }, 5, { color: ['#ff5a2a', '#ffb23e', '#fff0a0'], v: [0.4, 1.6], up: 6.5, life: [0.35, 0.75], size: [0.35, 0.8], g: 3, drag: 0.8, a: 0.85 }); if (at(6.75)) { this.h.flash(); fx.confetti({ x: 0, y: 2, z: -18 }, 60); this.v.shake = 0.2; }
      if (s.t >= CLOSER_T) this.endShow(); return;
    }
    const wait = this.np && (this.np.wait || this.np.over); if (this.np) this.h.npitT(wait ? 0 : s.kind === 'cheer' ? 1 - s.t / CHEER_T : 0); if (s.kind === 'break') { this.F = capture(m, this.st); this.camera(dt); this.v.draw(this.F, dt, { hideC: this.hideC }); this.h.clearOv(); return; }
    this.F = cheerFrame(s, this.v, dt); this.v.draw(this.F, dt); this.h.clearOv();
    if (beat(0.5)) fx.confetti(this.F.at, 9); if (beat(1.85)) { this.v.stad.cheer(0.9); audio.cheer(0.5); } if (s.t >= CHEER_T && !wait) this.endShow();
  }
  // ---------- 重播 ----------
  beginReplay(clip, done) { this.fly = null; this.wipe(); this.celOff(); this.mode = 'replay'; this.dir = new ReplayDirector(clip, this.v); this.rdone = done; this.h.call('', '', '', 1); audio.play('replay'); this.v.fx.clear(); this.v.mark.visible = this.v.you.visible = false; this.h.replay(true, clip.label, clip.info.ev ? `初速 ${Math.round(clip.info.ev)} km/h${clip.info.dist > 60 ? `　${Math.round(clip.info.dist)} 公尺` : ''}` : ''); this.h.feedback(null); }
  endReplay() { if (this.mode !== 'replay') return; this.mode = 'play'; this.dir = null; this.wipe(); this.h.replay(false); this.v.fx.clear(); this.v.cutMotion?.(); this.camK = ''; const d = this.rdone; this.rdone = null; d?.(); }
  replayFrame(dt) {
    const { F, fire, slow } = this.dir.step(dt); for (const f of fire) { if (f.k === 'contact') { this.v.fx.impact(f.p, f.perfect); this.v.shake = 0.08; audio.play('hit', 0.7); } if (f.k === 'gem') { this.v.fx.ring(f.p, '#7fe3d0', 2.4, 0.8); audio.play('gem'); } if (f.k === 'hr') { this.v.fx.firework({ x: F.b.x, y: F.b.y + 8, z: F.b.z - 12 }); audio.play('firework'); } }
    this.v.draw(F, dt * (slow ? 0.35 : 1), { trailScale: 1.2 }); this.h.clearOv(); if (this.dir?.done) this.endReplay();
  }

  // ---------- 每幀 ----------
  update(dt) {
    const m = this.m, v = this.v; if (!this.active) return; audio.update(dt, m.over ? 0.1 : 0.055);
    this.music(); if (this.mode === 'paused') { if (this.F) v.draw(this.F, 0.0001); return; } if (this.mode === 'pre') { this.pre.frame(dt); if (this.pre) this.F = this.pre.F; return; } if (this.mode === 'replay') return this.replayFrame(dt); if (this.mode === 'show') return this.showFrame(dt); if (this.mode === 'cut') return this.cutFrame(dt); if (this.mode === 'review') return this.reviewFrame(dt); if (this.mode === 'rvask') { this.rv.wait -= dt; this.h.challengeT(this.rv.wait / 7); this.v.draw(this.F, dt * 0.02); this.h.clearOv(); if (this.rv.wait <= 0) { this.h.challenge(null); this.declined(); } return; } if (this.mode === 'rew') return this.rewFrame(dt); if (this.shot && (this.shot.t -= dt) <= 0) this.shot = null;
    if (this.introT > 0) { this.introT -= dt; if (this.introT <= 0) { m.hold = this.board; this.h.intro(null); } }
    if (this.pend && (this.pend.t -= dt * this.speed) <= 0) { const p = this.pend; this.pend = null; if (!m.over) return this.beginReplay(p.clip); }
    this.input(dt); if (this.stop > 0) this.stop -= dt; else if (!this.board) { if (this.ramp > 0) this.ramp -= dt; const sp = m.offer ? 1 : (this.ramp > 0 ? 1 - 0.72 * Math.min(1, this.ramp / 0.55) : 1) * this.speed * (this.asking() ? 0.55 : this.smash() ? 0.5 : 1); this.acc = Math.min(this.acc + dt * sp, 0.14 * sp); while (this.acc >= DT && this.mode === 'play') { this.acc -= DT; this.tick(); } if (this.mode !== 'play') return; }
    if (this.stop > 0 && this.F) { this.camera(dt); v.draw(this.G || this.F, dt * 0.05, { hideC: this.hideC }); this.ui(); return; }
    if (!this.F) this.F = capture(m, this.st); this.G = this.board ? this.F : lerpFrame(this.F0, this.F, Math.min(1, this.acc / DT)); this.camera(dt); this.markers(); this.fireworks(dt); v.draw(this.G, dt, { hideC: this.hideC }); this.ui();
    if (m.over && (this.overT -= dt) <= 0) this.finish();
  }
  // 比賽中的背景音樂：賽前播主題曲，沒有應援曲的空檔播球場曲，比賽結束播主題曲
  tune() { if (this.mode === 'pre') return this.pre?.tune ? 'theme' : null; if (this.m?.over) return 'theme'; return this.okey ? null : 'park'; }
  // 打者應援曲：整個打席不中斷，球打出去後轉小聲陪著跑壘，下一位打者上場才換歌
  music() {
    const m = this.m, P = m.phase, go = this.set.ouen && !m.over && this.introT <= 0 && !['show', 'pre'].includes(this.mode); if (!go) { this.okey = null; audio.ouen(null); return; }
    if (['set', 'windup', 'flight'].includes(P) || (!this.okey && P !== 'live' && !m.nextBatter)) this.okey = { h: m.half, id: m.batterPid() }; if (!this.okey) { audio.ouen(null); return; }
    const { h, id } = this.okey, hr = m.play.log.hr && (P === 'live' || P === 'after') && m.contact, L = m.lastResult, good = P === 'after' && m.contact && L && ['hit', 'hr'].includes(L.type);
    const lv = this.mode === 'paused' ? 0.18 : ['replay', 'review', 'rvask', 'rew'].includes(this.mode) ? 0.4 : this.mode === 'cut' ? 0.5 : hr ? (P === 'live' && m.play.t - (m.play.hrT || 0) < 2.6 ? 0.3 : 0.85) : P === 'live' ? 0.72 : P === 'after' && m.contact ? (good ? 1 : 0.5) : 1; audio.ouen(id, m.T[h].players[id], lv);
  }
  tick() {
    const m = this.m; if (m.over) { this.celebrate(); return; } if (m.offer) { m.step(); if (!this.F) this.F = capture(m, this.st); this.F0 = this.F; return; } // 詢問要不要放招時，畫面停在這一刻
    if (this.bunt && m.humanBats() && m.phase === 'flight' && !m.swingIn && m.pt >= m.pitch.T - m.LEAD) m.swing({ type: 'bunt', pci: this.aim });
    if (m.phase === 'flight' && m.swingIn && m.res === null && !m.swung) this.miss = null; m.step(); if (this.st.umps) stepUmps(this.st.umps, m, DT); this.st.leave.step(m, this.st); if (this.cel && m.phase === 'after' && !this.cel.set) { this.cel.set = true; m.afterT = Math.max(m.afterT, this.cel.sec); } if (m.res?.kind === 'miss') this.miss = m.res.timing + (Math.abs(m.res.u) < 1 ? '，位置偏了' : '');
    this.F0 = this.F; this.F = capture(m, this.st); this.rec.push(this.F);
  }
  // 勝隊圍在投手丘（再見勝則在本壘）歡呼
  celebrate() {
    const m = this.m; if (!this.party) { const w = m.score[1] > m.score[0] ? 1 : 0, T = m.T[w], cz = m.walkoff ? -3 : -18.44; const ids = m.score[0] === m.score[1] ? [] : [...new Set([T.pitcher.pid, ...T.order.map(o => o.pid)])], n = ids.length - 1; this.party = { cz, e: ids.map((pid, i) => { const a = 0.95 + ((i - 0.5) / n) * 6.283, r = i ? 2.45 : 0; return { k: 'f' + w + pid, s: w, pid, role: 'f', x: Math.sin(a) * r, z: cz + Math.cos(a) * r, r: 0.95 + (i % 3 - 1) * 0.35, a: 'cheer', c: this.set.cele ? celeOf(T.players[pid]).a : null, t: i * 0.37 }; }) }; if (!ids.length) this.party.e = this.F.e; this.camA = 0; }
    // 每格都產生新的影格並留下前一格，補間才不會來回跳
    this.party.e = this.party.e.map((e, i) => { const t = e.t + DT, own = e.a[2] === '_'; return e.c && t > (own ? 2.8 : 1.6 + (i % 4) * 0.5) ? { ...e, a: own ? 'cheer' : e.c, t: 0 } : { ...e, t }; }); this.camA += DT; this.F0 = this.F; this.F = { ...this.F, e: this.party.e, hold: null, tr: 0, b: { x: 0, y: -4, z: 0 } };
  }
  syncAim() { if (!this.meter && (this.m.humanBats() || this.canPitch()) && ['set', 'windup', 'flight'].includes(this.m.phase)) { const p = this.v.plate(this.mouse.x, this.mouse.y), R = this.raw; R.x = cl(p.x, -0.62, 0.62); R.y = cl(p.y, 0.12, 1.6); this.aim.x = R.x; this.aim.y = R.y; this.assist(); } }
  // 手機瞄準輔助：球越近，球棒越往球的位置靠；手指的位置（raw）不變
  assist() { const m = this.m, k = this.aid; if (!k || m.phase !== 'flight' || !m.humanBats()) return; const L = m.pitch.loc, f = k * cl(m.pt / m.pitch.T, 0, 1) ** 2; this.aim.x += (L.x - this.aim.x) * f; this.aim.y += (L.y - this.aim.y) * f; }
  input(dt) {
    const m = this.m; if (m.over) return; this.syncAim();
    if (this.canPitch() && !m.pitcher().p.pitches.some(p => p.t === this.type)) this.type = m.pitcher().p.pitches[0].t; if (!this.canPitch()) this.meter = null;
    if (this.meter) { const k = this.meter; k.v += k.dir * dt * (k.power ? 1.25 : 1.35) * this.pace().meter * m.pressure().k; if (k.dir > 0 && k.v >= 1.12) { k.v = 1.12; if (!k.power) k.power = 1.12; k.dir = -1; } if (k.dir < 0 && k.v <= -0.04) this.throwNow(-1); }
    if (m.phase === 'live' && this.manual()) { const K = this.keys, x = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), z = (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) - (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0); if (x || z) this.moved = true; m.play.move = x || z ? { x, z } : this.stick || null; }
  }
  // 從特寫飛回比賽鏡頭：目標鏡頭照常計算，再從特寫位置滑過去
  camera(dt) {
    const f = this.fly, v = this.v; if (!f) return this.camera0(dt); if (f.tp) { v.cam.position.copy(f.tp); v.look.copy(f.tl); v.cam.fov = f.tf; }
    v.noSnap = true; this.camera0(dt); v.noSnap = false; f.tp = v.cam.position.clone(); f.tl = v.look.clone(); f.tf = v.cam.fov; f.t += dt; const k = Math.min(1, f.t / f.T), u = k * k * (3 - 2 * k); if (k >= 1) { this.fly = null; return; }
    v.foc.z *= u; v.setCam(f.p.clone().lerp(f.tp, u), f.l.clone().lerp(f.tl, u), f.f + (f.tf - f.f) * u, 1e4, 1);
  }
  camera0(dt) {
    const m = this.m, v = this.v; let k; if (m.over) { const a = 0.5 + (this.camA || 0) * 0.16, c = this.party?.cz ?? -18; v.setCam(v.cam.position.clone().set(Math.sin(a) * 9.5, 2.6, c + Math.cos(a) * 9.5), v.look.clone().set(0, 1.9, c), 40); this.hideC = false; return; } const ce = this.cel?.cam && m.phase === 'after' && m.pt > 0.3 && !m.play.hrT && (this.G || this.F)?.e.find(e => e.cel); if (ce) { const [cx, cz] = celCam(ce, m.pt), c = this.camK !== 'cel'; this.camK = 'cel'; this.hideC = false; v.foc.set(8, 34, 0.7, 0); v.setCam(v.cam.position.clone().set(cx, 1.25, cz), v.look.clone().set(ce.x, 1.34, ce.z), 41, c ? 0 : 8, dt); return; } const live = m.phase === 'live' || (m.phase === 'after' && ['play', 'cel', 'foul'].includes(this.camK)); k = live && !this.smash() ? (m.play.foulOut ? 'foul' : 'play') : m.humanBats() ? 'bat' : 'pitch'; const cut = k !== this.camK; this.camK = k; this.hideC = k === 'bat';
    if (k === 'foul') { const L = m.play.path.land || { z: 0 }; v.camFoul(this.G || this.F, dt, cut, L.z > -6); return; }
    const hr = m.play.hrT && m.play.t > m.play.hrT + 1.3 && this.F.e.find(e => e.fist); if (k === 'play' && hr && m.phase === 'after') { this.trot = false; v.setCam(v.cam.position.clone().set(1.1 - m.pt * 0.35, 1.35, -5.6), v.look.clone().set(0.1, 1.95, 0), 42); return; } if (k === 'play' && hr) { const c = !this.trot; this.trot = true; this.h.shrink?.(true); const fx = Math.sin(hr.r), fz = Math.cos(hr.r); v.setCam(v.cam.position.clone().set(hr.x + fx * 5.2 + fz * 1.6, 1.5, hr.z + fz * 5.2 - fx * 1.6), v.look.clone().set(hr.x, 1.34, hr.z), 43, c ? 0 : 5, dt); return; } this.trot = false; if (k === 'play') { const pr = m.play.primary; v.camPlay(this.G || this.F, dt, cut, pr && !m.play.log.hr ? pr : null); } else if (k === 'bat') v.camBat(m.batSide(), dt, cut, m.sk.b === 'giant' || m.res?.sk === 'giant'); else v.camPitch(dt, cut, m.pitcher().throws === 'L', m.sk.b === 'giant' || m.res?.sk === 'giant');
  }
  markers() {
    const m = this.m, p = m.play, v = this.v, on = m.phase === 'live' && p.batted && p.inAir && p.path.apex > 3.5 && p.path.land && p.ball.mode === 'free' && p.path.hr < 0; v.mark.visible = on; if (on) { v.mark.position.set(p.path.land.x, 0.06, p.path.land.z); v.mark.scale.setScalar(1.2 + cl((p.path.bounce - p.pi) / 60, 0, 3)); }
    const me = m.phase === 'live' && this.manual() && (p.holder || p.primary); v.you.visible = !!me; if (me) v.you.position.set(me.x, 2.75, me.z);
  }
  fireworks(dt) { if (this.fw > 0) { this.fw -= dt; this.fwN = (this.fwN || 0) - dt; if (this.fwN <= 0) { this.fwN = 0.22 + Math.random() * 0.25; const a = (Math.random() - 0.5) * 60; this.v.fx.firework({ x: this.fwAt.x * 0.9 + a, y: 24 + Math.random() * 18, z: this.fwAt.z * 0.95 - 8 }); audio.play('firework'); if (this.m.over) this.v.fx.confetti(this.v.cam.position, 22); } } }
  ui() {
    const m = this.m, bat = m.humanBats(), pit = m.humanPitches(), pre = ['set', 'windup', 'flight'].includes(m.phase), picks = pit ? [1, 2, 3].filter(b => m.bases[b]) : [], cam = !!this.cel?.cam && m.phase === 'after', live = m.phase === 'live' && !m.play.log.hr, O = m.half === this.human, w = this.human === null; let keys = null;
    if (!m.over && !cam && !this.board && !m.play.log?.hr && !m.offer) {
      if (w) keys = this.hint('w', 4) ? [['F', '加速'], ['V', '跳過重播']] : null;
      else if (live) keys = O ? (this.hint('run', 3) ? [['E / 滾輪上', this.sel ? '他前進' : '全部前進'], ['R / 滾輪下', this.sel ? '他回壘' : '全部回壘'], ['點跑者', '單獨指揮']] : null) : this.asking() ? null : this.hint('fld', 3) ? [['1 2 3 4', '傳一二三本壘'], ...(this.manual() ? [['WASD', '移動'], ['空白鍵', '飛撲']] : [])] : null;
      else if (bat) keys = m.phase === 'set' && this.hint('bat', 4) ? [['左鍵', '揮擊'], ['右鍵', '強力'], ['空白鍵', '接觸'], ['B', this.bunt ? '收棒' : '短打']] : null;
      else if (pit) keys = this.meter ? [['左鍵', this.meter.power ? '定準度' : '定力量']] : m.phase === 'set' && this.hint('pit', 4) ? [['1–5', '選球種'], ['滑鼠', '選位置'], ['左鍵', '開始投球'], ...(picks.length ? [['Z X C', '牽制']] : [])] : null;
    }
    this.h.windDir?.(this.camK === 'pitch'); this.h.update(m, { pitching: pit && !cam && !m.over && (m.phase === 'set' || (this.camK === 'pitch' && m.phase !== 'live')), picks, heat: !!this.set.heat, flip: (m.batSide() === 'L') !== pit, type: this.type, runs: this.runView(live, O, w), ask: this.asking() ? m.play.dive1 : null, sk: this.skView(cam, w), pi: m.play.pi, mode: this.manual(), bunt: this.bunt, meter: this.meter, cam, set: m.phase === 'set', bat: bat && pre, pit: pit && m.phase === 'set', live, clean: cam || !!m.play.log?.hr, visits: this.human === null ? 0 : m.visits[this.human], keys, speed: this.speed, watch: w, me: this.human });
    const s = `${m.score}|${m.inning}|${m.half}|${m.outs}`; if (s !== this.score) { this.score = s; this.v.stad.setScoreboard({ away: m.score[0], home: m.score[1], inning: m.inning, half: m.half ? 'bottom' : 'top', awayName: m.T[0].abbr, homeName: m.T[1].abbr, outs: m.outs }); }
    if (cam) return this.h.overlay(this.v, null); if (!pre && !(m.phase === 'after' && !['play', 'foul'].includes(this.camK))) return this.h.overlay(this.v, null); if (m.over || this.introT > 0) return this.h.overlay(this.v, null); const o = { zone: !bat || pre && m.phase !== 'flight' ? 1 : m.phase === 'flight' ? Math.max(0, 1 - m.pt / 0.12) : 0, past: bat && m.phase !== 'set' ? [] : this.past }; if (this.set.heat && pre && (bat || pit)) o.heat = { g: heatOf(m.batter()), side: m.batSide(), a: m.phase === 'flight' ? 0 : m.phase === 'windup' ? 0.45 : 0.8 };
    if (bat && pre) {
      const D = m.opts, ty = this.bunt ? 'bunt' : m.swingIn?.type || 'normal', sw = this.st.swingT >= 0 ? m.time - this.st.swingT : -1; o.pci = { ...this.aim, r: m.reach(ty, true), type: ty, side: m.batSide() === 'L' ? 1 : -1, sw: sw >= 0 ? sw / m.LEAD : -1, hot: m.fire[m.half], tol: 1 / (1 - D.assist * 0.7), quiet: m.phase === 'flight' };
      // 縮圈在「該按下去」的那一刻剛好合攏並轉綠
      if (D.assist > 0 && m.phase === 'flight' && !m.swingIn && m.pitch.sk !== 'clock' && !(['shadow', 'lost'].includes(m.pitch.sk) && m.pt < m.pitch.T * 0.62)) { const T = m.pitch.T, best = T - m.LEAD, from = D.assist > 0.5 ? 0.1 : D.assist > 0.2 ? 0.28 : 0.5, W = D.timeW * D.humW; if (m.pt > T * from && m.pt < best + W) o.hint = { x: m.pitch.loc.x, y: m.pitch.loc.y, k: Math.max(0, (best - m.pt) / (best - T * from)), a: cl((m.pt / T - from) * 6, 0, 1), go: Math.abs(m.pt - best) < W * 0.4 }; }
    }
    if (pit && m.phase === 'set' && this.type) { const P = PITCH[this.type], arm = m.pitcher().throws === 'L' ? 1 : -1; o.target = { ...this.aim, c: P.color, brk: { x: arm * P.h * 0.55, y: P.v * 0.45 } }; o.meter = this.meter; o.press = m.pressure(); } o.away = m.batSide() === 'L' ? -1 : 1; if (pit && this.shot && !this.meter) o.shot = this.shot; if (pit && m.phase === 'windup') o.target = { x: m.pitch.target.x, y: m.pitch.target.y, c: PITCH[m.pitch.type].color };
    this.h.overlay(this.v, o);
  }
  // 技能狀態：投、打、守目前輪到哪一種，還要休息幾球
  skView(cam, w) {
    const m = this.m; if (!m.skillOn || m.over || cam) return null; const me = this.human, O = me === m.half, ft = O ? 'p' : 'b', live = m.phase === 'live' || m.phase === 'after', foe = w || live ? null : m.sk[ft] && m.skS[ft];
    return { t: w ? '' : O ? 'b' : live ? 'f' : 'p', rest: w ? 0 : m.resting(me, O ? 'b' : live ? 'f' : 'p'), foe, offer: this.offering() };
  }
  // 操作提示只在剛開始玩時出現，學會後就不擋畫面
  hint(k, n) { const m = this.m, H = (this.hints ||= {}); H[k] ||= new Set(); if (H[k].size < n) H[k].add(m.pitchNo); return H[k].has(m.pitchNo); }
  // 跑者小視窗：守備時一直顯示（可點壘包傳球）；進攻與觀戰時，球飛到外野才展開地圖
  runView(live, O, w) {
    const p = this.m.play; if (!live || p.foulOut || p.log.foul) return null; const b = p.ball, far = p.batted && (this.farP === p || (p.path?.land && Math.hypot(p.path.land.x, p.path.land.z) > 46 && p.t > 0.25) || Math.hypot(b.x, b.z) > 46); if (far) this.farP = p;
    const rv = this.rv, list = p.runners(); if (rv?.out && !rv.call) for (const q of list) if (q.pid === rv.pid && q.st === 'out') { q.st = 'stay'; q.lv = 0; q.s = rv.base; }
    return { list, kind: w ? 'see' : O ? 'run' : 'fld', open: (!O && !w) || !!far, sel: this.sel, T: this.m.T[this.m.half] };
  }
  finish() {
    const m = this.m, side = i => ({ name: m.T[i].name, abbr: m.T[i].abbr, runs: m.score[i], hits: m.hits[i], errors: m.errs[i], line: Array.from({ length: m.inning }, (_, k) => m.line[i][k] ?? null) }); this.stopGame(); const hi = [...this.high].sort((a, b) => b.w - a.w).slice(0, 6);
    this.onEnd({ away: side(0), home: side(1), userSide: this.human === null ? null : this.human ? 'home' : 'away', mvp: m.mvp(), box: m.box(), highlights: hi.map(c => ({ label: `${c.when}　${c.label}`, play: () => new Promise(res => { this.active = true; this.h.show(true); this.h.update(m, { replay: true, speed: 1, watch: true }); this.beginReplay(c, () => { this.stopGame(); res(); }); }) })) });
  }
}
