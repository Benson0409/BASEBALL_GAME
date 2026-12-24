# 棒球大亂鬥 BASEBALL_GAME

卡通風格的 3D 棒球遊戲，收錄中職、日職、美職 48 隊、1,384 名球員。可以和電腦對戰、自組全明星隊、下達攻守戰術，安打與美技會重播。

## 直接玩

用 Chrome 或 Edge 開啟 `dist/index.html`，不用安裝也不用連網。操作方式見[操作說明](操作說明.md)。

## 開發

需要 Node.js 22 以上。

| 指令 | 用途 |
|---|---|
| `npm install` | 安裝套件 |
| `npm run dev` | 開發伺服器，http://localhost:5317 |
| `npm run build` | 打包成單一檔案 `dist/index.html` |
| `npm run release` | 打包並產生可分享的下載網站 `release/` |
| `npm test` | 執行 8 組回歸測試 |
| `npm run sim -- 40 1 9` | 電腦自動對戰 40 場並統計（場數、亂數種子、局數） |

## 結構

- `src/engine/`：比賽規則、球的飛行、守備跑壘、電腦決策，不依賴畫面
- `src/render/`：球場、角色、特效、場間演出
- `src/ui/`：比賽介面與選單
- `src/audio.js`：音效、應援曲與登場音樂，全部由程式即時合成
- `src/data/teams.json`：球隊與球員資料，由 `node scripts/build-data.mjs` 從 `data/raw/` 重建；`node scripts/fetch-data.mjs mlb`（或 `npb`、`cpbl`）重新收集真實數據
- `site/`：下載頁
- 給別人下載：[BASEBALL_GAME_DOWNLOAD](https://github.com/Benson0409/BASEBALL_GAME_DOWNLOAD)（公開，只放遊戲檔）。更新時先 `npm run release`，再把 `release/BASEBALL_GAME.html` 放進那邊的新 Release，下載連結不會變
- [多人連線方案](docs/多人連線方案.md)：研究結果與實作階段

## 說明

球隊與球員名稱、成績屬於各聯盟與球員，本專案僅供個人使用，與任何聯盟或球團無關。
