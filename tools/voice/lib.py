# 用開源語音模型 Kokoro（Apache 2.0）做出喊聲：很多人各唸一次，對齊後疊在一起，再加上球場殘響
import os, re, numpy as np, json, warnings; warnings.filterwarnings('ignore')
from kokoro_onnx import Kokoro
from scipy.signal import fftconvolve, butter, sosfilt, resample_poly
SR = 24000; HERE = os.environ.get('VOICE_DIR', 'scratch/voice')
_m = {}
def K(path, *a, **k):
    import onnxruntime as ort; o = ort.SessionOptions(); o.intra_op_num_threads = 3; return Kokoro.from_session(ort.InferenceSession(path, o, providers=['CPUExecutionProvider']), *a, **k)
def model(lang):
    k = 'zh' if lang == 'zh' else 'v1'
    if k not in _m: _m[k] = K(f'{HERE}/kokoro-v1.1-zh.onnx', f'{HERE}/voices-v1.1-zh.bin', vocab_config=f'{HERE}/config.json') if k == 'zh' else K(f'{HERE}/kokoro-v1.0.onnx', f'{HERE}/voices-v1.0.bin')
    return _m[k]
_g = {}
def phon(text, lang):
    if lang not in _g:
        if lang == 'zh':
            from misaki import zh; _g[lang] = zh.ZHG2P(version='1.1')
        elif lang == 'ja':
            from misaki import ja; _g[lang] = ja.JAG2P()
        else: _g[lang] = None
    return _g[lang](text)[0] if _g[lang] else None
def voices(lang):
    v = model(lang).get_voices()
    if lang == 'zh': return [x for x in v if re.match(r'z[fm]_\d', x)]
    return [x for x in v if x.startswith('j')] if lang == 'ja' else [x for x in v if x[:2] in ('am', 'af', 'bm')]
def trim(a, th=0.02):
    e = np.abs(a) > th * np.abs(a).max(); i = np.flatnonzero(e); return a[max(0, i[0] - 60):i[-1] + 500] if len(i) else a
def say(text, voice, speed=1.0, lang='zh'):
    p = phon(text, lang)
    a, _ = model(lang).create(p, voice=voice, speed=speed, is_phonemes=True) if p else model(lang).create(text, voice=voice, speed=speed, lang='en-us')
    return trim(np.asarray(a, dtype=np.float32))
def fit(a, n, tm=None):
    # WSOLA：只改長短、不改音高；tm 是「輸出位置→原聲位置」的對照（逐字對齊用）
    if tm is None and abs(len(a) - n) < 60: return a
    W = 720; H = W // 2; w = np.hanning(W + 1)[:W]; r = (len(a) - W) / max(1, n - W); out = np.zeros(n + W); nrm = np.zeros(n + W) + 1e-6; prev = None; S = 260; N = len(a); a = np.pad(a, (S, W + S))
    for o in range(0, max(1, n - H), H):
        c = int(min(max(0, tm(o) if tm else o * r), max(0, N - W // 2))) + S
        if prev is not None:
            t = a[prev + H:prev + H + W]; lo = max(0, c - S); seg = a[lo:c + S + W]
            if len(seg) > len(t) == W: c = lo + int(np.argmax(np.correlate(seg, t, 'valid')))
        s = a[c:c + W]
        if len(s) < W: break
        out[o:o + W] += s * w; nrm[o:o + W] += w; prev = c
    return (out / nrm)[:n].astype(np.float32)
# 找出兩段語音每個字對應的時間，讓每個人在同一瞬間喊同一個字
HOP = 240
def feat(a):
    n = 1024; w = np.hanning(n); a = np.pad(a, (n // 2, n)); F = np.array([np.abs(np.fft.rfft(a[i:i + n] * w)) ** 2 for i in range(0, len(a) - n, HOP)]); f = np.fft.rfftfreq(n, 1 / SR); e = 150 * (6500 / 150) ** (np.arange(25) / 24)
    M = np.array([np.clip(np.minimum((f - e[k]) / (e[k + 1] - e[k]), (e[k + 2] - f) / (e[k + 2] - e[k + 1])), 0, None) for k in range(23)]); L = np.log(F @ M.T + 1e-5); L -= L.max(); L = np.maximum(L, -9); D = np.array([np.cos(np.pi * q * (np.arange(23) + .5) / 23) for q in range(12)]); C = L @ D.T; C[:, 0] *= .6; return C / (C.std(0) + 1e-6)
def align(a, ref):
    X, Y = feat(ref), feat(a); n, m = len(X), len(Y); d = np.sqrt(((X[:, None] - Y[None]) ** 2).sum(-1)); C = np.full((n + 1, m + 1), 1e9); C[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(1, m + 1): C[i, j] = d[i - 1, j - 1] + min(C[i - 1, j - 1], C[i - 1, j] + 1, C[i, j - 1] + 1)
    i, j = n, m; P = []
    while i > 0 and j > 0: P.append((i - 1, j - 1)); k = int(np.argmin((C[i - 1, j - 1], C[i - 1, j], C[i, j - 1]))); i -= k != 2; j -= k != 1
    P = np.array(P[::-1]); q = np.array([P[P[:, 0] == t, 1].mean() for t in range(n)]); q = np.convolve(np.pad(q, 3, 'edge'), np.ones(7) / 7, 'valid'); return fit(a, len(ref), lambda o: np.interp(o / HOP, np.arange(n), q) * HOP)
def pitch(a, k):
    q = 100; return resample_poly(a, q, int(round(q * k))).astype(np.float32)
rng = np.random.default_rng(7)
def bp(a, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), a)
def ir(sec, wet, lp=3800):
    n = int(sec * SR); t = np.arange(n) / SR; h = rng.standard_normal(n) * np.exp(-6.2 * t / sec) * np.minimum(1, t / 0.012); h = sosfilt(butter(1, lp, 'low', fs=SR, output='sos'), h); h /= np.sqrt((h * h).sum()); h *= wet; h[0] += 1; return h
def norm(a, pk=0.9): return a / (np.abs(a).max() + 1e-9) * pk
def fades(a, o=0.03):
    n = int(o * SR); a = a.copy(); a[-n:] *= np.linspace(1, 0, n); return a
# 一群人齊喊。sec 是整句長度（對齊節拍用）；帶頭的人最清楚，其他人對齊他
def crowd(text, sec, lang='zh', n=14, up=1.08, tail=0.28, spread=0.007):
    vs = voices(lang); lead = [x for x in vs if x[1] == 'm'] or vs; k = rng.permutation(len(vs)); T = int(sec * SR); ref = None; out = np.zeros(T + int((tail + 0.1) * SR))
    for i in range(n):
        v = lead[int(rng.integers(len(lead)))] if i == 0 else vs[k[i % len(k)]]; a = norm(pitch(say(text, v, 1.0, lang), up * (1.04 if i == 0 else rng.uniform(0.95, 1.07))), 1)
        if i == 0: ref = a = fit(a, T)
        else: a = align(a, ref)
        a = np.tanh(1.7 * norm(a, 1)); o = 0 if i == 0 else int(min(0.02, abs(rng.normal(0, spread))) * SR); m = min(len(a), len(out) - o); out[o:o + m] += a[:m] * (2.6 if i == 0 else rng.uniform(0.45, 0.9))
    out = bp(out, 170, 7400); out = fftconvolve(out, ir(0.5, 0.24))[:len(out)]; return fades(norm(np.tanh(1.1 * norm(out, 1))), tail)
def save(name, a, kbps=40, out='scratch/voice/out'):
    import soundfile as sf, subprocess; os.makedirs(out, exist_ok=True); w = f'{out}/{name}.wav'; sf.write(w, a.astype(np.float32), SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-ac', '1', '-b:a', f'{kbps}k', f'{out}/{name}.mp3'], check=True); return os.path.getsize(f'{out}/{name}.mp3')
