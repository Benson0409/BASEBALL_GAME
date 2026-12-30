// 版本與更新：主選單顯示版本號；有新版時手機版自動換上，下載版則提醒去拿新檔
import { version } from '../package.json';
export const VERSION = version; const SITE = 'https://benson0409.github.io/BASEBALL_GAME/';
const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const web = /^https?:$/.test(location.protocol) && !!document.querySelector('link[rel=manifest]'), app = /Electron/.test(navigator.userAgent), dev = !web && /^https?:$/.test(location.protocol);
let next = '', last = 0, el = null, idle = () => false, busy = false;
export async function check(force) {
  if (dev || !navigator.onLine || (!force && Date.now() - last < 60000)) return next; last = Date.now();
  try { const r = await fetch((web ? '' : SITE + 'play/') + 'version.json?t=' + last, { cache: 'no-store', signal: AbortSignal.timeout(6000) }), v = (await r.json()).version; next = /^\d+\.\d+\.\d+$/.test(v) && newer(v, VERSION) ? v : ''; } catch { /* 沒網路就用現在的版本 */ }
  paint(); if (next && web && idle()) apply(true); return next;
}
// 換成新版：等背景下載好再重新開啟；auto 時同一個版本只自動試一次，避免一直重開
async function apply(auto) {
  if (busy) return; try { if (auto && sessionStorage.getItem('bb.up') === next) return; sessionStorage.setItem('bb.up', next); } catch { if (auto) return; }
  busy = true; paint(); try { const g = await navigator.serviceWorker?.getRegistration(); if (g) { await g.update(); const w = g.installing || g.waiting; if (w && w.state !== 'activated') await new Promise((r, j) => { w.addEventListener('statechange', () => (w.state === 'activated' ? r() : w.state === 'redundant' && j())); setTimeout(r, 60000); }); } } catch { /* 直接重新開啟 */ }
  busy = false; if (auto && !idle()) return paint(); location.reload();
}
function paint() {
  if (!el) return; el.replaceChildren(); el.append(Object.assign(document.createElement('span'), { textContent: `版本 ${VERSION}` })); if (!next) return;
  if (busy) { el.append(Object.assign(document.createElement('b'), { textContent: `正在更新到 ${next}` })); return; }
  if (web) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: `更新到 ${next}` }); b.addEventListener('click', () => apply(false)); el.append(b); }
  else if (app) el.append(Object.assign(document.createElement('b'), { textContent: `已有新版 ${next}，請到下載頁更新` })); else el.append(Object.assign(document.createElement('a'), { href: SITE, target: '_blank', rel: 'noopener', textContent: `已有新版 ${next}，開啟下載頁` }));
}
// 主選單上的版本列
export function badge() { el = document.createElement('div'); el.className = 'mn-ver'; paint(); if (last) check(); return el; }
// isIdle：在主選單、沒有比賽進行時才會自動重新開啟
export function start(isIdle) { idle = isIdle; document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); addEventListener('online', () => check()); setTimeout(() => check(true), app ? 25000 : 1500); } // 桌面版晚一點再查，不影響開啟速度
