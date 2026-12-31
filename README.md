# 棒球大亂鬥 BASEBALL_GAME

卡通風格的 3D 棒球遊戲。收錄中職、日職、美職共 104 隊、2,765 名球員，電腦和手機都能玩，也可以離線玩。

**[立即在瀏覽器玩](https://benson0409.github.io/BASEBALL_GAME/play/)** ｜ [下載 Windows 與 macOS 版](#下載) ｜ [操作說明](操作說明.md) ｜ [更新內容](docs/release-notes.md)

[![播放 90 秒宣傳片](docs/img/宣傳片.jpg)](https://benson0409.github.io/BASEBALL_GAME/trailer.mp4)

**[播放 90 秒宣傳片](https://benson0409.github.io/BASEBALL_GAME/trailer.mp4)**（29 MB，有聲音），也可以[下載影片](https://github.com/Benson0409/BASEBALL_GAME/releases/download/v1.8.0/BASEBALL_GAME-trailer.mp4)。

![打擊畫面](docs/img/打擊.jpg)

## 特色

- **三大聯盟的球員**：一軍 48 隊，加上中職二軍 6 隊、日職二軍 14 隊、美職 3A 30 隊與 6 支 2026 年明星隊。也可以自己挑人組全明星隊。
- **自製球員與球隊**：打者、投手、二刀流都能做，能力、球種、長相和招式自己調，可以加入任何球隊，或成立自己的球隊出賽。可以存成備份檔，換裝置或分享給朋友。
- **16 座球場**：外野距離、牆高和場外景色都不同，會影響打球。有 11 公尺高牆、河岸、夜市、玉米田、火山島和兩座巨蛋。
- **特殊能力大亂鬥**：45 招大招，每位球員都有自己的專屬技能，能力越高越強。領域展開會把整座球場變成火鍋、深海或外太空；打者和守備同時放招時，比力量決勝負。
- **投打守跑都能操作**：球種與控球、球棒瞄準、飛撲選擇、單獨指揮每位跑者，還有戰術板、換投手與守備布陣。也可以只看電腦對打。
- **像看轉播一樣**：賽前主播台與升旗典禮、裁判手勢、重播挑戰、精彩回放，每位球員的原創應援曲與全場齊喊，也能換成自己的音樂檔。所有演出都能跳過或關閉。
- **天氣**：晴、雨、雪和強風會改變球的飛行與滾動，室內球場不受影響。

![領域展開與技能對決](docs/img/技能.jpg)

![夜市、三橋河岸、火山島與玉米田球場](docs/img/球場.jpg)

## 下載

| 裝置 | 下載 | 第一次開啟 |
|---|---|---|
| 手機、平板 | [開啟網頁版](https://benson0409.github.io/BASEBALL_GAME/play/) | iPhone 用 Safari 按分享，選「加入主畫面」；Android 用 Chrome 按右上角選單，選「安裝應用程式」。之後不用連網 |
| Windows | [BASEBALL_GAME-Windows.exe](https://github.com/Benson0409/BASEBALL_GAME/releases/latest/download/BASEBALL_GAME-Windows.exe) | 出現藍色視窗時按「其他資訊」，再按「仍要執行」 |
| macOS | [BASEBALL_GAME-macOS.dmg](https://github.com/Benson0409/BASEBALL_GAME/releases/latest/download/BASEBALL_GAME-macOS.dmg) | 拖進「應用程式」。被擋下時到「系統設定」的「隱私權與安全性」，按「仍要打開」 |
| 不想安裝 | [BASEBALL_GAME.html](https://github.com/Benson0409/BASEBALL_GAME/releases/latest/download/BASEBALL_GAME.html) | 用電腦的 Chrome 或 Edge 打開這一個檔案 |

安全提醒是因為遊戲沒有購買開發者簽章。也可以從[下載頁](https://benson0409.github.io/BASEBALL_GAME/)選擇。

![跑壘畫面與跑者小視窗](docs/img/跑壘.jpg)

![賽前主播台](docs/img/主播台.jpg)

## 開發

需要 Node.js 22 以上。

| 指令 | 用途 |
|---|---|
| `npm install` | 安裝套件 |
| `npm run dev` | 開發伺服器，http://localhost:5317 |
| `npm run build` | 打包成單一檔案 `dist/index.html` |
| `npm run release` | 打包並產生下載網站 `release/`、桌面版要包的 `app/game/` |
| `npm test` | 執行全部回歸測試 |
| `npm run sim -- 40 1 9` | 電腦自動對戰 40 場並統計（場數、亂數種子、局數）；後面加 `pro skills` 就用特殊能力規則 |

## 結構

- `src/engine/`：比賽規則、球的飛行、守備跑壘、電腦決策，不依賴畫面
- `src/engine/skills.js`、`signature.js`：特殊能力的招式與每位球員的專屬技能
- `src/engine/weather.js`：風、雨、雪對球路與滾動的影響
- `src/umpires.js`：裁判手勢、接近判決與重播判決
- `src/pregame.js`：賽前轉播、升旗典禮、兩隊對戰
- `src/render/`：球場、角色、觀眾與啦啦隊、特效、場間演出；`realm.js`、`realm-ground.js` 是領域展開
- `src/leave.js`、`replay.js`：跑者走回休息室、精彩回放
- `src/ui/`：比賽介面與選單
- `src/audio.js`、`music.js`：音效、主題曲、每位球員的應援曲與典禮奏樂，由程式即時合成；各隊應援風格在 `cheers.js`
- `src/voice.js`、`data/voices.json`：齊喊、觀眾聲與全壘打播報，由 `tools/voice` 用開源語音模型 Kokoro 預先產生
- `src/update.js`、`site/play/sw.js`：版本顯示與手機版自動更新
- `src/data/teams.json`：球隊與球員資料，由 `node scripts/build-data.mjs` 從 `data/raw/` 重建；`node scripts/fetch-data.mjs mlb`（或 `npb`、`cpbl`）重新收集真實數據。二軍、3A 與明星賽名單由 `node scripts/build-minor.mjs` 整理；公開資料沒有二軍與 3A 的球種和球速，這兩項是依成績估算
- `src/engine/field.js`、`src/render/parks.js`：各球場的外野距離、牆高與造景，名稱皆為自創
- `src/data/looks.json`：球員的身高、體重、膚色、鬍子與髮型，角色依此長得不一樣。中職目前只有身高體重是真實資料
- `src/assets/`、`art/blender/`：技能的 3D 模型與特效圖，以及在 Blender 產生它們的程式
- `src/screen.js`：手機直拿時把畫面轉橫；`src/touch.js`：手機觸控；`src/ui/picker.js`：下拉選單
- `site/`：下載頁；`site/play/` 是手機安裝用的設定與離線快取
- `app/`：Windows 與 macOS 版的外殼（Electron）
- [多人連線方案](docs/多人連線方案.md)：研究結果與實作階段

## 發布新版

1. 改 `package.json` 與 `app/package.json` 的版本號，更新 `docs/release-notes.md`，執行 `npm test` 與 `npm run release`。
2. 合併到 `main`，下載頁與手機版會自動更新。
3. 推一個 `v` 開頭的標籤（例如 `v1.8.0`），GitHub 會打包 Windows 與 macOS 版、實際開啟檢查，再放到 Release。下載連結不會變。

## 說明

球隊與球員名稱、成績屬於各聯盟與球員，本專案僅供個人使用，與任何聯盟或球團無關。應援曲與主題曲都是原創，不是官方歌曲。典禮演奏的國旗歌、君が代、星條旗與 O Canada 原曲年代久遠，由本專案自行編配。

使用的 three.js 採 MIT 授權，聲明附在遊戲檔開頭。
