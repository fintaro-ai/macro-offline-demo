# Fasst im fertigen Paket Programm und Gestaltung zusammen und lädt Ansichten erst beim Öffnen:  python3 tools/packen.py <Ausgabeordner>
# Nichts wird verkleinert oder verändert, jede Datei steht mit ihrem Namen lesbar hintereinander.
import json, os, re, sys
Z = os.path.abspath(sys.argv[1]); lies = lambda f: open(f'{Z}/{f}', encoding='utf8').read(); GROSS = 420_000
def schreib(f, t): open(f'{Z}/{f}', 'w', encoding='utf8').write(t)
s = lies('index.html'); skripte = re.findall(r'<script src="([^"]+)"></script>', s); weg = []

# 1. Ansichten: eine Datei je Ansicht, Gestaltung inbegriffen. In der Seite stehen nur ihre Angaben
liste = []
for f in [x for x in skripte if x.startswith('js/sicht/')]:
    n = os.path.basename(f)[:-3]; t = lies(f); m = re.search(r'(?:V\.sicht\.reg\(|\bdef = )\{(.*?)\bstart\s*[(:]', t, re.S)
    if not m: sys.exit(f'{f}: V.sicht.reg({{ … start( nicht gefunden')
    k = m[1]; d = {}
    for a in ('id', 'gruppe', 'name', 'satz', 'kennt', 'bild', 'welt'):
        w = re.search(rf"(?<![\w.]){a}:\s*(?:'((?:[^'\\]|\\.)*)'|(false|true|ID))", k)
        if w: d[a] = n if w[2] == 'ID' else w[2] == 'true' if w[2] else re.sub(r"\\(.)", r'\1', w[1])
    if not all(d.get(a) for a in ('id', 'name', 'satz')): sys.exit(f'{f}: id, name oder satz ist kein fester Text')
    c = f'css/sicht/{n}.css'; stil = ''
    if os.path.isfile(f'{Z}/{c}'):
        stil = f'// Gestaltung aus {c}\n{{ const s = document.createElement("style"); s.textContent = {json.dumps(lies(c), ensure_ascii=False)}; document.head.append(s); }}\n'; weg.append(c); s = re.sub(rf'<link rel="stylesheet" href="{re.escape(c)}">\n?', '', s)
    schreib(f, stil + t); d['datei'] = f; liste.append(d); s = s.replace(f'<script src="{f}"></script>\n', '')

# 2. Grundprogramm und Daten: hintereinander in wenige Dateien, Reihenfolge bleibt. Sehr große Dateien bleiben für sich
gruppen, jetzt, n = [], [], 0
def zu():
    global jetzt, n
    if len(jetzt) == 1: gruppen.append((jetzt, jetzt[0]))
    elif jetzt: gruppen.append((jetzt, f'js/kira-{len(gruppen) + 1}.js'))
    jetzt, n = [], 0
for f in [x for x in skripte if not x.startswith('js/sicht/')]:
    g = os.path.getsize(f'{Z}/{f}')
    if f.startswith(('vendor/', 'http')) or g > GROSS or f in ('data/touren.js', 'data/stimme.js'): zu(); gruppen.append(([f], f)); continue
    if n + g > GROSS: zu()
    jetzt.append(f); n += g
zu(); neu = []
for l, ziel in gruppen:
    if len(l) > 1:
        t = ''
        for f in l:
            t += f'\n/* ===== {f} ===== */\n' + lies(f).rstrip() + '\n;\n'; weg.append(f)
            if f == 'js/sicht.js': t += '\n/* ===== Angaben aller Ansichten ===== */\nV.sicht.vormerken(' + json.dumps(liste, ensure_ascii=False, indent=1) + ');\n'
        schreib(ziel, t.lstrip())
    neu.append(f'<script src="{ziel}"></script>')
if 'V.sicht.vormerken(' not in ''.join(lies(z) for l, z in gruppen if len(l) > 1): sys.exit('js/sicht.js liegt in keinem Bündel')
alle = [x for x in skripte if not x.startswith('js/sicht/')]
for f in alle[1:]: s = re.sub(rf'<script src="{re.escape(f)}"></script>\n?', '', s)
s = s.replace(f'<script src="{alle[0]}"></script>', '\n'.join(neu))

# 3. Gestaltung der Grundseite
css = re.findall(r'<link rel="stylesheet" href="(css/[^"]+)">', s)
if any('url(' in re.sub(r'url\((["\']?)(data:|#)', '', lies(c)) and c.count('/') > 1 for c in css): sys.exit('Gestaltung mit Bildverweis aus einem Unterordner')
schreib('css/kira.css', '\n'.join(f'/* ===== {c} ===== */\n' + lies(c).rstrip() for c in css) + '\n'); weg += css
for c in css[1:]: s = re.sub(rf'<link rel="stylesheet" href="{re.escape(c)}">\n?', '', s)
s = s.replace(f'<link rel="stylesheet" href="{css[0]}">', '<link rel="stylesheet" href="css/kira.css">')
schreib('index.html', s)
for f in weg: os.path.isfile(f'{Z}/{f}') and os.remove(f'{Z}/{f}')
# 4. Beispieldokumente von Macro liegen auf Deutsch und Englisch bei. Im Paket zeigen beide Sprachen das deutsche (spart Dateien, sonst reißt die Grenze von 512)
A = f'{Z}/macro/assets'; paar = {}
if os.path.isdir(A):
    de = {(m[1], m[2]): f for f in os.listdir(A) if (m := re.fullmatch(r'(.+)\.de-[\w-]{8}\.(\w+)', f))}
    paar = {f: de[m[1], m[2]] for f in os.listdir(A) if (m := re.fullmatch(r'(.+)\.en-[\w-]{8}\.(\w+)', f)) and (m[1], m[2]) in de}
    for f in [f'macro/{x}' for x in os.listdir(f'{Z}/macro') if x.endswith('.js')]:
        a = b = lies(f)
        for en, d in paar.items():
            if en in b: b = b.replace(en, d)
        if a != b: schreib(f, b)
    for en in paar: os.remove(f'{A}/{en}')
    print(len(paar), 'englische Beispieldokumente durch die deutschen ersetzt')
# Was die Seite gar nicht lädt (halbfertige Bausteine), bleibt draußen
for f in os.listdir(f'{Z}/js'):
    if f.endswith('.js') and f'js/{f}"' not in s: os.remove(f'{Z}/js/{f}')
for f in os.listdir(f'{Z}/css'):
    if f.endswith('.css') and f'css/{f}"' not in s: os.remove(f'{Z}/css/{f}')
for w, o, d in os.walk(Z, topdown=False):
    if not o and not d: os.rmdir(w)
print(len(liste), 'Ansichten zum Nachladen,', len(neu), 'Skripte am Anfang,', sum(len(f) for _, _, f in os.walk(Z)), 'Dateien')
