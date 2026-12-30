# 產生遊戲用的喊聲：python tools/voice/make.py 0/4（分 4 份同時跑）；做完用 pack.mjs 打包成 src/data/voices.json
import sys, json; sys.path.insert(0, 'tools/voice'); from lib import *
part, total = map(int, (sys.argv[1] if len(sys.argv) > 1 else '0/1').split('/'))
data = json.load(open('src/data/teams.json', encoding='utf8'))
E8 = 60 / 136 / 2   # 中職應援曲的八分音符
JOB = []
def job(name, fn): JOB.append((name, fn))
def c(name, text, sec, lang='zh', **k): job(name, lambda: crowd(text, sec, lang, **k))
c('anda', '安打', E8 * 2 * .98); c('hrz', '全壘打', E8 * 3 * .98); c('jy', '加油', E8 * 2.6); c('go', "Let's go!", .52, 'en', n=12); c('kat', 'かっとばせ', 60 / 146 / 2 * 5.6, 'ja', n=12)
c('oh', '喔', .3, n=16, up=1.05); c('hey', '嘿', .26, n=16, up=1.12)
for k, t in dict(brothers='中信兄弟', lions='統一獅', monkeys='樂天桃猿', guardians='富邦悍將', dragons='味全龍', hawks='台鋼雄鷹').items(): c('c-' + k, t, E8 * len(t) * .98)
for k, t in dict(giants='ジャイアンツ', tigers='タイガース', baystars='ベイスターズ', carp='カープ', swallows='スワローズ', dragons='ドラゴンズ', hawks='ホークス', fighters='ファイターズ', lions='ライオンズ', buffaloes='バファローズ', marines='マリーンズ', eagles='イーグルス', albirex='アルビレックス', hayate='ハヤテ').items(): c('n-' + k, t, 60 / 146 / 2 * (3.4 if len(t) < 5 else 4.4), 'ja', n=12)
for k, t in {108: 'Angels', 109: 'D-backs', 110: 'Orioles', 111: 'Red Sox', 112: 'Cubbies', 113: 'Reds', 114: 'Guardians', 115: 'Rockies', 116: 'Tigers', 117: 'Astros', 118: 'Royals', 119: 'Dodgers', 120: 'Nationals', 121: 'Mets', 133: 'Oakland', 134: 'Bucs', 135: 'Padres', 136: 'Mariners', 137: 'Giants', 138: 'Cardinals', 139: 'Rays', 140: 'Rangers', 141: 'Blue Jays', 142: 'Twins', 143: 'Phillies', 144: 'Braves', 145: 'White Sox', 146: 'Marlins', 147: 'Yankees', 158: 'Brewers'}.items():
    if k == 133: t = 'Athletics'
    c(f'm-{k}', t + '!', .46 if len(t) < 5 else .62, 'en', n=12)
for t in data['teams']:
    if t['league'] == 'CPBL':
        for p in t['players']:
            if p['pos'] != 'P' and not re.search(r'[A-Za-z.．・]', p['name']): c('p-' + p['name'], p['name'], E8 * len(p['name']) * .98, n=9, tail=.2)
# 播報員：一個人，聲音拉長、情緒往上，再加球場廣播的回音
def f0(a):
    out = []
    for i in range(0, len(a) - 1200, 600):
        s = a[i:i + 1200] * np.hanning(1200)
        if np.abs(s).max() < .05: continue
        r = np.correlate(s, s, 'full')[1199:]; k = 60 + int(np.argmax(r[60:320])); 
        if r[k] > .4 * r[0]: out.append(SR / k)
    return out
def pa(text, sec, v, up=1.12, wet=.5):
    a = pitch(say(text, v, .85), up); n = int(sec * SR); a = fit(a, n) if sec else a; a = np.tanh(2.2 * norm(a, 1)); a = np.concatenate([a, np.zeros(int(1.1 * SR))]); a = bp(a, 200, 6200)
    d = a.copy()
    for t, g in ((.17, .32), (.34, .16), (.52, .07)): k = int(t * SR); d[k:] += a[:-k] * g
    return fades(norm(np.tanh(1.2 * norm(fftconvolve(d, ir(.9, .28))[:len(d)], 1))), .5)
def anchor():
    # 挑音調起伏最大、最有精神的男聲
    best = (0, None)
    for v in [x for x in voices('zh') if x.startswith('zm')][::4]:
        q = f0(norm(say('這球打得又高又遠，全壘打！', v, 1.0), 1)); s = np.std(q) if len(q) > 6 else 0
        if s > best[0]: best = (s, v)
    print('播報員', best); return best[1]
if part == 0:
    A = anchor()
    for k, t, s in (('ann1', '全壘打！', 1.5), ('ann2', '飛出去了！全壘打！', 2.5), ('ann3', '滿貫全壘打！', 2.0), ('ann4', '再見全壘打！', 2.0)): job(k, lambda t=t, s=s: pa(t, s, A))
# 觀眾席的底噪：幾十個人同時聊天，頭尾相接可以一直循環
def walla():
    S = ['今天天氣真好欸', '這個投手球速很快', '等一下要不要去買炸雞', '剛剛那球真的好漂亮', '我覺得這局會得分', '你看他今天手感不錯', '哈哈哈對啊', '下一棒是誰啊', '欸你有沒有看到剛剛那個', '飲料幫我拿一下', '這個位置視野很好', '加油加油拜託']
    n = 9 * SR; o = np.zeros(n); vs = voices('zh')
    for i in range(72): a = pitch(say(S[i % len(S)], vs[(i * 37) % len(vs)], rng.uniform(.85, 1.2)), rng.uniform(.9, 1.12)); a = norm(a, 1) * rng.uniform(.25, 1); k = (rng.integers(0, n) + np.arange(len(a))) % n; np.add.at(o, k, a)
    h = ir(1.0, 1.2, 2200); w = fftconvolve(np.concatenate([o, o, o]), h)[n:2 * n]; w = bp(np.concatenate([w, w, w]), 180, 3000)[n:2 * n]; return norm(np.tanh(1.1 * norm(w, 1)), .8)
# 歡呼：先衝上來再慢慢散掉
def roar(txt, sec, n, up):
    vs = voices('zh'); T = int(sec * SR); o = np.zeros(T)
    for i in range(n): a = say(txt[i % len(txt)], vs[(i * 29 + 5) % len(vs)], .6); L = int(rng.uniform(.45, .95) * sec * SR); a = np.tanh(2.4 * norm(fit(pitch(a, up * rng.uniform(.85, 1.2)), L), 1)); k = int(rng.triangular(0, .06, .3) * sec * SR); m = min(L, T - k); o[k:k + m] += a[:m] * rng.uniform(.4, 1)
    e = np.minimum(1, np.arange(T) / (.09 * SR)) * np.linspace(1, .25, T); return fades(norm(bp(fftconvolve(o * e, ir(1.0, .8, 3200))[:T], 200, 5200)), .6)
job('walla', walla); job('roar', lambda: roar(['哇', '喔', '好耶', '耶'], 3.2, 40, 1.12)); job('aww', lambda: roar(['唉', '喔'], 1.5, 26, .95))
only = sys.argv[2].split(',') if len(sys.argv) > 2 else None
for i, (k, fn) in enumerate(JOB):
    if (only and k not in only) or (not only and i % total != part and not k.startswith('ann')) : continue
    print(k, save(k, fn(), 48 if k in ('walla', 'roar') or k.startswith('ann') else 32), flush=True)
