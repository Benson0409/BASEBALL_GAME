import data from './data/teams.json';
import { initSignatures } from './engine/signature.js';
import { View } from './render/view.js'; import { STADIUM_THEMES } from './render/stadium.js'; import { Hud } from './ui/hud.js'; import { Game, loadSettings } from './game.js'; import { createMenus } from './ui/menus.js'; import { portrait } from './render/portrait.js'; import { audio } from './audio.js'; import { Touch } from './touch.js';
const $ = id => document.getElementById(id); let view;
try { view = new View($('stage')); } catch (e) { // 沒有 3D 繪圖功能時說明原因，不留空白畫面
  const p = document.createElement('p'); p.id = 'no3d'; p.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(620px,86vw);height:max-content;color:#f8edcf;font:700 20px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; p.textContent = '這台裝置目前無法顯示 3D 畫面，所以遊戲開不起來。請在瀏覽器設定裡開啟「硬體加速」（或「圖形加速」），更新顯示卡驅動程式後再試一次，或換一台裝置。'; document.body.append(p); throw e;
} audio.setVolume(loadSettings().volume); let last = performance.now(), cfg = null; const demo = data.teams[0], demo2 = data.teams[1];
const hud = new Hud($('app'), (a, v) => game.act(a, v)); const game = new Game(view, hud, end);
initSignatures(data.teams);
const menus = createMenus($('menu'), { teams: data.teams, themes: STADIUM_THEMES, portrait, playSound: n => { audio.unlock(); audio.play(n); }, onReplayStop: () => game.active && game.endReplay(), onStart: c => begin(c) });
function begin(c) { cfg = c; view.snap(0.45, 0.35); menus.hide(); game.start(c); }
const touch = new Touch(game, hud, view);
function end(r) { if (!r) { menus.showTitle(); return; } menus.showResult({ ...r, onRematch: () => begin(cfg), onMenu: () => menus.showTitle() }); }
view.setStadium('classic', demo, demo2); menus.showTitle(); addEventListener('pointerdown', () => audio.unlock(), { once: true });
const idle = { b: { x: 0, y: -5, z: 0 }, hold: null, e: [] };
function frame(t) { const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; try { touch.update(); if (game.active) game.update(dt); else { view.camTitle(); view.draw(idle, dt); audio.update(dt, 0.03); } } catch (e) { console.error(e); if (++errs > 30) throw e; } requestAnimationFrame(frame); }
let errs = 0; requestAnimationFrame(frame); if (import.meta.env.DEV) Object.assign(window, { game, view, hud, menus, teams: data.teams });
