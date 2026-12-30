// 把 make.py 產生的音檔打包進遊戲
import fs from 'node:fs'; const dir = 'scratch/voice/out', out = {}; for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.mp3') && !f.startsWith('t_')).sort()) out[f.slice(0, -4)] = fs.readFileSync(`${dir}/${f}`).toString('base64');
fs.writeFileSync('src/data/voices.json', JSON.stringify(out)); console.log(Object.keys(out).length, '段', Math.round(fs.statSync('src/data/voices.json').size / 1024), 'KB');
