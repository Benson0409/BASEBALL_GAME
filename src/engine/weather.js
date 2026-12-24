// 天氣：風會推著飛球跑，雨和雪讓草地變重、滾地球變慢。室內球場沒有天氣
export const WEATHER = {
  sun: { zh: '晴天', w: [0.5, 3.5], roll: 1, keep: 1 },
  cloud: { zh: '多雲', w: [1.5, 5], roll: 1, keep: 1 },
  rain: { zh: '下雨', w: [2, 6], roll: 1.45, keep: 0.86, run: 0.985 },
  snow: { zh: '下雪', w: [0.5, 4], roll: 2, keep: 0.72, run: 0.97 },
  gale: { zh: '強風', w: [8, 11.5], roll: 1, keep: 1 },
};
export const WX_CHOICES = [['auto', '隨機'], ...Object.entries(WEATHER).map(([k, v]) => [k, v.zh])];
const ODDS = [['sun', 0.42], ['cloud', 0.2], ['rain', 0.15], ['snow', 0.08], ['gale', 0.15]];
const DIR = ['往中外野吹', '往右外野吹', '往右邊吹', '往一壘後方吹', '往本壘吹', '往三壘後方吹', '往左邊吹', '往左外野吹'];
export function makeWeather(kind = 'auto', rng = Math.random) {
  if (!WEATHER[kind]) { let r = rng(); kind = 'sun'; for (const [k, p] of ODDS) { if ((r -= p) < 0) { kind = k; break; } } }
  const W = WEATHER[kind], v = W.w[0] + rng() * (W.w[1] - W.w[0]), a = rng() * Math.PI * 2, i = Math.round(a / (Math.PI / 4)) % 8; // a=0 往中外野，順時針
  return { kind, zh: W.zh, v: Math.round(v * 10) / 10, a, x: Math.sin(a) * v, z: -Math.cos(a) * v, dir: v < 1.5 ? '幾乎無風' : DIR[i], roll: W.roll, keep: W.keep, run: W.run || 1 };
}
