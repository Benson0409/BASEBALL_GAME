// 桌面版外殼：開一個視窗載入打包好的單一遊戲檔，不需要網路
const { app, BrowserWindow, Menu, session } = require('electron'); const path = require('node:path'), fs = require('node:fs');
const smoke = process.argv.includes('--smoke'), shot = process.argv.find(a => a.startsWith('--shot='))?.slice(7);
if (smoke) { app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.setPath('userData', path.join(app.getPath('temp'), `baseball-smoke-${process.pid}`)); }
// 有兩張顯示卡的電腦優先用效能好的那張
app.commandLine.appendSwitch('force_high_performance_gpu');
let win = null;
function open() {
  win = new BrowserWindow({ width: 1280, height: 760, minWidth: 900, minHeight: 540, show: false, backgroundColor: '#101e1f', title: '棒球大亂鬥', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: !smoke } });
  win.once('ready-to-show', () => { if (!smoke) win.maximize(); win.show(); }); win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && (k.key === 'F11' || (k.key === 'Enter' && k.alt))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  if (smoke) { win.webContents.setAudioMuted(true); check(win); } win.loadFile(path.join(__dirname, 'game', 'index.html'));
}
// 自動檢查：開得起來、按得進比賽、能跳過賽前典禮、沒有錯誤，才算通過
async function check(w) {
  const errs = [], end = (code, msg) => { console.log(msg); app.exit(code); }; setTimeout(() => end(1, '逾時'), 120000);
  w.webContents.on('console-message', e => { if (e.level === 'error') errs.push(e.message); }); w.webContents.on('render-process-gone', (_, d) => end(1, '畫面程序中斷：' + d.reason));
  w.webContents.once('did-finish-load', async () => {
    const run = s => w.webContents.executeJavaScript(s, true), nap = t => new Promise(r => setTimeout(r, t)), press = t => run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.includes('${t}'));b?.click();return !!b})()`);
    try {
      await nap(3000); if (process.argv.includes('--allow-no-gpu') && await run(`!!document.querySelector('#no3d')`)) return end(0, JSON.stringify({ ok: true, note: '這台機器沒有 3D 功能，只確認程式能啟動' })); const r = {}; for (const t of ['快速比賽', '確認先發名單', '開打', '直接開打']) { r[t] = await press(t); await nap(1500); } await nap(6000);
      r.比分板 = await run(`!!document.querySelector('.hud .sb')?.textContent.trim()`); r.畫面 = await run(`!!document.querySelector('#stage')?.width`);
      if (shot) fs.writeFileSync(shot, (await w.webContents.capturePage()).toPNG()); const ok = Object.values(r).every(Boolean) && !errs.length; end(ok ? 0 : 1, JSON.stringify({ ok, r, errs }));
    } catch (e) { end(1, '檢查失敗：' + e.message); }
  });
}
if (!smoke && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_, p, ok) => ok(['fullscreen', 'pointerLock'].includes(p)));
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { label: '視窗', submenu: [{ role: 'togglefullscreen' }, { role: 'minimize' }, { role: 'close' }] }]) : null); open();
    app.on('activate', () => { if (!win) open(); });
  }); app.on('window-all-closed', () => app.quit());
}
