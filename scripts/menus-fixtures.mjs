export const positions = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];

export function makeTeam(index) {
  const id = `team-${index}`;
  const league = ['CPBL', 'NPB', 'MLB'][index % 3];
  const players = [...positions, 'C', '1B', 'SS', 'CF', ...Array(12).fill('P')].map((pos, i) => {
    const ovr = 40 + (index * 13 + i * 7) % 60;
    const player = {
      id: `${id}-${i}`, name: `測試球員 ${index}·${i}`, en: `Test ${index} ${i}`, num: i,
      pos, alt: pos === 'LF' || pos === 'RF' ? [pos === 'LF' ? 'RF' : 'LF'] : [],
      bats: 'R', throws: 'R', ovr,
      r: { con: ovr, pow: ovr, eye: ovr, spd: ovr, fld: ovr, arm: ovr },
      stat: '.312 28 轟 95 打點',
    };
    if (pos === 'P') player.p = {
      role: i < 18 ? 'SP' : i === 24 ? 'CL' : 'RP', velo: 151,
      ctl: 67, stf: 81, sta: 74, pitches: [{ t: 'FF', q: 88 }, { t: 'SL', q: 74 }],
    };
    return player;
  });
  return {
    id, league, name: `測試聯盟球隊 ${index}`, short: `球隊 ${index}`, abbr: `T${index}`,
    colors: { p: ['#ba4935', '#2a754d', '#325f9f'][index % 3], s: '#eee2bd', a: '#ffad63' }, players,
  };
}
