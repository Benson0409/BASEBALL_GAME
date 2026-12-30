// 各隊應援的風格設定與喊聲腳本。旋律都是自己寫的，只取各地應援的速度、樂器、節奏與口號形式
// b 速度、i 主奏、d 鼓點、mi 偏小調、c 喊聲腳本、zh 說明
const T = (b, i, d, c, zh, mi = 0) => ({ b, i, d, c, zh, mi });
export const CHEER = {
  'cpbl-brothers': T(138, 'both', 'edm', 'a', '電音加小號，黃衫軍齊喊'), 'cpbl-lions': T(134, 'brass', 'taiko', 'b', '小號與大鼓，傳統應援'), 'cpbl-monkeys': T(142, 'synth', 'edm', 'c', '全場電音舞曲'), 'cpbl-guardians': T(130, 'synth', 'hip', 'c', '重低音舞曲'), 'cpbl-dragons': T(136, 'brass', 'march', 'b', '復古小號進行曲', 1), 'cpbl-hawks': T(140, 'both', 'rock', 'a', '搖滾電音', 1),
  'npb-giants': T(144, 'brass', 'npb', 'k', '正統小號與大鼓'), 'npb-tigers': T(150, 'brass', 'npb2', 'k', '小號密集，加油棒齊敲'), 'npb-baystars': T(146, 'brass', 'npb', 'k', '明亮小號，節奏輕快'), 'npb-carp': T(148, 'brass', 'npb2', 'sq', '兩邊輪流蹲跳呼應'), 'npb-swallows': T(138, 'brass', 'ondo', 'k', '祭典鼓點'), 'npb-dragons': T(142, 'brass', 'npb', 'k', '厚重小號', 1), 'npb-hawks': T(146, 'brass', 'npb2', 'k', '同一句小號反覆推進'), 'npb-fighters': T(150, 'brass', 'npb', 'sq', '全場跳躍'), 'npb-lions': T(148, 'brass', 'march', 'k', '快速小號', 1), 'npb-buffaloes': T(144, 'brass', 'npb', 'k', '段落多、變化大', 1), 'npb-marines': T(152, 'brass', 'clap', 'mar', '不靠加油棒，拍手與人聲為主', 1), 'npb-eagles': T(144, 'brass', 'ondo', 'k', '東北祭典節奏'),
};
const ORG = '管風琴帶動拍手', ROCK = '搖滾登場曲', HIP = '嘻哈登場曲', LAT = '拉丁鼓點', CTY = '鄉村搖滾';
for (const [k, i, d, zh] of [[108, 'power', 'rock', ROCK], [109, 'power', 'rock', ROCK], [110, 'organ', 'rock', ORG], [111, 'organ', 'stomp', ORG], [112, 'organ', 'stomp', ORG], [113, 'power', 'rock', ROCK], [114, 'power', 'stomp', '大鼓與搖滾'], [115, 'power', 'rock', CTY], [116, 'power', 'hip', HIP], [117, 'power', 'latin', LAT], [118, 'organ', 'rock', CTY], [119, 'organ', 'stomp', ORG], [120, 'power', 'hip', HIP], [121, 'organ', 'stomp', ORG], [133, 'power', 'hip', '鼓隊與嘻哈'], [134, 'power', 'rock', ROCK], [135, 'power', 'latin', LAT], [136, 'power', 'rock', ROCK], [137, 'organ', 'rock', ORG], [138, 'organ', 'march', '管風琴進行曲'], [139, 'power', 'hip', HIP], [140, 'power', 'rock', CTY], [141, 'power', 'hip', HIP], [142, 'organ', 'stomp', ORG], [143, 'organ', 'rock', ORG], [144, 'organ', 'stomp', ORG], [145, 'organ', 'rock', ORG], [146, 'power', 'latin', LAT], [147, 'organ', 'stomp', ORG], [158, 'organ', 'march', ORG]]) CHEER['mlb-' + k] = T(108 + (k % 5) * 2, i, d, 'go', zh);
const BASE = { c: T(136, 'synth', 'edm', 'a', '電音應援'), n: T(146, 'brass', 'npb', 'k', '小號與太鼓'), m: T(112, 'power', 'rock', 'go', '搖滾登場曲') };
// 二軍沿用一軍的風格；3A 用大聯盟的通用風格
export function cheerOf(p) {
  const id = String(p.tid || p.id), L = id[0] === 'c' ? 'c' : id[0] === 'n' ? 'n' : 'm', k = id.replace(/^(cpbl|npb)2-/, '$1-').replace(/^((?:cpbl|npb)-[a-z]+)-.*/, '$1'), q = CHEER[k] || BASE[L], tail = k.replace(/^\w+-/, '');
  return { ...q, L, team: L === 'c' ? 'c-' + tail : L === 'n' ? 'n-' + tail : id.startsWith('mlb-') ? 'm-' + tail : null, name: 'p-' + p.name };
}
// 喊聲錄製時的速度，播放時依歌曲速度微調
export const VBPM = { c: 136, n: 146, m: 112 };
// 每個腳本 32 個八分音符：[位置, 聲音, 音量]；N＝名字（沒有就喊隊名）、T＝隊名、k 拍手
const claps = o => [0, 2, 4, 5, 6].map(x => [o + x, 'k']);
export const CALL = {
  a: [[0, 'anda'], [4, 'anda'], [8, 'hrz'], [12, 'N'], [16, 'anda'], [20, 'anda'], [24, 'hrz'], [28, 'N', 1.15]],
  b: [[0, 'N'], [4, 'k'], [5, 'k'], [6, 'k'], [8, 'N'], [12, 'k'], [13, 'k'], [14, 'k'], [16, 'T'], [21, 'jy'], [24, 'hrz'], [28, 'N', 1.15]],
  c: [[0, 'N'], [4, 'hey'], [6, 'hey'], [8, 'N'], [12, 'hey'], [14, 'hey'], [16, 'anda'], [20, 'anda'], [24, 'hrz'], [28, 'N', 1.15]],
  k: [[0, 'kat'], [8, 'T'], [13, 'k'], [14, 'k'], [16, 'kat'], [24, 'T', 1.15], [29, 'k'], [30, 'k']],
  sq: [[0, 'hey'], [2, 'hey', 0.7], [4, 'hey'], [6, 'hey', 0.7], [8, 'T'], [13, 'k'], [14, 'k'], [16, 'kat'], [24, 'T', 1.15], [29, 'oh']],
  mar: [[0, 'oh'], [2, 'oh'], [3, 'k'], [4, 'oh'], [6, 'oh'], [7, 'k'], [8, 'T'], [13, 'k'], [14, 'k'], [16, 'oh'], [18, 'oh'], [19, 'k'], [20, 'oh'], [22, 'oh'], [24, 'kat', 1.1]],
  go: [[0, 'go'], [3, 'T'], ...claps(8), [16, 'go'], [19, 'T', 1.1], ...claps(24)],
};
// 鼓點：每格一個八分音符，k 大鼓、t 太鼓、s 小鼓、c 拍手、h 鈸、. 休息
export const DRUM = {
  edm: ['kh', 'h', 'kch', 'h', 'kh', 'h', 'kch', 'h'], hip: ['k', 'h', 'sc', 'k', 'h', 'k', 'sc', 'h'], rock: ['kh', 'h', 'sh', 'h', 'kh', 'kh', 'sh', 'h'], stomp: ['k', '', 'k', '', 'sc', '', '', ''], latin: ['kh', 'h', 'h', 'sh', 'kh', 'h', 'sh', 'kh'], march: ['t', 's', 't', 's', 't', 's', 'ts', 's'],
  taiko: ['t', '', 'c', 't', 't', '', 'c', ''], npb: ['t', '', 'c', 't', 't', '', 'c', ''], npb2: ['t', 'c', 't', 'c', 't', 't', 'c', 't'], ondo: ['t', '', 'c', '', 't', 't', 'c', ''], clap: ['c', '', 'c', '', 'c', 'c', 'c', ''],
};
