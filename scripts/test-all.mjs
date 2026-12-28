// 平行執行全部回歸測試；任何一項失敗就以非零結束
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const run = n => new Promise(r => { const p = spawn(process.execPath, [fileURLToPath(new URL(`./test-${n}.mjs`, import.meta.url))]); let out = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d)); p.on('close', c => { console.log(`${c === 0 ? '通過' : '失敗'}  ${n}`); if (c) console.log(out.slice(-1500)); r(c === 0); }); });
const ok = await Promise.all(['rules', 'seeds', 'input', 'replay', 'replay2', 'engine2', 'controls', 'menus', 'choices', 'skills', 'weather', 'parks'].map(run)); process.exit(ok.every(Boolean) ? 0 : 1);
