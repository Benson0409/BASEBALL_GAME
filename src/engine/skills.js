// 特殊能力大亂鬥：30 招的定義、能量與電腦使用時機。名稱與效果皆為自創。
// t：p=投手（投球前）、b=打者（揮棒前）、f=守備（球打出去後）
export const SKILLS = {
  shadow: { t: 'p', zh: '影子加班術', cost: 40, c: '#8f6bff', c2: '#2b1b66', d: '四個分身一起投，只有一顆是真的', cry: '大家一起來加班！' },
  sonic: { t: 'p', zh: '音爆魔球', cost: 45, c: '#38d6ff', c2: '#0b3a78', d: '時速破千，一眨眼就進壘', cry: '你剛剛有看到球嗎？' },
  lost: { t: 'p', zh: '迷路魔球', cost: 35, c: '#ff6ad5', c2: '#5a1470', d: '球鑽進傳送門，從別的地方冒出來', cry: '球說它認得路。' },
  melon: { t: 'p', zh: '西瓜重砲', cost: 30, c: '#5ed16a', c2: '#8c1f2f', d: '球變成大西瓜，打到也飛不遠', cry: '夏天到了，吃西瓜！' },
  clock: { t: 'p', zh: '時間先下班', cost: 70, c: '#ffd76a', c2: '#3c4657', d: '時間停住，這球一定是好球', cry: '時間到，先下班了。' },
  cousin: { t: 'p', zh: '裁判是我表哥', cost: 45, c: '#ffc93c', c2: '#7a3b06', d: '這球只要沒揮棒，丟哪裡都算好球', cry: '表哥，看你的了！' },
  domain: { t: 'p', zh: '禁區結界', cost: 55, c: '#7a5cff', c2: '#0a0620', d: '展開結界，這球一定進好球帶，打者反應變慢', cry: '進來了，就別想出去。' },
  rubber: { t: 'p', zh: '橡皮長臂投法', cost: 40, c: '#ff8a5a', c2: '#7a2430', d: '手臂伸到本壘前才放球', cry: '我手很長，抱歉。' },
  spiral: { t: 'p', zh: '旋風鑽頭球', cost: 35, c: '#4ab8ff', c2: '#0e3f86', d: '球包著旋風一路打轉，打到也沒力', cry: '轉，轉，再轉！' },
  almost: { t: 'p', zh: '差一點就到球', cost: 35, c: '#9fe8ff', c2: '#33306e', d: '球在本壘前突然變超慢，很難抓時機', cry: '快到了，再等一下。' },
  giant: { t: 'b', zh: '巨人變身術', cost: 60, c: '#ff7a3a', c2: '#7a1d10', d: '變成巨人，一棒打出場外', cry: '早餐吃太多了！' },
  magic: { t: 'b', zh: '魔法世界必打咒', cost: 55, c: '#b56bff', c2: '#22105e', d: '把全場拉進魔法世界，這球一定打中', cry: '歡迎來到我的世界！' },
  split: { t: 'b', zh: '一球變五球', cost: 35, c: '#6ee7ff', c2: '#1b4a8a', d: '打出去變成五顆，守備不知道追哪顆', cry: '猜猜看哪顆是真的？' },
  bat: { t: 'b', zh: '球棒膨脹術', cost: 25, c: '#ffb23e', c2: '#7a4410', d: '球棒變得超大支，隨便揮都打得到', cry: '再大支一點！' },
  jet: { t: 'b', zh: '噴射拖鞋', cost: 35, c: '#ff5a5a', c2: '#23407a', d: '打出去後，全部跑者用噴的', cry: '阿嬤的拖鞋發動！' },
  meteor: { t: 'b', zh: '隕石打擊', cost: 45, c: '#ff4a1c', c2: '#4a0d0d', d: '球燒成隕石，前兩個來接的都被轟飛', cry: '小心，會燙！' },
  boss: { t: 'b', zh: '老大氣場', cost: 45, c: '#ff3a5a', c2: '#26060e', d: '打出去後，內野手全被氣勢嚇到腿軟', cry: '全部給我站好！' },
  combo: { t: 'b', zh: '百裂連打', cost: 35, c: '#ffc13a', c2: '#8a2a10', d: '一次揮一百下，時機差一點也打得到', cry: '打打打打打！' },
  frog: { t: 'b', zh: '召喚大青蛙', cost: 40, c: '#7ae05a', c2: '#1a5a34', d: '大青蛙從天而降，壓住附近的守備員', cry: '出來吧，呱呱！' },
  dark: { t: 'b', zh: '漆黑重擊', cost: 40, c: '#ff2a4a', c2: '#08040a', d: '時機抓得準，球會帶著黑雷飛出去', cry: '就是這個瞬間！' },
  warp: { t: 'f', zh: '瞬移接球', cost: 65, c: '#58ffe0', c2: '#0b4a5a', d: '瞬間出現在球旁邊，直接接住', cry: '我早就在這裡了。' },
  glove: { t: 'f', zh: '巨無霸手套', cost: 50, c: '#ff9d4a', c2: '#6b3410', d: '手套變得跟房子一樣大', cry: '這個手套很好接！' },
  heavy: { t: 'f', zh: '地心引力加班', cost: 45, c: '#9a7bff', c2: '#160f38', d: '球直直掉下來，跑者重到跑不動', cry: '全部給我下來！' },
  gum: { t: 'f', zh: '口香糖壘道', cost: 35, c: '#ff8ac6', c2: '#8a1f5c', d: '跑者的腳被口香糖黏住', cry: '誰把口香糖亂吐？' },
  express: { t: 'f', zh: '閃電外送', cost: 30, c: '#ffe94a', c2: '#1f4bb0', d: '全隊變快，傳球像閃電', cry: '三十秒送到！' },
  undo: { t: 'f', zh: '剛剛不算', cost: 75, c: '#7fe3d0', c2: '#23323a', d: '時間倒轉，這球重新投', cry: '等等，剛剛那球不算！' },
  stretch: { t: 'f', zh: '伸縮神手', cost: 50, c: '#ffb08a', c2: '#8a2c2c', d: '手臂伸得超長，遠遠就把球抓回來', cry: '伸長一點就好了。' },
  pile: { t: 'f', zh: '分身疊羅漢', cost: 45, c: '#a88bff', c2: '#2c2068', d: '分身疊成高塔，再高的球也接得到', cry: '下面的撐住！' },
  wall: { t: 'f', zh: '平地起高牆', cost: 45, c: '#d8a868', c2: '#4a3018', d: '地上升起巨牆，把球擋回來', cry: '此路不通！' },
  swap: { t: 'f', zh: '換位拍手', cost: 45, c: '#5af0c8', c2: '#123c5a', d: '拍一下手，跑者全部回到出發的壘包旁', cry: '啪！你們回去。' },
};
export const EN = { start: 50, pitch: 4.5, call: 3, mo: 0.45, max: 100 };
const IDS = { p: [], b: [], f: [] }; for (const [id, s] of Object.entries(SKILLS)) IDS[s.t].push(id);
export const HAND = 3;

// 每位打者重新發三張；一輪發完才會重複，每招都輪得到
export class Deck {
  constructor(rng) { this.rng = rng; this.bags = {}; }
  deal(side, t) {
    const k = side + t, out = []; let bag = (this.bags[k] ||= []);
    while (out.length < HAND) { if (!bag.length) { bag = this.bags[k] = IDS[t].filter(i => !out.includes(i)); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } } const q = bag.pop(); if (!out.includes(q)) out.push(q); }
    return out.sort((a, b) => SKILLS[a].cost - SKILLS[b].cost);
  }
}

const pick = (m, L, w) => { const t = L.reduce((s, a) => s + w(a), 0); let r = m.rng() * t; for (const a of L) { r -= w(a); if (r <= 0) return a; } return L.at(-1); };
// 每球開始前：能量夠、局面重要就放招
export function cpuSkill(m) {
  const on = m.bases, rp = on[2] || on[3], k = 0.6 + m.opts.cpuSkill * 0.5;
  for (const [t, side] of [['p', 1 - m.half], ['b', m.half]]) {
    if (!m.isCpu(side) || m.sk[t]) continue; const L = m.hand[side][t].filter(id => !m.skillNo(side, id)); if (!L.length) continue;
    const keep = t === 'p' && !rp && m.strikes < 2 ? 40 : 0; if (keep) for (let i = L.length - 1; i >= 0; i--) if (m.en[side] < m.info(side, L[i]).cost + keep) L.splice(i, 1); if (!L.length) continue; // 沒有危機時，留一點能量給守備
    const full = m.en[side] > 85 ? 0.4 : m.en[side] > 65 ? 0.15 : 0; if (m.rng() > (0.09 + full + (rp ? 0.13 : on[1] ? 0.05 : 0) + (m.strikes === 2 ? 0.09 : 0)) * k) continue;
    m.useSkill(side, pick(m, L, id => (id === 'clock' ? (m.strikes === 2 ? 6 : 0.3) : id === 'cousin' ? 1 + m.strikes : id === 'jet' ? (on[1] || on[2] ? 1.6 : 0.8) : 1) * (m.info(side, id).sig ? 1.8 : 1)));
  }
}
// 球在場上時：看這球有多危險，再決定要不要出手。每招每球只考慮一次
export function cpuField(m) {
  const p = m.play, side = 1 - m.half; if (!m.isCpu(side) || m.sk.f || p.t < 0.3 || p.foulOut) return; const tried = (p.tried ||= new Set()), k = 0.55 + m.opts.cpuSkill * 0.4, P = p.path, hr = P.hr >= 0 && !P.grd, plan = p.primary?.plan;
  const go = (id, w) => { const key = id + (hr ? 'h' : '') + (p.log.hr ? 'x' : ''); if (tried.has(key) || !m.hand[side].f.includes(id) || m.skillNo(side, id)) return false; tried.add(key); return m.rng() < w * k && m.useSkill(side, id); };
  if (p.log.hr) { if (p.hrT && p.t > p.hrT + 0.5) go('undo', 0.95); return; }
  if (hr && p.inAir) { if (p.t > 0.7) go('warp', 0.75) || go('glove', 0.8) || go('pile', 0.8) || go('wall', 0.85) || go('stretch', 0.6) || go('heavy', 0.85); return; }
  if (p.inAir && plan && !plan.air && p.t > 0.45) { if (go('stretch', 0.5) || go('pile', 0.5) || go('glove', 0.55) || go('warp', 0.35) || go('heavy', 0.2)) return; }
  if (!p.inAir && p.live().some(r => r.goal > r.s + 0.15)) { const race = p.live().some(r => r.goal > r.s && Math.abs(p.ballTime(Math.ceil(r.s + 1e-3)) - p.runTime(r, Math.ceil(r.s + 1e-3))) < 1.1); if (race) go('express', 0.4) || go('gum', 0.45) || go('swap', 0.4); }
}
