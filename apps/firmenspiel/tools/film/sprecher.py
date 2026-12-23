"""Spricht das Drehbuch und findet heraus, wann welches Wort fällt. Aufruf: python sprecher.py <Arbeitsordner> <Modellordner>
Ergebnis: ton/<Szene>.wav und zeiten.json mit Beginn und Dauer jedes Satzstücks. Die Schnitte im Film richten sich danach."""
import json, os, re, subprocess, sys, numpy as np, wave
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H + '/../stimme')
from motor import Motor; from figuren import FIGUR
import aussprache as A
arbeit, modell = sys.argv[1], sys.argv[2]; os.makedirs(arbeit + '/ton', exist_ok=True)
B = json.loads(subprocess.check_output(['node', '-e', f"console.log(JSON.stringify(require('{H}/drehbuch.js')))"]))
m = Motor(modell, 3); f = FIGUR[B['stimme']]; st = m.stimme(f['stimme'])
ERSATZ = [('SyncLogin', 'Sink Login'), ('Theme', 'Thiem'), ('3D', 'drei D')]
def aus(t):
    for a, b in ERSATZ: t = t.replace(a, b)
    return A.sprich(t)
def pausen(x, sr, n):
    """Die n längsten Stillen im Inneren: dort wechselt das Satzstück."""
    w = int(sr * .01); e = np.sqrt(np.array([np.mean(x[i:i + w] ** 2) for i in range(0, len(x) - w, w)]) + 1e-12); s = e < max(.004, e.max() * .035); l = []; i = 0
    while i < len(s):
        if s[i]:
            j = i
            while j < len(s) and s[j]: j += 1
            if i > 3 and j < len(s) - 3 and j - i >= 5: l.append((j - i, i, j))
            i = j
        else: i += 1
    l.sort(reverse=True); return sorted((i * .01, j * .01) for _, i, j in l[:n])
Z = {}
for s in B['szenen']:
    st_ = [t.strip() for t in s['satz'].split('|')]; ziel = [len(t) + 4 for t in st_]; best = None
    def schnitt(x, sr):
        e = np.abs(x) > .012; a = max(0, int(np.argmax(e)) - int(.02 * sr)); b = min(len(x), len(x) - int(np.argmax(e[::-1])) + int(.06 * sr)); return x[a:b]
    if s['art'] == 'welten':
        # Aufzählungen Stück für Stück sprechen: nur so sitzt jeder Weltname genau auf seinem Bild
        teile, an, t = [], [], 0.0
        for i, stueck in enumerate(st_):
            x = schnitt(m.sprich(aus(stueck), st, schritte=24, tempo=f['tempo'] * .97, keim=1, mehr=.12), m.sr); sr = m.sr; x = x / max(1e-6, np.abs(x).max()) * .85
            x = np.concatenate([x, np.zeros(int(sr * (.34 if i == 0 else .2)), np.float32)]); an.append(round(t, 3)); t += len(x) / sr; teile.append(x)
        x = np.concatenate(teile)
        with wave.open(f"{arbeit}/ton/{s['id']}.wav", 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((x * 32767).astype('<i2').tobytes())
        Z[s['id']] = {'dauer': round(len(x) / sr, 3), 'an': an, 'text': st_, 'guete': 0, 'keim': 1}; print(s['id'], Z[s['id']]['dauer'], an, flush=True); continue
    # Mehrere Anläufe, der gleichmäßigste gewinnt: Er hat dort Pausen, wo das Drehbuch welche will
    for keim in range(6):
        x = m.sprich(aus(' '.join(st_)), st, schritte=20, tempo=f['tempo'] * .97, keim=keim); sr = m.sr; e = np.abs(x) > .01; a = max(0, int(np.argmax(e)) - int(.03 * sr)); b = min(len(x), len(x) - int(np.argmax(e[::-1])) + int(.08 * sr)); x = x[a:b]; p = pausen(x, sr, len(st_) - 1)
        g = sum(ziel); soll = np.cumsum(ziel)[:-1] / g * len(x) / sr
        if len(p) < len(st_) - 1: q = 9 + len(st_) - len(p); an = [0, *soll]
        else: an = [0, *[j for _, j in p]]; q = float(np.mean([abs(j - w) for (_, j), w in zip(p, soll)])) if len(p) else 0
        if best is None or q < best[0] - 1e-6: best = (q, x, an, keim)
        if len(st_) == 1: break
    q, x, an, keim = best; x = x / max(1e-6, np.abs(x).max()) * .89
    with wave.open(f"{arbeit}/ton/{s['id']}.wav", 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((x * 32767).astype('<i2').tobytes())
    Z[s['id']] = {'dauer': round(len(x) / sr, 3), 'an': [round(float(v), 3) for v in an], 'text': st_, 'guete': round(q, 3), 'keim': keim}; print(s['id'], Z[s['id']]['dauer'], Z[s['id']]['guete'], Z[s['id']]['an'], flush=True)
json.dump(Z, open(arbeit + '/zeiten.json', 'w'), ensure_ascii=False, indent=1); print('Sprechzeit', round(sum(z['dauer'] for z in Z.values()), 1))
