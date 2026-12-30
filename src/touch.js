import { vp, pt, fit, rectOf } from './screen.js';
// 手機觸控：手指在畫面任何地方拖曳來瞄準，點好球帶附近就直接移過去；右下角按鈕揮棒或投球
// 集氣時點畫面任何地方都算按下。設定成「放開就揮」時，手指離開的瞬間揮棒。手動守備時左半邊是搖桿
const GAIN = 1.45;
export class Touch {
  constructor(game, hud, view) {
    this.g = game; this.h = hud; this.v = view; this.on = false; this.id = null; this.tip = document.createElement('div'); this.tip.className = 'thint'; this.tip.hidden = true; document.body.append(this.tip); this.install(); this.turn();
    if (matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches) this.enable(); addEventListener('touchstart', () => this.enable(), { once: true, passive: true, capture: true });
    const o = { passive: false }; for (const k of ['touchstart', 'touchmove', 'touchend']) addEventListener(k, e => this.slide(e), o); addEventListener('touchstart', e => this.down(e), o); addEventListener('touchmove', e => this.move(e), o); addEventListener('click', e => { if (this.on && !e.target.closest?.('input,.inst')) this.wide(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { this.tried = false; if (this.on) this.lock(); } }); for (const k of ['touchend', 'touchcancel']) addEventListener(k, e => this.up(e), o);
  }
  enable() { if (this.on) return; this.on = true; this.g.phone = true; document.documentElement.classList.add('touch'); fit(); this.turnUp?.(); this.lock(); if (vp.rot) dispatchEvent(new Event('resize')); this.v.phone = Math.min(vp.w, vp.h) < 560; this.h.size(); this.v.q = null; this.v.setQuality(this.g.set.gfx); this.h.c = {}; }
  // 請系統轉成橫向，狀態列才會一起轉。只有全螢幕或已安裝時系統才答應；iPhone 不支援，改由 screen.js 轉畫面
  async lock() { try { if (!screen.orientation?.lock) return false; await screen.orientation.lock('landscape'); return true; } catch { return false; } }
  // 點第一下就試，選單裡也算。每次打開只試一次：玩家自己離開全螢幕後不再強迫，切出去再回來才重試
  async wide() {
    const d = document, e = d.documentElement; if (this.tried) return; this.tried = true;
    if (d.fullscreenElement || !e.requestFullscreen) { await this.lock(); return; }
    if (matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches && innerWidth > innerHeight) return; // 已安裝且系統已是橫向
    try { await e.requestFullscreen({ navigationUI: 'hide' }); await this.lock(); } catch { /* 不支援 */ }
  }
  // 直拿打開時的橫向提示。放在 body 外面，才不會跟著畫面轉 90 度；真的轉橫或按下按鈕就收起來，比賽中不出現
  turn() {
    const e = document.createElement('div'), ios = /iPhone|iPad|iPod/.test(navigator.userAgent), can = !!(document.documentElement.requestFullscreen && screen.orientation?.lock); let done = false; e.className = 'rot'; e.hidden = true;
    e.innerHTML = `<i></i><h2>把手機打橫</h2><p>橫著玩畫面最大，也比較好操作</p><p class="how">${ios ? '轉了沒反應？<br>打開控制中心，關掉「直向鎖定」' : '轉了沒反應？<br>下拉通知列，打開「自動旋轉」'}</p><button type="button">${can ? '轉成橫向' : '先直接玩'}</button>`;
    const show = () => { e.hidden = done || !this.on || this.g.active || innerWidth >= innerHeight; }; this.turnUp = show;
    e.querySelector('button').addEventListener('click', () => { done = true; show(); }); addEventListener('resize', show); addEventListener('resize', () => { this.k = ''; }); // 畫面大小變了，準星回到好球帶中央 document.documentElement.append(e); show();
  }
  // 主畫面的安裝提示：裝成 App 才會真正全螢幕
  install() {
    const e = this.inst = document.createElement('div'); e.className = 'inst'; e.hidden = true; document.body.append(e); addEventListener('beforeinstallprompt', q => { q.preventDefault(); this.bip = q; this.said = null; }); addEventListener('appinstalled', () => { this.noTip = true; });
    try { this.noTip = !!localStorage.getItem('bb.tip'); } catch { /* 無痕模式 */ }
    e.addEventListener('click', q => { const b = q.target.closest('button'); if (!b) return; if (b.dataset.i) { this.bip?.prompt(); this.bip = null; this.said = null; return; } this.noTip = true; e.hidden = true; try { localStorage.setItem('bb.tip', '1'); } catch { /* 無痕模式 */ } });
  }
  tipText() {
    const u = navigator.userAgent; if (/Line\/|FBAN|FBAV|Instagram/.test(u)) return '用 Safari 或 Chrome 開啟，畫面比較完整';
    if (this.bip) return '裝到手機就能全螢幕玩'; return /iPhone|iPad|iPod/.test(u) ? '按分享鈕，選「加入主畫面」，就能全螢幕玩' : '';
  }
  showInstall() {
    const on = !this.noTip && !this.g.active && Math.min(vp.w, vp.h) < 560 && !!document.querySelector('.mn-title') && !navigator.standalone && !matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches, t = on ? this.tipText() : '';
    if (this.said === t) return; this.said = t; this.inst.hidden = !t; if (t) this.inst.innerHTML = `<span>${t}</span>${this.bip ? '<button data-i="1">安裝</button>' : ''}<button aria-label="不再顯示">✕</button>`;
  }
  // 前幾球顯示手勢提示
  hints() {
    const g = this.g, m = g.m; let t = ''; if (g.active && g.mode === 'play' && !g.board && !g.offering() && !(g.introT > 0) && g.human !== null) {
      if (g.camK === 'bat' && m.humanBats() && m.phase !== 'live' && g.hint('tb', 4)) t = g.set.hold ? '按住畫面瞄準，放開就揮棒' : '左手滑動移動球棒，右手按揮擊';
      else if (g.meter) t = g.hint('tm', 3) ? '點畫面任何地方也可以' : ''; else if (g.camK === 'pitch' && g.canPitch() && g.hint('tp', 3)) t = '點好球帶選位置，再按投球'; else if (m.phase === 'live' && g.manual() && g.hint('tf', 3)) t = '左邊滑動移動野手，右邊點壘包傳球';
    }
    if (this.told === t) return; this.told = t; this.tip.hidden = !t; this.tip.textContent = t; this.tip.classList.toggle('up', !!t && g.camK !== 'bat'); this.tip.classList.toggle('side', !!g.meter);
  }
  // 畫面轉橫後，瀏覽器的滑桿會把左右拖曳當成上下而不動，改由這裡換算
  slide(e) {
    const i = e.target; if (!vp.rot || !i.matches?.('input[type=range]')) return; e.preventDefault(); if (e.type === 'touchend') { i.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const r = rectOf(i), k = Math.max(0, Math.min(1, (pt(e.changedTouches[0]).x - r.left - r.height / 2) / Math.max(1, r.width - r.height))), v = +i.min + k * (i.max - i.min); const was = i.value; i.value = v; if (i.value !== was) i.dispatchEvent(new Event('input', { bubbles: true }));
  }
  ui(e) { return e.target.closest?.('.hud button,.pan,.mn-root:not([hidden]),.inst,input'); }
  down(e) {
    const g = this.g; if (!g.active || this.ui(e)) return; e.preventDefault(); const t = e.changedTouches[0]; if (g.mode === 'pre') return g.pre.next(); if (g.mode === 'replay') return g.endReplay(); if (g.mode === 'show') return g.np ? undefined : g.endShow(); if (g.mode === 'cut') return g.skipCut(); if (g.mode === 'review') return g.rvd?.skip(); if (g.mode !== 'play' || g.board) return;
    if (g.introT > 0 || (g.cel?.cam && g.m.phase === 'after')) return g.primary('normal'); if (g.meter) return g.act('sw', 'normal'); if (this.id !== null) return; this.id = t.identifier; this.t0 = performance.now(); this.far = 0; const q = pt(t); this.x = this.x0 = q.x; this.y = this.y0 = q.y;
    if (this.oneHand()) this.jump(q.x, q.y);
    if (g.m.phase === 'live' && g.manual()) { this.stick = true; const s = this.h.$('.stk'); s.hidden = false; s.style.left = this.x0 + 'px'; s.style.top = this.y0 + 'px'; this.knob(0, 0); }
  }
  oneHand() { const g = this.g; return !!g.set.hold && g.m.humanBats() && !g.bunt && ['set', 'windup', 'flight'].includes(g.m.phase); }
  // 點在好球帶附近：準星直接移到那裡
  jump(x, y) { const g = this.g; if (g.meter || !['bat', 'pitch'].includes(g.camK)) return; const p = this.v.plate(x, y); if (Math.abs(p.x) < 0.8 && p.y > -0.1 && p.y < 1.85) { g.mouse.x = x; g.mouse.y = y; g.syncAim(); } }
  knob(x, y) { this.h.$('.stk i').style.transform = `translate(${x}px,${y}px)`; }
  move(e) {
    const g = this.g, t = [...e.changedTouches].find(q => q.identifier === this.id); if (!g.active || !t) return; e.preventDefault(); const c = pt(t);
    if (this.stick) { let x = c.x - this.x0, z = c.y - this.y0; const d = Math.hypot(x, z), k = Math.min(1, 46 / (d || 1)); this.knob(x * k, z * k); g.stick = d > 9 ? { x: x / d, z: z / d } : null; return; }
    this.far = Math.max(this.far, Math.hypot(c.x - this.x0, c.y - this.y0)); g.mouse.x += (c.x - this.x) * GAIN; g.mouse.y += (c.y - this.y) * GAIN; this.x = c.x; this.y = c.y; if (g.meter) return; g.syncAim(); const p = this.v.project(g.raw.x, g.raw.y, 0); g.mouse.x = p.x; g.mouse.y = p.y;
  }
  up(e) { if (![...e.changedTouches].some(q => q.identifier === this.id)) return; const t = [...e.changedTouches].find(q => q.identifier === this.id); this.id = null; if (!this.stick && t.clientX != null && this.g.active && this.g.mode === 'play' && !this.g.board) { if (this.oneHand()) { if (this.g.m.phase === 'flight' && e.type !== 'touchcancel') this.g.act('sw', 'normal'); } else if (this.far < 9 && performance.now() - this.t0 < 280) { const c = pt(t); this.jump(c.x, c.y); } } if (this.stick) { this.stick = false; this.g.stick = null; this.h.$('.stk').hidden = true; } }
  // 打擊與投球的鏡頭不同，切換後把準星放回好球帶中間
  update() {
    const g = this.g; if (!this.on) return; this.showInstall(); this.hints(); g.aid = { strong: 0.6, weak: 0.3 }[g.set.aid] || 0; if (this.rot !== vp.rot) { this.rot = vp.rot; this.k = ''; } if (this.stick && (!g.active || g.m.phase !== 'live')) this.up({ changedTouches: [{ identifier: this.id }] });
    if (!g.active || g.mode !== 'play' || !['bat', 'pitch'].includes(g.camK) || g.camK === this.k) { if (!g.active) this.k = ''; return; } this.k = g.camK; const p = this.v.project(0, 0.82, 0); g.mouse.x = p.x; g.mouse.y = p.y;
  }
}
