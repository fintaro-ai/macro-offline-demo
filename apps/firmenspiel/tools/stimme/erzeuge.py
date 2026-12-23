"""Vertont alle festen Sätze und baut daraus stimme/*.mp3 und data/stimme.js. Anleitung in LIES.md.
    python tools/stimme/erzeuge.py                 fehlende Sätze sprechen, zurückhören, Ausreißer neu, Pakete bauen
    python tools/stimme/erzeuge.py --nur-bauen     nur Pakete aus dem bauen, was schon da ist
    python tools/stimme/erzeuge.py --neu 'Muster'  Sätze, deren Text oder Person zum Muster passt, noch einmal sprechen
Schon vorhandene Sätze bleiben, auch ohne Arbeitsordner: sie werden aus den Paketen zurückgeholt. Verwaiste fallen weg."""
import argparse, glob, hashlib, json, os, queue, re, subprocess, sys, threading, time
HIER = os.path.dirname(os.path.abspath(__file__)); WURZEL = os.path.dirname(os.path.dirname(HIER)); sys.path.insert(0, HIER)
A = argparse.ArgumentParser(); A.add_argument('--arbeit', default=os.environ.get('STIMME_ARBEIT', os.path.expanduser('~/.cache/stimme'))); A.add_argument('--modell'); A.add_argument('--hoeren'); A.add_argument('--zweites'); A.add_argument('--faeden', type=int, default=1); A.add_argument('--schritte', type=int, default=10)
A.add_argument('--bitrate', default='32k'); A.add_argument('--neu'); A.add_argument('--gruppen', default='karsbctdx'); A.add_argument('--runden', type=int, default=3); A.add_argument('--nur-bauen', action='store_true'); A.add_argument('--nur-sprechen', action='store_true'); A.add_argument('--nur-pruefen', action='store_true'); A.add_argument('--ohne-pruefen', action='store_true')
os.environ.setdefault('OMP_NUM_THREADS', '1')
SR = 24000; PEGEL = -17.0; HASTIG = 19.3 # Zeichen je Sekunde, ab hier klingt es gehetzt
zs = lambda t, s: len(t) / max(.15, s - .155)

def saetze(arb):
    z = f'{arb}/saetze.{os.getpid()}.json'; print(subprocess.run(['node', f'{HIER}/saetze.js', z], check=True, capture_output=True, text=True).stdout.strip(), flush=True); l = json.load(open(z, encoding='utf8')); os.remove(z); return l
def merk(arb, k): return f'{arb}/ton/{k}.json'
def lies(arb, k):
    try: return json.load(open(merk(arb, k), encoding='utf8'))
    except (OSError, ValueError): return None
def schreib(arb, k, d):
    t = merk(arb, k) + f'.{os.getpid()}'; json.dump(d, open(t, 'w', encoding='utf8'), ensure_ascii=False); os.replace(t, merk(arb, k))

# ---- Ton: Stille kürzen, Lautheit angleichen, Spitzen weich begrenzen ----
def fertig(y, sr):
    import numpy as np, pyloudnorm
    y = y - y.mean(); h = sr // 100; r = np.sqrt(np.convolve(y ** 2, np.ones(h) / h, 'same') + 1e-12); laut = np.percentile(r, 95); an = np.where(r > laut * .02)[0]; a, b = an[0], an[-1]
    rand = float(20 * np.log10(r[-h * 3:].mean() / laut + 1e-6)); y = y[max(0, a - int(.045 * sr)):b + int(.11 * sr)].copy()
    lang = np.concatenate([y] * max(1, int(np.ceil(.9 * sr / len(y))))); l = pyloudnorm.Meter(sr).integrated_loudness(lang); y *= 10 ** ((PEGEL - l) / 20); k = .72; g = np.abs(y); o = g > k; y[o] = np.sign(y[o]) * (k + (.92 - k) * np.tanh((g[o] - k) / (.92 - k)))
    f = int(.006 * sr); y[:f] *= np.linspace(0, 1, f); f = int(.05 * sr); y[-f:] *= np.linspace(1, 0, f); return y.astype('float32'), rand

def mp3(quelle, ziel, rate):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', quelle, '-ar', str(SR), '-ac', '1', '-c:a', 'libmp3lame', '-b:a', rate, '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', ziel + '.t'], check=True); os.replace(ziel + '.t', ziel)

def arbeiter(q, a, m):
    import soundfile as sf; from aussprache import sprich; from figuren import FIGUR
    while (s := q.get()) is not None:
        k, p = s['k'], s['p']; alt = lies(a.arbeit, k) or {}; n = alt.get('versuch', 0) + 1; f = FIGUR[p]; t = sprich(s['t'])
        try:
            mehr = 0
            for _ in range(3): # zu hastig gesprochene Sätze bekommen mehr Zeit
                y, rand = fertig(m.sprich(t, m.stimme(f['stimme']), a.schritte, f['tempo'], n * 7919 + int(hashlib.md5(k.encode()).hexdigest()[:6], 16), mehr), m.sr); z = zs(t, len(y) / m.sr)
                if len(t) < 9 or z < HASTIG - .8: break
                mehr += len(t) * (1 / (HASTIG - 1.8) - 1 / z)
            o = f'{a.arbeit}/ton/{k}' + ('' if n == 1 else '.neu'); sf.write(o + '.flac', y, m.sr); mp3(o + '.flac', o + '.mp3', a.bitrate)
            d = {'p': p, 't': s['t'], 'sprich': t, 'ms': round(len(y) / m.sr * 1000), 'rand': round(rand, 1), 'versuch': n}
            if n > 1: alt.update(versuch=n, neu=d); schreib(a.arbeit, k, alt)
            else: schreib(a.arbeit, k, d)
        except Exception as e: print('FEHLER', k, p, s['t'], repr(e), flush=True)

def sprechen(a, l):
    # Ein Prozess, das Modell liegt einmal im Speicher, jeder Faden spricht seinen eigenen Satz
    if not l: return
    from motor import Motor
    m = Motor(a.modell); m.stimme({n: 1 for n in ('F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5')}); q = queue.Queue(); [q.put(s) for s in l]; [q.put(None) for _ in range(a.faeden)]
    P = [threading.Thread(target=arbeiter, args=(q, a, m), daemon=True) for _ in range(a.faeden)]; [p.start() for p in P]; t0 = time.time(); v = 0
    while any(p.is_alive() for p in P):
        time.sleep(3); n = max(0, len(l) - q.qsize())
        if n // 100 != v: v = n // 100; print(f'gesprochen etwa {n}/{len(l)} nach {time.time() - t0:.0f} s', flush=True)

# ---- Rückhören ----
def norm(t):
    from num2words import num2words
    t = re.sub(r'[„“”"‚‘]', '', t).lower(); t = re.sub(r'(\d+)[.:](\d\d) ?uhr', r'\1 uhr \2', t); t = re.sub(r'(\d)\.(\d\d\d)', r'\1\2', t); t = re.sub(r'(\d+),(\d+)', r'\1 komma \2', t); t = re.sub(r'(\d+)\.(\d+)', r'\1 punkt \2', t); t = re.sub(r'\d+', lambda m: ' ' + num2words(int(m[0]), lang='de') + ' ', t)
    for x, y in (('ß', 'ss'), ('%', ' prozent'), ('€', ' euro'), ('&', ' und '), ('macro', 'makro'), ('okay', 'ok'), ('photo', 'foto'), ('e-mail', 'email'), ('e mail', 'email')): t = t.replace(x, y)
    return re.sub(r'\s+', ' ', re.sub(r'[^\wäöü ]', '', re.sub(r'[-–—_/@.](?=\w)', ' ', t))).strip()
def fehler(refs, h):
    import jiwer; h = norm(h) or 'x'; return min(min(jiwer.wer(r, h), 2.5 * jiwer.cer(r.replace(' ', ''), h.replace(' ', ''))) for r in map(norm, refs))
def hoerer(q, a):
    """Erst hört Parakeet jeden Satz (schnell), dann Whisper alles, was nicht passt. Es zählt das bessere der beiden Ergebnisse"""
    import soundfile as sf, librosa, sherpa_onnx; w = None; d = a.hoeren
    P = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f'{d}/encoder.int8.onnx', decoder=f'{d}/decoder.int8.onnx', joiner=f'{d}/joiner.int8.onnx', tokens=f'{d}/tokens.txt', num_threads=1, model_type='nemo_transducer'); schloss = threading.Lock()
    def lauf():
        nonlocal w
        while (s := q.get()) is not None:
            y = librosa.resample(sf.read(s['datei'])[0].astype('float32'), orig_sr=44100, target_sr=16000, res_type='soxr_mq'); st = P.create_stream(); st.accept_waveform(16000, y); P.decode_stream(st); h = st.result.text.strip(); refs = [s['t'], s['sprich']]; e = fehler(refs, h)
            if e > .12:
                with schloss:
                    if not w: from faster_whisper import WhisperModel; w = WhisperModel(a.zweites, device='cpu', compute_type='int8', cpu_threads=1)
                    h2 = ' '.join(x.text.strip() for x in w.transcribe(y, language='de', beam_size=2, without_timestamps=True, condition_on_previous_text=False)[0]); e2 = fehler(refs, h2)
                if e2 < e: e, h = e2, h2
            schreib_ergebnis(a, s, {'wer': round(e, 3), 'hoert': h, 'zs': round(zs(s['sprich'], len(y) / 16000), 1)})
    T = [threading.Thread(target=lauf, daemon=True) for _ in range(a.faeden)]; [t.start() for t in T]; [t.join() for t in T]
def schreib_ergebnis(a, s, d):
    alt = lies(a.arbeit, s['k'])
    if not s['neu']: alt.update(d); return schreib(a.arbeit, s['k'], alt)
    n = alt.pop('neu'); n.update(d); o = f"{a.arbeit}/ton/{s['k']}"
    if note(n) < note(alt): [os.replace(o + '.neu' + e, o + e) for e in ('.flac', '.mp3')]; schreib(a.arbeit, s['k'], n)
    else: [os.remove(o + '.neu' + e) for e in ('.flac', '.mp3')]; schreib(a.arbeit, s['k'], alt)
def note(d):
    """0 ist gut. Wortfehler, dazu Strafe für unplausibles Tempo und abgeschnittenes Ende"""
    n = len(d.get('sprich', '')); z = zs(d.get('sprich', ''), d['ms'] / 1000); return d.get('wer', 1) + (.5 if d.get('rand', -60) > -28 else 0) + (.3 + max(0, z - HASTIG) / 50 if n > 8 and not 8.5 < z < HASTIG else 0)
def pruefen(a, l):
    off = []
    for s in l:
        d = lies(a.arbeit, s['k'])
        if not d or d.get('paket'): continue
        if 'neu' in d: off.append({'k': s['k'], 'p': s['p'], 't': s['t'], 'sprich': d['neu']['sprich'], 'ms': d['neu']['ms'], 'neu': True, 'datei': f"{a.arbeit}/ton/{s['k']}.neu.flac"})
        elif 'wer' not in d: off.append({'k': s['k'], 'p': s['p'], 't': s['t'], 'sprich': d['sprich'], 'ms': d['ms'], 'neu': False, 'datei': f"{a.arbeit}/ton/{s['k']}.flac"})
    if not off: return
    q = queue.Queue(); [q.put(s) for s in off]; [q.put(None) for _ in range(a.faeden)]; hoerer(q, a); print(f'zurückgehört: {len(off)} Sätze', flush=True)
schlecht = lambda d: d and not d.get('paket') and 'wer' in d and note(d) > .15

# ---- Pakete ----
def altes(a):
    """Holt vorhandene Sätze aus den Paketen zurück, falls der Arbeitsordner sie nicht mehr hat"""
    try: j = json.loads(re.search(r'V\.stimme = (\{.*\});', open(f'{WURZEL}/data/stimme.js', encoding='utf8').read(), re.S)[1])
    except (OSError, TypeError, ValueError): return
    n = 0
    for k, (i, b, l, ms) in j['s'].items():
        if os.path.exists(merk(a.arbeit, k)): continue
        try: d = open(f"{WURZEL}/stimme/{j['p'][i]}", 'rb').read()[b:b + l]
        except OSError: continue
        if len(d) == l: open(f'{a.arbeit}/ton/{k}.mp3', 'wb').write(d); schreib(a.arbeit, k, {'ms': ms, 'paket': True}); n += 1
    if n: print(f'{n} Sätze aus den Paketen übernommen', flush=True)
def bauen(a, l):
    T = {}
    for s in l: T.setdefault({'empfang': 'start', 'server': 'start'}.get(s['h'], s['h']) + ('-w' if s['g'] in 'cxt' else '-g'), []).append(s)
    os.makedirs(f'{WURZEL}/stimme', exist_ok=True); p, g, v, da = [], [], {}, 0
    for n in sorted(T):
        buf = bytearray(); mein = {}
        for s in T[n]:
            d = lies(a.arbeit, s['k'])
            if not d: continue
            o = f"{a.arbeit}/ton/{s['k']}"
            if not os.path.exists(o + '.mp3'): mp3(o + '.flac', o + '.mp3', a.bitrate) # nach einer neuen Bitrate: ton/*.mp3 löschen, der Rest kommt aus den FLAC-Dateien
            b = open(o + '.mp3', 'rb').read(); mein[s['k']] = [len(p), len(buf), len(b), d['ms']]; buf += b
        if not mein: continue
        name = f'{n}-{hashlib.sha256(buf).hexdigest()[:8]}.mp3'; z = f'{WURZEL}/stimme/{name}'
        if not os.path.exists(z): open(z + '.t', 'wb').write(buf); os.replace(z + '.t', z)
        p.append(name); g.append(len(buf)); v.update(mein); da += len(mein)
    kopf = '// Verzeichnis der gesprochenen Sätze. Erzeugt von tools/stimme/erzeuge.py, nicht von Hand ändern. p: Pakete in stimme/, b: ihre Größe, s: Schlüssel → [Paket, Anfang, Länge, Dauer in ms]\n'
    z = f'{WURZEL}/data/stimme.js'; open(z + '.t', 'w', encoding='utf8').write(kopf + 'V.stimme = ' + json.dumps({'p': p, 'b': g, 's': v}, separators=(',', ':')) + ';\n'); os.replace(z + '.t', z)
    for f in glob.glob(f'{WURZEL}/stimme/*.mp3'):
        if os.path.basename(f) not in p: os.remove(f)
    print(f'{da}/{len(l)} Sätze in {len(p)} Paketen, {sum(g) / 1e6:.1f} MB, größtes {max(g) / 1e6:.2f} MB, {sum(x[3] for x in v.values()) / 60000:.0f} min', flush=True)

if __name__ == '__main__':
    a = A.parse_args(); os.nice(19); os.makedirs(f'{a.arbeit}/ton', exist_ok=True); a.modell = a.modell or f'{a.arbeit}/mod/supertonic-3'; a.hoeren = a.hoeren or f'{a.arbeit}/mod/parakeet'; a.zweites = a.zweites or f'{a.arbeit}/mod/faster-whisper-small'; l = saetze(a.arbeit); altes(a)
    if a.neu:
        for s in l:
            if re.search(a.neu, f"{s['p']}|{s['t']}"): schreib(a.arbeit, s['k'], {}) # leer heißt: fehlt, auch wenn das Paket ihn noch hat
    if a.nur_bauen: bauen(a, l); sys.exit()
    from aussprache import sprich
    for s in l: # Aussprachetabelle geändert: betroffene Sätze noch einmal
        d = lies(a.arbeit, s['k'])
        if d and 'sprich' in d and d['sprich'] != sprich(s['t']): schreib(a.arbeit, s['k'], {})
    if not a.nur_pruefen: sprechen(a, [s for s in l if s['g'] in a.gruppen and not lies(a.arbeit, s['k'])])
    if not a.nur_sprechen and not a.ohne_pruefen:
        pruefen(a, l)
        for r in range(a.runden):
            n = [s for s in l if schlecht(lies(a.arbeit, s['k'])) and lies(a.arbeit, s['k'])['versuch'] < 5]
            if not n: break
            print(f'Runde {r + 1}: {len(n)} Ausreißer neu', flush=True); sprechen(a, n); pruefen(a, l)
    D = [(s, lies(a.arbeit, s['k'])) for s in l]; W = [d['wer'] for s, d in D if d and 'wer' in d]; W and print(f"Rückerkennung: {len(W)} Sätze geprüft, mittlerer Wortfehler {sum(W) / len(W) * 100:.1f} %, fehlerfrei {sum(w <= .02 for w in W)}")
    for s, d in D:
        if schlecht(d): print(f"AUFFÄLLIG {s['k']} {s['p']} | {s['t']} | gehört: {d.get('hoert', '')} | {d['wer']} {d.get('zs')} Z/s Rand {d.get('rand')}")
    bauen(a, l)
