// 喊聲：很多人的聲音疊成的短音檔（tools/voice 用開源語音模型 Kokoro 產生），用到時才解碼
import DATA from './data/voices.json' with { type: 'json' };
const buf = new Map(), busy = new Map();
export const hasVoice = k => !!DATA[k];
// 去掉編碼器在開頭加的空白，喊聲才會落在拍點上
function trim(ac, b) { const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.02) i++; i = Math.max(0, i - 40); const o = ac.createBuffer(1, Math.max(1, d.length - i), b.sampleRate); o.copyToChannel(d.subarray(i), 0); return o; }
export function load(ac, k, loop) {
  if (buf.has(k) || !DATA[k]) return Promise.resolve(buf.get(k)); if (busy.has(k)) return busy.get(k);
  const s = atob(DATA[k]), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
  const p = new Promise((r, j) => { const q = ac.decodeAudioData(u.buffer, r, j); q?.catch?.(() => {}); }).then(b => { const o = loop ? seamless(ac, b) : trim(ac, b); buf.set(k, o); busy.delete(k); return o; }).catch(() => { busy.delete(k); }); busy.set(k, p); return p;
}
// 觀眾聲循環：頭尾交疊，接起來沒有斷點
function seamless(ac, b) { const d = b.getChannelData(0), sr = b.sampleRate, a = Math.round(sr * 0.1), x = Math.round(sr * 0.5), n = d.length - 2 * a - x, o = ac.createBuffer(1, n, sr), q = o.getChannelData(0); for (let i = 0; i < n; i++) { const k = i / x; q[i] = i < x ? d[a + i] * Math.sqrt(k) + d[a + n + i] * Math.sqrt(1 - k) : d[a + i]; } return o; }
export function voice(ac, k, t, to, g = 1, rate = 1) { const b = buf.get(k); if (!b) { load(ac, k); return 0; } const s = ac.createBufferSource(), a = ac.createGain(); s.buffer = b; s.playbackRate.value = rate; a.gain.value = g; s.connect(a).connect(to); s.start(t); return b.duration / rate; }
export const ready = k => buf.get(k);
