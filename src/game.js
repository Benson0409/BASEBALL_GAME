// 一場比賽的前端主控：輸入、運鏡、事件表現、重播
import { Match, DT, RELEASE } from './engine/match.js';
import { PITCH, ZONE } from './engine/pitches.js';
import { heatOf } from './engine/heat.js';
import { capture, lerpFrame, trailColor } from './render/view.js';
import { cheerFrame, CHEER_T } from './render/cheer.js';
import { visitFrame, closerFrame, VISIT_T, CLOSER_T } from './render/shows.js';
import { celeOf } from './render/celebrate.js';
import { Recorder, ReplayDirector } from './replay.js';
import { audio } from './audio.js';
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), KEY = 'bb.settings.v1';
export const loadSettings = () => { const d = { replay: 'all', autoBat: '', autoPitch: '', fielding: 'auto', superOn: '1', pace: 'normal', heat: '1', cheer: '1', cele: '1', ouen: '1', gfx: 'auto', volume: 0.7, dive: 'ask', cutin: '1' }; try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return d; } };
const saveSettings = s => { try { const { replay, volume, fielding, superOn, pace, heat, cheer, cele, ouen, gfx, dive, cutin } = s; localStorage.setItem(KEY, JSON.stringify({ replay, volume, fielding, superOn, pace, heat, cheer, cele, ouen, gfx, dive, cutin })); } catch { /* 無痕模式 */ } };

// 投球節奏：meter=集氣指針速度倍率，wait=兩球之間的停頓倍率
export const PACE = { slow: { meter: 0.48, wait: 1.8 }, normal: { meter: 0.64, wait: 1.4 }, fast: { meter: 1, wait: 1 } };

const CUT = { full: 1.55, quick: 0.8, live: 1.05 }, REW = 1.3, SND = { sonic: 'whoosh', clock: 'tick', magic: 'spell', giant: 'quake', meteor: 'boom', warp: 'warp', glove: 'gem', heavy: 'quake', gum: 'gum', express: 'sonic', undo: 'rewind', melon: 'gum', lost: 'warp', bat: 'perfect', cousin: 'perfect', shadow: 'warp', split: 'spell', jet: 'firework', domain: 'quake', rubber: 'gum', spiral: 'whoosh', almost: 'tick', boss: 'quake', combo: 'perfect', frog: 'boom', dark: 'sonic', stretch: 'gum', pile: 'warp', wall: 'quake', swap: 'warp' };
// 球打在球棒的哪裡（以打者視角的棒頭、握把與球心上下緣）
const hitSpot = (r, side) => { if (r.d < 0.34) return '甜蜜點'; const a = r.dx * 0.72, b = r.dy; if (Math.abs(b) > Math.abs(a)) return b > 0 ? '球棒上緣' : '球棒下緣'; return a * (side === 'L' ? 1 : -1) > 0 ? '握把端' : '棒頭端'; };
export class Game {
  constructor(view, hud, onEnd) { this.v = view; this.h = hud; this.onEnd = onEnd; this.set = loadSettings(); this.active = false; this.mouse = { x: innerWidth / 2, y: innerHeight / 2 }; this.keys = new Set(); this.bind(); }
  start(cfg) {
    this.cfg = cfg; this.set.autoBat = ''; this.set.autoPitch = ''; this.set.fielding = cfg.fielding || this.set.fielding; const human = cfg.watch ? null : cfg.userSide === 'home' ? 1 : 0; this.human = human;
    const m = (this.m = new Match({ away: cfg.away, home: cfg.home, innings: cfg.innings, difficulty: cfg.difficulty, human, fielding: this.set.fielding, superOn: !!this.set.superOn, pace: this.pace().wait, askDive: this.set.dive === 'ask', skills: !!cfg.skills })); this.set.skillOn = m.skillOn; this.sel = null; this.cutQ = []; this.cutS = null; this.rw = null; this.v.setTeams(m); this.v.setQuality?.(this.set.gfx); this.v.setStadium(cfg.theme, m.T[1], m.T[0]); this.v.warm(m); this.v.fx.clear();
    this.rec = new Recorder(); this.st = { swingT: -1, trail: 0, trailCol: '#fff', cel: null }; this.cel = null; this.h.badge?.(null); this.h.reset?.(); this.acc = 0; this.speed = 1; this.stop = 0; this.mode = 'play'; this.past = []; this.high = []; this.pend = null; this.type = null; this.aim = { x: 0, y: ZONE.midY }; this.meter = null; this.shot = null; this.show = null; this.bunt = false; this.board = false; this.camK = ''; this.overT = 0; this.party = null; this.F = null; this.score = ''; this.fw = 0; m.on(e => this.event(e)); this.active = true; this.h.show(true); this.h.replay(false); this.h.pause(false); this.h.tactics(null); this.h.feedback(null); this.h.intro(m); m.hold = true; this.introT = 2.4; this.v.stad.cheer(0.7); audio.play('organ'); audio.cheer(0.6);
  }
  // 轉場：先留住舊畫面，等棒球蓋滿螢幕才換過去
  wipe() { this.v.snap?.(0.31, 0.08); this.h.wipe(); }
  pace() { return PACE[this.set.pace] || PACE.normal; }
  stopGame() { this.active = false; this.v.cutting = false; audio.ouen(null); audio.stopSong?.(); this.v.stage?.dim(0); this.h.cheer(null); this.h.badge(null); this.h.show(false); this.h.pause(false); this.h.tactics(null); this.v.mark.visible = this.v.you.visible = false; this.v.fx.clear(); }

  // ---------- 輸入 ----------
  bind() {
    addEventListener('mousemove', e => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; }); addEventListener('contextmenu', e => { if (this.active) e.preventDefault(); });
    addEventListener('mousedown', e => { if (!this.active || e.target.closest?.('.pan,.hud button,.mn-root:not([hidden])')) return; audio.unlock(); this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (this.mode === 'replay') return this.endReplay(); if (this.mode === 'show') return this.endShow(); if (this.mode === 'cut') return this.skipCut(); this.syncAim(); if (e.button === 0) this.primary('normal'); else if (e.button === 2) this.primary('power'); });
    addEventListener('wheel', e => { if (this.active && this.m?.phase === 'live') this.act(e.deltaY < 0 ? 'go' : 'back'); }, { passive: true });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); if (this.active && this.mode === 'play' && this.human !== null && this.m.phase === 'flight') this.act('pause'); });
    addEventListener('keydown', e => { if (!this.active || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.code; if (e.repeat) { if (k === 'Space') e.preventDefault(); return; } audio.unlock(); this.keys.add(k); if (k === 'Escape') { e.preventDefault(); return this.board ? this.act('tactics') : this.act('pause'); } if (this.mode === 'paused') return; if (k === 'KeyV' && this.mode === 'replay') return this.endReplay(); if (this.mode === 'show' && (k === 'KeyV' || k === 'Space')) { e.preventDefault(); return this.endShow(); } if (this.mode === 'cut') { if (k === 'Space') e.preventDefault(); return this.skipCut(); } if (this.mode !== 'play') return; if (k === 'KeyQ') return this.act('tactics'); if (this.board) return; if (k === 'KeyF') return this.act('speed'); const pk = { KeyZ: 1, KeyX: 2, KeyC: 3 }[k]; if (pk && this.canPitch() && this.m.bases[pk]) return this.act('pick', pk); const n = /^(?:Digit|Numpad)([1-5])$/.exec(k)?.[1]; if (n) { if (this.canPitch()) { const q = this.m.pitcher().p.pitches[n - 1]; if (q) this.act('pitch', q.t); } else if (n <= 4) this.act('t' + n); return; } if (k === 'Space') { e.preventDefault(); if (this.m.phase === 'live') { this.act('dive'); } else this.primary('contact'); } if (k === 'KeyT' && this.canPitch()) return this.act('visit'); if (k === 'KeyB') this.toggleBunt(); const gi = ['KeyG', 'KeyH', 'KeyJ'].indexOf(k); if (gi >= 0) { if (this.m.skillOn) { const id = this.cards()[gi]?.id; if (id) this.act('skill', id); } else if (!gi) this.act('fire'); } if (k === 'KeyS' && this.asking()) this.act('safe'); if (k === 'KeyE') this.act('go'); if (k === 'KeyR') this.act('back'); });
    addEventListener('visibilitychange', () => { audio.mute(document.hidden); if (document.hidden && this.active && this.mode === 'play') this.act('pause'); });
  }
  canPitch() { return this.m.humanPitches() && this.m.phase === 'set' && !this.m.over; } manual() { return this.human === 1 - this.m.half && this.set.fielding === 'manual'; }
  asking() { return this.m?.phase === 'live' && this.m.play.dive1?.st === 'ask'; }
  toggleBunt() { const m = this.m; if (!m.humanBats() || !['set', 'windup', 'flight'].includes(m.phase)) return; this.bunt = !this.bunt; m.setTactic(m.half, this.bunt ? 'bunt' : 'none'); m.buntShow = this.bunt && m.phase !== 'set'; audio.play('move'); }
  primary(type) {
    if (this.mode !== 'play' || this.board) return; const m = this.m; if (this.introT > 0) { this.introT = 0.001; return; } if (this.cel?.cam && m.phase === 'after') { m.afterT = Math.min(m.afterT, m.pt); if (this.pend) this.pend.t = 0; return; }
    if (m.humanBats() && m.phase === 'flight') { if (!this.bunt) m.swing({ type, pci: this.aim }); return; }
    if (this.canPitch() && type !== 'power') { if (!this.meter) { this.meter = { v: 0, dir: 1, tx: this.aim.x, ty: this.aim.y }; audio.play('ui'); } else if (!this.meter.power) { if (this.meter.v < 0.35) return; this.meter.power = this.meter.v; this.meter.dir = -1; audio.play('meter'); } else this.throwNow(cl((this.meter.v - 0.12) / 0.16, -1, 1)); }
  }
  throwNow(acc) { const k = this.meter; this.meter = null; this.shot = { power: k.power, v: 0.12 + acc * 0.16, acc, t: 0.9 }; if (Math.abs(acc) < 0.2) { audio.play('perfect'); this.h.toast('控球完美'); } this.m.throwPitch({ type: this.type, x: k.tx, y: k.ty, power: k.power, acc }); }
  act(a, v) {
    const m = this.m; if (!m) return; const me = m.T[this.human ?? 0], O = m.half === this.human; audio.unlock(); if (this.mode === 'paused' && !['pause', 'quit'].includes(a) && !a.startsWith('s:')) return;
    if (a.startsWith('s:')) { const k = a.slice(2); this.set[k] = k === 'volume' ? +v : v; if (k === 'volume') { audio.setVolume(+v); saveSettings(this.set); return; } m.autoBat = !!this.set.autoBat; if (k === 'autoBat') m.takeOver(); m.autoPitch = !!this.set.autoPitch; m.fielding = this.set.fielding; m.askDive = this.set.dive === 'ask'; m.superOn = !!this.set.superOn && !m.skillOn; m.pace = this.pace().wait; if (k === 'gfx') this.v.setQuality?.(v); if (!m.superOn) { m.mo = [0, 0]; m.fire = [false, false]; } m.play.opts.manualThrow = this.manual(); this.meter = null; saveSettings(this.set); audio.play('ui'); this.h.pause(true, this.set); return; }
    switch (a) {
      case 'pause': if (this.mode === 'paused') { this.mode = this.was; this.h.pause(false); } else if (['play', 'replay', 'show', 'cut', 'rew'].includes(this.mode) && !m.over) { if (this.board) this.act('tactics'); this.was = this.mode; this.mode = 'paused'; this.set.confirmQuit = false; this.h.pause(true, this.set); } audio.play('ui'); return;
      case 'quit': if (!this.set.confirmQuit) { this.set.confirmQuit = true; this.h.pause(true, this.set); return; } this.stopGame(); this.onEnd(null); return;
      case 'speed': this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; if (this.human !== null && this.speed === 4) this.speed = 1; audio.play('ui'); return;
      case 'tactics': if (this.human === null || this.mode !== 'play') return; this.board = !this.board; if (this.board && m.phase !== 'set') { this.board = false; this.h.toast('請在投手準備投球時開戰術板'); return; } this.meter = null; m.hold = this.board || this.introT > 0; this.h.tactics(this.board ? m : null, this.human); audio.play('ui'); return;
      case 'fire': if (this.human !== null && !m.over) m.activate(this.human); return;
      case 'skill': { if (this.mode !== 'play' || this.human === null || this.board || this.introT > 0) return; const no = m.skillNo(this.human, v); if (no) { this.h.toast(no); audio.play('error'); return; } this.meter = null; m.useSkill(this.human, v); return; }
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
    const m = this.m, h = this.h, v = this.v, st = this.st, b = m.play.ball, R = this.rec;
    switch (e.k) {
      case 'full': if (e.side === this.human) { h.toast('氣勢全滿！按 G 發動必殺'); audio.play('perfect'); } break;
      case 'fire': h.call(e.bat ? '必殺打擊！' : '火焰魔球！', 'hot', m.T[e.side].players[e.bat ? m.batterPid() : m.T[e.side].pitcher.pid].name, 1600); h.zoom(); audio.play('gem'); audio.cheer(0.8); v.stad.cheer(0.9); break;
      case 'skill': this.cutQ.push(e); if (this.mode === 'play') this.beginCut(); break; case 'frozen': h.toast('時間停住了，揮不了棒！'); audio.play('tick'); break; case 'undo': this.fw = 0; h.call('', '', '', 1); this.pend = null; this.rw = this.rec.since(); break; case 'blown': h.call('被轟飛了！', 'sm bad', m.fld().players[e.pid].name, 1200); audio.play('boom'); audio.cheer(0.6); break;
      case 'release': if (e.pitch.sk) { st.trail = 2; st.trailCol = e.pitch.S.c; audio.play(e.pitch.sk === 'sonic' ? 'sonic' : 'whoosh'); break; } st.trail = e.pitch.fire ? 2 : 1; st.trailCol = e.pitch.fire ? '#ff5a2a' : trailColor(e.pitch.type); audio.play('whoosh'); break;
      case 'swing': st.swingT = m.time; audio.play('whoosh'); break;
      case 'contact': { const r = e.res, k = cl((r.ev - 70) / 100, 0.1, 1), p = m.ballPos({}); st.trailCol = r.perfect ? '#ffb23e' : '#ffffff'; st.trail = r.perfect || r.ev > 165 ? 2 : 1; audio.play(r.ev > 95 ? 'hit' : 'tip', k); if (m.pitch.sk === 'melon') audio.play('splat'); if (r.sk) { st.trail = 2; st.trailCol = r.S.c; h.zoom(); h.flash(); audio.play(r.sk === 'magic' ? 'spell' : ['giant', 'meteor', 'frog', 'boss'].includes(r.sk) || r.black ? 'boom' : 'perfect'); } R.mark('contact', { side: m.batSide(), p: { x: 0, y: m.pitch.loc.y, z: -0.1 }, perfect: r.perfect, ev: r.ev }); v.fx.impact({ x: m.pitch.loc.x, y: m.pitch.loc.y, z: -0.1 }, r.perfect); v.shake = k * 0.16; this.stop = r.perfect ? 0.11 : k > 0.6 ? 0.06 : 0; if (r.perfect || r.fire) { h.zoom(); h.flash(); } if (r.fire) v.fx.burst({ x: 0, y: m.pitch.loc.y, z: -0.1 }, 40, { color: ['#ff5a2a', '#ffb23e', '#fff0a0'], v: [3, 14], life: [0.3, 0.9], size: [0.15, 0.4], g: 1, drag: 3 }); if (r.ev > 130) { audio.cheer(0.45); v.stad.cheer(0.5); }
        if (r.type !== 'bunt') h.feedback({ title: r.perfect ? '完美擊球！' : m.humanBats() ? `時機${r.timing}` : '擊球數據', rows: [['初速', `${Math.round(r.ev)} km/h`], ['仰角', `${Math.round(r.la)}°`], ['球種', PITCH[m.pitch.type].zh], ...(m.humanBats() ? [['擊中', hitSpot(r, m.batSide())]] : [])] }); this.camK = ''; this.sel = null; break; }
      case 'diveask': this.h.ask?.(m.fld().players[e.pid], m.fld(), e.pr); audio.play('perfect'); break; case 'divepick': this.h.ask?.(null); audio.play(e.yes ? 'whoosh' : 'ui'); break; case 'divemiss': h.call('撲空！', 'sm bad', '', 1100); audio.play('bounce'); v.fx.dust(b, 10, 1); break; case 'stands': break;
      case 'bounce': audio.play('bounce'); v.fx.dust(b, 6, 0.8); if (st.trail === 2) st.trail = 1; break; case 'wall': audio.play('wall'); v.fx.burst(b, 14, { color: ['#d9c9a0', '#fff'], v: [1, 4], life: [0.3, 0.6] }); v.shake = 0.15; audio.cheer(0.5); break;
      case 'mitt': { audio.play('mitt'); st.trail = 0; const q = m.pitch, sw = m.swingIn; this.past.push({ x: q.loc.x, y: q.loc.y, c: PITCH[q.type].color, n: this.past.length + 1 }); h.feedback({ title: PITCH[q.type].zh, rows: [['球速', `${q.show || q.velo} km/h`], ...(sw && m.humanBats() ? [['時機', m.res?.timing || this.miss || '落空']] : [])] }); break; }
      case 'strike': v.fx.ring({ x: m.pitch.loc.x, y: Math.max(0.3, m.pitch.loc.y), z: 0.6 }, '#ff6a4a', 0.7, 0.3); if (e.n < 3) { h.call(e.swung ? '揮空' : '好球', 'sm bad', '', 800); audio.play('strike'); } break; case 'ball': if (e.n < 4) h.call('壞球', 'sm', '', 700); audio.play('ball'); break;
      case 'ifly': h.call('內野高飛必死球', 'sm', '打者出局', 1600); break;
      case 'visit': this.beginShow('visit'); break;
      case 'so': this.celebrate1(m.fld().pitcher.pid, 'f', { r: 0, cam: m.outs >= 3 || !!m.pitch?.fire, sec: m.outs >= 3 ? 2.5 : 1.7 }); audio.play('out'); audio.cheer(0.55); v.stad.cheer(0.6); break; case 'call': h.call(e.text, /三振/.test(e.text) ? 'bad' : 'sm', '', 1400); break; case 'foul': if (m.play.path?.stand < 0) st.trail = 0; else { audio.cheer(0.3); v.stad.cheer(0.45); } break;
      case 'glove': audio.play('glove'); st.trail = 0; break; case 'catch': R.mark('out', {}); break; case 'throw': audio.play('whoosh'); st.trail = 1; st.trailCol = '#ffffff'; break;
      case 'gem': { const f = m.play.F.find(q => q.pid === e.pid); R.mark('gem', { pid: e.pid, type: e.type, p: { x: f.x, y: 1, z: f.z } }); audio.play('gem'); audio.cheer(0.9); v.stad.cheer(1); v.fx.burst({ x: b.x, y: b.y, z: b.z }, 26, { color: ['#7fe3d0', '#ffffff', '#ffd84a'], v: [2, 8], life: [0.3, 0.8], size: [0.1, 0.3], shape: 1, g: 2 }); v.fx.ring(b, '#7fe3d0', 2.6, 0.45); this.stop = 0.07; break; }
      case 'out': R.mark('out', {}); audio.play('out'); break; case 'error': h.call(e.wild ? '暴傳！' : '失誤！', 'sm bad', '', 1100); break; case 'steal': h.toast(`${'一二三'[e.base - 1]}壘跑者起跑！`); break; case 'score': R.mark('score', {}); audio.play('run'); audio.cheer(0.8); v.stad.cheer(0.9); break;
      case 'hr': R.mark('hr', {}); st.trail = 2; st.trailCol = '#ffb23e'; audio.play('hr'); audio.cheer(1.3); v.stad.cheer(1); h.call('全壘打！', 'hr', `${Math.round(m.play.log.dist)} 公尺`, 3400); h.flash(); this.fw = 4.2; this.fwAt = { x: b.x, z: b.z }; v.shake = 0.25; break;
      case 'result': this.result(e.r); break; case 'sub': if (e.pitcher && m.T[e.side].players[m.T[e.side].pitcher.pid].p.role === 'CL' && this.set.cheer && v.squadReady) { v.warm(m); this.type = null; this.beginShow('closer'); break; } h.toast(e.text); if (e.side !== this.human) h.call(e.pitcher ? '更換投手' : '選手更換', 'sm', e.text, 1800); v.warm(m); this.type = null; break;
      case 'next': if (m.nextBatter || m.contact || this.camK !== (m.humanBats() ? 'bat' : 'pitch')) v.snap?.(0, 0.32); this.celOff(); st.swingT = -1; st.trail = 0; if (!m.balls && !m.strikes) this.past = []; if (!m.balls && !m.strikes) this.bunt = false; this.camK = ''; break;
      case 'half': this.celOff(); st.swingT = -1; st.trail = 0; this.past = []; this.bunt = false; this.camK = ''; this.type = null; v.warm(m); m.waitT = 2.2; if (this.set.cheer && v.squadReady) this.beginShow(); else this.halfCall(); break;
      case 'walk': audio.cheer(0.2); break;
      case 'over': { const w = m.score[0] === m.score[1] ? '平手' : `${m.T[m.score[0] > m.score[1] ? 0 : 1].name} 獲勝`; h.call(m.walkoff ? '再見勝利！' : '比賽結束', m.walkoff ? 'hr' : '', `${w}　${m.score[0]} : ${m.score[1]}`, 5000); audio.play('hr'); audio.cheer(1.3); v.stad.cheer(1); this.overT = 5; this.fw = 4; this.fwAt = { x: 0, z: -110 }; break; }
    }
  }
  // ---------- 特殊能力 ----------
  // 現在能出的三張牌（投、打、守依場面切換）
  cards() { const m = this.m, me = this.human; if (!m.skillOn || me === null || m.over) return []; const t = m.phase === 'live' ? (m.live === 'hit' && me !== m.half ? 'f' : '') : me === m.half ? (['set', 'windup', 'flight'].includes(m.phase) ? 'b' : '') : m.phase === 'set' ? 'p' : ''; return t ? m.hand[me][t].map(id => ({ id, S: m.info(me, id), on: m.sk[t] === id, no: m.skillNo(me, id) })) : []; }
  // 守備時還來得及出招：放慢一下讓玩家看清楚
  think() { const m = this.m, p = m.play; return m.skillOn && m.phase === 'live' && m.live === 'hit' && this.human === 1 - m.half && !m.sk.f && !p.foulOut && p.t < (p.log.hr ? 99 : 1.7) && (!p.log.hr || (p.hrT && p.t < p.hrT + 1.4)) && this.cards().some(c => !c.no); }
  beginCut() {
    const e = this.cutQ.shift(), m = this.m; if (!e) return; const T = m.T[e.side], live = e.t === 'f', p = T.players[e.pid] || T.players[T.pitcher.pid]; this.mode = 'cut'; if (this.board) { this.board = false; this.h.tactics(null); m.hold = this.introT > 0; } this.F = capture(m, this.st); this.F0 = null; const who = this.F.e.find(q => q.pid === p.id && (e.t === 'b' ? q.role === 'b' : q.role !== 'b')) || this.F.e[0]; this.cutS = { e, t: 0, T: live ? CUT.live : this.set.cutin ? CUT.full : CUT.quick, who, live, side: (m.pitchNo + (live ? 1 : 0)) % 2 ? 1 : -1 };
    this.h.overlay(this.v, null); this.h.cut(e.S, p, T, live || !this.set.cutin); this.h.flash(); audio.play('cast'); audio.play(SND[e.id]); audio.cheer(0.5); this.v.mark.visible = this.v.you.visible = false; this.camK = 'cut'; if (e.id === 'shadow' || e.id === 'pile') this.v.queue = [...this.F.e.filter(q => q.cl), ...(this.v.queue || [])];
  }
  skipCut() { if (this.cutS && this.cutS.t > 0.3) this.cutS.t = this.cutS.T; }
  cutFrame(dt) {
    const c = this.cutS, v = this.v, w = c.who, k = c.t / c.T, sc = w.sc || 1, was = c.t; c.t += dt; v.cutting = true; if (!c.live) for (const e of this.F.e) e.t += dt; if (was < 0.12 && c.t >= 0.12) v.sk.cast(c.e.S, w, sc);
    const a = w.r + c.side * (0.55 - k * 0.22), d = (5.7 - k * 0.8) * (0.35 + sc * 0.65), y = w.y || 0; v.foc.set(9, 40, 0.6, 0); const P = v.cam.position.clone().set(w.x + Math.sin(a) * d, y + 0.55 + sc * 0.5, w.z + Math.cos(a) * d); v.setCam(P, v.look.clone().set(w.x, y + sc * 0.58, w.z), 40, was ? 14 : 0, dt); this.hideC = false; v.draw(this.F, dt); this.h.clearOv();
    if (c.t >= c.T) { v.cutting = false; this.cutS = null; this.mode = 'play'; this.camK = ''; this.h.cut(null); this.acc = 0; if (c.e.id === 'undo' && this.rw?.length) { this.mode = 'rew'; this.rt = 0; this.h.rewind(true); } else if (this.cutQ.length) this.beginCut(); }
  }
  // 剛剛不算：把剛才的影格倒著播
  rewFrame(dt) { const L = this.rw, v = this.v; const first = !this.rt; this.rt += dt; const k = Math.min(1, this.rt / REW), i = Math.max(0, Math.round((L.length - 1) * (1 - k * k * (3 - 2 * k)))); this.F = L[i]; v.camPlay(this.F, dt, first, null); v.draw(this.F, dt); this.h.clearOv(); if (k >= 1) { this.rw = null; this.mode = 'play'; this.h.rewind(false); this.st.swingT = -1; this.st.trail = 0; this.F0 = null; this.camK = ''; v.cutMotion?.(); } }
  // ---------- 專屬慶祝 ----------
  celebrate1(pid, role, { r, cam = false, sec = 1.6 } = {}) {
    const m = this.m, T = m.T.find(t => t.players[pid]); if (!this.set.cele || !T) return; const c = celeOf(T.players[pid]); this.st.cel = { pid, role, a: c.a, t0: m.time + 0.12, r }; this.cel = { pid, cam, sec }; if (cam) this.h.badge(T.players[pid], T, c.zh);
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
    const m = this.m; if (this.mode === 'show') return; if (kind !== 'cheer' && !(this.set.cheer && this.v.squadReady)) { if (kind === 'visit') this.visitDone(); return; }
    if (this.board) { this.board = false; this.h.tactics(null); } m.hold = this.introT > 0; this.meter = null; this.mode = 'show'; this.show = { kind, t: 0, side: m.half, seed: m.inning * 2 + m.half }; this.wipe(); audio.ouen(null); this.h.call('', '', '', 1); this.h.overlay(this.v, null); this.h.cheer(m, kind); this.v.fx.clear(); this.v.mark.visible = this.v.you.visible = false;
    if (kind === 'visit') { audio.cheer(0.15); audio.play('whistle'); return; } this.v.stad.cheer(1); audio.cheer(0.8); audio.play(kind === 'closer' ? 'closer' : 'cheer');
  }
  visitDone() { const m = this.m, D = 1 - m.half; this.h.toast(`${m.T[D].abbr} 教練暫停：體力 +12%，六球內控球更穩`); }
  endShow() {
    if (this.mode !== 'show') return; const k = this.show.kind; this.mode = 'play'; this.show = null; this.wipe(); this.h.cheer(null); this.v.fx.clear(); this.v.stage?.dim(0); audio.stopSong?.(); this.F = capture(this.m, this.st); this.F0 = null; this.camK = ''; this.acc = 0;
    if (k === 'cheer') this.halfCall(); else { this.m.waitT = this.m.pt + 1.6; if (k === 'visit') this.visitDone(); }
  }
  showFrame(dt) {
    const s = this.show, m = this.m, was = s.t, beat = q => Math.floor(s.t / q) !== Math.floor(was / q), at = q => was < q && s.t >= q, fx = this.v.fx; s.t += dt * Math.min(2, this.speed);
    if (s.kind === 'visit') { this.F = visitFrame(s, this.v, m); this.v.draw(this.F, dt); this.h.clearOv(); if (at(VISIT_T - 1)) audio.cheer(0.5); if (s.t >= VISIT_T) this.endShow(); return; }
    if (s.kind === 'closer') {
      const T = m.fld(), p = m.pitcher(); this.F = closerFrame(s, this.v, m, celeOf(p).a); this.v.stage.update(this.F, T); this.v.draw(this.F, dt); this.h.clearOv(); if (beat(1.1)) audio.cheer(0.9);
      if (s.t > 5.6 && s.t < 8.8 && beat(0.09)) for (const x of [-3.2, 3.2]) fx.burst({ x, y: 0.1, z: -20.2 }, 5, { color: ['#ff5a2a', '#ffb23e', '#fff0a0'], v: [0.4, 1.6], up: 6.5, life: [0.35, 0.75], size: [0.35, 0.8], g: 3, drag: 0.8, a: 0.85 }); if (at(6.75)) { this.h.flash(); fx.confetti({ x: 0, y: 2, z: -18 }, 60); this.v.shake = 0.2; }
      if (s.t >= CLOSER_T) this.endShow(); return;
    }
    this.F = cheerFrame(s, this.v, dt); this.v.draw(this.F, dt); this.h.clearOv();
    if (beat(0.5)) fx.confetti(this.F.at, 9); if (beat(1.85)) { this.v.stad.cheer(0.9); audio.cheer(0.5); } if (s.t >= CHEER_T) this.endShow();
  }
  // ---------- 重播 ----------
  beginReplay(clip, done) { this.wipe(); this.celOff(); audio.ouen(null); this.mode = 'replay'; this.dir = new ReplayDirector(clip, this.v); this.rdone = done; this.h.call('', '', '', 1); audio.play('replay'); this.v.fx.clear(); this.v.mark.visible = this.v.you.visible = false; this.h.replay(true, clip.label, clip.info.ev ? `初速 ${Math.round(clip.info.ev)} km/h${clip.info.dist > 60 ? `　${Math.round(clip.info.dist)} 公尺` : ''}` : ''); this.h.feedback(null); }
  endReplay() { if (this.mode !== 'replay') return; this.mode = 'play'; this.dir = null; this.wipe(); this.h.replay(false); this.v.fx.clear(); this.v.cutMotion?.(); this.camK = ''; const d = this.rdone; this.rdone = null; d?.(); }
  replayFrame(dt) {
    const { F, fire, slow } = this.dir.step(dt); for (const f of fire) { if (f.k === 'contact') { this.v.fx.impact(f.p, f.perfect); this.v.shake = 0.08; audio.play('hit', 0.7); } if (f.k === 'gem') { this.v.fx.ring(f.p, '#7fe3d0', 2.4, 0.8); audio.play('gem'); } if (f.k === 'hr') { this.v.fx.firework({ x: F.b.x, y: F.b.y + 8, z: F.b.z - 12 }); audio.play('firework'); } }
    this.v.draw(F, dt * (slow ? 0.35 : 1), { trailScale: 1.2 }); this.h.clearOv(); if (this.dir?.done) this.endReplay();
  }

  // ---------- 每幀 ----------
  update(dt) {
    const m = this.m, v = this.v; if (!this.active) return; audio.update(dt, m.over ? 0.1 : 0.055);
    this.music(); if (this.mode === 'paused') { if (this.F) v.draw(this.F, 0.0001); return; } if (this.mode === 'replay') return this.replayFrame(dt); if (this.mode === 'show') return this.showFrame(dt); if (this.mode === 'cut') return this.cutFrame(dt); if (this.mode === 'rew') return this.rewFrame(dt); if (this.shot && (this.shot.t -= dt) <= 0) this.shot = null;
    if (this.introT > 0) { this.introT -= dt; if (this.introT <= 0) { m.hold = this.board; this.h.intro(null); } }
    if (this.pend && (this.pend.t -= dt * this.speed) <= 0) { const p = this.pend; this.pend = null; if (!m.over) return this.beginReplay(p.clip); }
    this.input(dt); if (this.stop > 0) this.stop -= dt; else if (!this.board) { const sp = this.speed * (this.asking() ? 0.55 : this.think() ? 0.45 : 1); this.acc = Math.min(this.acc + dt * sp, 0.14 * sp); while (this.acc >= DT && this.mode === 'play') { this.acc -= DT; this.tick(); } if (this.mode !== 'play') return; }
    if (this.stop > 0 && this.F) { this.camera(dt); v.draw(this.G || this.F, dt * 0.05, { hideC: this.hideC }); this.ui(); return; }
    if (!this.F) this.F = capture(m, this.st); this.G = this.board ? this.F : lerpFrame(this.F0, this.F, Math.min(1, this.acc / DT)); this.camera(dt); this.markers(); this.fireworks(dt); v.draw(this.G, dt, { hideC: this.hideC }); this.ui();
    if (m.over && (this.overT -= dt) <= 0) this.finish();
  }
  // 打者應援曲：打席中循環，擊出後收歌換成全場歡呼
  music() { const m = this.m, on = this.set.ouen && this.mode === 'play' && !m.over && this.introT <= 0 && (['set', 'windup', 'flight'].includes(m.phase) || (m.phase === 'after' && !m.contact && !m.nextBatter)); audio.ouen(on ? m.batterPid() : null, m.T[m.half].players[m.batterPid()]?.id); }
  tick() {
    const m = this.m; if (m.over) { this.celebrate(); return; }
    if (this.bunt && m.humanBats() && m.phase === 'flight' && !m.swingIn && m.pt >= m.pitch.T - m.LEAD) m.swing({ type: 'bunt', pci: this.aim });
    if (m.phase === 'flight' && m.swingIn && m.res === null && !m.swung) this.miss = null; m.step(); if (this.cel && m.phase === 'after' && !this.cel.set) { this.cel.set = true; m.afterT = Math.max(m.afterT, this.cel.sec); } if (m.res?.kind === 'miss') this.miss = m.res.timing + (Math.abs(m.res.u) < 1 ? '，位置偏了' : '');
    this.F0 = this.F; this.F = capture(m, this.st); this.rec.push(this.F);
  }
  // 勝隊圍在投手丘（再見勝則在本壘）歡呼
  celebrate() {
    const m = this.m; if (!this.party) { const w = m.score[1] > m.score[0] ? 1 : 0, T = m.T[w], cz = m.walkoff ? -3 : -18.44; const ids = m.score[0] === m.score[1] ? [] : [...new Set([T.pitcher.pid, ...T.order.map(o => o.pid)])]; this.party = { cz, e: ids.map((pid, i) => { const a = (i / ids.length) * 6.283, r = i ? 2.1 + (i % 2) * 0.9 : 0.2; return { k: 'f' + w + pid, s: w, pid, role: 'f', x: Math.sin(a) * r, z: cz + Math.cos(a) * r, r: a + Math.PI + (i % 3) * 0.7, a: i % 2 && this.set.cele ? celeOf(T.players[pid]).a : 'cheer', t: i * 0.37 }; }) }; if (!ids.length) this.party.e = this.F.e; this.camA = 0; }
    for (const e of this.party.e) { e.t += DT; if (e.a[2] === '_' && e.t > 2.8) e.t = 0; } this.camA += DT; this.F = { ...this.F, e: this.party.e, hold: null, tr: 0, b: { x: 0, y: -4, z: 0 } };
  }
  syncAim() { if (!this.meter && (this.m.humanBats() || this.canPitch()) && ['set', 'windup', 'flight'].includes(this.m.phase)) { const p = this.v.plate(this.mouse.x, this.mouse.y); this.aim.x = cl(p.x, -0.62, 0.62); this.aim.y = cl(p.y, 0.12, 1.6); } }
  input(dt) {
    const m = this.m; if (m.over) return; this.syncAim();
    if (this.canPitch() && !m.pitcher().p.pitches.some(p => p.t === this.type)) this.type = m.pitcher().p.pitches[0].t; if (!this.canPitch()) this.meter = null;
    if (this.meter) { const k = this.meter; k.v += k.dir * dt * (k.power ? 1.25 : 1.35) * this.pace().meter * m.pressure().k; if (k.dir > 0 && k.v >= 1.12) { k.v = 1.12; if (!k.power) k.power = 1.12; k.dir = -1; } if (k.dir < 0 && k.v <= -0.04) this.throwNow(-1); }
    if (m.phase === 'live' && this.manual()) { const K = this.keys, x = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), z = (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) - (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0); if (x || z) this.moved = true; m.play.move = x || z ? { x, z } : this.stick || null; }
  }
  camera(dt) {
    const m = this.m, v = this.v; let k; if (m.over) { const a = 0.5 + (this.camA || 0) * 0.16, c = this.party?.cz ?? -18; v.setCam(v.cam.position.clone().set(Math.sin(a) * 9.5, 2.6, c + Math.cos(a) * 9.5), v.look.clone().set(0, 1.9, c), 40); this.hideC = false; return; } const ce = this.cel?.cam && m.phase === 'after' && m.pt > 0.3 && !m.play.hrT && (this.G || this.F)?.e.find(e => e.cel); if (ce) { const fx = Math.sin(ce.r), fz = Math.cos(ce.r), q = m.pt * 0.35 - 0.5, c = this.camK !== 'cel'; this.camK = 'cel'; this.hideC = false; v.foc.set(8, 34, 0.7, 0); v.setCam(v.cam.position.clone().set(ce.x + fx * 4.7 + fz * q, 1.25, ce.z + fz * 4.7 - fx * q), v.look.clone().set(ce.x, 1.12, ce.z), 37, c ? 0 : 8, dt); return; } const live = m.phase === 'live' || (m.phase === 'after' && ['play', 'cel', 'foul'].includes(this.camK)); k = live ? (m.play.foulOut ? 'foul' : 'play') : m.humanBats() ? 'bat' : 'pitch'; const cut = k !== this.camK; this.camK = k; this.hideC = k === 'bat';
    if (k === 'foul') { const L = m.play.path.land || { z: 0 }; v.camFoul(this.G || this.F, dt, cut, L.z > -6); return; }
    const hr = m.play.hrT && m.play.t > m.play.hrT + 1.3 && this.F.e.find(e => e.fist); if (k === 'play' && hr && m.phase === 'after') { this.trot = false; v.setCam(v.cam.position.clone().set(1.1 - m.pt * 0.35, 1.35, -5.6), v.look.clone().set(0.1, 1.95, 0), 42); return; } if (k === 'play' && hr) { const c = !this.trot; this.trot = true; const fx = Math.sin(hr.r), fz = Math.cos(hr.r); v.setCam(v.cam.position.clone().set(hr.x + fx * 5.2 + fz * 1.6, 1.5, hr.z + fz * 5.2 - fx * 1.6), v.look.clone().set(hr.x, 1.35, hr.z), 38, c ? 0 : 5, dt); return; } this.trot = false; if (k === 'play') { const pr = m.play.primary; v.camPlay(this.G || this.F, dt, cut, pr && !m.play.log.hr ? pr : null); } else if (k === 'bat') v.camBat(m.batSide(), dt, cut, m.sk.b === 'giant' || m.res?.sk === 'giant'); else v.camPitch(dt, cut, m.pitcher().throws === 'L', m.sk.b === 'giant' || m.res?.sk === 'giant');
  }
  markers() {
    const m = this.m, p = m.play, v = this.v, on = m.phase === 'live' && p.batted && p.inAir && p.path.apex > 3.5 && p.path.land && p.ball.mode === 'free' && p.path.hr < 0; v.mark.visible = on; if (on) { v.mark.position.set(p.path.land.x, 0.06, p.path.land.z); v.mark.scale.setScalar(1.2 + cl((p.path.bounce - p.pi) / 60, 0, 3)); }
    const me = m.phase === 'live' && this.manual() && (p.holder || p.primary); v.you.visible = !!me; if (me) v.you.position.set(me.x, 2.75, me.z);
  }
  fireworks(dt) { if (this.fw > 0) { this.fw -= dt; this.fwN = (this.fwN || 0) - dt; if (this.fwN <= 0) { this.fwN = 0.22 + Math.random() * 0.25; const a = (Math.random() - 0.5) * 60; this.v.fx.firework({ x: this.fwAt.x * 0.9 + a, y: 24 + Math.random() * 18, z: this.fwAt.z * 0.95 - 8 }); audio.play('firework'); if (this.m.over) this.v.fx.confetti(this.v.cam.position, 22); } } }
  ui() {
    const m = this.m, bat = m.humanBats(), pit = m.humanPitches(), pre = ['set', 'windup', 'flight'].includes(m.phase), picks = pit && m.phase === 'set' ? [1, 2, 3].filter(b => m.bases[b]) : [], cam = !!this.cel?.cam && m.phase === 'after', live = m.phase === 'live' && !m.play.log.hr, O = m.half === this.human, w = this.human === null; let keys = null;
    if (!m.over) keys = cam || this.board || m.play.log?.hr ? null : w ? [['F', '加速'], ['V', '跳過重播']] : live ? (O ? [['E / 滾輪上', this.sel ? '他前進' : '全部前進'], ['R / 滾輪下', this.sel ? '他回壘' : '全部回壘'], ['點跑者', '單獨指揮']] : [['1 2 3 4', '傳一二三本壘'], ...(this.manual() ? [['WASD', '移動'], ['空白鍵', '飛撲']] : this.asking() ? [['空白鍵', '飛撲'], ['S', '穩穩接']] : [])]) : bat ? [['左鍵', '揮擊'], ['右鍵', '強力'], ['空白鍵', '接觸'], ['B', this.bunt ? '收棒' : '短打'], ['Q', '戰術']] : pit ? (this.meter ? [['左鍵', this.meter.power ? '定準度' : '定力量']] : [['1–5', '選球種'], ['滑鼠', '選位置'], ['左鍵', '開始投球'], ...(picks.length ? [['Z X C', '牽制']] : []), ['T', '教練暫停'], ['Q', '戰術']]) : [['Q', '戰術'], ['F', '加速']];
    this.h.update(m, { pitching: pit && m.phase === 'set', picks, heat: !!this.set.heat, flip: (m.batSide() === 'L') !== pit, type: this.type, runs: this.runView(live, O, w), ask: this.asking() ? m.play.dive1 : null, sk: this.skView(cam, w), pi: m.play.pi, mode: this.manual(), bunt: this.bunt, meter: this.meter, cam, set: m.phase === 'set', bat: bat && pre, pit: pit && m.phase === 'set', live, clean: cam || !!m.play.log?.hr, visits: this.human === null ? 0 : m.visits[this.human], keys, speed: this.speed, watch: w, me: this.human });
    const s = `${m.score}|${m.inning}|${m.half}|${m.outs}`; if (s !== this.score) { this.score = s; this.v.stad.setScoreboard({ away: m.score[0], home: m.score[1], inning: m.inning, half: m.half ? 'bottom' : 'top', awayName: m.T[0].abbr, homeName: m.T[1].abbr, outs: m.outs }); }
    if (cam) return this.h.overlay(this.v, null); if (!pre && !(m.phase === 'after' && !['play', 'foul'].includes(this.camK))) return this.h.overlay(this.v, null); if (m.over || this.introT > 0) return this.h.overlay(this.v, null); const o = { past: this.past }; if (this.set.heat && pre && (bat || pit)) o.heat = { g: heatOf(m.batter()), side: m.batSide(), a: m.phase === 'flight' ? 0.45 : m.phase === 'windup' ? 0.75 : 1 };
    if (bat && pre) {
      const D = m.opts, ty = this.bunt ? 'bunt' : m.swingIn?.type || 'normal', sw = this.st.swingT >= 0 ? m.time - this.st.swingT : -1; o.pci = { ...this.aim, r: m.reach(ty, true), type: ty, side: m.batSide() === 'L' ? 1 : -1, sw: sw >= 0 ? sw / m.LEAD : -1, hot: m.fire[m.half], tol: 1 / (1 - D.assist * 0.7) };
      // 縮圈在「該按下去」的那一刻剛好合攏並轉綠
      if (D.assist > 0 && m.phase === 'flight' && !m.swingIn && m.pitch.sk !== 'clock' && !(['shadow', 'lost'].includes(m.pitch.sk) && m.pt < m.pitch.T * 0.62)) { const T = m.pitch.T, best = T - m.LEAD, from = D.assist > 0.5 ? 0.1 : D.assist > 0.2 ? 0.28 : 0.5, W = D.timeW * D.humW; if (m.pt > T * from && m.pt < best + W) o.hint = { x: m.pitch.loc.x, y: m.pitch.loc.y, k: Math.max(0, (best - m.pt) / (best - T * from)), a: cl((m.pt / T - from) * 6, 0, 1), go: Math.abs(m.pt - best) < W * 0.4 }; }
    }
    if (pit && m.phase === 'set' && this.type) { const P = PITCH[this.type], arm = m.pitcher().throws === 'L' ? 1 : -1; o.target = { ...this.aim, c: P.color, brk: { x: arm * P.h * 0.55, y: P.v * 0.45 } }; o.meter = this.meter; o.press = m.pressure(); } o.away = m.batSide() === 'L' ? -1 : 1; if (pit && this.shot && !this.meter) o.shot = this.shot; if (pit && m.phase === 'windup') o.target = { x: m.pitch.target.x, y: m.pitch.target.y, c: PITCH[m.pitch.type].color };
    this.h.overlay(this.v, o);
  }
  skView(cam, w) { const m = this.m; if (!m.skillOn || m.over || cam) return null; const c = this.cards(), me = this.human, ft = me === m.half ? 'p' : 'b', foe = w || m.phase === 'live' || m.phase === 'after' ? null : m.sk[ft] && m.skS[ft]; return { cards: c, right: !w && m.humanPitches() && m.phase === 'set', foe }; }
  // 跑者小視窗：守備時一直顯示（可點壘包傳球）；進攻與觀戰時，球飛到外野才展開地圖
  runView(live, O, w) {
    const p = this.m.play; if (!live || p.foulOut || p.log.foul) return null; const b = p.ball, far = p.batted && (this.farP === p || (p.path?.land && Math.hypot(p.path.land.x, p.path.land.z) > 46 && p.t > 0.25) || Math.hypot(b.x, b.z) > 46); if (far) this.farP = p;
    return { list: p.runners(), kind: w ? 'see' : O ? 'run' : 'fld', open: (!O && !w) || !!far, sel: this.sel, T: this.m.T[this.m.half] };
  }
  finish() {
    const m = this.m, side = i => ({ name: m.T[i].name, abbr: m.T[i].abbr, runs: m.score[i], hits: m.hits[i], errors: m.errs[i], line: Array.from({ length: m.inning }, (_, k) => m.line[i][k] ?? null) }); this.stopGame(); const hi = [...this.high].sort((a, b) => b.w - a.w).slice(0, 6);
    this.onEnd({ away: side(0), home: side(1), userSide: this.human === null ? null : this.human ? 'home' : 'away', mvp: m.mvp(), box: m.box(), highlights: hi.map(c => ({ label: `${c.when}　${c.label}`, play: () => new Promise(res => { this.active = true; this.h.show(true); this.h.update(m, { replay: true, speed: 1, watch: true }); this.beginReplay(c, () => { this.stopGame(); res(); }); }) })) });
  }
}
