// 畫面方向：手機直拿時把整個畫面轉 90 度，玩家看到的一律是橫的。
// iPhone 的瀏覽器不能鎖定方向，所以由遊戲自己轉。程式要用寬高與觸控座標時一律透過這裡，不直接用 innerWidth 或 clientX
export const vp = { rot: false, get w() { return this.rot ? innerHeight : innerWidth; }, get h() { return this.rot ? innerWidth : innerHeight; } };
// 螢幕座標換成轉向後的畫面座標；e 是滑鼠事件或觸控點
export const pt = e => (vp.rot ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
export const rectOf = el => { const r = el.getBoundingClientRect(); return vp.rot ? { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left, width: r.height, height: r.width } : r; };
// 媒體查詢看的是實際螢幕，轉向後要把寬與高的條件對調
const flip = s => s.replace(/\b(width|height)\b/g, k => (k === 'width' ? 'height' : 'width')).replace(/\((min|max)-aspect-ratio:\s*(\d+)\s*\/\s*(\d+)\)/g, (_, k, a, b) => `(${k === 'min' ? 'max' : 'min'}-aspect-ratio:${b}/${a})`).replace(/\(aspect-ratio\s*(<=|>=)\s*(\d+)\s*\/\s*(\d+)\)/g, (_, k, a, b) => `(aspect-ratio ${k === '<=' ? '>=' : '<='} ${b}/${a})`);
const orig = new Map();
function media(on) {
  const walk = rules => { for (const r of rules) { if (r.media && !orig.has(r)) orig.set(r, r.media.mediaText); if (r.cssRules) walk(r.cssRules); } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch { /* 外部樣式讀不到 */ } }
  for (const [r, t] of orig) { const v = on ? flip(t) : t; if (r.media.mediaText !== v) r.media.mediaText = v; }
}
let wide = 0; const typing = e => e?.matches?.('input:not([type=range])');
export function fit() {
  // 打字時螢幕鍵盤會讓畫面變矮，這時維持原本方向
  if (vp.rot && innerWidth === wide && typing(document.activeElement)) return; wide = innerWidth;
  const e = document.documentElement, s = e.style, on = e.classList.contains('touch') && innerHeight > innerWidth;
  if (on !== vp.rot) { vp.rot = on; e.classList.toggle('sideways', on); media(on); }
  if (on) { s.setProperty('--vw', innerHeight / 100 + 'px'); for (const k of ['--vh', '--dvh']) s.setProperty(k, innerWidth / 100 + 'px'); } else for (const k of ['--vw', '--vh', '--dvh']) s.removeProperty(k);
}
if (typeof document !== 'undefined') addEventListener('focusout', e => { if (typing(e.target)) setTimeout(() => { scrollTo(0, 0); dispatchEvent(new Event('resize')); }, 60); });
if (typeof document !== 'undefined') addEventListener('resize', fit); // 這個檔案最先載入，其他模組收到 resize 時方向已經更新
