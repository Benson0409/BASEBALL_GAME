import './screen.js';
import data from './data/teams.json';
import { initSignatures } from './engine/signature.js';
import { View } from './render/view.js'; import { STADIUM_THEMES } from './render/stadium.js'; import { Hud } from './ui/hud.js'; import { Game } from './game.js'; import { loadSettings } from './ui/settings.js'; import { createMenus } from './ui/menus.js'; import { portrait } from './render/portrait.js'; import { LOOK_COLORS } from './render/characters.js'; import { audio } from './audio.js'; import { Touch } from './touch.js'; import * as update from './update.js';
import './ui/phone.css'; // 要在其他樣式之後載入
const $ = id => document.getElementById(id); let view;
try { view = new View($('stage')); } catch (e) { // 沒有 3D 繪圖功能時說明原因，不留空白畫面
  const p = document.createElement('p'); p.id = 'no3d'; p.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(620px,86%);height:max-content;color:#f8edcf;font:700 20px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; p.textContent = '這台裝置目前無法顯示 3D 畫面，所以遊戲開不起來。請在瀏覽器設定裡開啟「硬體加速」（或「圖形加速」），更新顯示卡驅動程式後再試一次，或換一台裝置。'; document.body.append(p); throw e;
} audio.setVolume(loadSettings().volume); audio.setMusic(loadSettings().mvol); let last = performance.now(), cfg = null; const demo = data.teams[0], demo2 = data.teams[1];
const hud = new Hud($('app'), (a, v) => game.act(a, v)); const game = new Game(view, hud, end);
initSignatures(data.teams);
for (const t of data.teams) for (const p of t.players) p.tid = t.id; // 應援風格依球隊決定
{ const by = new Map(data.teams.flatMap(t => t.players).map(p => [p.id, p])); for (const s of data.stars) data.teams.push({ ...s, players: s.refs.map(id => by.get(id)).filter(Boolean) }); } // 明星隊借用各隊的同一位球員
const menus = createMenus($('menu'), { teams: data.teams, themes: STADIUM_THEMES, portrait, looks: LOOK_COLORS, playSound: () => audio.unlock(), onReplayStop: () => game.active && game.endReplay(), onStart: c => begin(c), song: audio, badge: update.badge, opts: { get: () => game.set, put: (k, v) => game.setOpt(k, v) } });
function begin(c) { cfg = c; view.snap(0.45, 0.35); menus.hide(); game.start(c); }
const loadBgm = () => game.set.bgm !== '';
const touch = new Touch(game, hud, view);
function end(r) { if (!r) { menus.showTitle(); return; } menus.showResult({ ...r, onRematch: () => begin(cfg), onMenu: () => menus.showTitle() }); }
game.applySet(); view.setStadium('classic', demo, demo2); menus.showTitle(); update.start(() => !game.active && !!document.querySelector('.mn-title')); for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, () => audio.unlock(), { capture: true, passive: true }); // 手機要手指離開螢幕才准出聲，而且隨時可能被系統暫停，所以每次都確認
// 所有按鈕都有回饋聲；打擊、傳球這種按下就反應的鈕在按下時出聲
const BTN = 'button,[role=option],[role=button],[data-a],a[href],summary,label', say = b => audio.press(/返回|取消|關閉|回主選單|離開|✕|不要/.test(b.textContent + (b.getAttribute('aria-label') || '')) ? 'back' : b.matches('.mn-primary,.primary') ? 'confirm' : 'tap');
addEventListener('pointerdown', e => { const b = e.target.closest?.('[data-now]'); if (b && !b.disabled) say(b); }, true);
addEventListener('click', e => { const b = e.target.closest?.(BTN); if (b && !b.disabled && !('now' in b.dataset)) say(b); }, true); addEventListener('input', e => { if (e.target.type === 'range') audio.play('slide'); }, true);
for (const k of ['pageshow', 'focus']) addEventListener(k, () => audio.mute(document.hidden));
const idle = { b: { x: 0, y: -5, z: 0 }, hold: null, e: [] };
let fpsN = 0, fpsT = 0; const fpsEl = document.createElement('div'); fpsEl.id = 'fps'; fpsEl.hidden = true; document.body.append(fpsEl);
function showFps(t) { fpsN++; if (t - fpsT < 500) return; const on = !!game.set.showFps; fpsEl.hidden = !on; if (on) fpsEl.textContent = `${Math.round((fpsN * 1000) / (t - fpsT))} 幀`; fpsN = 0; fpsT = t; }
function frame(t) { const cap = +game.set.fps; if (cap && t - last < 1000 / cap - 2) { requestAnimationFrame(frame); return; } showFps(t); const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; try { touch.update(); if (game.active) { audio.menuOn = false; game.update(dt); audio.bgm(loadBgm() ? game.tune() : null); } else { view.camTitle(); view.draw(idle, dt); audio.menuOn = true; audio.bgm(loadBgm() ? (document.querySelector('.mn-title') ? 'theme' : 'menu') : null); audio.update(dt, 0.03); } } catch (e) { console.error(e); if (++errs > 30) throw e; } requestAnimationFrame(frame); }
let errs = 0; requestAnimationFrame(frame); if (import.meta.env.DEV) Object.assign(window, { game, view, hud, menus, teams: data.teams });
