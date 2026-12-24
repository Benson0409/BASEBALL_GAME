// 把 Blender Lab 的 MCP 外掛（本機連線）接給 Codex 等 MCP 用戶端。只連 127.0.0.1。
// 先執行 blender --online-mode -b --command blender_mcp --port 9876，再由用戶端啟動本程式。
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
const PORT = +(process.env.BLENDER_MCP_PORT || 9876), LIMIT = 10 * 60e3;
const run = code => new Promise((ok, no) => {
  const s = net.connect(PORT, '127.0.0.1'), L = []; s.setTimeout(LIMIT, () => s.destroy(new Error('Blender 逾時')));
  s.on('connect', () => s.write(JSON.stringify({ type: 'execute', code, strict_json: false }) + '\0')); s.on('data', d => { L.push(d); if (d.includes(0)) s.end(); }); s.on('error', no);
  s.on('close', () => { const t = Buffer.concat(L).toString('utf8').split('\0')[0]; try { ok(JSON.parse(t)); } catch { no(new Error('Blender 沒有回應，請確認外掛已啟動')); } });
});
const TOOLS = [
  { name: 'blender_run', description: '在開啟中的 Blender 執行 Python（bpy）。場景會保留到下一次呼叫。把要回傳的資料放進變數 result，或用 print。', inputSchema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] } },
  { name: 'blender_render', description: '用目前場景的相機算一張圖並回傳，用來檢查造型。size 為邊長像素。', inputSchema: { type: 'object', properties: { size: { type: 'integer', minimum: 64, maximum: 1024 } } } },
];
const call = async (name, a) => {
  if (name === 'blender_run') { const r = await run(String(a.code)); return { content: [{ type: 'text', text: JSON.stringify(r).slice(0, 60000) }], isError: r.status !== 'ok' }; }
  if (name === 'blender_render') {
    const f = path.join(os.tmpdir(), `blender-mcp-${process.pid}.png`), n = Math.max(64, Math.min(1024, a.size | 0 || 512));
    const r = await run(`import bpy\ns=bpy.context.scene\nk=(s.render.resolution_x,s.render.resolution_y,s.render.resolution_percentage,s.render.filepath,s.render.image_settings.file_format)\ntry:\n    s.render.resolution_x=s.render.resolution_y=${n}; s.render.resolution_percentage=100; s.render.image_settings.file_format='PNG'; s.render.filepath=${JSON.stringify(f)}\n    bpy.ops.render.render(write_still=True)\nfinally:\n    s.render.resolution_x,s.render.resolution_y,s.render.resolution_percentage,s.render.filepath,s.render.image_settings.file_format=k\nresult={'ok':True}`);
    if (r.status !== 'ok') return { content: [{ type: 'text', text: JSON.stringify(r) }], isError: true };
    const data = fs.readFileSync(f).toString('base64'); fs.rmSync(f); return { content: [{ type: 'image', data, mimeType: 'image/png' }] };
  }
  throw new Error('沒有這個工具');
};
const send = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
readline.createInterface({ input: process.stdin }).on('line', async l => {
  let q; try { q = JSON.parse(l); } catch { return; } if (q.id === undefined) return;
  if (q.method === 'initialize') send({ id: q.id, result: { protocolVersion: q.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'blender', version: '1.0.0' } } });
  else if (q.method === 'tools/list') send({ id: q.id, result: { tools: TOOLS } }); else if (q.method === 'ping') send({ id: q.id, result: {} });
  else if (q.method === 'tools/call') { try { send({ id: q.id, result: await call(q.params.name, q.params.arguments || {}) }); } catch (e) { send({ id: q.id, result: { content: [{ type: 'text', text: e.message }], isError: true } }); } }
  else send({ id: q.id, error: { code: -32601, message: 'method not found' } });
});
