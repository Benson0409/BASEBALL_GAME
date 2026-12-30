const positions = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
const fullDefense = (1 << positions.length) - 1;
const allStarColors = { p: '#173d35', s: '#f4e7c8', a: '#ffad63' };

const rating = player => Number(player.ovr) || 0;
const isPitcher = player => Boolean(player && (player.pos === 'P' || player.p));
const byRating = (a, b) => rating(b) - rating(a);

function canField(player, pos) {
  return Boolean(player && !isPitcher(player) &&
    (pos === 'DH' || player.pos === pos || player.alt?.includes(pos)));
}

// Each bit represents a filled position. Descending updates let each player fill
// at most one slot, while retaining the option to skip them altogether.
const twinId = id => (id.endsWith('p') ? id.slice(0, -1) : `${id}p`); // 二刀流的另一筆資料
function assignHitters(hitters, reserveCount = 0, dhOnly = null) {
  const findCheapest = reserveCount > 0;
  const states = Array((reserveCount + 1) * (fullDefense + 1));
  states[0] = { score: 0 };

  for (const player of hitters) {
    const eligible = positions.reduce((mask, pos, index) =>
      canField(player, pos) && (player.id !== dhOnly || pos === 'DH') ? mask | (1 << index) : mask, 0);
    const overall = rating(player) + (player.mine ? 60 : 0); // 自製球員優先先發
    const glove = player.r?.fld ?? 0;
    const arm = player.r?.arm ?? 0;
    const scores = positions.map(pos => findCheapest ? -overall :
      overall * 2000 + (pos === 'DH' ? 0 : glove + arm / 4 + (player.pos === pos ? 8 : 0)));

    for (let reserves = reserveCount; reserves >= 0; reserves--) {
      const base = reserves * (fullDefense + 1);
      for (let mask = fullDefense; mask >= 0; mask--) {
        const previous = states[base + mask];
        if (!previous) continue;

        if (reserves < reserveCount) {
          const next = base + (fullDefense + 1) + mask;
          const score = previous.score - overall;
          if (!states[next] || score > states[next].score) {
            states[next] = { score, previous, player, pos: null };
          }
        }
        for (let remaining = eligible & ~mask; remaining; remaining &= remaining - 1) {
          const bit = remaining & -remaining;
          const index = 31 - Math.clz32(bit);
          const next = base + (mask | bit);
          const score = previous.score + scores[index];
          if (!states[next] || score > states[next].score) {
            states[next] = { score, previous, player, pos: positions[index] };
          }
        }
      }
    }
  }

  let state = states[states.length - 1];
  if (!state) throw new Error('野手不足，無法排出含指定打擊的完整守位。');
  const starters = [];
  const bench = [];
  while (state.player) {
    if (state.pos) starters.push({ player: state.player, pos: state.pos });
    else bench.push(state.player);
    state = state.previous;
  }
  return { starters, bench };
}

function battingOrder(starters) {
  const remaining = [...starters].sort((a, b) => byRating(a.player, b.player));
  const order = Array(positions.length);
  const priorities = [
    [4, { pow: 5, con: 2, eye: 1 }],
    [3, { con: 4, pow: 3, eye: 2 }],
    [1, { spd: 4, eye: 4, con: 3 }],
    [2, { con: 5, eye: 3, spd: 2 }],
    [5, { pow: 4, con: 3, eye: 1 }],
    [6, { con: 3, pow: 2, eye: 2 }],
    [7, { con: 3, pow: 2, eye: 2 }],
    [9, { spd: 3, eye: 2, con: 1 }],
    [8, { con: 3, pow: 2, eye: 2 }],
  ];
  for (const [slot, weights] of priorities) {
    const score = ({ player }) => Object.entries(weights).reduce((total, [skill, weight]) =>
      total + (player.r?.[skill] ?? rating(player)) * weight, 0);
    const best = remaining.reduce((leader, candidate, index) =>
      score(candidate) > score(remaining[leader]) ? index : leader, 0);
    const [{ player, pos }] = remaining.splice(best, 1);
    order[slot - 1] = { pid: player.id, pos };
  }
  return order;
}

// 先發投手同時在打線裡時只能當指定打擊：能換就直接跟指定打擊對調
export function fixTwin(order, sp, players) {
  const own = order.find(entry => entry.pid === twinId(String(sp)));
  const dh = order.find(entry => entry.pos === 'DH');
  if (own && dh && own !== dh && canField(players[dh.pid], own.pos)) [own.pos, dh.pos] = [dh.pos, own.pos];
}

function buildLineup(team, roster, order, sp) {
  const players = Object.fromEntries(roster.map(player => [player.id, player]));
  fixTwin(order, sp, players);
  const fielding = new Set(order.filter(({ pos }) => pos !== 'DH').map(({ pid }) => twinId(pid)));
  const startingIds = new Set(order.map(({ pid }) => pid));
  return {
    teamId: team.id ?? `allstar:${team.name}`,
    name: team.name,
    abbr: team.abbr,
    colors: team.colors,
    order,
    sp,
    bullpen: roster.filter(player => isPitcher(player) && player.id !== sp && !fielding.has(player.id)).sort(byRating).map(player => player.id),
    bench: roster.filter(player => !isPitcher(player) && !startingIds.has(player.id) && player.id !== twinId(String(sp))).sort(byRating).map(player => player.id),
    players,
  };
}

function bestStarter(roster) {
  return roster.filter(isPitcher).sort((a, b) =>
    Number(Boolean(b.mine && b.p.role === 'SP')) - Number(Boolean(a.mine && a.p.role === 'SP')) ||
    Number(b.p?.role === 'SP') - Number(a.p?.role === 'SP') || byRating(a, b) ||
    (b.p?.sta ?? 0) - (a.p?.sta ?? 0))[0]?.id;
}

export function autoLineup(team) {
  const roster = team.players;
  const hitters = roster.filter(player => !isPitcher(player)).sort(byRating);
  const sp = bestStarter(roster);
  const twin = hitters.find(player => player.id === twinId(String(sp)))?.id;
  const { starters } = assignHitters(hitters, 0, twin);
  return buildLineup(team, roster, battingOrder(starters), sp);
}

export function allStarLineup({ id, name, abbr, colors, pids, spPid, order }, playersById) {
  const roster = [...new Set(pids)].map(pid => playersById instanceof Map
    ? playersById.get(pid) : Object.hasOwn(playersById, pid) ? playersById[pid] : undefined);
  if (roster.some(player => !player)) throw new Error('名單裡有球員已被刪除，請到「自製球員與球隊」編輯這支球隊補上。');
  const team = { id, name, abbr, colors, players: roster };
  if (!order) {
    const lineup = autoLineup(team);
    return spPid == null ? lineup : buildLineup(team, roster, lineup.order, spPid);
  }
  return buildLineup(team, roster, order.map(({ pid, pos }) => ({ pid, pos })), spPid ?? bestStarter(roster));
}

export function validateLineup(lineup) {
  if (!lineup) return ['缺少出賽名單。'];
  const { order, players, sp, bullpen, bench } = lineup;
  const errors = [];
  const seen = new Set();
  const assigned = new Set();
  const getPlayer = pid => players && Object.hasOwn(players, pid) ? players[pid] : undefined;

  function checkPlayer(pid, slot, eligible, requirement) {
    const player = getPlayer(pid);
    if (pid == null || !player) {
      errors.push(`${slot}缺少有效球員。`);
      return;
    }
    const key = String(pid);
    if (seen.has(key)) errors.push(`${player.name}重複出現在名單中。`);
    seen.add(key);
    if (!eligible(player)) errors.push(`${player.name}${requirement}。`);
  }

  if (!Array.isArray(order) || order.length !== 9) errors.push('先發打序必須有九位球員。');
  if (Array.isArray(order)) {
    for (const [index, entry] of order.entries()) {
      const { pid, pos } = entry ?? {};
      const slot = `第 ${index + 1} 棒`;
      if (!positions.includes(pos)) errors.push(`${slot}的守位無效。`);
      else if (assigned.has(pos)) errors.push(`守位 ${pos} 重複。`);
      assigned.add(pos);
      checkPlayer(pid, slot, player => canField(player, pos), `無法擔任 ${pos ?? '指定守位'}`);
    }
  }
  const missing = positions.filter(pos => !assigned.has(pos));
  if (missing.length) errors.push(`缺少守位 ${missing.join('、')}。`);
  checkPlayer(sp, '先發投手', isPitcher, '無法擔任先發投手');
  const both = Array.isArray(order) && order.find(entry => entry && entry.pos !== 'DH' && entry.pid === twinId(String(sp)));
  if (both && getPlayer(both.pid)) errors.push(`${getPlayer(both.pid).name}先發投球時只能擔任指定打擊。`);
  if (!Array.isArray(bullpen)) errors.push('缺少牛棚名單。');
  else bullpen.forEach(pid => checkPlayer(pid, '牛棚', isPitcher, '無法擔任牛棚投手'));
  if (!Array.isArray(bench)) errors.push('缺少板凳名單。');
  else bench.forEach(pid => checkPlayer(pid, '板凳', player => !isPitcher(player), '無法列入野手板凳'));
  return [...new Set(errors)];
}

function fitBudget(groups, pools, budget) {
  let cost = groups.flat().reduce((sum, player) => sum + rating(player), 0);
  if (cost > budget) throw new Error(`完整 25 人陣容至少需要 ${cost} 點能力預算。`);
  const used = new Set(groups.flat().map(player => player.id));
  // Start from the cheapest feasible roster, then spend the remaining points
  // on the largest eligible upgrades that fit the cap.
  while (cost < budget) {
    let upgrade;
    for (const [groupIndex, group] of groups.entries()) {
      for (const [index, player] of group.entries()) {
        const pos = groupIndex === 0 ? positions[index] : null;
        const candidate = pools[groupIndex].find(other => !used.has(other.id) &&
          rating(other) - rating(player) <= budget - cost && (!pos || canField(other, pos)));
        const gain = candidate ? rating(candidate) - rating(player) : 0;
        if (gain > (upgrade?.gain ?? 0)) upgrade = { group, index, player, candidate, gain };
      }
    }
    if (!upgrade) break;
    used.delete(upgrade.player.id);
    used.add(upgrade.candidate.id);
    upgrade.group[upgrade.index] = upgrade.candidate;
    cost += upgrade.gain;
  }
}

export function autoAllStar(teams, { league = null, budget = null } = {}) {
  const candidates = new Map();
  for (const team of teams) {
    if (league != null && team.league !== league) continue;
    for (const player of team.players) {
      if (!candidates.has(player.id)) candidates.set(player.id, player);
    }
  }
  const pool = [...candidates.values()].sort(byRating);
  const hitters = pool.filter(player => !isPitcher(player));
  const starters = pool.filter(player => player.p?.role === 'SP');
  const relievers = pool.filter(player => player.p?.role === 'RP' || player.p?.role === 'CL');
  if (hitters.length < 13 || starters.length < 5 || relievers.length < 7) {
    throw new Error('組隊需要至少 13 位野手、5 位先發投手與 7 位後援投手。');
  }

  let { starters: defense } = assignHitters(hitters);
  const fielders = new Set(defense.map(({ player }) => player.id));
  let bench = hitters.filter(player => !fielders.has(player.id)).slice(0, 4);
  let rotation = starters.slice(0, 5);
  let relief = relievers.slice(0, 7);

  const total = [...defense.map(({ player }) => player), ...bench, ...rotation, ...relief]
    .reduce((sum, player) => sum + rating(player), 0);
  if (budget != null) {
    if (!Number.isFinite(budget) || budget < 0) throw new Error('能力預算必須是非負數。');
    if (total > budget) {
      const cheapest = assignHitters([...hitters].reverse(), 4);
      const byPosition = new Map(cheapest.starters.map(({ player, pos }) => [pos, player]));
      const chosen = positions.map(pos => byPosition.get(pos));
      bench = cheapest.bench;
      rotation = starters.slice(-5);
      relief = relievers.slice(-7);
      fitBudget([chosen, bench, rotation, relief], [hitters, hitters, starters, relievers], budget);
      defense = positions.map((pos, index) => ({ pos, player: chosen[index] }));
    }
  }

  const roster = [...defense.map(({ player }) => player), ...bench, ...rotation, ...relief];
  const team = { name: '全明星隊', abbr: 'AS', colors: { ...allStarColors } };
  return buildLineup(team, roster, battingOrder(defense), bestStarter(rotation));
}
