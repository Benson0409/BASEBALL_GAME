// 大招登場畫面：眼神橫切、怒吼大頭衝入、技能名逐字砸下。畫面用程式畫成高解析度貼圖，再由 CSS 播放
import { hero } from '../render/portrait.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), bgs = new Map();
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
// 放射集中線、墨刷斜紋與網點
function backdrop(S) {
  const k = S.c + S.c2; if (bgs.has(k)) return bgs.get(k); let q = 7; const R = (a, b) => a + ((q = (q * 16807) % 2147483647) / 2147483647) * (b - a);
  const o = canvas(1600, 900, (x, w, h) => {
    const cx = w * 0.36, cy = h * 0.5, g = x.createRadialGradient(cx, cy, 60, cx, cy, w * 0.75); g.addColorStop(0, S.c); g.addColorStop(0.38, `color-mix(in srgb,${S.c} 55%,${S.c2})`); g.addColorStop(1, S.c2); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const a = R(0, 6.283), b = R(0.004, 0.03), r0 = R(230, 460), L = 1500; x.fillStyle = i % 3 ? `color-mix(in srgb,${S.c2} 70%,#000)` : '#fff'; x.globalAlpha = i % 3 ? R(0.25, 0.6) : R(0.12, 0.5); x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.8); x.lineTo(cx + Math.cos(a - b) * L, cy + Math.sin(a - b) * L); x.lineTo(cx + Math.cos(a + b) * L, cy + Math.sin(a + b) * L); x.fill(); }
    x.globalAlpha = 0.5; x.fillStyle = `color-mix(in srgb,${S.c2} 60%,#000)`; for (let i = 0; i < 46; i++) for (let j = 0; j < 26; j++) { const px = i * 36 + (j % 2) * 18, py = j * 36, d = (px / w + (h - py) / h) / 2, s = Math.max(0, d - 0.52) * 44; if (s > 1) { x.beginPath(); x.arc(px, py, s, 0, 7); x.fill(); } } x.globalAlpha = 1;
  }); if (bgs.size > 40) bgs.clear(); bgs.set(k, o); return o;
}
// 技能名後面的墨刷底
const brush = S => canvas(1200, 340, (x, w, h) => { let q = 11; const R = (a, b) => a + ((q = (q * 16807) % 2147483647) / 2147483647) * (b - a); x.fillStyle = '#0d0f14'; for (let i = 0; i < 26; i++) { const y = 26 + (i / 25) * (h - 52), t = R(9, 17), k = Math.abs(i / 25 - 0.5) * 2, a = R(0, 60) + k * k * 90, b = w - R(0, 130) - k * k * 120; x.beginPath(); x.moveTo(a, y - t); x.lineTo(b, y - t * R(0.3, 1)); x.lineTo(b + R(0, 60), y + R(-3, 3)); x.lineTo(b - R(0, 40), y + t); x.lineTo(a + R(0, 30), y + t); x.fill(); } x.fillStyle = S.c; x.globalAlpha = 0.95; for (const [y, t] of [[h - 40, 7], [40, 4]]) { x.beginPath(); x.moveTo(70, y - t); x.lineTo(w - 90, y - t * 0.4); x.lineTo(w - 30, y); x.lineTo(90, y + t); x.fill(); } });
const copy = (c, sx, sy, sw, sh, w = sw, h = sh) => canvas(w, h, x => x.drawImage(c, sx, sy, sw, sh, 0, 0, w, h));
// 先算好特寫，按下發動時就不會卡
export const prepare = (p, T, S, role) => { try { hero(p, T, S, role); backdrop(S); } catch { /* 沒有特寫也能玩 */ } };
export function splash(e, S, p, T, role, stars) {
  const H = hero(p, T, S, role), n = [...S.zh].length, L = document.createElement('div'); L.className = 'spl'; const put = (cls, ...k) => { const d = document.createElement('div'); d.className = cls; d.append(...k.filter(Boolean)); L.append(d); return d; };
  put('sp-bg', copy(backdrop(S), 0, 0, 1600, 900)); if (H) { put('sp-hd g2', copy(H, 0, 0, H.width, H.height, 400, 400)); put('sp-hd g1', copy(H, 0, 0, H.width, H.height, 400, 400)); put('sp-hd', copy(H, 0, 0, H.width, H.height)); }
  const t = put('sp-tx', brush(S)); t.insertAdjacentHTML('beforeend', `<p class="sp-p"><i style="background:${T.colors.p}">${esc(T.abbr || T.name)}</i>${esc(p.name)}</p><b>${[...S.zh].map((c, i) => `<span style="--i:${i}">${esc(c)}</span>`).join('')}</b><p class="sp-c">${S.sig ? `<i class="lv"><u>專屬技能</u>${stars(S.lv)}</i>` : ''}「${esc(S.cry)}」</p>`); t.style.setProperty('--n', Math.max(5, n));
  if (H) { const w = H.width; put('sp-ey', copy(H, w * 0.24, w * 0.3, w * 0.66, w * 0.183, 1400, 389)); } put('sp-fl'); e.append(L); return L;
}
