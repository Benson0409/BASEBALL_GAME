// 產生對外的檔案：release/（下載頁、手機可安裝的 play/、單一遊戲檔）與 app/game/（桌面版要包的遊戲）
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const rd = f => fs.readFileSync(f, 'utf8'), once = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('找不到唯一的位置：' + a); return s.replace(a, () => b); };
fs.rmSync('release', { recursive: true, force: true }); fs.mkdirSync('release'); fs.copyFileSync('site/index.html', 'release/index.html'); if (fs.existsSync('site/shot.jpg')) fs.copyFileSync('site/shot.jpg', 'release/shot.jpg'); fs.writeFileSync('release/.nojekyll', '');
// three.js 為 MIT 授權，散布時要附上聲明
const lic = rd('node_modules/three/LICENSE').trim(), html = rd('dist/index.html'), out = html.replace(/<!doctype html>/i, d => `${d}\n<!--\nthree.js\n${lic}\n-->`);
if (out === html) throw new Error('找不到 doctype，授權聲明沒有加進去');
fs.writeFileSync('release/BASEBALL_GAME.html', out);
fs.rmSync('app/game', { recursive: true, force: true }); fs.mkdirSync('app/game', { recursive: true }); fs.writeFileSync('app/game/index.html', out);
// 手機版：同一個遊戲，加上安裝資訊與離線快取
fs.cpSync('site/play', 'release/play', { recursive: true });
const head = '<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="apple-touch-icon.png"><meta name="theme-color" content="#101e1f"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="棒球大亂鬥"><script>if("serviceWorker"in navigator)addEventListener("load",()=>navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).catch(()=>{}))</script>';
const play = once(out, '<title>棒球大亂鬥</title>', '<title>棒球大亂鬥</title>' + head); fs.writeFileSync('release/play/index.html', play);
fs.writeFileSync('release/play/sw.js', once(rd('site/play/sw.js'), '__VERSION__', createHash('sha256').update(play).digest('hex').slice(0, 12)));
fs.writeFileSync('release/play/version.json', JSON.stringify({ version: JSON.parse(rd('package.json')).version }));
console.log('release/ 完成，遊戲檔', (Buffer.byteLength(out) / 1048576).toFixed(2), 'MB');
