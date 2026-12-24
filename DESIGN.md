# 棒球大亂鬥（工作名）— 共用規格

單機、對電腦的卡通風 3D 棒球遊戲。Three.js + Vite + 純 JavaScript (ES modules)，最後打包成單一 HTML 檔，離線雙擊可玩。
介面文字全部繁體中文。目標硬體是 Intel 內顯，1080p 要 60fps。不得使用外部圖檔、字型 CDN、模型檔、音檔：全部程序化產生。不得使用真實隊徽。

## 目錄與負責人
- `src/engine/*` 規則、物理、守備、AI（純邏輯，不可 import three，Node 可直接執行）— Claude
- `src/render/characters.js`, `src/render/view.js`, `src/replay.js`, `src/main.js`, `src/game.js`, `src/ui/hud.js` — Claude
- `src/render/stadium.js` — Codex
- `src/ui/menus.js`, `src/ui/menus.css` — Codex
- `data/raw/npb.json`, `data/raw/cpbl.json` — AGY（原始名單資料）
- `scripts/build-data.mjs` → `src/data/teams.json` — Claude
每個人只能改自己負責的檔案。

## 座標（公尺）
Y 向上。原點為本壘板尖端地面。中外野 = -Z，從捕手看出去右手邊 = +X。
一壘 (19.4,0,-19.4)、二壘 (0,0,-38.8)、三壘 (-19.4,0,-19.4)、投手板 (0,0.25,-18.44)。
方向角 `ang = atan2(x, -z)`：0 = 中外野，+45° = 右外野標竿，-45° = 左外野標竿。
全壘打牆形狀由 `src/engine/field.js` 匯出：`fenceDist(ang)`（公尺）、`FENCE_H`（公尺）、`MOUND`、`BASES`。球場外觀必須用這些函式建牆。

## 資料格式 `src/data/teams.json`
```
{ "season": "2026", "teams": [ Team ] }
Team  = { id, league:"CPBL"|"NPB"|"MLB", name, short, abbr, colors:{p:"#主色", s:"#副色", a:"#點綴色"}, players:[Player] }
Player = { id, name, en?, num, pos:"P|C|1B|2B|3B|SS|LF|CF|RF|DH", alt:[其他守位], bats:"L|R|S", throws:"L|R",
  ovr, r:{con,pow,eye,spd,fld,arm},             // 0-99，投手也有（很低）
  stat:"2026 成績簡短文字，例如 .312 28轟 95打點",
  p?: { role:"SP"|"RP"|"CL", velo:最快球速km/h, ctl, stf, sta, pitches:[{t:"FF", q:0-99}] } }
```
球種代碼：FF 四縫線、SI 伸卡、FC 卡特、SL 滑球、ST 橫掃、CU 曲球、CH 變速、FS 指叉、KN 蝴蝶、SW 不用。

## 陣容格式 Lineup（選單產出，交給比賽）
```
{ teamId, name, abbr, colors, order:[ {pid, pos} x9 ],  // 棒次；pos 含一個 "DH"，其餘 8 個守位各一
  sp: pid, bullpen:[pid...], bench:[pid...], players:{pid: Player} }
```

## 視覺方向
玩具感、大頭身、飽和但不刺眼的顏色、toon shading + 深色描邊；像週六早上的卡通轉播。
UI 像球場計分板與老棒球卡的結合：深墨綠/墨藍底、奶油白字、一個暖橘強調色；大字粗體、斜切邊；不要玻璃擬態、不要紫色漸層、不要卡片堆疊、不要 emoji。
