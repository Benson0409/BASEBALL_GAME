// 選單回歸測試（需要 Chrome 或 Edge）
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scratch = dirname(fileURLToPath(import.meta.url));
const browser = process.env.MENUS_TEST_BROWSER ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync);
assert(browser, 'Set MENUS_TEST_BROWSER to a Chromium executable.');
const moduleURL = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [menus, lineup, fixture] = await Promise.all([
  read('../src/ui/menus.js'), read('../src/ui/lineup.js'), read('./menus-fixtures.mjs'),
]);

async function reproduce(menusURL, fixtureURL, selected) {
  const { makeTeam } = await import(fixtureURL);
  const teams = Array.from({ length: 6 }, (_, i) => makeTeam(i));
  const key = 'bb.allstar.v1';
  const report = document.querySelector('output');
  const check = (condition, detail) => { if (!condition) throw new Error(detail); };
  const readSaved = () => JSON.parse(localStorage.getItem(key) ?? '[]');

  async function openMenu({ blockStorage = false } = {}) {
    const frame = document.createElement('iframe');
    const ready = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
    frame.srcdoc = '<!doctype html><main></main>';
    document.body.append(frame);
    await ready;
    const { createMenus } = await frame.contentWindow.eval(`import(${JSON.stringify(menusURL)})`);
    const doc = frame.contentDocument;
    if (blockStorage) Object.defineProperty(frame.contentWindow, 'localStorage', {
      get() { throw new DOMException('Storage blocked', 'SecurityError'); },
    });
    const errors = [];
    frame.contentWindow.addEventListener('error', event => errors.push(event.message));
    let match;
    const menu = createMenus(doc.querySelector('main'), { teams, onStart: config => { match = config; } });
    menu.showTitle();
    const button = name => [...doc.querySelectorAll('button')].find(node => node.textContent.trim() === name);
    const click = name => {
      const node = button(name);
      check(node && !node.disabled, `Cannot click ${name}`);
      node.click();
    };
    const input = (label, value) => {
      const node = [...doc.querySelectorAll('label')].find(node => node.firstChild.textContent === label).querySelector('input');
      node.value = value;
      node.dispatchEvent(new frame.contentWindow.Event('input', { bubbles: true }));
    };
    return { frame, doc, errors, click, input, button, get match() { return match; } };
  }

  function openTeams(view) {
    view.click('自製球員與球隊');
    [...view.doc.querySelectorAll('.mk-hub button')].find(b => b.textContent.startsWith('球隊')).click();
  }
  function saveTeam(view, name) {
    openTeams(view);
    view.click('建立球隊');
    view.click('自動組隊');
    view.input('隊名', name);
    view.click('儲存球隊');
    check(view.doc.querySelector('.mn-saved'), 'Editor did not show the saved-team list');
  }

  const cases = {
    async backup() {
      localStorage.clear();
      const pkey = 'bb.mine.v1', snap = () => JSON.stringify([localStorage.getItem(pkey), localStorage.getItem(key)]);
      const view = await openMenu();
      const open = v => { v.click('自製球員與球隊'); v.click('備份與匯入'); };
      open(view);
      check(view.button('存成檔案').disabled, 'Nothing to back up yet');
      view.click('回球員與球隊');
      view.click('製作球員'); view.input('名字', '備份王'); view.click('儲存球員'); view.click('回主選單');
      openTeams(view); view.click('建立球隊'); view.click('補滿空位'); view.input('隊名', '備份隊'); view.input('縮寫', 'BK'); view.click('儲存球隊');
      const original = snap();
      view.click('備份與匯入');
      let blob, name;
      const win = view.frame.contentWindow;
      win.URL.createObjectURL = file => { blob = file; return 'blob:test'; };
      win.HTMLAnchorElement.prototype.click = function () { name = this.download; };
      view.click('存成檔案');
      check(blob && /^棒球大亂鬥備份-\d{4}-\d\d-\d\d\.txt$/.test(name), 'Backup file is wrong: ' + name);
      const text = await blob.text();
      const choose = async (v, body) => {
        const w = v.frame.contentWindow, data = new w.DataTransfer(), input = v.doc.querySelector('input[type=file]');
        data.items.add(new w.File([body], 'a.txt', { type: 'text/plain' }));
        v.doc.querySelector('.mn-status').textContent = ''; input.files = data.files; input.dispatchEvent(new w.Event('change'));
        for (let i = 0; i < 200 && !v.doc.querySelector('.mn-import') && !v.doc.querySelector('.mn-status').textContent; i++) await new Promise(resolve => setTimeout(resolve, 10));
      };
      const message = v => v.doc.querySelector('.mn-status').textContent;
      localStorage.clear();
      const next = await openMenu();
      open(next);
      for (const [bad, want] of [['', '讀不懂'], ['{oops', '讀不懂'], ['[]', '這不是'], ['{"app":"BASEBALL_GAME","kind":"mine","v":2,"players":[],"teams":[]}', '較新的版本'], ['{"app":"BASEBALL_GAME","kind":"mine","v":1,"players":[null],"teams":[7]}', '沒有可以匯入'], ['x'.repeat(3000001), '太大']]) {
        await choose(next, bad);
        check(message(next).includes(want), `Bad file message: ${message(next)}`);
      }
      check(localStorage.length === 0, 'A bad file must not write anything');
      await choose(next, '\uFEFF' + text);
      check(next.doc.querySelectorAll('.mk-in.is-new').length === 2, 'Preview should list one player and one team');
      check(localStorage.length === 0, 'Preview must not write anything');
      next.click('全部加入');
      check(snap() === original, 'Restored data differs: ' + snap() + original);
      check(message(next).includes('1 位球員、1 支球隊'), message(next));
      next.click('備份與匯入'); await choose(next, text);
      check(next.doc.querySelectorAll('.is-same').length === 2 && !next.button('全部加入'), 'Same data must not be added twice');
      next.click('取消');
      const changed = JSON.parse(localStorage.getItem(pkey)); changed[0].num = 77 === changed[0].num ? 78 : 77; changed.push({ ...changed[0], id: 'mine-other0', name: '留下來' }); localStorage.setItem(pkey, JSON.stringify(changed));
      const third = await openMenu(); open(third); await choose(third, text);
      check(third.doc.querySelectorAll('.is-diff').length === 1 && !third.button('只加新的'), 'One player should differ');
      const put = third.frame.contentWindow.Storage.prototype, real = put.setItem, held = snap(); let writes = 0;
      put.setItem = function (...a) { if (++writes === 2) throw new Error('full'); return real.apply(this, a); };
      third.click('全部用備份的'); put.setItem = real;
      check(snap() === held && message(third).includes('沒有匯入'), 'A failed import must be undone');
      third.click('全部用備份的');
      const after = JSON.parse(localStorage.getItem(pkey));
      check(after.length === 2 && after[0].num === JSON.parse(text).players[0].num && after[1].name === '留下來', 'Overwrite should only replace the same player');
      check(![view, next, third].some(v => v.errors.length), 'Unexpected browser error');
      localStorage.clear();
      return { file: name, restored: true };
    },
    async 'custom-player'() {
      localStorage.removeItem('bb.mine.v1');
      const view = await openMenu();
      view.click('自製球員與球隊');
      view.click('製作球員');
      view.click('儲存球員');
      check(view.doc.body.textContent.includes('請先幫球員取名字'), 'A nameless player must be refused');
      view.input('名字', '二刀測試');
      view.click('二刀流');
      const pick = (label, text) => {
        view.doc.querySelector(`.mn-select[aria-label^="${label}"]`).click();
        [...view.doc.querySelectorAll('.mn-pick-item')].find(item => item.textContent.startsWith(text)).click();
      };
      pick('所屬', '中職');
      for (const [page, preset] of [['打擊守備', '球星'], ['投球', '王牌']]) { view.click(page); view.click(preset); }
      view.click('長相'); view.click('隨機長相'); view.click('技能');
      view.click('儲存球員');
      const [made] = JSON.parse(localStorage.getItem('bb.mine.v1'));
      check(made.name === '二刀測試' && made.kind === 't' && made.team === 'team-0' && made.r.con === 88 && made.p.velo === 156, 'Saved player is wrong: ' + JSON.stringify(made));
      localStorage.setItem('bb.mine.v1', JSON.stringify([made, null, { name: '壞資料', r: 5, p: { pitches: 'x' }, body: null }]));
      const reload = await openMenu();
      reload.click('自製球員與球隊');
      check(reload.doc.querySelectorAll('.mn-saved-row').length === 2, 'Both players should be listed after a reload');
      reload.click('回主選單');
      reload.click('快速比賽');
      reload.click('確認先發名單');
      reload.click('開打');
      const side = [reload.match.away, reload.match.home].find(team => team.players[made.id]);
      check(side && side.sp === made.id + 'p' && side.order.find(e => e.pid === made.id)?.pos === 'DH', 'Two-way player should start on the mound and bat as DH');
      openTeams(await openMenu());
      const maker = await openMenu();
      openTeams(maker);
      maker.click('建立球隊');
      maker.click('補滿空位');
      maker.input('隊名', '自創隊');
      maker.input('縮寫', 'ME');
      maker.click('儲存球隊');
      const team = readSaved().at(-1);
      check(team.name === '自創隊' && team.pids.length === 25 && team.pids.includes(made.id), 'Own team should include the custom player');
      maker.click('球員　2') ?? 0;
      [...maker.doc.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === '刪除二刀測試').click();
      maker.click('確認刪除');
      check(JSON.parse(localStorage.getItem('bb.mine.v1')).length === 1, 'Delete failed');
      openTeams(await openMenu());
      check(!view.errors.length && !reload.errors.length && !maker.errors.length, 'Unexpected browser error ' + [view, reload, maker].flatMap(v => v.errors).join());
      localStorage.clear();
      return { created: made.name, starts: 'P + DH', ownTeam: team.pids.length };
    },
    async 'menu-controls'() {
      localStorage.setItem(key, '{invalid json');
      const original = await openMenu();
      openTeams(original);
      check(original.doc.body.textContent.includes('目前無法讀取本機儲存的球隊'), 'Invalid JSON was not handled');
      original.click('回主選單');
      saveTeam(original, '鏡像對戰');
      original.click('回主選單');
      original.click('快速比賽');
      for (const side of ['客隊', '主隊']) {
        original.doc.querySelector(`.mn-select[aria-label^="${side}聯盟"]`).click();
        [...original.doc.querySelectorAll('.mn-pick-item')].find(item => item.textContent.startsWith('我的球隊')).click();
      }
      original.click('確認先發名單');
      original.click('開打');
      const { away, home } = original.match;
      check(away.name === '鏡像對戰' && home.name === '鏡像對戰' && away.order !== home.order &&
        away.order.every((entry, i) => entry.pid === home.order[i].pid), 'Both sides should get independent orders');

      const blocked = await openMenu({ blockStorage: true });
      openTeams(blocked);
      blocked.click('建立球隊');
      blocked.click('自動組隊');
      blocked.click('移除所選球員');
      check(blocked.button('儲存球隊').disabled, 'Missing position should disable save');
      blocked.click('自動組隊');
      blocked.click('儲存球隊');
      check(blocked.doc.querySelector('.mn-stars') && blocked.doc.body.textContent.includes('無法寫入本機儲存空間'),
        'With storage off, the editor should keep the roster and show the failure');
      check(!original.errors.length && !blocked.errors.length, 'Unexpected browser error');
      return 'Invalid JSON, blocked storage, missing position and mirror rosters OK';
    },
    async 'corrupt-order'() {
      localStorage.removeItem(key);
      const original = await openMenu();
      saveTeam(original, '可用名單');
      const saved = readSaved();
      check(saved.length === 1 && saved[0].order.length === 9, 'Need a real saved roster');
      saved[0].order[0] = null;
      localStorage.setItem(key, JSON.stringify(saved));
      const reload = await openMenu();
      openTeams(reload);
      reload.click('編輯');
      check(reload.doc.querySelector('.mn-stars') && !reload.errors.length, 'Editor should open: ' + reload.errors.join());
      check(/不完整|缺少/.test(reload.doc.body.textContent), 'No repair hint');
      return { editorOpen: true };
    },
    async 'stale-save'() {
      localStorage.removeItem(key);
      const a = await openMenu();
      const b = await openMenu();
      let change;
      b.frame.contentWindow.addEventListener('storage', event => { if (event.key === key) change = event.newValue; });
      saveTeam(a, '甲隊');
      check(readSaved().map(t => t.name).join() === '甲隊', 'First save failed');
      for (let i = 0; !change && i < 40; i++) await new Promise(resolve => setTimeout(resolve, 20));
      check(change && JSON.parse(change)[0].name === '甲隊', 'Second page did not receive the storage event');
      saveTeam(b, '乙隊');
      const names = readSaved().map(t => t.name);
      check(names.join() === '甲隊,乙隊', `Both should survive, got ${names}`);
      return { firstSave: '甲隊', secondSave: '乙隊', persisted: names };
    },
  };

  try {
    for (const name of selected.length ? selected : ['corrupt-order', 'stale-save', 'menu-controls', 'custom-player', 'backup']) {
      report.textContent += `${name} ${JSON.stringify(await cases[name]())}\n`;
    }
    report.dataset.status = 'reproduced';
  } catch (error) {
    report.textContent += error.stack;
    report.dataset.status = 'failed';
  }
}

const skillsURL = moduleURL(await read('../src/engine/skills.js'));
const mineURL = moduleURL(await read('../src/ui/mine.js'));
const menusURL = moduleURL(menus.replace('./mine.js', mineURL).replace('./backup.js', moduleURL((await read('../src/ui/backup.js')).replace('./mine.js', mineURL))).replace('./maker.js', moduleURL((await read('../src/ui/maker.js')).replace('./mine.js', mineURL))).replace("import './menus.css';", '').replace('./picker.js', moduleURL((await read('../src/ui/picker.js')).replace('../screen.js', moduleURL(await read('../src/screen.js'))))).replace('./lineup.js', moduleURL(lineup)).replace('./settings.js', moduleURL(await read('../src/ui/settings.js'))).replace('../engine/weather.js', moduleURL(await read('../src/engine/weather.js'))).replace('../engine/skills.js', skillsURL).replace('./skill-icons.js', moduleURL(await read('../src/ui/skill-icons.js'))).replace('../engine/signature.js', moduleURL((await read('../src/engine/signature.js')).replace('./skills.js', skillsURL))));
const html = `<!doctype html><meta charset="utf-8"><output></output><script type="module">
await (${reproduce})(${JSON.stringify(menusURL)}, ${JSON.stringify(moduleURL(fixture))}, ${JSON.stringify(process.argv.slice(2))});
</script>`;
const dir = await mkdtemp(join(scratch, 'review2-browser-'));
try {
  const file = join(dir, 'index.html');
  await writeFile(file, html);
  const run = spawnSync(browser, [
    '--headless', '--mute-audio', '--disable-gpu', '--disable-background-networking', '--no-first-run', '--no-sandbox',
    `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=20000', '--dump-dom', pathToFileURL(file).href,
  ], { encoding: 'utf8', timeout: 25000, windowsHide: true, maxBuffer: 2_000_000 });
  assert.ifError(run.error);
  const result = run.stdout?.match(/<output[^>]*>[\s\S]*?<\/output>/)?.[0] ?? run.stderr;
  assert.match(result, /data-status="reproduced"/);
  console.log(result.replace(/<\/?output[^>]*>/g, '').trim());
} finally {
  assert.equal(dirname(dir), scratch);
  assert.match(dir.slice(scratch.length + 1), /^review2-browser-[a-z\d]+$/i);
  await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
}
