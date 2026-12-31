import './menus.css';
import { SKILLS } from '../engine/skills.js';
import { ICON } from './skill-icons.js';
import { signature, isMage, forget } from '../engine/signature.js';
import { settingsHTML } from './settings.js';
import { picker, closePicker } from './picker.js';
import { WX_CHOICES } from '../engine/weather.js';
import { allStarLineup, autoAllStar, autoLineup, fixTwin, validateLineup } from './lineup.js';
import * as mine from './mine.js';
import * as backup from './backup.js';
import { createMaker } from './maker.js';

const storageKey = 'bb.allstar.v1';
const leagues = [['CPBL', '中職'], ['NPB', '日職'], ['MLB', '美職'], ['STAR', '明星賽'], ['CPBL2', '中職二軍'], ['NPB2', '日職二軍'], ['AAA', '美職 3A']];
const starLeague = 'STAR'; // 明星隊的球員都在原球隊裡，名鑑與組隊時不重複列出
const customLeague = 'ALLSTAR';
const mineLeague = 'MINE'; // 自製球員
const positionNames = {
  P: '投手', C: '捕手', '1B': '一壘手', '2B': '二壘手', '3B': '三壘手',
  SS: '游擊手', LF: '左外野手', CF: '中外野手', RF: '右外野手', DH: '指定打擊',
};
const defense = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
const abilityNames = {
  ovr: '綜合', con: '打擊', pow: '力量', eye: '選球', spd: '速度', fld: '守備', arm: '臂力',
  ctl: '控球', stf: '球威', sta: '耐力',
};
const pitchNames = {
  FF: '四縫線速球', SI: '伸卡速球', FC: '卡特速球', SL: '滑球', ST: '橫掃', CU: '曲球', CH: '變速', FS: '指叉', KN: '蝴蝶',
};
const roleNames = { SP: '先發投手', RP: '後援投手', CL: '終結者' };
const handNames = { L: '左', R: '右', S: '左右開弓' };
const defaultColors = { p: '#21584a', s: '#f2e5c9', a: '#ffad63' };
const playerPageSize = 8;
const isPitcher = player => player?.pos === 'P' || Boolean(player?.p);
const fieldable = (player, pos) => !isPitcher(player) &&
  (pos === 'DH' || player.pos === pos || player.alt?.includes(pos));
const leagueName = id => id === customLeague ? '我的球隊' : id === mineLeague ? '自由球員' : leagues.find(([value]) => value === id)?.[1];
const readColor = (color, fallback) => {
  if (/^#[\da-f]{6}$/i.test(color)) return color;
  if (/^#[\da-f]{3}$/i.test(color)) return '#' + [...color.slice(1)].map(char => char + char).join('');
  return fallback;
};

const rosterSlots = [
  ...defense.map(pos => ({ key: pos, label: positionNames[pos], accepts: player => fieldable(player, pos) })),
  ...Array.from({ length: 4 }, (_, i) => ({ key: `bench${i}`, label: `板凳 ${i + 1}`, accepts: player => !isPitcher(player) })),
  ...Array.from({ length: 5 }, (_, i) => ({ key: `sp${i}`, label: `先發 ${i + 1}`, accepts: player => player.p?.role === 'SP' })),
  ...Array.from({ length: 7 }, (_, i) => ({ key: `rp${i}`, label: `牛棚 ${i + 1}`, accepts: player => ['RP', 'CL'].includes(player.p?.role) })),
];

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter(child => child != null));
  return node;
}

function action(label, fn, { className = '', disabled = false, accessible, pressed } = {}) {
  const button = el('button', `mn-button ${className}`.trim(), label);
  button.type = 'button';
  button.disabled = disabled;
  if (accessible) button.setAttribute('aria-label', accessible);
  if (pressed != null) button.setAttribute('aria-pressed', String(pressed));
  button.addEventListener('click', fn);
  return button;
}

const select = picker;

function field(label, input) {
  input.setLabel?.(label);
  return el('label', 'mn-field', el('span', 'mn-label', label), input);
}

function status(message = '') {
  const node = el('p', 'mn-status', message);
  node.setAttribute('role', 'status');
  return node;
}

function tint(node, colors) {
  for (const key of ['p', 's', 'a']) node.style.setProperty(`--mn-team-${key}`, readColor(colors?.[key], defaultColors[key]));
  return node;
}

function bar(label, value) {
  const fill = el('span', 'mn-meter-fill');
  const score = Number.isFinite(value) ? Math.max(0, Math.min(99, value)) : 0;
  fill.style.width = `${score / 99 * 100}%`;
  const track = el('span', 'mn-meter-track', fill);
  track.setAttribute('aria-hidden', 'true');
  return el('div', 'mn-meter', el('span', '', label), track, el('strong', '', String(score)));
}

function table(headers, rows) {
  const head = el('tr', '', ...headers.map(label => {
    const cell = el('th', '', label);
    cell.scope = 'col';
    return cell;
  }));
  return el('table', 'mn-table', el('thead', '', head), el('tbody', '', ...rows.map(row =>
    el('tr', '', ...row.map((value, index) => {
      const cell = el(index === 0 ? 'th' : 'td', '', value == null ? '—' : value instanceof Node ? value : String(value));
      if (index === 0) cell.scope = 'row';
      return cell;
    })))));
}

function playerRole(player) {
  return roleNames[player.p?.role] ?? positionNames[player.pos] ?? player.pos;
}

let portraitFn = null;
function portraitImg(player, team, className, options) {
  const url = player && team?.colors ? portraitFn?.(player, team, options) : '';
  if (!url) return null;
  const img = el('img', className); img.src = url; img.alt = ''; return img;
}

function skillIcon(id, { c, c2 }) {
  const icon = el('span', 'mn-skill-icon');
  icon.innerHTML = ICON[id];
  icon.style.background = `linear-gradient(150deg,${c},${c2})`;
  return icon;
}

let songApi = null; // 應援曲試聽，由 createMenus 傳入
function songRow(player) {
  if (!songApi) return null;
  const on = () => songApi.previewing === player.id, b = el('button', 'mn-song-btn'), paint = () => { b.textContent = on() ? '停止' : '試聽'; b.setAttribute('aria-pressed', on()); };
  b.type = 'button'; b.setAttribute('aria-label', `試聽 ${player.name} 的應援曲`); paint();
  b.addEventListener('click', () => { songApi.unlock(); songApi.preview(player); paint(); if (on()) { const k = setInterval(() => { if (!b.isConnected || !on()) { clearInterval(k); paint(); if (!b.isConnected && on()) songApi.preview(null); } }, 300); } });
  const row = el('div', 'mn-card-song'), own = songApi.own; if (!own?.put) return el('div', 'mn-card-song', el('div', '', el('strong', '', '專屬應援曲'), el('span', '', songApi.songStyle(player))), b);
  // 換成自己的音樂檔：只存在這台裝置
  const file = el('input'), msg = el('p', 'mn-song-msg'), team = own.teamKey(player); let key = player.id; file.type = 'file'; file.accept = 'audio/*,.mp3,.m4a,.wav,.ogg'; file.hidden = true;
  const draw = err => { const mine = own.has(player.id), its = own.has(team), pick = (t, k) => { const q = el('button', 'mn-song-btn', t); q.type = 'button'; q.addEventListener('click', () => { songApi.unlock(); key = k; file.value = ''; file.click(); }); return q; }, drop = (t, k) => { const q = el('button', 'mn-song-btn', t); q.type = 'button'; q.addEventListener('click', async () => { if (on()) songApi.preview(null); await own.del(k); draw(); paint(); }); return q; };
    msg.textContent = err || ''; msg.hidden = !err; row.replaceChildren(el('div', '', el('strong', '', '專屬應援曲'), el('span', '', songApi.songStyle(player))), b, el('div', 'mn-song-own', mine ? drop('改回內建', player.id) : pick('換成自己的音樂', player.id), its ? drop('全隊改回內建', team) : pick('全隊都換', team)), msg, file); };
  file.addEventListener('change', async () => { const f = file.files[0]; if (!f) return; const ac = songApi.context?.(); if (!ac) return draw('聲音還沒啟動，請再按一次'); msg.hidden = false; msg.textContent = '正在讀取音檔'; try { if (on()) songApi.preview(null); await own.put(ac, key, f); draw(); } catch (e) { draw(e.message); } paint(); });
  draw(); own.ready().then(() => row.isConnected && draw()); return row;
}
function playerCard(entry) {
  if (!entry) return el('section', 'mn-player-card mn-empty', '選擇球員以查看資料。');
  const { player, team } = entry;
  const handed = player.bats === 'S' ? '左右開弓' : `${handNames[player.bats] ?? '—'}打`;
  const roles = [playerRole(player), ...(player.alt ?? []).map(pos => positionNames[pos] ?? pos)];
  const card = tint(el('section', 'mn-player-card'), team.colors);
  const number = el('div', 'mn-card-number', player.num == null ? '—' : String(player.num));
  const face = portraitImg(player, team, 'mn-card-face');
  if (face) number.append(face);
  number.setAttribute('aria-label', `背號 ${player.num ?? '未知'}`);
  card.append(
    el('div', 'mn-card-team', el('strong', '', team.name), el('span', '', leagueName(team.league))),
    el('div', 'mn-card-identity', number, el('div', '', el('h2', '', player.name),
      player.en && player.en !== player.name ? el('div', 'mn-card-en', player.en) : null,
      el('p', '', `${roles.join('／')} · ${handed}${player.throws ? `／${handNames[player.throws] ?? '—'}投` : ''}`), isMage(player) ? el('span', 'mn-mage', '魔法系') : null)),
    el('p', 'mn-statline', (player.stat || '暫無成績') + (player.ev ? `　最快擊球 ${player.ev[1]} km/h` : '')),
    el('div', 'mn-card-ratings', ...['ovr', 'con', 'pow', 'eye', 'spd', 'fld', 'arm']
      .map(skill => bar(abilityNames[skill], skill === 'ovr' ? player.ovr : player.r?.[skill]))),
  );
  card.append(el('div', 'mn-card-sigs', ...Object.entries(signature(player)).map(([t, s]) => {
    const icon = skillIcon(s.id, s);
    return el('div', 'mn-card-sig', icon, el('div', '', el('strong', '', s.zh, el('small', '', { p: '投球技', b: '打擊技', f: '守備技' }[t])), el('span', '', s.d), el('span', 'mn-sig-power', '★'.repeat(s.lv) + '☆'.repeat(5 - s.lv), ` 威力 ${Math.round(s.pw * 100)}%　冷卻 ${s.cd} 球`)));
  })));
  card.append(songRow(player) ?? '');
  if (player.p) {
    const { p } = player;
    card.append(el('div', 'mn-card-pitching', el('h3', '', '投球'),
      p.velo == null ? null : el('p', '', `最快球速 ${p.velo} 公里／小時`),
      el('div', 'mn-card-ratings', ...['ctl', 'stf', 'sta'].map(skill => bar(abilityNames[skill], p[skill]))),
      el('ul', 'mn-pitches', ...(p.pitches ?? []).map(({ t, q }) =>
        el('li', '', pitchNames[t] ?? t, el('strong', '', String(q)))))));
  }
  return card;
}

function playerBrowser(entries, teams, onPick, { getPickState, label = '球員清單' } = {}) {
  let page = 0;
  let query = '';
  let league = '';
  let teamId = '';
  let pos = '';
  let skill = 'ovr';
  const list = el('div', 'mn-player-list');
  const pages = el('div', 'mn-pagination');
  const feedback = status();
  const teamField = el('div', 'mn-team-filter');
  const search = el('input', 'mn-input');
  search.type = 'search';
  search.placeholder = '姓名、英文名、背號或球隊';
  search.addEventListener('input', () => {
    query = search.value.trim().normalize('NFKC').toLocaleLowerCase();
    page = 0;
    refresh();
  });

  function refreshTeams() {
    teamField.replaceChildren(field('球隊', select([['', '全部球隊'], ...teams
      .filter(team => !league || team.league === league).map(team => [team.id, team.short || team.name, { dot: readColor(team.colors?.p, defaultColors.p) }])], teamId, value => {
      teamId = value;
      page = 0;
      refresh();
    })));
  }

  const filters = el('div', 'mn-filters', field('搜尋', search),
    field('聯盟', select([['', '全部聯盟'], ...(entries.some(e => e.player.mine) ? [[mineLeague, '自製球員']] : []), ...leagues.filter(([id]) => id !== starLeague)], league, value => {
      league = value;
      teamId = '';
      page = 0;
      refreshTeams();
      refresh();
    })), teamField,
    field('守位', select([['', '全部守位'], ...Object.entries(positionNames)], pos, value => {
      pos = value;
      page = 0;
      refresh();
    })),
    field('能力排序', select(Object.entries(abilityNames), skill, value => {
      skill = value;
      page = 0;
      refresh();
    })));

  function refresh(restore) {
    const ability = player => (skill === 'ovr' ? player.ovr : player.r?.[skill] ?? player.p?.[skill]) ?? -1;
    const filtered = entries.filter(({ player, team, searchText }) =>
      (!query || searchText.includes(query)) && (!league || league === team.league || (league === mineLeague && player.mine)) &&
      (teamId === '' || teamId === team.id) && (!pos || player.pos === pos || player.alt?.includes(pos)))
      .sort((a, b) => ability(b.player) - ability(a.player) || b.player.ovr - a.player.ovr);
    const pageCount = Math.max(1, Math.ceil(filtered.length / playerPageSize));
    page = Math.min(page, pageCount - 1);
    const first = page * playerPageSize;
    const buttons = filtered.slice(first, first + playerPageSize).map(entry => {
      const { player, team } = entry;
      const state = getPickState?.(entry) ?? {};
      const button = action(el('span', 'mn-player-row-content',
        el('span', 'mn-player-row-name', player.name, el('small', '', team.short || team.name)),
        el('span', 'mn-player-row-pos', playerRole(player)),
        el('span', 'mn-player-row-score', ability(player) < 0 ? '—' : String(ability(player))),
        state.text ? el('span', 'mn-player-row-action', state.text) : null), () => onPick(entry, button), state);
      button.classList.add('mn-player-row');
      if (state.text && button.disabled) button.title = state.text;
      return button;
    });
    list.replaceChildren(...(buttons.length ? buttons : [el('p', 'mn-empty', '查無符合條件的球員。')]));
    const move = step => {
      page += step;
      refresh(step);
    };
    const previous = action('上一頁', () => move(-1), { disabled: page === 0 });
    const next = action('下一頁', () => move(1), { disabled: page === pageCount - 1 });
    feedback.textContent = filtered.length ? `第 ${page + 1}／${pageCount} 頁 · 共 ${filtered.length} 人` : '共 0 人';
    pages.replaceChildren(previous, feedback, next);
    if (restore) (restore > 0 ? (next.disabled ? previous : next) : (previous.disabled ? next : previous)).focus();
  }

  const heading = el('h2', 'mn-section-heading', label);
  refreshTeams();
  refresh();
  return { node: el('section', 'mn-player-browser', heading, filters, list, pages), refresh };
}

export function createMenus(rootEl, { teams = [], themes = [], onStart, playSound, onReplayStop, portrait, song, opts, badge, looks } = {}) {
  songApi = song ?? null;
  portraitFn = portrait;
  const view = el('div', 'mn-root');
  view.hidden = true;
  rootEl.append(view);

  const available = Array.isArray(teams) ? teams : teams?.teams ?? [];
  const clubs = available.filter(team => team.league !== starLeague);
  let entries, playerById, pools;
  let created = [];
  let createdError = '';
  // 自製球員有變動時，重新放進球隊並重建清單
  function rebuild() {
    const free = mine.attach(available, created, SKILLS);
    const pool = { id: mineLeague, league: mineLeague, name: '自由球員', short: '自由球員', abbr: 'FA', colors: defaultColors, players: free };
    pools = free.length ? [...clubs, pool] : clubs;
    entries = pools.flatMap(team => team.players.map(player => ({
      player, team, searchText: [player.name, player.en, player.num, team.name, team.short]
        .filter(value => value != null).join(' ').normalize('NFKC').toLocaleLowerCase(),
    })));
    playerById = new Map(entries.map(({ player }) => [player.id, player]));
  }
  try { created = mine.read(); } catch { createdError = '目前無法讀取本機儲存的自製球員。'; }
  rebuild();
  let saved = [];
  let storageError = '';
  const isRecord = value => value != null && typeof value === 'object' && !Array.isArray(value);
  // 儲存資料可能被改壞：只留下格式正確的部分，缺的守位交給編輯器補
  function readSaved() {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return !Array.isArray(stored) ? [] : stored.filter(team => isRecord(team) && team.id != null && Array.isArray(team.pids)).map(team => ({
      ...team, name: String(team.name ?? '我的球隊'), abbr: String(team.abbr ?? 'AS'), colors: isRecord(team.colors) ? team.colors : {},
      pids: team.pids.filter(pid => pid != null),
      order: team.order === undefined ? undefined : (Array.isArray(team.order) ? team.order : []).filter(item => isRecord(item) && item.pid != null && item.pos),
    }));
  }
  try {
    saved = readSaved();
  } catch {
    storageError = '目前無法讀取本機儲存的球隊。';
  }

  const defaults = [available[0], available.find(team => team.league === available[0]?.league && team.id !== available[0]?.id) ?? available[1] ?? available[0]];
  const selections = Object.fromEntries(['away', 'home'].map((side, index) => [side, {
    league: defaults[index]?.league ?? 'CPBL', ids: { [defaults[index]?.league]: defaults[index]?.id },
  }]));
  const settings = { skills: false, weather: 'auto', userSide: 'home', innings: 3, difficulty: opts?.get().diff ?? 'pro', theme: themes[0]?.id, fielding: opts?.get().fielding ?? 'auto', watch: false };
  const sideLabels = { away: '客隊', home: '主隊' };
  let gameLineups;
  let lineupSide = 'away';
  let goBack;

  function sound() {
    try { playSound?.('click'); } catch { /* Optional audio must not block input. */ }
  }

  function button(label, fn, options) {
    return action(label, () => { sound(); fn(); }, options);
  }

  function hide() {
    closePicker();
    view.hidden = true;
    view.replaceChildren();
    goBack = undefined;
  }

  function mount(node, back) {
    closePicker();
    goBack = back;
    view.hidden = false;
    view.replaceChildren(node);
    const heading = view.querySelector('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  view.addEventListener('keydown', event => {
    if (event.key === 'Escape' && goBack && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      sound();
      goBack();
    }
  });

  function screen(id, title, body, footer, back = showTitle, backLabel = '回主選單') {
    const header = el('header', 'mn-header', el('h1', '', title),
      back ? button(backLabel, back, { className: 'mn-quiet' }) : null);
    mount(el('section', `mn-screen mn-${id}`, header, el('div', 'mn-body', body),
      footer ? el('footer', 'mn-footer', footer) : null), back);
  }

  function showTitle() {
    const baseball = el('span', 'mn-logo-ball');
    baseball.setAttribute('aria-hidden', 'true');
    const title = el('h1', 'mn-logo', baseball, el('span', 'mn-logo-top', '棒球'), el('span', 'mn-logo-bottom', '大亂鬥'));
    const nav = el('nav', 'mn-title-nav',
      button('快速比賽', () => { settings.skills = false; showQuick(); }, { className: 'mn-primary' }),
      button('特殊能力大亂鬥', () => { settings.skills = true; showQuick(); }, { className: 'mn-skill' }),
      button('自製球員與球隊', () => showSaved()), button('球員名鑑', showCatalog), button('設定', showSettings), button('玩法說明', showHelp));
    nav.setAttribute('aria-label', '主選單');
    mount(el('section', 'mn-title', el('div', 'mn-title-content', title, nav), badge?.() || null));
  }

  function resolveTeam(side) {
    const selection = selections[side];
    const candidates = selection.league === customLeague ? saved : available.filter(team => team.league === selection.league);
    let index = candidates.findIndex(team => team.id === selection.ids[selection.league]);
    if (index < 0) index = 0;
    return { selection, candidates, index, team: candidates[index] };
  }

  function toLineup(team) {
    return team.pids ? allStarLineup(team, playerById) : autoLineup(team);
  }

  function showQuick() {
    const feedback = status();
    const sides = el('div', 'mn-matchup');
    const teamPanels = { away: el('section', 'mn-team'), home: el('section', 'mn-team') };
    const next = button('確認先發名單', () => {
      try {
        gameLineups = Object.fromEntries(Object.keys(sideLabels).map(side => [side, toLineup(resolveTeam(side).team)]));
        lineupSide = settings.userSide;
        showLineups();
      } catch (error) { feedback.textContent = error.message; }
    }, { className: 'mn-primary' });
    const leagueOptions = [...leagues.map(([id, name]) => [id, name, { note: `${available.filter(team => team.league === id).length} 隊` }]), [customLeague, '我的球隊', { note: saved.length ? `${saved.length} 隊` : '還沒建立' }]];

    function refreshTeam(side, focusKey) {
      const { selection, candidates, index, team } = resolveTeam(side);
      const panel = tint(teamPanels[side], team?.colors);
      const title = el('div', 'mn-team-heading', el('h2', '', sideLabels[side]),
        select(leagueOptions, selection.league, league => {
          selection.league = league;
          refreshTeam(side, 'league');
        }, `${sideLabels[side]}聯盟`),
        candidates.length > 1 ? select(candidates.map(item => [item.id, item.short || item.name, { dot: readColor(item.colors?.p, defaultColors.p) }]), team.id, id => {
          selection.ids[selection.league] = id;
          refreshTeam(side, 'team');
        }, `${sideLabels[side]}球隊`) : null);

      function move(delta, key) {
        const nextIndex = (index + delta + candidates.length) % candidates.length;
        selection.ids[selection.league] = candidates[nextIndex].id;
        refreshTeam(side, key);
      }

      const left = button('‹', () => move(-1, 'left'), { accessible: `${sideLabels[side]}上一隊`, disabled: candidates.length < 2 });
      const right = button('›', () => move(1, 'right'), { accessible: `${sideLabels[side]}下一隊`, disabled: candidates.length < 2 });
      const squad = team?.players ?? team?.pids?.map(pid => playerById.get(pid)).filter(Boolean) ?? [];
      const best = test => squad.filter(test).sort((a, b) => b.ovr - a.ovr)[0];
      const identity = el('div', 'mn-team-identity', left, portraitImg(best(isPitcher), team, 'mn-team-star mn-star-l'), portraitImg(best(player => !isPitcher(player)), team, 'mn-team-star mn-star-r'), el('div', '',
        el('strong', 'mn-team-abbr', team?.abbr ?? '—'),
        el('h3', '', team?.name ?? (selection.league === customLeague ? '還沒建立球隊' : '此聯盟暫無球隊'))), right);

      const roster = team?.players ?? team?.pids?.map(pid => playerById.get(pid)).filter(Boolean) ?? [];
      const pitchers = roster.filter(isPitcher).sort((a, b) => b.ovr - a.ovr);
      const hitters = roster.filter(player => !isPitcher(player)).sort((a, b) => b.ovr - a.ovr);
      const strength = roster.length ? Math.round(roster.reduce((sum, player) => sum + player.ovr, 0) / roster.length) : 0;
      const details = el('div', 'mn-team-details', bar('戰力', strength), el('dl', 'mn-team-stars',
        el('div', '', el('dt', '', '王牌'), el('dd', '', pitchers[0]?.name ?? '—')),
        el('div', '', el('dt', '', '強打'), el('dd', '', hitters[0]?.name ?? '—'))));
      panel.replaceChildren(title, identity, details);
      next.disabled = !resolveTeam('away').team || !resolveTeam('home').team;
      feedback.textContent = '';
      ({ league: title.children[1], team: title.children[2], left, right })[focusKey]?.focus();
    }

    refreshTeam('away');
    refreshTeam('home');
    sides.append(teamPanels.away, el('span', 'mn-versus', '對'), teamPanels.home);
    const setting = (label, key, choices) => field(label, select(choices, settings[key], value => { settings[key] = value; if (key === 'theme') { indoor(); drawPark(); } if (key === 'difficulty') opts?.put('diff', value); if (key === 'fielding') opts?.put('fielding', value); }));
    const watch = el('input', 'mn-checkbox');
    watch.type = 'checkbox';
    watch.checked = settings.watch;
    watch.addEventListener('change', () => {
      settings.watch = watch.checked;
      userSide.querySelector('.mn-select').disabled = watch.checked;
    });
    const userSide = setting('操作球隊', 'userSide', Object.entries(sideLabels));
    userSide.querySelector('.mn-select').disabled = watch.checked;
    const parkCard = el('div', 'mn-park');
    const weatherField = setting('天氣', 'weather', WX_CHOICES.map(([id, name]) => [id, name, { note: { auto: '每場不同', rain: '滾地球變慢', snow: '滾地球更慢', gale: '飛球會被吹偏' }[id] }])), indoor = () => { const d = !!themes.find(t => t.id === settings.theme)?.indoor, q = weatherField.querySelector('.mn-select'); q.disabled = d; q.title = d ? '室內球場不受天氣影響' : ''; };
    const options = el('section', 'mn-settings', el('div', 'mn-settings-head', el('h2', 'mn-section-heading', '比賽設定'), parkCard),
      el('div', 'mn-settings-grid', userSide,
        setting('局數', 'innings', [3, 6, 9].map(value => [value, `${value} 局`])),
        setting('難度', 'difficulty', [['rookie', '新秀', { note: '判定寬鬆' }], ['pro', '職業', { note: '適中' }], ['legend', '傳奇', { note: '電腦更強' }]]),
        setting('球場', 'theme', themes.length ? [['any', '隨機球場', { note: '每場不同' }], ...themes.map(({ id, name, indoor, info: f }) => [id, name, { note: f ? `${indoor ? '室內　' : ''}${f.l}－${f.c}－${f.r}` : indoor ? '室內' : '' }])] : [[undefined, '預設球場']]),
        weatherField, setting('守備操作', 'fielding', [['auto', '自動', { note: '球員自己跑' }], ['manual', '手動', { note: '自己移動' }]]),
        el('label', 'mn-watch', watch, '電腦對戰觀戰')));
    indoor();
    const drawPark = () => { const t = themes.find(x => x.id === settings.theme), f = t?.info; if (!f) { parkCard.innerHTML = `<p><b>隨機球場</b><span>開打時從 ${themes.length} 座球場抽一座</span></p>`; return; } const P = f.line.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(' '), wall = (h, side) => h >= 5 ? `${side}牆高 ${h} 公尺` : ''; parkCard.innerHTML = `<svg viewBox="-112 -152 224 158" aria-hidden="true"><path d="M0 0L${P}Z"/><path class="k" d="M0 0L19.4 -19.4L0 -38.8L-19.4 -19.4Z"/><text x="-88" y="-84">${f.l}</text><text x="0" y="-131">${f.c}</text><text x="88" y="-84">${f.r}</text></svg><p><b>${t.name}</b><span>${[wall(f.hl, '左'), wall(f.hr, '右'), Math.min(f.l, f.r) < 97 ? '邊線短，容易全壘打' : '', f.c >= 125 ? '中外野很深' : '', f.air < 0.95 ? '高山空氣稀薄，球飛得遠' : '', t.indoor ? '室內，不受天氣影響' : ''].filter(Boolean).join('　') || '標準外野'}</span></p>`; };
    drawPark();

    const intro = settings.skills ? el('div', 'mn-skill-tip', el('p', '', '打到球的瞬間會隨機抽一招問你要不要用，投手與守備也有。每招都要冷卻，看準時機再放。'), button('看全部 45 招', () => showSkills(showQuick, '回比賽設定'), { className: 'mn-quiet' })) : '';
    screen('quick', settings.skills ? '特殊能力大亂鬥' : '快速比賽', el('div', '', intro, sides, options), el('div', 'mn-footer-row', feedback, next));
  }

  function showLineups() {
    let selected = null;
    const feedback = status();
    const editor = el('div', 'mn-lineup-editor');
    const sides = el('div', 'mn-segments');
    const start = button('開打', () => {
      const config = { ...settings, ...gameLineups };
      if (config.theme === 'any') config.theme = themes[Math.floor(Math.random() * themes.length)].id;
      hide();
      onStart?.(config);
    }, { className: 'mn-primary' });

    function check() {
      const problems = Object.entries(gameLineups).flatMap(([side, lineup]) =>
        validateLineup(lineup).map(message => `${sideLabels[side]}：${message}`));
      feedback.textContent = problems[0] ?? '兩隊先發守位均符合規則。';
      feedback.title = problems.join('\n');
      feedback.classList.toggle('mn-error', problems.length > 0);
      start.disabled = problems.length > 0;
    }

    function refresh(focusIndex, focusSide = false) {
      const lineup = gameLineups[lineupSide];
      let sideButton;
      sides.replaceChildren(...Object.keys(sideLabels).map(side => {
        const tab = button(`${sideLabels[side]} · ${gameLineups[side].name}`, () => {
          lineupSide = side;
          selected = null;
          refresh(null, true);
        }, { pressed: side === lineupSide });
        if (side === lineupSide) sideButton = tab;
        return tab;
      }));
      const pitcherIds = [lineup.sp, ...lineup.bullpen].filter(pid => lineup.players[pid]);
      const startingPitcher = select(pitcherIds.map(pid => [pid, lineup.players[pid].name, { note: `${playerRole(lineup.players[pid])} ${lineup.players[pid].ovr}` }]), lineup.sp, pid => {
        lineup.bullpen = pitcherIds.filter(id => id !== pid);
        lineup.sp = pid;
        fixTwin(lineup.order, pid, lineup.players);
        refresh();
      });
      let benchPid;
      const reserves = selected == null ? [] : lineup.bench.filter(pid => fieldable(lineup.players[pid], lineup.order[selected].pos));
      const benchSelect = select([[undefined, '選擇替補野手'], ...reserves.map(pid => [pid, lineup.players[pid].name, { note: `能力 ${lineup.players[pid].ovr}` }])], undefined, pid => {
        benchPid = pid;
        replace.disabled = pid == null;
      });
      benchSelect.disabled = !reserves.length;
      const replace = button('更換先發', () => {
        const entry = lineup.order[selected];
        lineup.bench[lineup.bench.indexOf(benchPid)] = entry.pid;
        entry.pid = benchPid;
        refresh(selected);
      }, { disabled: true });
      const rowButtons = lineup.order.map(({ pid, pos }, index) => {
        const player = lineup.players[pid];
        return button(player?.name ?? '缺少球員', () => {
          if (selected != null && selected !== index) {
            [lineup.order[selected], lineup.order[index]] = [lineup.order[index], lineup.order[selected]];
            selected = null;
          } else selected = selected === index ? null : index;
          refresh(index);
        }, { className: 'mn-order-picker', pressed: selected === index,
          accessible: `第 ${index + 1} 棒 ${player?.name ?? '缺少球員'} ${positionNames[pos] ?? pos}` });
      });
      editor.replaceChildren(
        table(['棒次', '先發球員', '守位', '能力'], lineup.order.map(({ pid, pos }, index) =>
          [index + 1, rowButtons[index], positionNames[pos] ?? pos, lineup.players[pid]?.ovr])),
        el('aside', 'mn-lineup-tools', el('h2', 'mn-section-heading', '調整先發'), field('先發投手', startingPitcher),
          el('p', 'mn-muted', '選擇一個棒次，再選另一個棒次即可交換打序。'),
          field(selected == null ? '板凳換人' : `第 ${selected + 1} 棒 · ${positionNames[lineup.order[selected].pos]}`, benchSelect),
          selected != null && !reserves.length ? el('p', 'mn-muted', '板凳沒有可擔任此守位的球員。') : null, replace));
      check();
      if (focusSide) sideButton?.focus();
      else if (focusIndex != null) rowButtons[focusIndex]?.focus();
    }

    refresh();
    screen('lineups', '先發名單', el('div', '', sides, editor), el('div', 'mn-footer-row', feedback, start), showQuick, '回比賽設定');
  }

  // 寫入前先讀最新清單，避免蓋掉另一個分頁剛存的球隊
  function writeSaved(change) {
    try {
      let latest = saved;
      try { latest = readSaved(); } catch { /* 內容無法解析時以目前清單為準 */ }
      const next = change(latest);
      localStorage.setItem(storageKey, JSON.stringify(next));
      saved = next;
      storageError = '';
      return true;
    } catch {
      storageError = '無法寫入本機儲存空間，請確認瀏覽器允許此網站儲存資料。';
      return false;
    }
  }

  let hubTab = 'players';
  function showSaved(tab = hubTab, note = '') {
    hubTab = tab;
    try { saved = readSaved(); } catch { /* 沿用目前清單 */ }
    const players = tab === 'players';
    const list = el('div', 'mn-saved-list');
    const feedback = status(note || (players ? createdError : storageError));
    let pendingDelete;
    const tabs = el('div', 'mn-segments mk-hub', ...[['players', `球員　${created.length}`], ['teams', `球隊　${saved.length}`]].map(([id, name]) =>
      button(name, () => { showSaved(id); view.querySelector('.mk-hub [aria-pressed=true]')?.focus({ preventScroll: true }); }, { pressed: id === tab })), button('備份與匯入', () => showBackup(), { className: 'mk-bak' }));

    const inTeams = id => saved.filter(team => team.pids.some(pid => pid === id || pid === `${id}p`)).map(team => team.name).join('、');
    function row(item, identity, detail, onEdit, onDelete, focusId, control) {
      const edit = button('編輯', onEdit, { accessible: `編輯${item.name}` });
      const remove = button('刪除', () => { pendingDelete = item.id; refresh(item.id, 'cancel'); }, { accessible: `刪除${item.name}` });
      const cancel = button('取消', () => { pendingDelete = undefined; refresh(item.id, 'remove'); });
      const confirm = button('確認刪除', () => {
        const error = onDelete();
        if (error) { feedback.textContent = error; return; }
        pendingDelete = undefined;
        showSaved(tab, `已刪除${item.name}。`);
        view.querySelector('.mn-footer .mn-primary')?.focus();
      }, { className: 'mn-danger', accessible: `確認刪除${item.name}` });
      const asking = pendingDelete === item.id;
      return [el('article', 'mn-saved-row', identity, el('span', 'mn-muted', detail),
        el('div', 'mn-saved-actions', ...(asking ? [el('span', '', players ? (inTeams(item.id) ? `「${inTeams(item.id)}」會少一人，確定刪除？` : '確定刪除這位球員？') : '確定刪除這支球隊？'), cancel, confirm] : [edit, remove]))),
      item.id === focusId ? (control === 'cancel' ? cancel : remove) : null];
    }

    function refresh(focusId, control) {
      let target;
      const rows = players ? created.map(item => {
        const team = clubs.find(q => q.id === item.team);
        const [shown] = mine.build(item, SKILLS);
        const score = [item.kind !== 'p' && `打者 ${mine.ovrB(item.r)}`, item.kind !== 'b' && `投手 ${mine.ovrP(item.p)}`].filter(Boolean).join('　');
        const node = row(item, el('div', 'mn-saved-identity', portraitImg(shown, team ?? { colors: defaultColors, abbr: 'NEW', league: 'CPBL' }, 'mk-thumb', { view: 'face' }),
          el('div', '', el('h2', '', `${item.name}　#${item.num}`), el('p', 'mn-muted', team?.name ?? '自由球員，可放進我的球隊'))), score,
        () => maker(item), () => saveCreated(q => q.filter(x => x.id !== item.id), item.id), focusId, control);
        tint(node[0], team?.colors);
        return node;
      }) : saved.map(team => {
        const node = row(team, el('div', 'mn-saved-identity', el('strong', '', team.abbr), el('h2', '', team.name)), `${team.pids.length} 人`,
          () => showStarEditor(team), () => (writeSaved(q => q.filter(item => item.id !== team.id)) ? '' : storageError), focusId, control);
        tint(node[0], team.colors);
        return node;
      });
      list.replaceChildren(...rows.map(([node, focus]) => { target ??= focus; return node; }));
      if (!rows.length) list.append(players ? el('div', 'mn-empty mn-star-empty', el('h2', '', '做出你自己的球員'), el('p', '', '打者、投手或二刀流都可以。能力、球種、長相和招式都能調，做好後加入任何一支球隊，或放進你自己的球隊。'))
        : el('div', 'mn-empty mn-star-empty', el('h2', '', '成立自己的球隊'), el('p', '', '取隊名、選球衣顏色，再從 2,765 名球員和你的自製球員裡挑 25 人。可以先挑幾位喜歡的，其他位置按「補滿空位」。'), el('div', 'mn-star-line', ...[...leagues.map(([id]) => available.filter(team => team.league === id).flatMap(team => team.players.map(player => ({ player, team })))).flatMap(pool => pool.filter(e => !isPitcher(e.player)).sort((a, b) => b.player.ovr - a.player.ovr).slice(0, 2))].map(e => el('figure', '', portraitImg(e.player, e.team, ''), el('figcaption', '', e.player.name))))));
      target?.focus();
    }

    const add = players ? button('製作球員', () => maker(mine.blank()), { className: 'mn-primary' }) : button('建立球隊', () => showStarEditor(), { className: 'mn-primary' });
    refresh();
    screen('saved', '自製球員與球隊', el('div', '', tabs, list), el('div', 'mn-footer-row', feedback, el('div', 'mk-foot',
      players && created.length ? button('建立球隊', () => showStarEditor()) : null, add)));
  }

  // 備份與匯入：同一頁存檔、分享、選檔案
  function showBackup(note = '') {
    try { saved = readSaved(); created = mine.read(); } catch { /* 沿用目前清單 */ }
    const feedback = status(note);
    const empty = !created.length && !saved.length;
    const make = () => new File([backup.pack(created, saved)], backup.fileName(), { type: 'text/plain' });
    const download = () => {
      const file = make(), link = el('a', ''), url = URL.createObjectURL(file);
      link.href = url; link.download = file.name; link.hidden = true; view.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      feedback.textContent = `已存成「${file.name}」，請到下載的檔案裡查看。`;
    };
    let canShare = false;
    try { canShare = document.documentElement.classList.contains('touch') && Boolean(navigator.canShare?.({ files: [make()] })); } catch { /* 不支援分享檔案 */ }
    const share = () => {
      navigator.share({ files: [make()] }).then(() => { feedback.textContent = '備份檔已交給你選的 App。'; }, error => {
        if (error?.name !== 'AbortError') feedback.textContent = '這台裝置不能直接分享，請改用「存成檔案」。';
      });
    };
    const input = el('input', '');
    input.type = 'file'; input.accept = '.txt,.json,text/plain,application/json'; input.hidden = true;
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      try {
        if (backup.tooBig(file.size)) throw new Error('這個檔案太大，不是棒球大亂鬥的備份檔。');
        const data = backup.unpack(await file.text());
        if (input.isConnected) showImport(data);
      } catch (error) {
        feedback.textContent = /[\u4e00-\u9fff]/.test(error.message) ? error.message : '無法讀取這個檔案，請再選一次。';
      }
    });
    const row = (...items) => el('div', 'mk-chips', ...items);
    screen('backup', '備份與匯入', el('div', 'mk-two mk-backup',
      el('section', '', el('h2', 'mn-section-heading', '備份'),
        el('p', '', empty ? '還沒有自製球員或球隊，做好後就能在這裡備份。' : `把 ${created.length} 位球員和 ${saved.length} 支球隊存成一個檔案。換裝置時帶過去，或傳給朋友。`),
        row(canShare ? button('分享', share, { className: 'mn-primary', disabled: empty }) : null, button('存成檔案', download, { className: canShare ? '' : 'mn-primary', disabled: empty }))),
      el('section', '', el('h2', 'mn-section-heading', '匯入'),
        el('p', '', '選擇備份檔，先看內容再決定要不要加入。目前的球員和球隊不會被刪掉。'),
        row(button('選擇備份檔', () => input.click()), input))),
    el('div', 'mn-footer-row', feedback), () => showSaved(), '回球員與球隊');
  }

  function showImport(data) {
    const players = backup.compare(created, data.players, mine.clean);
    const teams = backup.compare(saved, data.teams, backup.cleanTeam);
    const all = [...players, ...teams];
    const count = state => all.filter(q => q.state === state).length;
    const label = { new: '新的', diff: '已經有，內容不同', same: '已經有，內容相同' };
    const list = (title, rows, detail) => (rows.length ? el('section', '', el('h2', 'mn-section-heading', `${title}　${rows.length}`),
      ...rows.map(({ item, state }) => el('div', `mk-in is-${state}`, el('strong', '', item.name), el('span', 'mn-muted', detail(item)), el('span', 'mk-tag', label[state])))) : null);
    const feedback = status([count('diff') && '內容不同的，可以保留目前的，或換成備份裡的。', data.skipped && `有 ${data.skipped} 筆資料壞了，已略過。`, !count('new') && !count('diff') && '這些都已經有了，不用再匯入。'].filter(Boolean).join(' '));
    const run = overwrite => {
      const error = importAll(data, overwrite);
      if (error) { feedback.textContent = error; return; }
      const n = L => L.filter(q => q.state === 'new' || (overwrite && q.state === 'diff')).length;
      showSaved(n(players) || !n(teams) ? 'players' : 'teams', `已匯入 ${n(players)} 位球員、${n(teams)} 支球隊。`);
    };
    const kinds = { b: '打者', p: '投手', t: '二刀流' };
    screen('import', '匯入備份', el('div', 'mk-two mk-backup',
      list('球員', players, p => `#${p.num}　${kinds[p.kind]}　${clubs.find(t => t.id === p.team)?.name ?? '自由球員'}`),
      list('球隊', teams, t => `${t.abbr}　${t.pids.length} 人`)),
    el('div', 'mn-footer-row', feedback, el('div', 'mk-foot',
      count('diff') ? button('全部用備份的', () => run(true), { className: count('new') ? '' : 'mn-primary' }) : null,
      count('new') ? button(count('diff') ? '只加新的' : '全部加入', () => run(false), { className: 'mn-primary' }) : null)), () => showBackup(), '取消');
  }

  // 球員和球隊要一起成功：其中一個寫不進去就全部還原
  function importAll(data, overwrite) {
    const keys = [mine.mineKey, storageKey];
    let before;
    try {
      before = keys.map(key => localStorage.getItem(key));
      // 目前的清單壞到讀不出來時，用畫面上的清單接著合併，才能靠備份救回來
      const now = (fn, fallback) => { try { return fn(); } catch { return fallback; } };
      const nextPlayers = backup.merge(now(mine.read, created), data.players, overwrite), nextTeams = backup.merge(now(readSaved, saved), data.teams, overwrite);
      mine.write(nextPlayers);
      localStorage.setItem(storageKey, JSON.stringify(nextTeams));
      created = nextPlayers; saved = nextTeams; createdError = storageError = '';
      for (const { id } of data.players) forget(id);
      rebuild();
      return '';
    } catch {
      try { before?.forEach((value, i) => (value == null ? localStorage.removeItem(keys[i]) : localStorage.setItem(keys[i], value))); } catch { /* 原本就不能寫入 */ }
      return '無法寫入本機儲存空間，沒有匯入任何資料。';
    }
  }

  // 寫入前先讀最新清單，避免蓋掉另一個分頁剛存的球員。成功時回傳空字串
  function saveCreated(change, id) {
    try {
      let latest = created;
      try { latest = mine.read(); } catch { /* 內容無法解析時以目前清單為準 */ }
      const next = change(latest);
      mine.write(next);
      created = next;
      createdError = '';
      forget(id);
      rebuild();
      return '';
    } catch {
      return '無法寫入本機儲存空間，請確認瀏覽器允許此網站儲存資料。';
    }
  }

  const maker = createMaker({ el, button, field, select, status, screen, bar, portrait, leagues: leagues.filter(([id]) => id !== starLeague), teams: clubs, names: positionNames, skills: SKILLS,
    toneList: { ...pitchNames, ...(looks ?? { skin: [], hair: [] }) }, onBack: () => showSaved('players'),
    onSave: player => {
      const error = saveCreated(list => list.some(x => x.id === player.id) ? list.map(x => x.id === player.id ? player : x) : [...list, player], player.id);
      if (!error) showSaved('players', `已儲存${player.name}。`);
      return error;
    } });

  function showStarEditor(team) {
    const slots = new Map();
    const meta = { name: team?.name ?? '', abbr: team?.abbr ?? '', colors: { ...defaultColors, ...team?.colors } };
    let orderedPositions = team?.order?.map(({ pos }) => pos);

    function fillSlots(lineup) {
      slots.clear();
      for (const { pid, pos } of lineup.order) slots.set(pos, pid);
      const pitchers = [lineup.sp, ...lineup.bullpen];
      const rotation = pitchers.filter(pid => playerById.get(pid)?.p?.role === 'SP');
      const relief = pitchers.filter(pid => ['RP', 'CL'].includes(playerById.get(pid)?.p?.role));
      lineup.bench.slice(0, 4).forEach((pid, index) => slots.set(`bench${index}`, pid));
      rotation.slice(0, 5).forEach((pid, index) => slots.set(`sp${index}`, pid));
      relief.slice(0, 7).forEach((pid, index) => slots.set(`rp${index}`, pid));
      orderedPositions = lineup.order.map(({ pos }) => pos);
    }

    let loadError = '';
    if (team) {
      try {
        const lineup = toLineup(team);
        fillSlots(lineup);
        if (validateLineup(lineup).length) loadError = '這份名單不完整，請補上缺少的守位。';
      } catch (error) {
        loadError = /[\u4e00-\u9fff]/.test(error.message) ? error.message : '這份名單不完整，請補上缺少的守位。';
        // Keep existing eligible selections when the player database changes.
        const used = new Set();
        for (const { pid, pos } of team.order ?? []) {
          const player = playerById.get(pid);
          if (player && fieldable(player, pos) && !used.has(pid)) {
            used.add(pid);
            slots.set(pos, pid);
          }
        }
        for (const pid of team.pids) {
          const player = playerById.get(pid);
          if (!player || used.has(pid)) continue;
          const slot = rosterSlots.slice(defense.length).find(item => !slots.has(item.key) && item.accepts(player));
          if (slot) {
            slots.set(slot.key, pid);
            used.add(pid);
          }
        }
      }
    }
    let selected = rosterSlots.find(slot => !slots.has(slot.key)) ?? rosterSlots[0];
    const feedback = status(loadError);
    const roster = el('div', 'mn-roster-groups');
    const heading = el('h2', 'mn-section-heading');
    const save = button('儲存球隊', saveTeam, { className: 'mn-primary' });
    const removePlayer = button('移除所選球員', () => {
      slots.delete(selected.key);
      feedback.textContent = `已清空${selected.label}。`;
      refreshRoster(selected.key);
    });
    const browser = playerBrowser(entries, pools, assignPlayer, {
      getPickState: ({ player }) => {
        if ([...slots.values()].includes(player.id)) return { text: '已入隊', disabled: true };
        if (!selected.accepts(player)) return { text: '守位不符', disabled: true };
        return { text: slots.has(selected.key) ? '替換' : '加入', accessible: `${slots.has(selected.key) ? '替換為' : '加入'}${player.name}` };
      },
    });

    function refreshRoster(focusKey) {
      let focus;
      heading.textContent = `名單 ${slots.size}／25`;
      const columns = [[rosterSlots.slice(0, 9), rosterSlots.slice(9, 13)],
        [rosterSlots.slice(13, 18), rosterSlots.slice(18)]];
      const groupNames = [['先發野手', '板凳'], ['先發輪值', '後援投手']];
      roster.replaceChildren(...columns.map((groups, column) => el('div', 'mn-roster-column', ...groups.map((group, index) =>
        el('section', '', el('h3', '', groupNames[column][index]), ...group.map(slot => {
          const player = playerById.get(slots.get(slot.key));
          const pick = button(el('span', 'mn-slot-content', el('span', '', slot.label), el('strong', '', player?.name ?? '待選')), () => {
            selected = slot;
            refreshRoster(slot.key);
          }, { className: 'mn-slot', pressed: slot === selected });
          if (slot.key === focusKey) focus = pick;
          return pick;
        }))))));
      removePlayer.disabled = !slots.has(selected.key);
      const incomplete = rosterSlots.some(slot => {
        const player = playerById.get(slots.get(slot.key));
        return !player || !slot.accepts(player);
      });
      save.disabled = incomplete;
      browser.refresh();
      focus?.focus();
    }

    function assignPlayer({ player }) {
      sound();
      const previous = selected;
      slots.set(previous.key, player.id);
      feedback.textContent = `${player.name}已加入${previous.label}。`;
      const next = rosterSlots.find((slot, index) => index > rosterSlots.indexOf(previous) && !slots.has(slot.key));
      selected = next ?? rosterSlots.find(slot => !slots.has(slot.key)) ?? previous;
      refreshRoster(selected.key);
    }

    function saveTeam() {
      const name = mine.plain(meta.name, 24);
      const abbr = mine.plain(meta.abbr, 6);
      if (!name || !abbr) {
        feedback.textContent = '請填寫隊名與縮寫。';
        (name ? abbrInput : nameInput).focus();
        return;
      }
      const pids = [...slots.values()];
      const spPid = slots.get('sp0');
      if (!orderedPositions || orderedPositions.length !== 9 || new Set(orderedPositions).size !== 9 ||
          orderedPositions.some(pos => !defense.includes(pos))) {
        const chosen = defense.map(pos => playerById.get(slots.get(pos)));
        orderedPositions = autoLineup({ players: chosen }).order.map(({ pid }) => defense.find(pos => slots.get(pos) === pid));
      }
      const id = team?.id ?? `allstar:${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
      const identity = { id, name, abbr, colors: meta.colors, pids, spPid,
        order: orderedPositions.map(pos => ({ pid: slots.get(pos), pos })) };
      const errors = validateLineup(allStarLineup(identity, playerById));
      if (errors.length) {
        feedback.textContent = errors.join(' ');
        return;
      }
      const put = list => list.some(item => item.id === id) ? list.map(item => item.id === id ? identity : item) : [...list, identity];
      if (writeSaved(put)) showSaved('teams');
      else feedback.textContent = storageError;
    }

    function metadataInput(key, label, limit) {
      const input = el('input', 'mn-input');
      input.value = meta[key];
      input.maxLength = limit;
      input.addEventListener('input', () => { meta[key] = input.value; });
      return [input, field(label, input)];
    }

    const [nameInput, nameField] = metadataInput('name', '隊名', 24);
    const [abbrInput, abbrField] = metadataInput('abbr', '縮寫', 6);
    const colors = [['p', '主色'], ['s', '副色'], ['a', '點綴色']].map(([key, label]) => {
      const input = el('input', 'mn-color');
      input.type = 'color';
      input.value = readColor(meta.colors[key], defaultColors[key]);
      input.addEventListener('input', () => { meta.colors[key] = input.value; });
      return field(label, input);
    });
    const auto = button('自動組隊', () => {
      try {
        fillSlots(autoAllStar(pools, { league: source || null }));
        if (!meta.name) nameInput.value = meta.name = '我的球隊';
        if (!meta.abbr) abbrInput.value = meta.abbr = 'MY';
        selected = rosterSlots[0];
        feedback.textContent = '已排好 25 人名單。';
        refreshRoster();
      } catch (error) { feedback.textContent = error.message; }
    });
    // 保留已經挑好的人，只補空位
    const fill = button('補滿空位', () => {
      const used = new Set(slots.values());
      const pool = entries.filter(({ player, team }) => player.mine || !source || team.league === source).map(({ player }) => player)
        .sort((a, b) => Number(Boolean(b.mine)) - Number(Boolean(a.mine)) || b.ovr - a.ovr);
      let count = 0;
      for (const slot of rosterSlots) {
        if (slots.has(slot.key)) continue;
        const player = pool.find(item => !used.has(item.id) && slot.accepts(item) && !(item.mine && (slot.key.startsWith('bench') ||
          (slot.key !== 'DH' && playerById.get(`${item.id}p`)?.p?.role === 'SP')))); // 二刀流先發投手只能兼任指定打擊
        if (!player) continue;
        slots.set(slot.key, player.id);
        used.add(player.id);
        count++;
      }
      feedback.textContent = count ? `已補上 ${count} 人。` : '沒有空位需要補。';
      refreshRoster();
    });
    let source = '';
    const sourceField = field('補人來源', select([['', '全部聯盟'], ...leagues.filter(([id]) => id !== starLeague)], '', value => { source = value; }));
    const body = el('div', 'mn-star-editor',
      el('div', 'mn-star-meta', nameField, abbrField, ...colors, sourceField, fill, auto),
      el('div', 'mn-star-columns', el('section', 'mn-roster', el('div', 'mn-roster-heading', heading, removePlayer), roster), browser.node));
    refreshRoster();
    screen('stars', team ? '編輯球隊' : '建立球隊', body, el('div', 'mn-footer-row', feedback, save), () => showSaved('teams'), '回我的球隊');
  }

  function showCatalog() {
    let current = entries.reduce((best, entry) => !best || entry.player.ovr > best.player.ovr ? entry : best, null);
    const detail = el('div', 'mn-catalog-detail', playerCard(current));
    const browser = playerBrowser(entries, pools, (entry, button) => {
      sound();
      current = entry;
      detail.replaceChildren(playerCard(entry));
      browser.node.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
    }, { getPickState: entry => ({ pressed: entry === current }) });
    screen('catalog', '球員名鑑', el('div', 'mn-catalog-grid', detail, browser.node));
  }

  function showSkills(back = showHelp, label = '回玩法說明') {
    const list = type => el('ul', '', ...Object.entries(SKILLS).filter(([, s]) => (type.length > 1 ? !!s[type] : s.t === type && !s.dom && !s.spell)).map(([id, s]) => el('li', '', skillIcon(id, s), el('span', 'mn-skill-text', el('strong', '', s.zh + (s.save ? '（救）' : '')), el('span', '', s.d)), el('b', '', `${s.cd} 球`))));
    screen('skills', '45 招特殊能力', el('div', '', el('p', 'mn-skill-how', `時機到了會跳出詢問，${document.documentElement.classList.contains('touch') ? '點「發動」或「先不用」' : '按空白鍵發動、按 S 不用'}。技能隨機抽出，球員自己的專屬技能比較容易抽到。右邊的數字是用完要冷卻幾球；放完一招後，同類技能也要休息 5 球。`), el('div', 'mn-skill-grid', ...[['投手', 'p', '定好準度後詢問，只管這一球'], ['打者', 'b', '打到球的瞬間詢問；標「救」的揮空也會問'], ['守備', 'f', '球打出去後，來得及幫上忙時詢問'], ['領域展開', 'dom', '整座球場變樣，持續 4 位打者，換局就結束。對手也能展開領域來搶，力量大的贏'], ['長效魔法', 'spell', '戴巫師帽的魔法系球員才會。跨局有效，輪到對手發揮的半局會先休息，每隊最多同時兩個']].map(([n, t, d]) => el('section', '', el('h2', '', n), el('p', '', d), list(t))))), null, back, label);
  }

  function showSettings() {
    const box = el('div', 'mn-set'); let tab = 0;
    const paint = () => { const f = document.activeElement?.closest?.('.mn-set') && { ...document.activeElement.dataset }; box.innerHTML = settingsHTML(opts.get(), tab, { touch: document.documentElement.classList.contains('touch') }); if (f) [...box.querySelectorAll('button')].find(b => b.dataset.a === f.a && b.dataset.v === f.v)?.focus({ preventScroll: true }); };
    box.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; sound(); if (b.dataset.a === 'tab') tab = +b.dataset.v; else { const k = b.dataset.a.slice(2); opts.put(k, b.dataset.v); if (k === 'diff') settings.difficulty = b.dataset.v; if (k === 'fielding') settings.fielding = b.dataset.v; } paint(); });
    box.addEventListener('input', e => { const k = e.target.dataset.i; if (k) { e.target.nextElementSibling.textContent = Math.round(e.target.value * 100); opts.put(k.slice(2), e.target.value); } });
    paint(); screen('settings', '設定', box);
  }

  function showHelp() {
    const key = value => el('kbd', '', value);
    const instruction = (keys, text) => el('li', '', el('span', 'mn-help-keys', ...keys.map(key)), el('span', '', text));
    const group = (name, ...items) => el('section', 'mn-help-group', el('h2', '', name), ...items);
    const flow = el('ol', 'mn-help-flow', ...['開始集氣', '定力量', '定準度'].map(text => el('li', '', key('左鍵'), el('span', '', text))));
    screen('help', '玩法說明', el('div', 'mn-help-grid',
      group('投球', el('ul', '', instruction(['1–5', '點選'], '選擇球種'), instruction(['滑鼠'], '移動投球目標'), instruction(['Z', 'X', 'C'], '牽制一壘、二壘、三壘'), instruction(['T'], '教練暫停，投手恢復體力'), instruction(['局間'], '輪到我們守備前，可以直接換下一位投手'), instruction(['壓力'], '壘上有人或體力低，集氣條會變快'), instruction(['紅', '藍'], '打者的熱區與冷區')), flow),
      group('打擊', el('ul', '', instruction(['滑鼠'], '移動球棒'), instruction(['綠', '黃', '紅'], '甜蜜點、普通、打不好的位置'), instruction(['左鍵'], '一般揮擊'),
        instruction(['右鍵'], '強力揮擊'), instruction(['空白鍵'], '接觸打擊'), instruction(['B'], '短打'), instruction(['Q'], '開啟戰術板'))),
      group('跑壘', el('ul', '', instruction(['滾輪上', 'E'], '全部前進'), instruction(['滾輪下', 'R'], '全部回壘'), instruction(['點跑者'], '球飛到外野時會出現跑者小視窗，點頭像就只指揮他'))),
      group('守備', el('ul', '', instruction(['1', '2', '3', '4'], '依序傳一壘、二壘、三壘、本壘'),
        instruction(['空白鍵', 'S'], '出現提示時：飛撲賭一把，或穩穩接'), instruction(['W', 'A', 'S', 'D'], '手動模式移動，空白鍵飛撲'))),
      group('氣勢必殺', el('ul', '', instruction(['G'], '氣勢集滿時發動'), instruction(['投手'], '火焰魔球：更快、更難打'), instruction(['打者'], '必殺打擊：更準、更遠')),
        el('p', 'mn-help-note', '三振、安打、美技與得分都會累積氣勢。可在暫停選單關閉。')),
      group('特殊能力大亂鬥', el('ul', '', instruction(['空白鍵'], '跳出詢問時發動技能，也可以直接點'), instruction(['S'], '這次先不用，或等時間到'), instruction(['對決'], '打者和守備都放招時比力量，輸的招式無效'), instruction(['冷卻'], '用過的招要隔幾球才能再用'), instruction(['專屬'], '球員自己的技能，能力越高越強、冷卻越短'), instruction(['領域'], '整座球場變樣，影響接下來 4 位打者'), instruction(['魔法'], '戴巫師帽的魔法系球員專用，效果會持續好幾位打者')), button('看全部 45 招', () => showSkills(), { className: 'mn-quiet' })),
      Object.assign(group('手機', el('ul', '', instruction(['滑動'], '在畫面任何地方滑動來瞄準'), instruction(['點一下'], '點好球帶附近，準星直接移過去；集氣時點哪裡都算按下'), instruction(['右下按鈕'], '揮棒、投球、飛撲'), instruction(['放開就揮'], '在設定的「手機揮棒」開啟，單手就能打'), instruction(['左側滑動'], '手動守備時移動野手'))), { className: 'mn-help-group mn-help-phone' }),
      group('自製球員與球隊', el('ul', '', instruction(['球員'], '能力、球種、長相、招式都能調，可加入任何球隊'), instruction(['二刀流'], '投球的比賽由他兼任指定打擊'), instruction(['球隊'], '自己取名選色，挑 25 人；空位可一鍵補滿'), instruction(['存檔'], '只存在這台裝置，清除瀏覽資料會一起消失'), instruction(['備份'], '存成檔案，換裝置或傳給朋友都能匯入'))),
      group('球威', el('ul', '', instruction(['S', 'A', 'B', 'C', 'D'], '球種旁的等級。越高越難咬中，打到也飛不遠'), instruction(['體力'], '投手累了球威會下降'))),
      group('裁判與重播判決', el('ul', '', instruction(['空白鍵'], '壘上判決很接近時提出挑戰，看慢動作重播'), instruction(['S'], '接受判決'), instruction(['2 次'], '每隊每場的挑戰次數，改判成功不扣'))),
      group('天氣', el('ul', '', instruction(['風'], '右上角箭頭是風向，順風球飛得遠，逆風會被吹回來'), instruction(['雨', '雪'], '滾地球變慢、彈跳變低'), instruction(['室內'], '城市巨蛋與星光巨蛋不受天氣影響'))),
      group('賽前典禮', el('ul', '', instruction(['空白鍵'], '跳過這一段'), instruction(['V'], '直接開打'), instruction(['設定'], '在「演出」可改成只看對戰，或整個略過'))),
      group('重播與暫停', el('ul', '', instruction(['V'], '跳過重播、慶祝或場間演出'), instruction(['F'], '加快比賽'), instruction(['Esc'], '暫停')))));
  }

  function showResult(result) {
    const { away, home, mvp, highlights = [], box, userSide, onRematch, onMenu } = result;
    const inningCount = Math.max(away.line.length, home.line.length);
    const inningHeaders = Array.from({ length: inningCount }, (_, i) => String(i + 1));
    const head = (team, label) => el('span', 'mn-score-team', el('small', '', label), el('strong', '', team.name));
    const heading = el('div', 'mn-final-score', head(away, '客隊'),
      el('strong', 'mn-final-runs', `${away.runs} : ${home.runs}`), head(home, '主隊'));
    const lineScore = table(['球隊', ...inningHeaders, '得分', '安打', '失誤'], [away, home].map(team =>
      [team.abbr || team.name, ...inningHeaders.map((_, i) => team.line[i]), team.runs, team.hits, team.errors]));
    const report = el('div', 'mn-result-report');
    const boxTeams = el('div', 'mn-segments');
    let boxSide = userSide === 'away' ? 'away' : 'home';

    function showBox(focus = false) {
      let selected;
      boxTeams.replaceChildren(...[['away', away], ['home', home]].map(([side, team]) => {
        const tab = button(team.name, () => { boxSide = side; showBox(true); }, { pressed: boxSide === side });
        if (side === boxSide) selected = tab;
        return tab;
      }));
      const stats = box?.[boxSide];
      const scoreTable = (title, headers, rows, keys) => el('section', 'mn-box-section', el('h3', '', title),
        rows?.length ? el('div', 'mn-table-scroll', table(headers, rows.map(row => keys.map(key => row[key]))))
          : el('p', 'mn-muted', '暫無紀錄'));
      report.replaceChildren(
        scoreTable('打擊成績', ['球員', '守位', '打數', '得分', '安打', '全壘打', '打點', '保送', '三振'], stats?.bat,
          ['name', 'pos', 'ab', 'r', 'h', 'hr', 'rbi', 'bb', 'so']),
        scoreTable('投球成績', ['球員', '局數', '被安打', '失分', '保送', '三振', '用球數'], stats?.pit,
          ['name', 'ip', 'h', 'r', 'bb', 'so', 'pitches']));
      if (focus) selected?.focus();
    }

    const menu = () => { showTitle(); onMenu?.(); };
    const rematch = button('再戰一場', () => {
      if (onRematch) { hide(); onRematch(); }
      else showQuick();
    }, { className: 'mn-primary' });
    function playReplay(play) {
      let left = false;
      const back = () => { if (left) return; left = true; onReplayStop?.(); showResult(result); };
      const returnButton = button('回比賽結果', back);
      mount(el('div', 'mn-replay-view', returnButton), back);
      returnButton.focus({ preventScroll: true });
      Promise.resolve(play()).then(back);
    }
    const replays = el('section', 'mn-replays', el('h2', 'mn-section-heading', '精彩重播'),
      highlights.length ? el('ul', '', ...highlights.map(({ label, play }) =>
        el('li', '', button(label, () => playReplay(play), { className: 'mn-replay', disabled: typeof play !== 'function' }))))
        : el('p', 'mn-muted', '本場沒有重播。'));
    const mvpBlock = mvp ? el('div', 'mn-mvp', el('span', '', '單場 MVP'),
      el('strong', '', mvp.name), el('span', '', mvp.line)) : null;
    showBox();
    screen('result', '比賽結果', el('div', '', heading, el('div', 'mn-table-scroll', lineScore), mvpBlock,
      el('div', 'mn-result-grid', el('section', '', el('h2', 'mn-section-heading', '球員戰績'), boxTeams, report), replays)),
      el('div', 'mn-footer-row mn-result-actions', button('回主選單', menu), rematch), null);
    goBack = menu;
  }

  return { showTitle, hide, showResult };
}
