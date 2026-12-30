// 設定：主畫面與暫停選單共用同一份項目，改了就存起來
const YN = (a = '開啟', b = '關閉') => [['1', a], ['', b]];
// where：'menu' 只在主畫面、'game' 只在比賽中；when(s) 決定要不要顯示
export const GROUPS = [
  ['比賽', [
    { k: 'diff', h: '難易度', o: [['rookie', '新秀'], ['pro', '職業'], ['legend', '傳奇']], p: { rookie: '球速較慢，打擊判定寬鬆', pro: '球速與判定適中', legend: '球速快，電腦也更強' } },
    { k: 'autoBat', h: '我的打席', o: [['', '自己打'], ['1', '交給球員']], where: 'game' }, { k: 'autoPitch', h: '我的投球', o: [['', '自己投'], ['1', '交給球員']], where: 'game' },
    { k: 'fielding', h: '守備操作', o: t => [['auto', '自動'], ['manual', t ? '手動 搖桿' : '手動 WASD']] }, { k: 'dive', h: '飛撲接球', o: [['ask', '自己決定'], ['auto', '交給球員']] },
    { k: 'pace', h: '投球節奏', o: [['slow', '慢'], ['normal', '適中'], ['fast', '快']] }, { k: 'heat', h: '打者熱區', o: YN('顯示', '隱藏') },
    { k: 'hold', h: '手機揮棒', o: [['', '按按鈕'], ['1', '放開就揮']], p: { '': '左手滑動瞄準，右手按揮擊', 1: '手指按住瞄準，放開的瞬間揮棒，單手就能打' }, phone: true }, { k: 'aid', h: '瞄準輔助', o: [['strong', '強'], ['weak', '弱'], ['', '關閉']], phone: true },
    { k: 'review', h: '重播判決', o: YN() }, { k: 'superOn', h: '氣勢必殺', o: YN(), when: s => !s.skillOn },
  ]],
  ['畫面', [
    { k: 'gfx', h: '畫質', o: [['auto', '自動'], ['ultra', '極致'], ['high', '高'], ['mid', '中'], ['low', '低']], p: { auto: '依這台裝置的速度自動調整', ultra: '最清晰的畫面、陰影與模型，需要較好的顯示卡', high: '清晰畫面，加上草皮與景深', mid: '保留景深，陰影與草皮簡化', low: '最順暢，關閉景深並使用簡單模型' } },
    { k: 'model', h: '人物模型', o: [['', '依畫質'], ['fine', '精細'], ['std', '標準'], ['lite', '簡單']], p: { fine: '遠處的球員也用完整模型', std: '靠近鏡頭時才用完整模型', lite: '只有大特寫用完整模型，觀眾也會簡化' } }, { k: 'lights', h: '燈光秀特效', o: [['', '依畫質'], ['2', '華麗'], ['1', '標準'], ['0', '簡單']], p: { 2: '14 道光束、手機燈海，粒子最多', 1: '8 道光束與手機燈海', 0: '4 道光束，粒子減半' } }, { k: 'fps', h: '幀數上限', o: [['30', '30'], ['60', '60'], ['120', '120'], ['0', '不限制']] },
    { k: 'glow', h: '光暈', o: [['full', '一般'], ['soft', '柔和'], ['off', '關閉']] }, { k: 'shake', h: '畫面震動', o: YN() }, { k: 'buzz', h: '手機震動', o: YN(), phone: true, when: () => !!globalThis.navigator?.vibrate }, { k: 'showFps', h: '顯示幀數', o: YN('顯示', '隱藏') },
  ]],
  ['聲音', [
    { k: 'volume', h: '總音量', r: 1 }, { k: 'mvol', h: '音樂音量', r: 1 }, { k: 'bgm', h: '背景音樂', o: YN('播放') }, { k: 'ouen', h: '應援曲', o: YN('播放') }, { k: 'ann', h: '全壘打播報', o: YN('播放') },
  ]],
  ['演出', [
    { k: 'pregame', h: '賽前典禮', o: [['full', '完整'], ['short', '只看對戰'], ['', '略過']] }, { k: 'replay', h: '精彩重播', o: [['all', '安打與美技'], ['big', '長打與美技'], ['off', '關閉']] },
    { k: 'cheer', h: '場間演出', o: YN('播放', '跳過') }, { k: 'swap', h: '局間調整', o: [['1', '等我確認'], ['', '自動繼續']], p: { 1: '輪到你守備前，先選投手與布陣再開始', '': '演出結束就開始，投手體力不足時才會停下來等' } }, { k: 'cele', h: '專屬慶祝', o: YN('播放') }, { k: 'cutin', h: '技能特寫', o: YN('完整', '簡短') },
  ]],
];
export const DEFAULTS = { replay: 'all', autoBat: '', autoPitch: '', fielding: 'auto', superOn: '1', pace: 'normal', heat: '1', cheer: '1', swap: '1', model: '', lights: '', cele: '1', ouen: '1', ann: '1', bgm: '1', review: '1', gfx: 'auto', volume: 0.7, mvol: 0.8, dive: 'ask', cutin: '1', diff: 'pro', fps: '0', glow: 'full', shake: '1', showFps: '', pregame: 'full', hold: '', aid: 'weak', buzz: '1' };
const KEY = 'bb.settings.v1', SKIP = ['autoBat', 'autoPitch'];
export const loadSettings = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; } };
export const saveSettings = s => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.keys(DEFAULTS).filter(k => !SKIP.includes(k)).map(k => [k, s[k]])))); } catch { /* 無痕模式 */ } };
const row = (d, s, touch) => {
  const v = s[d.k], id = 'st-' + d.k; if (d.r) return `<div class="st-row"><h3><label for="${id}">${d.h}</label></h3><div class="st-rng"><input id="${id}" type="range" min="0" max="1" step=".05" value="${v}" data-i="s:${d.k}"><output>${Math.round(v * 100)}</output></div></div>`;
  const o = typeof d.o === 'function' ? d.o(touch) : d.o; return `<div class="st-row"><h3 id="${id}">${d.h}</h3><div class="st-ops" role="group" aria-labelledby="${id}">${o.map(([a, l]) => `<button class="st-op" data-a="s:${d.k}" data-v="${a}" aria-pressed="${String(v ?? '') === a}">${l}</button>`).join('')}</div>${d.p?.[v] ? `<p>${d.p[v]}</p>` : ''}</div>`;
};
export function settingsHTML(s, tab, { game = false, touch = false } = {}) {
  const g = GROUPS[tab] || GROUPS[0]; return `<div class="st"><div class="st-tabs" role="tablist">${GROUPS.map(([n], i) => `<button role="tab" class="st-tab" data-a="tab" data-v="${i}" aria-selected="${GROUPS[i] === g}">${n}</button>`).join('')}</div><div class="st-body">${g[1].filter(d => (!d.where || (d.where === 'game') === game) && (!d.when || d.when(s)) && (!d.phone || touch)).map(d => row(d, s, touch)).join('')}</div></div>`;
}
