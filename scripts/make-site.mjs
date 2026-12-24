// 產生給別人下載用的網站資料夾 release/（說明頁＋單一遊戲檔）
import fs from 'node:fs';
fs.rmSync('release', { recursive: true, force: true }); fs.mkdirSync('release'); fs.copyFileSync('site/index.html', 'release/index.html'); 
// three.js 為 MIT 授權，散布時要附上聲明
const lic = fs.readFileSync('node_modules/three/LICENSE', 'utf8').trim(), html = fs.readFileSync('dist/index.html', 'utf8'), out = html.replace(/<!doctype html>/i, d => `${d}\n<!--\nthree.js\n${lic}\n-->`);
if (out === html) throw new Error('找不到 doctype，授權聲明沒有加進去');
fs.writeFileSync('release/BASEBALL_GAME.html', out);
 fs.writeFileSync('release/.nojekyll', '');
console.log('release/ 完成，遊戲檔', (fs.statSync('release/BASEBALL_GAME.html').size / 1048576).toFixed(2), 'MB');
