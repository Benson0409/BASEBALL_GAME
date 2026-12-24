// 手機觸控：手指在畫面任何地方拖曳來瞄準，右下角按鈕揮棒或投球；手動守備時左半邊是搖桿
const GAIN = 1.45;
export class Touch {
  constructor(game, hud, view) {
    this.g = game; this.h = hud; this.v = view; this.on = false; this.id = null; const rot = document.createElement('div'); rot.className = 'rot'; rot.innerHTML = '<i></i><span>請把手機轉成橫的</span>'; document.body.append(rot);
    if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) this.enable(); addEventListener('touchstart', () => this.enable(), { once: true, passive: true, capture: true });
    const o = { passive: false }; addEventListener('touchstart', e => this.down(e), o); addEventListener('touchmove', e => this.move(e), o); addEventListener('click', () => { if (this.on && game.active) this.wide(); }); for (const k of ['touchend', 'touchcancel']) addEventListener(k, e => this.up(e), o);
  }
  enable() { if (this.on) return; this.on = true; document.documentElement.classList.add('touch'); this.v.phone = Math.min(innerWidth, innerHeight) < 560; this.h.size(); this.v.q = null; this.v.setQuality(this.g.set.gfx); this.h.c = {}; }
  // 全螢幕並鎖定橫向；瀏覽器不支援就略過
  wide() { const d = document, e = d.documentElement; if (this.tried || d.fullscreenElement || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches) return; this.tried = true; try { e.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch { /* 不支援 */ } }
  ui(e) { return e.target.closest?.('.hud button,.pan,.mn-root:not([hidden]),input,select'); }
  down(e) {
    const g = this.g; if (!g.active || this.ui(e)) return; e.preventDefault(); const t = e.changedTouches[0]; if (g.mode === 'pre') return g.pre.next(); if (g.mode === 'replay') return g.endReplay(); if (g.mode === 'show') return g.endShow(); if (g.mode === 'cut') return g.skipCut(); if (g.mode === 'review') return g.rvd?.skip(); if (g.mode !== 'play' || g.board) return;
    if (g.introT > 0 || (g.cel?.cam && g.m.phase === 'after')) return g.primary('normal'); if (this.id !== null) return; this.id = t.identifier; this.x = this.x0 = t.clientX; this.y = this.y0 = t.clientY;
    if (g.m.phase === 'live' && g.manual()) { this.stick = true; const s = this.h.$('.stk'); s.hidden = false; s.style.left = this.x0 + 'px'; s.style.top = this.y0 + 'px'; this.knob(0, 0); }
  }
  knob(x, y) { this.h.$('.stk i').style.transform = `translate(${x}px,${y}px)`; }
  move(e) {
    const g = this.g, t = [...e.changedTouches].find(q => q.identifier === this.id); if (!g.active || !t) return; e.preventDefault();
    if (this.stick) { let x = t.clientX - this.x0, z = t.clientY - this.y0; const d = Math.hypot(x, z), k = Math.min(1, 46 / (d || 1)); this.knob(x * k, z * k); g.stick = d > 9 ? { x: x / d, z: z / d } : null; return; }
    g.mouse.x += (t.clientX - this.x) * GAIN; g.mouse.y += (t.clientY - this.y) * GAIN; this.x = t.clientX; this.y = t.clientY; if (g.meter) return; g.syncAim(); const p = this.v.project(g.aim.x, g.aim.y, 0); g.mouse.x = p.x; g.mouse.y = p.y;
  }
  up(e) { if (![...e.changedTouches].some(q => q.identifier === this.id)) return; this.id = null; if (this.stick) { this.stick = false; this.g.stick = null; this.h.$('.stk').hidden = true; } }
  // 打擊與投球的鏡頭不同，切換後把準星放回好球帶中間
  update() {
    const g = this.g; if (!this.on) return; if (g.active && g.mode === 'play' && innerHeight > innerWidth) g.act('pause'); if (this.stick && (!g.active || g.m.phase !== 'live')) this.up({ changedTouches: [{ identifier: this.id }] });
    if (!g.active || g.mode !== 'play' || !['bat', 'pitch'].includes(g.camK) || g.camK === this.k) { if (!g.active) this.k = ''; return; } this.k = g.camK; const p = this.v.project(0, 0.82, 0); g.mouse.x = p.x; g.mouse.y = p.y;
  }
}
