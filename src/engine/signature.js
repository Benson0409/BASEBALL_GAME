// 專屬技能：每位投手一招投球技，每位打者一招打擊技與一招守備技。
// 招式種類看球員能力，威力與冷卻看能力值，名稱與顏色全聯盟不重複。名稱皆為自創。
import { SKILLS } from './skills.js';
const PRE = [['赤焰', 8], ['滄海', 205], ['青嵐', 165], ['雷鳴', 50], ['冰霜', 195], ['黑夜', 250], ['白金', 42], ['紅蓮', 350], ['紫電', 275], ['翡翠', 150], ['流星', 220], ['暴風', 185], ['深淵', 235], ['極光', 160], ['櫻花', 335], ['熔岩', 14], ['銀河', 262], ['幻月', 245], ['烈日', 34], ['鋼鐵', 210], ['狂沙', 38], ['毒霧', 95], ['琥珀', 30], ['午夜', 228], ['龍捲', 178], ['鬼火', 172], ['金剛', 46], ['星屑', 290], ['寒梅', 325], ['蒼狼', 215], ['猛虎', 26], ['飛燕', 200], ['大象', 190], ['土狗', 28], ['貓掌', 20], ['火雞', 2],
  ['珍奶', 24], ['滷肉', 16], ['麻辣', 0], ['芋圓', 280], ['鹽酥', 36], ['仙草', 140], ['鳳梨', 52], ['芒果', 40], ['香菜', 115], ['胡椒', 32], ['醬油', 12], ['冬瓜', 105], ['泡麵', 44], ['蛋餅', 48], ['地瓜', 22], ['薑母', 33], ['豆花', 55], ['辣椒', 5], ['草莓', 345], ['藍莓', 240], ['檸檬', 60], ['抹茶', 100], ['葡萄', 285], ['爆米花', 54], ['熬夜', 255], ['加班', 225], ['週末', 155], ['颱風天', 188], ['午睡', 180], ['阿公', 88], ['隔壁', 128], ['巷口', 18], ['夜市', 310], ['廟口', 10], ['無敵', 300], ['究極', 265]];
const FORM = {
  shadow: ['分身球', '影武者球', '加班大隊'], sonic: ['音爆球', '超音速砲', '破空彈'], lost: ['迷路球', '傳送門球', '異次元球'], melon: ['西瓜砲', '巨果彈', '重力瓜'], clock: ['停時球', '下班鐘', '暫停球'], cousin: ['表哥判決', '黃金好球門', '人情球'], domain: ['禁區結界', '私人領地', '包場結界'], rubber: ['橡皮長臂', '彈力手投法', '伸縮投法'], spiral: ['旋風球', '漩渦彈', '鑽頭球'], almost: ['慢半拍球', '差一點球', '龜速球'],
  giant: ['巨人化', '大隻佬變身', '巨神一棒'], magic: ['魔法陣', '必中咒', '異世界召喚'], split: ['五分身彈', '天女散球', '分裂打'], bat: ['擎天棒', '膨脹棍', '加大球棒'], jet: ['噴射腳', '火箭拖鞋', '暴走跑法'], meteor: ['隕石打', '墜星砲', '燃燒彈'], boss: ['老大氣場', '王者一瞪', '威壓全場'], combo: ['百裂棒', '連打風暴', '千手揮棒'], frog: ['召喚大蛙', '巨蛙壓頂', '蛙蛙救援'], dark: ['黑雷擊', '漆黑重擊', '暗夜火花'],
  warp: ['瞬移步', '隔空出現', '傳送接球'], glove: ['巨掌', '房子手套', '天羅大掌'], heavy: ['重力場', '墜落令', '千斤壓'], gum: ['黏黏地', '口香糖陷阱', '強力膠'], express: ['閃電傳', '神速外送', '雷光步'], undo: ['倒帶術', '時光橡皮擦', '重來一次'], stretch: ['伸縮臂', '橡皮神手', '無限長手'], pile: ['分身疊羅漢', '影子人梯', '替身高塔'], wall: ['通天牆', '平地長牆', '岩石壁壘'], swap: ['換位拍手', '大挪移', '歸位令'],
  lava: ['火鍋領域', '岩漿領域', '大火快炒領域'], sea: ['深海領域', '龍宮領域', '海底領域'], market: ['夜市領域', '廟會領域', '封街領域'], space: ['太空領域', '無重力領域', '星際領域'], candy: ['糖果領域', '甜點領域', '奶油領域'], thunder: ['雷雲領域', '天雷領域', '閃電領域'], forest: ['神木領域', '叢林領域', '藤蔓領域'], ice: ['冰封領域', '冷凍庫領域', '極地領域'],
  doll: ['衰神咒', '倒楣娃娃', '烏鴉嘴咒'], regen: ['復活咒', '滿血咒', '回春咒'], seal: ['拉鍊咒', '封口咒', '安靜咒'], bless: ['星星咒', '祝福咒', '開運咒'], wind: ['快腿咒', '順風咒', '風精靈咒'], cat: ['怪貓咒', '九命咒', '貓神附身'], golem: ['石巨人', '大塊頭召喚', '岩石守衛'],
};
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; };
const hsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
const over = (v, t, k) => Math.max(0, v - t) * k;
// 每種招式的權重：能力越突出，越容易拿到對應的招
const WEIGHT = {
  p: ({ p, ovr }) => ({ shadow: 5, sonic: 2 + over(p.velo || 140, 148, 1.1), lost: 4 + over(p.stf, 70, 0.2), melon: 4, clock: 1 + over(p.ctl, 74, 0.6), cousin: 2 + over(p.ctl, 68, 0.3), domain: 1 + over(ovr, 74, 0.8), rubber: 4 + over(p.velo || 140, 150, 0.4), spiral: 4 + over(p.stf, 68, 0.3), almost: 3 + over(75, p.velo ? p.velo / 2 : 70, 0.5) }),
  b: ({ r, ovr }) => ({ giant: 1 + over(r.pow, 68, 0.6), magic: 2 + over(r.con, 72, 0.5), split: 4 + over(r.eye, 70, 0.3), bat: 5, jet: 2 + over(r.spd, 66, 0.5), meteor: 3 + over(r.pow, 62, 0.35), boss: 1 + over(ovr, 72, 0.7), combo: 3 + over(r.con, 66, 0.4), frog: 5, dark: 2 + over(r.pow, 60, 0.3) }),
  o: ({ r, ovr }) => ({ warp: 2 + over(r.spd, 66, 0.4), glove: 5, heavy: 4, stretch: 4 + over(r.arm, 66, 0.25), pile: 5, wall: 3 + over(r.fld, 68, 0.3), undo: over(ovr, 80, 0.3) }),
  i: ({ r, ovr }) => ({ warp: 2 + over(r.spd, 70, 0.2), glove: 2, gum: 5, express: 4 + over(r.arm, 64, 0.3), stretch: 4 + over(r.fld, 66, 0.25), swap: 4 + over(r.eye, 70, 0.2), undo: over(ovr, 80, 0.3) }),
};
// 魔法系球員約每七位一位，會放長效魔法；能力突出的球員有機會拿到領域
Object.assign(WEIGHT, { mp: () => ({ doll: 4, regen: 4, seal: 3 }), mb: () => ({ bless: 4, wind: 3, cat: 4 }), mf: () => ({ golem: 1 }), dp: () => ({ lava: 1, sea: 1, market: 1 }), db: () => ({ space: 1, candy: 1, thunder: 1 }), df: () => ({ forest: 1, ice: 1 }) });
const MG = new Set(), mh = p => hash(p.id + 'mage');
export const isMage = pl => !!pl && (pl.mine ? !!pl.mage : MG.has(pl.id) || mh(pl) % 9 === 0);
// 每隊至少一位魔法系投手、兩位魔法系野手
const pickMages = t => { for (const [P, n] of [[true, 1], [false, 2]]) { const L = t.players.filter(p => !!p.p === P).sort((a, b) => mh(a) % 997 - mh(b) % 997); let k = L.filter(isMage).length; for (const p of L) if (k < n && !isMage(p)) { MG.add(p.id); k++; } } };
const special = (pl, t, k) => { const u = (hash(pl.id + 'dom' + t) >>> 5) % 1000 / 1000; return isMage(pl) ? (t === 'f' && u < 0.4 ? k : 'm' + t) : u < Math.min(0.42, Math.max(0, (pl.ovr - 68) * 0.026)) ? 'd' + t : k; };
const choose = (W, u) => { const L = Object.entries(W); let r = u * L.reduce((s, [, w]) => s + w, 0); for (const [id, w] of L) if ((r -= w) <= 0) return id; return L.at(-1)[0]; };
const TB = new Map(), used = new Set();
const make = (pl, t, kind, q) => {
  const h = hash(pl.id + t), W = pl.sigs?.[t] && SKILLS[pl.sigs[t]]?.t === t ? { [pl.sigs[t]]: 1 } : { ...WEIGHT[special(pl, t, kind)](pl) }, N = PRE.length; let id, n, k;
  for (;;) { id = choose(W, ((h >>> 3) % 9973) / 9973); n = (h >>> 9) % (N * 3); k = 0; if (pl.mine) break; while (used.has(id + n) && k++ < N * 3) n = (n + 47) % (N * 3); if (k <= N * 3 || Object.keys(W).length < 2) break; delete W[id]; } // 這一招的名字都用完了就換一招
  if (!pl.mine) used.add(id + n); const F = FORM[id];
  const [pre, hue] = PRE[n % N], S = SKILLS[id], pw = Math.round(Math.max(0.9, Math.min(1.5, 0.9 + ((q - 58) / 34) * 0.6)) * 100) / 100, h2 = (hue + (h % 13) - 6 + 360) % 360;
  return { ...S, id, sig: true, pid: pl.id, zh: pl.sigName?.[t] || pre + F[Math.floor(n / N)], pw, lv: Math.min(5, 1 + Math.floor(((pw - 0.9) / 0.6) * 5)), cd: Math.round(S.cd * (1.15 - 0.25 * pw)), c: hsl(h2, 0.9, 0.62), c2: hsl((h2 + 338) % 360, 0.65, 0.2) };
};
const build = pl => pl.p ? { p: make(pl, 'p', 'p', pl.ovr) } : { b: make(pl, 'b', 'b', pl.ovr * 0.5 + (pl.r.con + pl.r.pow) * 0.25), f: make(pl, 'f', ['LF', 'CF', 'RF', 'DH'].includes(pl.pos) ? 'o' : 'i', pl.r.fld * 0.7 + pl.r.arm * 0.15 + pl.r.spd * 0.15) };
// 開場時照名單順序建好整張表，每次開啟的結果都一樣
export function initSignatures(teams) { TB.clear(); used.clear(); MG.clear(); teams.forEach(pickMages); for (const t of teams) for (const p of t.players) TB.set(p.id, build(p)); }
export const forget = id => { TB.delete(id); TB.delete(id + 'p'); }; // 自製球員改過之後重新產生
export function signature(pl) { if (!pl) return {}; let s = TB.get(pl.id); if (!s) TB.set(pl.id, (s = build(pl))); return s; }
