// 收集公開的真實數據，整理成 data/raw/*-real.json。用法：node scripts/fetch-data.mjs mlb|npb|cpbl
// 網頁會快取在 scratch/web/cache，重跑只抓沒抓過的；同時連線數壓低，不對來源網站造成負擔。
import fs from 'node:fs';
import crypto from 'node:crypto';
const J = f => JSON.parse(fs.readFileSync(f, 'utf8')), CACHE = 'scratch/web/cache/', sleep = ms => new Promise(r => setTimeout(r, ms)); fs.mkdirSync(CACHE, { recursive: true });
async function get(url, gap = 150) {
  const f = CACHE + crypto.createHash('md5').update(url).digest('hex'); if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  for (let i = 0; i < 3; i++) { try { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(40000) }); if (r.status === 404) return ''; if (!r.ok) throw Error(r.status); const t = await r.text(); fs.writeFileSync(f, t); await sleep(gap); return t; } catch (e) { if (i === 2) { console.log('失敗', url, e.message); return ''; } await sleep(1500 * (i + 1)); } }
}
async function pool(list, n, fn) { const q = [...list.entries()], out = []; await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const [i, x] = q.shift(); out[i] = await fn(x, i); } })); return out; }
const csv = t => { const [h, ...rows] = t.replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(l => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m => m[2] ?? m[1])); return rows.map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
const num = v => (v === '' || v == null || isNaN(+v) ? null : +v), r3 = v => (v == null ? null : Math.round(v * 1000) / 1000);
const key = s => String(s).normalize('NFKC').replace(/[#*＊◎\s・.．·]/g, '').replace(/髙/g, '高').replace(/﨑/g, '崎').replace(/濵|濱/g, '浜').replace(/邊|邉/g, '辺').replace(/澤/g, '沢').replace(/齋|齊|斎/g, '斉').replace(/廣/g, '広').replace(/櫻/g, '桜').replace(/嶋|嶌/g, '島').replace(/眞/g, '真').replace(/瀨/g, '瀬');

const run = {
  // ---------- MLB：Statcast 排行榜＋官方九宮格 ----------
  async mlb() {
    const S = 'https://baseballsavant.mlb.com/leaderboard', [arm, oaa, ars, ev, pop] = (await Promise.all([`${S}/arm-strength?type=player&year=2026&minThrows=20&pos=&team=&csv=true`, `${S}/outs_above_average?type=Fielder&startYear=2026&endYear=2026&split=no&team=&range=year&min=10&pos=&roles=&viz=hide&csv=true`, `${S}/pitch-arsenal-stats?type=pitcher&pitchType=&year=2026&team=&min=10&csv=true`, `${S}/statcast?type=batter&year=2026&position=&team=&min=25&csv=true`, `${S}/poptime?year=2026&team=&min2b=1&min3b=0&csv=true`].map(u => get(u)))).map(csv);
    const bat = {}, pit = {}, B = id => (bat[id] ||= {});
    for (const r of arm) B(r.player_id).arm = num(r.arm_overall); for (const r of pop) { const b = B(r.entity_id); b.pop = num(r.pop_2b_sba); b.arm ??= num(r.maxeff_arm_2b_3b_sba); }
    for (const r of oaa) B(r.player_id).oaa = num(r.outs_above_average); for (const r of ev) Object.assign(B(r.player_id), { ev: num(r.avg_hit_speed), max: num(r.max_hit_speed), brl: num(r.brl_percent), la: num(r.avg_hit_angle) });
    for (const r of ars) (pit[r.player_id] ||= {})[r.pitch_type] = { n: num(r.pitches), wh: num(r.whiff_percent), rv: num(r.run_value_per_100), ba: num(r.ba) };
    const ids = [...new Set(J('src/data/teams.json').teams.filter(t => t.league === 'MLB').flatMap(t => t.players).filter(p => !p.p).map(p => p.id.replace(/\D/g, '')))], groups = []; for (let i = 0; i < ids.length; i += 40) groups.push(ids.slice(i, i + 40));
    let z = 0; await pool(groups, 3, async g => { const t = await get(`https://statsapi.mlb.com/api/v1/people?personIds=${g.join(',')}&hydrate=stats(group=%5Bhitting%5D,type=%5BhotColdZones%5D,season=2026)`); for (const p of t ? JSON.parse(t).people : []) { const sp = p.stats?.find(s => s.type.displayName === 'hotColdZones')?.splits || [], q = n => sp.find(s => s.stat.name === n)?.stat.zones.slice(0, 9).map(x => num(x.value)); const avg = q('battingAverage'), slg = q('sluggingPercentage'); if (avg && slg) { B(p.id).z = { avg, slg }; z++; } } }); // 捕手視角，左上到右下
    return { bat, pit, note: `熱區 ${z}/${ids.length}` };
  },
  // ---------- 日職：baseballdata.jp 逐區與球種成績、npb.jp 守備 ----------
  async npb() {
    const T = { giants: 1, swallows: 2, baystars: 3, dragons: 4, tigers: 5, carp: 6, lions: 7, fighters: 8, marines: 9, buffaloes: 11, hawks: 12, eagles: 376 }, raw = J('data/raw/npb.json').teams, D = 'https://baseballdata.jp/', bat = {}, pit = {}; let miss = [];
    const strip = s => s.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(), jobs = [];
    await pool(raw, 4, async t => { const n = T[t.id.slice(4)]; for (const [k, f] of [['B', 'ctop'], ['P', 'cptop']]) { const h = await get(`${D}${n}/${f}.html`), M = new Map([...h.matchAll(new RegExp(`player${k}/(\\d+)\\.html['"]?[^>]*>([^<]+)<`, 'g'))].map(m => [key(m[2]), m[1]])); for (const p of k === 'B' ? t.batters : t.pitchers) { const id = M.get(key(p.name)); if (id) jobs.push([k, t.id, p.name, id]); else miss.push(`${t.id}/${p.name}`); } } });
    await pool(jobs, 5, async ([k, tid, name, id]) => {
      const at = `${tid}/${name}`;
      if (k === 'B') { const h = await get(`${D}playerB/${id}_course.html`), i = h.indexOf('hpb-cnt-tb3'); if (i < 0) return; const rows = h.slice(i, h.indexOf('</table>', i)).split('<tr').slice(1).map(r => r.split('<td').slice(1).map(c => { const m = strip('<' + c).match(/(\d+)-(\d+)\s+([.\d]+)\s+(\d+)本/); return m ? [+m[1], +m[2], +m[4]] : [0, 0, 0]; })); if (rows.length !== 5) return; bat[at] = { z: [1, 2, 3].flatMap(r => [3, 2, 1].map(c => rows[r][c])) }; } // 原表是投手視角，左右翻成捕手視角
      else { const h = await get(`${D}playerP/${id}_4.html`), i = h.indexOf('>球種<'); if (i < 0) return; const tb = h.slice(i, h.indexOf('</table>', i)), P = {}, Z = { ストレート: 'FF', カットボール: 'FC', ツーシーム: 'SI', シュート: 'SI', シンカー: 'SI', チェンジアップ: 'CH', カーブ: 'CU', スライダー: 'SL', フォーク: 'FS', スプリット: 'FS', ナックル: 'KN', スイーパー: 'ST' }; for (const r of tb.split('<tr').slice(1)) { const c = r.replace(/<th/g, '<td').split('<td').slice(1).map(x => strip('<td' + x)); const ty = Z[c[0]]; if (!ty || !(+c[2] > 0)) continue; const o = { n: +c[2], ba: +c[1], wh: parseFloat(c[7]) }; if (!P[ty] || P[ty].n < o.n) P[ty] = o; } if (Object.keys(P).length) pit[at] = P; }
    });
    const fld = {}; for (const l of 'cp') { const h = await get(`https://npb.jp/bis/2026/stats/fld_${l}.html`); fld[l] = strip(h).length; let pos = ''; for (const m of h.matchAll(/<(tr|h\d|caption|div)[^>]*>([\s\S]*?)(?=<(?:tr|h\d|caption|div)|$)/g)) { const s = strip(m[2]), q = s.match(/【?(一塁手|二塁手|三塁手|遊撃手|外野手|捕手)】?/); if (q && s.length < 60) pos = q[1]; const c = m[2].split('<td').slice(1).map(x => strip('<' + x)); if (c.length >= 7) (fld.rows ||= []).push([pos, ...c]); } }
    return { bat, pit, fld: fld.rows, note: `打者 ${Object.keys(bat).length} 投手 ${Object.keys(pit).length} 對不到 ${miss.length}：${miss.slice(0, 30).join('、')}` };
  },
  // ---------- 中職：stats.cpbl.com.tw 進階數據（TrackMan 逐球） ----------
  async cpbl() {
    const rsc = h => [...h.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)<\/script>/g)].map(m => JSON.parse(`"${m[1]}"`)).join(''), U = 'https://stats.cpbl.com.tw/', all = rsc(await get(U + 'rankings?tab=pitch-type-speed')), raw = J('data/raw/cpbl.json').teams, bat = {}, pit = {}, miss = [];
    const boards = []; for (const m of all.matchAll(/"leaderboard":\[/g)) { let i = m.index + 14, d = 0, j = i; for (; j < all.length; j++) { const c = all[j]; if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') { if (!--d) break; } } try { boards.push(JSON.parse(all.slice(i, j + 1))); } catch {} }
    const find = f => boards.find(b => b[0] && f in b[0] ), spd = boards.filter(b => b[0]?.kphMax !== undefined).flat(), pr = find('wobaPr') || [], hit = find('evAvg') || [], N = new Map(raw.flatMap(t => [...t.batters, ...t.pitchers]).map(p => [key(p.name), p]));
    for (const r of spd) { const n = key(r.player.name); if (!N.has(n)) continue; const o = ((pit[n] ||= { side: r.throws }), r.pitchType); if (o && (!pit[n][o] || pit[n][o].n < r.pitches)) pit[n][o] = { n: r.pitches, v: r3(r.kph), max: r3(r.kphMax), spin: Math.round(r.spinRate) }; }
    const id = new Map([...pr, ...hit].map(r => [key(r.player.name), r.player.acnt])); for (const r of pr) if (N.has(key(r.player.name))) bat[key(r.player.name)] = { pa: r.pa, ev: r3(r.ev), max: r3(r.maxEv), brl: r3(r.brlp), hard: r3(r.hardHitp), k: r3(r.kp), bb: r3(r.bbp), wh: r3(r.whiffp), ch: r3(r.chasep) };
    const side = { R: [], L: [] }, thr = new Map(raw.flatMap(t => t.pitchers).map(p => [key(p.name), p.throws]));
    // 逐球紀錄：打者頁與投手頁都讀，依打者歸戶並去除重複（季末在二軍的打者，自己的頁面沒有一軍紀錄，但投手頁有）
    for (const r of [...spd]) if (N.has(key(r.player.name))) id.set(key(r.player.name), r.player.acnt);
    const Z = new Map(), seen = new Set(), g = (o, k) => o.match(new RegExp(`"${k}":"?([^",}]*)`))?.[1];
    await pool(raw.flatMap(t => [...t.batters, ...t.pitchers]), 3, async p => {
      const a = id.get(key(p.name)); if (!a) { miss.push(p.name); return; } const s = rsc(await get(U + 'players/' + a, 350)), i0 = s.indexOf('"isBall"'); if (i0 < 0) return;
      for (const o of s.slice(i0 - 20).split('{"year"')) {
        if (!o.includes('"plateLocSide"')) continue; const n = key(g(o, 'hitterName') || ''), pn = key(g(o, 'pitcherName') || ''); if (!N.has(n)) continue; const uid = `${g(o, 'gameSno')}|${pn}|${n}|${g(o, 'pitchCnt')}|${g(o, 'inningSeq')}`; if (seen.has(uid)) continue; seen.add(uid);
        const T = thr.get(pn); if (T) side[T].push(+g(o, 'relSide')); const x = -g(o, 'plateLocSide'), y = +g(o, 'plateLocHeight'), act = g(o, 'battingActionName') || '', call = g(o, 'pitchCall') || '', play = call === 'InPlay', so = /^Strike/.test(call) && act === '三振' && g(o, 'strikeCnt') === '2';
        if ((!play && !so) || /犧/.test(act) || Math.abs(x) > 0.32 || y < 0.38 || y > 1.17) continue; // 只算好球帶與邊緣
        const c = x < -0.085 ? 0 : x > 0.085 ? 2 : 1, r = y > 0.88 ? 0 : y < 0.65 ? 2 : 1, z = Z.get(n) || Z.set(n, Array.from({ length: 9 }, () => [0, 0, 0])).get(n), q = z[r * 3 + c]; q[0]++; if (play && /安$|全打/.test(act)) { q[1]++; if (/全打/.test(act)) q[2]++; }
      }
    });
    for (const [n, z] of Z) if (z.reduce((a, q) => a + q[0], 0) >= 25) (bat[n] ||= {}).z = z;
    const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1); return { bat, pit, note: `打者 ${Object.keys(bat).length}（熱區 ${Object.values(bat).filter(b => b.z).length}）投手 ${Object.keys(pit).length} 出手側平均 右投 ${mean(side.R).toFixed(2)} 左投 ${mean(side.L).toFixed(2)} 找不到 ${miss.length}：${miss.join('、')}` };
  },
};
const k = process.argv[2]; if (!run[k]) { console.log('用法：node scripts/fetch-data.mjs mlb|npb|cpbl'); process.exit(1); }
const t0 = Date.now(), { note, ...d } = await run[k](); fs.writeFileSync(`data/raw/${k}-real.json`, JSON.stringify({ season: 2026, fetched: new Date().toISOString().slice(0, 10), ...d })); console.log(k, note, `${Math.round((Date.now() - t0) / 1000)}s`);
