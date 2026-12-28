// 特殊能力大亂鬥：45 招的定義、冷卻與電腦使用時機。名稱與效果皆為自創。
// dom：領域展開，整座球場變樣，持續幾名打者或到換局；spell：長效魔法，只有魔法系球員會，跨局也有效
// fx(威力)：生效期間的加成。velo 球速、win 揮棒時機、reach 擊球圈、ev 擊球初速、g 重力、run 跑壘、spd 守備腳程、lag 守備反應、grab 接球範圍、ctl 控球誤差
// t：p=投手（出手前）、b=打者（球棒碰到球的瞬間）、f=守備（球打出去後）；cd：發動後要冷卻幾球；save：揮空也能發動
export const SKILLS = {
  shadow: { t: 'p', zh: '影子加班術', cd: 16, c: '#8f6bff', c2: '#2b1b66', d: '四個分身一起投，只有一顆是真的', cry: '大家一起來加班！' },
  sonic: { t: 'p', zh: '音爆魔球', cd: 18, c: '#38d6ff', c2: '#0b3a78', d: '時速破千，一眨眼就進壘', cry: '你剛剛有看到球嗎？' },
  lost: { t: 'p', zh: '迷路魔球', cd: 14, c: '#ff6ad5', c2: '#5a1470', d: '球鑽進傳送門，從別的地方冒出來', cry: '球說它認得路。' },
  melon: { t: 'p', zh: '西瓜重砲', cd: 12, c: '#5ed16a', c2: '#8c1f2f', d: '球變成大西瓜，打到也飛不遠', cry: '夏天到了，吃西瓜！' },
  clock: { t: 'p', zh: '時間先下班', cd: 28, c: '#ffd76a', c2: '#3c4657', d: '時間停住，這球一定是好球', cry: '時間到，先下班了。' },
  cousin: { t: 'p', zh: '裁判是我表哥', cd: 18, c: '#ffc93c', c2: '#7a3b06', d: '這球只要沒揮棒，丟哪裡都算好球', cry: '表哥，看你的了！' },
  domain: { t: 'p', zh: '禁區結界', cd: 22, c: '#7a5cff', c2: '#0a0620', d: '展開結界，這球一定進好球帶，打者反應變慢', cry: '進來了，就別想出去。' },
  rubber: { t: 'p', zh: '橡皮長臂投法', cd: 16, c: '#ff8a5a', c2: '#7a2430', d: '手臂伸到本壘前才放球', cry: '我手很長，抱歉。' },
  spiral: { t: 'p', zh: '旋風鑽頭球', cd: 14, c: '#4ab8ff', c2: '#0e3f86', d: '球包著旋風一路打轉，打到也沒力', cry: '轉，轉，再轉！' },
  almost: { t: 'p', zh: '差一點就到球', cd: 14, c: '#9fe8ff', c2: '#33306e', d: '球在本壘前突然變超慢，很難抓時機', cry: '快到了，再等一下。' },
  giant: { t: 'b', zh: '巨人變身術', cd: 24, c: '#ff7a3a', c2: '#7a1d10', d: '變成巨人，把球轟向場外', cry: '早餐吃太多了！' },
  magic: { t: 'b', save: true, zh: '魔法世界必打咒', cd: 22, c: '#b56bff', c2: '#22105e', d: '揮空也沒關係，這球一定打中', cry: '歡迎來到我的世界！' },
  split: { t: 'b', zh: '一球變五球', cd: 14, c: '#6ee7ff', c2: '#1b4a8a', d: '打出去變成五顆，守備不知道追哪顆', cry: '猜猜看哪顆是真的？' },
  bat: { t: 'b', save: true, zh: '球棒膨脹術', cd: 10, c: '#ffb23e', c2: '#7a4410', d: '差一點沒打到時，球棒變大支幫你打到', cry: '再大支一點！' },
  jet: { t: 'b', zh: '噴射拖鞋', cd: 14, c: '#ff5a5a', c2: '#23407a', d: '打出去後，全部跑者用噴的', cry: '阿嬤的拖鞋發動！' },
  meteor: { t: 'b', zh: '隕石打擊', cd: 18, c: '#ff4a1c', c2: '#4a0d0d', d: '球燒成隕石，前兩個來接的都被轟飛', cry: '小心，會燙！' },
  boss: { t: 'b', zh: '老大氣場', cd: 18, c: '#ff3a5a', c2: '#26060e', d: '打出去後，內野手全被氣勢嚇到腿軟', cry: '全部給我站好！' },
  combo: { t: 'b', save: true, zh: '百裂連打', cd: 14, c: '#ffc13a', c2: '#8a2a10', d: '時機沒抓準時，一次揮一百下打到球', cry: '打打打打打！' },
  frog: { t: 'b', zh: '召喚大青蛙', cd: 16, c: '#7ae05a', c2: '#1a5a34', d: '大青蛙從天而降，壓住附近的守備員', cry: '出來吧，呱呱！' },
  dark: { t: 'b', zh: '漆黑重擊', cd: 16, c: '#ff2a4a', c2: '#08040a', d: '球帶著黑雷飛出去，又快又遠', cry: '就是這個瞬間！' },
  warp: { t: 'f', zh: '瞬移接球', cd: 26, c: '#58ffe0', c2: '#0b4a5a', d: '瞬間出現在球旁邊，直接接住', cry: '我早就在這裡了。' },
  glove: { t: 'f', zh: '巨無霸手套', cd: 20, c: '#ff9d4a', c2: '#6b3410', d: '手套變得跟房子一樣大', cry: '這個手套很好接！' },
  heavy: { t: 'f', zh: '地心引力加班', cd: 18, c: '#9a7bff', c2: '#160f38', d: '球直直掉下來，跑者重到跑不動', cry: '全部給我下來！' },
  gum: { t: 'f', zh: '口香糖壘道', cd: 14, c: '#ff8ac6', c2: '#8a1f5c', d: '跑者的腳被口香糖黏住', cry: '誰把口香糖亂吐？' },
  express: { t: 'f', zh: '閃電外送', cd: 12, c: '#ffe94a', c2: '#1f4bb0', d: '全隊變快，傳球像閃電', cry: '三十秒送到！' },
  undo: { t: 'f', zh: '剛剛不算', cd: 30, c: '#7fe3d0', c2: '#23323a', d: '時間倒轉，這球重新投', cry: '等等，剛剛那球不算！' },
  stretch: { t: 'f', zh: '伸縮神手', cd: 20, c: '#ffb08a', c2: '#8a2c2c', d: '手臂伸得超長，遠遠就把球抓回來', cry: '伸長一點就好了。' },
  pile: { t: 'f', zh: '分身疊羅漢', cd: 18, c: '#a88bff', c2: '#2c2068', d: '分身疊成高塔，再高的球也接得到', cry: '下面的撐住！' },
  wall: { t: 'f', zh: '平地起高牆', cd: 18, c: '#d8a868', c2: '#4a3018', d: '地上升起巨牆，把球擋回來', cry: '此路不通！' },
  swap: { t: 'f', zh: '換位拍手', cd: 18, c: '#5af0c8', c2: '#123c5a', d: '拍一下手，跑者全部回到出發的壘包旁', cry: '啪！你們回去。' },
  // 領域展開
  lava: { t: 'p', dom: 4, zh: '麻辣火鍋領域', cd: 28, c: '#ff6a2a', c2: '#3a0a08', d: '球場變成沸騰的火鍋，球速更快，打者燙到揮不準時機', cry: '領域展開！湯底要大辣！', fx: w => ({ velo: 1 + 0.06 * w, win: 1 - 0.12 * w }) },
  sea: { t: 'p', dom: 4, zh: '深海午睡領域', cd: 28, c: '#38c6e8', c2: '#06203f', d: '整座球場沉進海底，水的阻力讓球飛不遠', cry: '領域展開！安靜，魚在睡覺。', fx: w => ({ ev: 1 - 0.1 * w }) },
  market: { t: 'p', dom: 4, zh: '夜市封街領域', cd: 26, c: '#ffb23e', c2: '#4a1030', d: '球場擺滿夜市攤位，打者太分心，擊球圈變小', cry: '領域展開！來來來，裡面坐！', fx: w => ({ reach: 1 - 0.14 * w }) },
  space: { t: 'b', dom: 4, zh: '外太空領域', cd: 30, c: '#8f9bff', c2: '#0a0a2c', d: '球場飄進外太空，重力變小，球飛得更高更遠', cry: '領域展開！地球在下面。', fx: w => ({ g: 1 - 0.13 * w }) },
  candy: { t: 'b', dom: 4, zh: '糖果王國領域', cd: 26, c: '#ff8ac6', c2: '#5a1f5c', d: '草地變成鮮奶油，守備員黏腳跑不快', cry: '領域展開！地板可以吃！', fx: w => ({ spd: 1 - 0.13 * w }) },
  thunder: { t: 'b', dom: 4, zh: '雷公生氣領域', cd: 28, c: '#ffe14a', c2: '#1c1a3c', d: '雷雲罩住球場，守備員被電到，起步都慢半拍', cry: '領域展開！誰沒收衣服？', fx: w => ({ lag: 0.24 * w }) },
  forest: { t: 'f', dom: 4, zh: '千年神木領域', cd: 28, c: '#7ae05a', c2: '#123a20', d: '巨木和藤蔓長滿球場，幫守備員把遠的球勾回來', cry: '領域展開！請愛護樹木！', fx: w => ({ grab: 0.95 * w }) },
  ice: { t: 'f', dom: 4, zh: '冷凍庫領域', cd: 26, c: '#9fe8ff', c2: '#123a66', d: '球場結成冰，跑者一路打滑跑不快', cry: '領域展開！記得關門！', fx: w => ({ run: 1 - 0.085 * w }) },
  // 長效魔法
  doll: { t: 'p', spell: 5, zh: '衰神娃娃咒', cd: 26, c: '#b06bff', c2: '#2a0f4a', d: '接下來的打者一上場就先吃一個好球', cry: '今天諸事不宜。', fx: () => ({}) },
  regen: { t: 'p', spell: 6, zh: '滿血復活咒', cd: 28, c: '#6af08a', c2: '#0f4a34', d: '投手體力回滿，控球變得很準', cry: '再來一百球！', fx: w => ({ ctl: 1 - 0.35 * w }) },
  seal: { t: 'p', spell: 4, zh: '嘴巴拉鍊咒', cd: 26, c: '#ff6a8a', c2: '#3a1030', d: '封印對手，讓打者放不出技能', cry: '噓，不要說話。', fx: () => ({}) },
  bless: { t: 'b', spell: 6, zh: '星星加持咒', cd: 26, c: '#ffd84a', c2: '#4a2f8a', d: '全隊擊球圈變大，揮棒時機更好抓', cry: '大家都是最亮的星！', fx: w => ({ reach: 1 + 0.1 * w, win: 1 + 0.08 * w }) },
  wind: { t: 'b', spell: 6, zh: '風之快腿咒', cd: 24, c: '#7ff0c8', c2: '#0f4a5a', d: '風精靈推著跑，全隊跑壘變快', cry: '風啊，推我一把！', fx: w => ({ run: 1 + 0.06 * w }) },
  cat: { t: 'b', spell: 6, zh: '九命怪貓咒', cd: 28, c: '#ffa85a', c2: '#4a2010', d: '本來要三振時，怪貓跳出來再給一次機會，可以救兩次', cry: '喵的，還沒完！', fx: () => ({}) },
  golem: { t: 'f', spell: 5, zh: '召喚石巨人', cd: 28, c: '#d8b88a', c2: '#3a2a1c', d: '石巨人站在外野，飛過去的球都被牠拍下來', cry: '起床了，大塊頭！', fx: () => ({}) },
};
export const REST = 5, ASK = 3.4; // 放完一招，同類技能先休息幾球；詢問的秒數
// 技能對決的力量：招式越強（冷卻越久）、專屬等級越高、球員能力越好，力量越大
export const force = (id, pw = 1, skill = 60) => (45 + SKILLS[id].cd * 0.6) * pw + skill * 0.4;
export const isDom = id => !!SKILLS[id]?.dom, isSpell = id => !!SKILLS[id]?.spell;
export const KNOCK = new Set(['warp', 'glove', 'heavy', 'stretch', 'pile', 'wall']); // 這些招輸了，人會被轟飛
export const IDS = { p: [], b: [], f: [] }; for (const [id, s] of Object.entries(SKILLS)) IDS[s.t].push(id);

// 從冷卻好的招式裡隨機抽一招；球員自己的專屬技能比較容易抽到
export function draw(m, side, t, ok = () => true, w = () => 1) {
  const own = m.sig[side][t], L = IDS[t].filter(id => !m.skillNo(side, id) && ok(id) && (!SKILLS[id].spell || own?.id === id)), W = id => w(id) * (SKILLS[id].dom ? (m.outs === 2 ? 0.5 : 1.5) : 1) * (own?.id === id ? (SKILLS[id].spell ? 8 : 4) : 1); if (!L.length) return null;
  let r = m.rng() * L.reduce((s, a) => s + W(a), 0); for (const a of L) if ((r -= W(a)) <= 0) return a; return L.at(-1);
}
// 投手（電腦）：局面重要就放招
export function cpuPitchSkill(m) {
  const on = m.bases, rp = on[2] || on[3], side = 1 - m.half; if (!m.isCpu(side) || m.sk.p) return;
  if (m.rng() > (0.07 + (rp ? 0.13 : on[1] ? 0.05 : 0) + (m.strikes === 2 ? 0.09 : 0)) * (0.6 + m.opts.cpuSkill * 0.5)) return;
  const id = draw(m, side, 'p', undefined, q => (q === 'clock' ? (m.strikes === 2 ? 4 : 0.2) : q === 'cousin' ? 1 + m.strikes : 1)); if (id) m.useSkill(side, id);
}
// 打者（電腦）：打到球時要不要放招
export const cpuBatSkill = (m, hit) => m.rng() < (hit ? 0.36 + (m.bases[2] || m.bases[3] ? 0.2 : 0) : 0.18) * (0.6 + m.opts.cpuSkill * 0.5);
// 這一刻哪些守備技派得上用場
export function wants(m) {
  const p = m.play, P = p.path, hr = P.hr >= 0 && !P.grd, plan = p.primary?.plan; if (p.log.hr) return p.hrT && p.t > p.hrT + 0.5 ? ['undo'] : []; if (p.t < 0.3 || p.foulOut) return [];
  if (hr && p.inAir) return p.t > 0.7 ? ['warp', 'glove', 'pile', 'wall', 'stretch', 'heavy', 'golem'] : [];
  if (p.inAir) return plan && !plan.air && p.t > 0.45 ? ['stretch', 'pile', 'glove', 'warp', 'heavy', 'forest', 'golem'] : [];
  const late = p.live().some(r => { const b = Math.ceil(r.s + 1e-3); return r.goal > r.s + 0.15 && p.ballTime(b) - p.runTime(r, b) > -0.7; }); return late ? ['express', 'gum', 'swap', 'ice', ...(p.t > 1 ? ['undo'] : [])] : [];
}
// 守備（電腦）：同一種情況每球只考慮一次
export function cpuField(m) {
  const p = m.play, side = 1 - m.half; if (m.sk.f) return; const L = wants(m); if (!L.length) return; const key = L[0], tried = (p.tried ||= new Set()); if (tried.has(key)) return; const id = draw(m, side, 'f', q => L.includes(q), q => (q === 'undo' && L.length > 1 ? 0.15 : 1)); if (!id) return; tried.add(key);
  if (m.rng() < (p.log.hr ? 0.5 : p.inAir ? 0.42 : 0.32) * (0.55 + m.opts.cpuSkill * 0.4)) m.useSkill(side, id);
}
