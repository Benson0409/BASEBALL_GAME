// 產生給別人下載用的網站資料夾 release/（說明頁＋單一遊戲檔）
import fs from 'node:fs';
fs.rmSync('release', { recursive: true, force: true }); fs.mkdirSync('release'); fs.copyFileSync('site/index.html', 'release/index.html'); fs.copyFileSync('dist/index.html', 'release/BASEBALL_GAME.html'); fs.writeFileSync('release/.nojekyll', '');
console.log('release/ 完成，遊戲檔', (fs.statSync('release/BASEBALL_GAME.html').size / 1048576).toFixed(2), 'MB');
