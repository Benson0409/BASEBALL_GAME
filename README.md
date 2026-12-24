# 棒球大亂鬥 BASEBALL_GAME

卡通風格的 3D 棒球遊戲，收錄中職、日職、美職 48 隊、1,384 名球員。可以和電腦對戰、自組全明星隊、下達攻守戰術，安打與美技會重播。另有「特殊能力大亂鬥」：30 招不講理的大招，每位球員都有自己的專屬技能，能力越高越強。

![打擊畫面](docs/img/打擊.jpg)

## 下載

| 裝置 | 下載 | 第一次開啟 |
|---|---|---|
| 手機、平板 | [開啟網頁版](https://benson0409.github.io/BASEBALL_GAME/play/) | iPhone 用 Safari 按分享，選「加入主畫面」；Android 用 Chrome 按右上角選單，選「安裝應用程式」。之後不用連網 |
| Windows | [BASEBALL_GAME-Windows.exe](https://github.com/Benson0409/BASEBALL_GAME/releases/latest/download/BASEBALL_GAME-Windows.exe) | 出現藍色視窗時按「其他資訊」，再按「仍要執行」 |
| macOS | [BASEBALL_GAME-macOS.dmg](https://github.com/Benson0409/BASEBALL_GAME/releases/latest/download/BASEBALL_GAME-macOS.dmg) | 拖進「應用程式」。被擋下時到「系統設定」的「隱私權與安全性」，按「仍要打開」 |
| 不想安裝 | [BASEBALL_GAME.html](https://github.com/Benson0409/BASEBALL_GAME/releases/latest/download/BASEBALL_GAME.html) | 用電腦的 Chrome 或 Edge 打開這一個檔案 |

安全提醒是因為遊戲沒有購買開發者簽章。也可以從[下載頁](https://benson0409.github.io/BASEBALL_GAME/)選擇。操作方式見[操作說明](操作說明.md)。

![跑壘畫面與跑者小視窗](docs/img/跑壘.jpg)

## 開發

需要 Node.js 22 以上。

| 指令 | 用途 |
|---|---|
| `npm install` | 安裝套件 |
| `npm run dev` | 開發伺服器，http://localhost:5317 |
| `npm run build` | 打包成單一檔案 `dist/index.html` |
| `npm run release` | 打包並產生下載網站 `release/`、桌面版要包的 `app/game/` |
| `npm test` | 執行 10 組回歸測試 |
| `npm run sim -- 40 1 9` | 電腦自動對戰 40 場並統計（場數、亂數種子、局數）；後面加 `pro skills` 就用特殊能力規則 |

## 結構

- `src/engine/`：比賽規則、球的飛行、守備跑壘、電腦決策，不依賴畫面
- `src/engine/skills.js`、`signature.js`：特殊能力的招式與每位球員的專屬技能
- `src/render/`：球場、角色、特效、場間演出
- `src/ui/`：比賽介面與選單
- `src/audio.js`：音效、應援曲與登場音樂，全部由程式即時合成
- `src/data/teams.json`：球隊與球員資料，由 `node scripts/build-data.mjs` 從 `data/raw/` 重建；`node scripts/fetch-data.mjs mlb`（或 `npb`、`cpbl`）重新收集真實數據
- `site/`：下載頁；`site/play/` 是手機安裝用的設定與離線快取
- `app/`：Windows 與 macOS 版的外殼（Electron）
- [多人連線方案](docs/多人連線方案.md)：研究結果與實作階段

## 發布新版

1. 改 `package.json` 與 `app/package.json` 的版本號，更新 `docs/release-notes.md`。
2. 合併到 `main`，下載頁與手機版會自動更新。
3. 推一個 `v` 開頭的標籤（例如 `v1.4.0`），GitHub 會打包 Windows 與 macOS 版、實際開啟檢查，再放到 Release。下載連結不會變。

## 說明

球隊與球員名稱、成績屬於各聯盟與球員，本專案僅供個人使用，與任何聯盟或球團無關。

使用的 three.js 採 MIT 授權，聲明附在遊戲檔開頭。
