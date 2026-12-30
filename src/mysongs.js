// 自己的應援音樂：玩家選的音檔只存在這台裝置的瀏覽器裡，不會上傳，也不會包進遊戲
const NAMES = new Map(), RAW = new Map(), BUF = new Map(); let db = null; const MAX = 25 * 1048576;
const open = () => (db ||= new Promise((r, j) => { const q = indexedDB.open('baseball-songs', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); }));
const tx = async (mode, f) => { const d = await open(); return new Promise((r, j) => { const t = d.transaction('s', mode), q = f(t.objectStore('s')); t.oncomplete = () => r(q?.result); t.onerror = t.onabort = () => j(t.error || q?.error); }); };
export const teamKey = p => 'team:' + (p.tid || p.id);
const keyOf = p => (p && NAMES.has(p.id) ? p.id : p && NAMES.has(teamKey(p)) ? teamKey(p) : null);
export const has = k => NAMES.has(k), name = p => NAMES.get(keyOf(p)) || '';
const loaded = (async () => { try { const [ks, vs] = await Promise.all([tx('readonly', s => s.getAllKeys()), tx('readonly', s => s.getAll())]); ks.forEach((k, i) => { NAMES.set(k, vs[i].name); RAW.set(k, vs[i].data); }); } catch { /* 無痕模式或不支援：功能停用，遊戲照常 */ } })();
export const ready = () => loaded;
const dec = (ac, a) => new Promise((r, j) => { const q = ac.decodeAudioData(a.slice(0), r, j); q?.catch?.(() => {}); });
export async function put(ac, key, file) {
  if (file.size > MAX) throw new Error('檔案太大，請選 25 MB 以內的音檔'); const data = await file.arrayBuffer(); let b; try { b = await dec(ac, data); } catch { throw new Error('這個檔案無法播放，請換成 MP3、M4A 或 WAV'); }
  const n = file.name.replace(/\.[^.]+$/, '').slice(0, 40); try { await tx('readwrite', s => s.put({ name: n, data }, key)); } catch { throw new Error('這台裝置的空間不足，沒有存起來'); } NAMES.set(key, n); RAW.set(key, data); BUF.set(key, b);
}
export async function del(key) { NAMES.delete(key); RAW.delete(key); BUF.delete(key); try { await tx('readwrite', s => s.delete(key)); } catch { /* 已經不在 */ } }
// 還沒解碼好就先回傳空的，這一次先用內建應援曲
export function get(ac, p) { const k = keyOf(p); if (!k) return null; if (BUF.has(k)) return BUF.get(k); if (RAW.has(k)) { const a = RAW.get(k); RAW.delete(k); dec(ac, a).then(b => { if (NAMES.has(k)) { BUF.set(k, b); if (BUF.size > 6) { const o = BUF.keys().next().value; if (o !== k) { BUF.delete(o); tx('readonly', s => s.get(o)).then(v => v && RAW.set(o, v.data)).catch(() => {}); } } } }).catch(() => {}); } return null; }
