# 進度（自動續跑時先讀這裡）
狀態：全部完成
- [x] DESIGN.md 規格、專案骨架、MLB 真實資料與能力值
- [x] AGY：三聯盟名單完成
- [x] Codex：球場、選單完成；第二輪審查輸出 scratch/review.md
- [x] 引擎完成並通過 1000+ 場自動對戰（scripts/sim.mjs）
- [x] 角色、畫面、重播、HUD、音效、主控完成（scratch/soak.js 機器人測試零錯誤）
- [x] 第一輪審查 15 項全部修正，回歸測試 scripts/test-*.mjs；氣勢必殺系統、操作說明.md 完成
- [x] 第二輪審查 10 項全部修正；scripts/test-*.mjs 8 組通過；sim 950 場零錯誤；dist/index.html 已重新打包並實際開啟驗證
- [x] 1.1（2026-12-24）：好球帶放大、半圓集氣條、熱區、牽制按鈕、投球節奏、啦啦隊、畫質分級、穿模修正
- [x] 1.1：球路與滾動、快速平傳、打擊判定放寬、球棒游標、專屬慶祝、教練暫停、應援曲、終結者燈光秀、介面等比縮放
- [x] 1.2（2026-12-24）：動作補間與慣性、撲接與跳接重做、球縮小、速球名稱、投手壓力、球棒紅綠區、三聯盟真實熱區與實測數據、下載頁、多人連線研究
- [x] 1.3（2026-12-24）：跑者小視窗與單獨指揮、飛撲選擇、界外球鏡頭、轉場淡接、手機觸控與安裝版、Windows 與 macOS 版、原始碼公開
- [x] 1.4（2026-12-24）：特殊能力大亂鬥（30 招、能量與能力卡、大招演出）、1,384 名球員的專屬技能（src/engine/signature.js）、scripts/test-skills.mjs
- [x] 1.5（2026-12-24）：詢問式技能與冷卻、Blender 特效與大特寫、球員長相（src/data/looks.json）、應援曲與主題曲、裁判與重播判決、設定選單、天氣與八座球場、賽前典禮、球衣一深一淺、scripts/test-weather.mjs
- [x] 1.5.1（2026-12-24）：下拉選單元件（src/ui/picker.js）、手機操作與介面重做（src/touch.js）
- [x] 1.5.2（2026-12-24）：修正略過典禮時的對戰橫幅（隊名蓋臉、右側帽子字母左右相反）
- [x] 1.6.0 技能對決（2026-12-24）：打者與守備都放招時比力量（`force`、`Match.clash`、`Play.skillLost`），新增對決畫面
- [x] 1.8.0（2026-12-28）：手部模型與握棒（player.py 的 grip）、二軍／3A／明星隊（scripts/build-minor.mjs）、16 座球場（engine/field.js 的 PARKS、render/parks.js）、混音與節拍（audio.js 的 MIX、cue）、scripts/test-parks.mjs
- [x] 1.7.0（2026-12-28）：Blender 重做人物模型（art/blender/player.py → src/assets/player-models.json、src/render/mold.js）、2026 年底名單 1,364 人、跑者與出局者走回休息室（src/leave.js）、投手補一壘、局間換投、九宮格出手後消失、慶祝閃爍與文字重疊修正；技能增為 45 招（8 種領域展開、7 種長效魔法、魔法系球員，src/render/realm.js、realm-ground.js）；躍起接球會真的離地、揮棒重做、技能特寫滑回比賽鏡頭；啦啦隊移到看台並帶動毛巾（src/render/cheer.js）；壘間出局沿壘線外側走回；局間調整面板（換投手與布陣，按開始才繼續）；畫質五級，人物模型與燈光秀可單獨設定；觀眾重做成跟人物同比例的十四種造型（src/render/crowd.js），啦啦隊每隊九人長相各異；自動畫質不再因單格卡頓降級，順暢後會升回
