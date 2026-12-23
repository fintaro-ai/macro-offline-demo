# Macht aus der Ausgabe des Spiels die installierbare Web-Fassung: Skripte und Stile zusammenfassen, App-Angaben einsetzen, Service Worker mit Prüfsummen schreiben.
#   python3 tools/web/bauen.py <Zwischenordner> <Zielordner>             bauen
#   python3 tools/web/bauen.py --abgleich <Zwischenordner> <Zielordner>  fertige Fassung ans Ziel bringen (ein .git dort bleibt stehen)
import base64, datetime, hashlib, html, json, os, re, shutil, subprocess, sys, zipfile
HIER = os.path.dirname(os.path.abspath(__file__)); PROJEKT = os.path.join(HIER, '..', '..')
lese = lambda p: open(p, encoding='utf8').read()
def schreibe(p, t):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf8') as f: f.write(t)
def dateien(z):
    for d, u, fs in os.walk(z):
        u[:] = sorted(x for x in u if x != '.git')
        for f in sorted(fs): yield os.path.relpath(os.path.join(d, f), z).replace(os.sep, '/')
mb = lambda n: f'{n / 1e6:.1f} MB'.replace('.', ',')

if sys.argv[1] == '--abgleich':  # nur geänderte Dateien anfassen, damit Git kleine Unterschiede sieht
    von, nach = sys.argv[2:4]; os.makedirs(nach, exist_ok=True); neu = set(dateien(von)); n = 0
    for f in list(dateien(nach)):
        if f not in neu: os.remove(f'{nach}/{f}')
    for f in sorted(neu, key=lambda f: f in ('index.html', 'sw.js')):  # Einstieg und Service Worker zuletzt
        a, b = f'{von}/{f}', f'{nach}/{f}'
        if os.path.isfile(b) and os.path.getsize(a) == os.path.getsize(b) and open(a, 'rb').read() == open(b, 'rb').read(): continue
        os.makedirs(os.path.dirname(b), exist_ok=True); shutil.copyfile(a, b); n += 1
    for d, u, fs in os.walk(nach, topdown=False):
        if '.git' not in d.split(os.sep) and not os.listdir(d): os.rmdir(d)
    g = [os.path.getsize(f'{nach}/{f}') for f in neu]; print(f'{nach}: {len(neu)} Dateien, {mb(sum(g))}, davon {n} neu geschrieben, größte Datei {mb(max(g))}'); sys.exit()

Z, ZIEL = sys.argv[1:3]; QUELLE, ADRESSE = os.environ.get('QUELLE', '').strip(), os.environ.get('ADRESSE', '').strip()
if ADRESSE and not ADRESSE.endswith('/'): ADRESSE += '/'
for n, a in (('QUELLE', QUELLE), ('ADRESSE', ADRESSE)):
    if a and not re.fullmatch(r'https://[^\s"<>\']+', a): sys.exit(f'{n} muss mit https:// beginnen: {a}')

# ---------- 1. Startseite frisch zusammensetzen und aufräumen
for o in ('js', 'css', 'data', 'firmen', 'vendor'):  # Programm und Stil immer aus dem Projekt, egal ob tools/ausgabe.sh sie schon zusammengefasst hat
    shutil.rmtree(f'{Z}/{o}', ignore_errors=True); shutil.copytree(f'{PROJEKT}/{o}', f'{Z}/{o}')
umgebung = {**os.environ, 'ZIEL': os.path.abspath(f'{Z}/index.html')}
if not umgebung.get('SICHTEN', '').strip(): umgebung.pop('SICHTEN', None)
subprocess.run([sys.executable, os.path.join(PROJEKT, 'tools', 'seite.py')], check=True, env=umgebung, stdout=subprocess.DEVNULL)
seite = lese(f'{Z}/index.html')
MUELL = re.compile(r'(^|/)(bak|alt|_.*|\..*|node_modules|pruef.*|zwischenstand.*)/|(^|/)(_|\.)[^/]*$|\.(bak|orig|neu|tmp|map|log|swp|psd)$|~$|^(js|css|data|img|packs|firmen)/.*\.(md|txt|py|sh)$', re.I)
for f in list(dateien(Z)):
    if MUELL.search(f) and not f.startswith('css/fonts/OFL'): os.remove(f'{Z}/{f}'); print('weggelassen:', f)

# ---------- 2. Skripte: ein Bündel für die 3D-Bibliothek, eins für die Inhalte, eins für das Spiel, dazu je Ansicht eine Datei
skripte = re.findall(r'<script src="([^"]+)"></script>', seite) + ['js/app.js']
if not os.path.isfile(f'{Z}/js/app.js'): sys.exit('js/app.js fehlt')
# Inhalte, die ein Skript sonst erst zur Laufzeit nachlädt (js/fenster.js holt data/fenster.js), kommen gleich mit. Die Datei selbst bleibt zusätzlich liegen, falls doch jemand danach fragt
nach = sorted({d for s in skripte if os.path.isfile(f'{Z}/{s}') for d in re.findall(r'''['"`](data/[\w-]+\.js)['"`]''', lese(f'{Z}/{s}')) if d not in skripte and os.path.isfile(f'{Z}/{d}')})
k = max(i for i, s in enumerate(skripte) if s.startswith('data/')) + 1; skripte[k:k] = nach; lose = {d: lese(f'{Z}/{d}') for d in nach}
if nach: print('Nachgeladene Inhalte mit im Bündel:', ', '.join(nach))
def heil(p):  # Mitten in der Arbeit gespeicherte Dateien nicht veröffentlichen
    r = subprocess.run(['node', '--check', p], capture_output=True, text=True)
    if r.returncode: sys.exit(f'Skriptfehler in {os.path.relpath(p, Z)}:\n{r.stderr[:600]}')
def huelle(p, t):
    # Einzeln geladen legt ein Fehler nur diese eine Datei lahm. Das soll im Bündel so bleiben, deshalb bekommt jede Datei ihren eigenen Fang.
    # Nur wo nichts auf oberster Ebene erklärt wird, sonst wären die Namen für die anderen Dateien weg.
    offen = re.search(r'^(const|let|class|function|async function|var)\b', t, re.M) or re.search(r'''^\s*['"]use strict''', t)
    return f'\n/* {p} */\n' + (f';{t}\n;' if offen else 'try{\n' + t + "\n}catch(e){console.error('" + p + "',e)}")
# Ansichten kommen erst, wenn man sie öffnet. Bis dahin kennt das Spiel nur ihre Angaben (V.sicht.vormerken). Der Service Worker holt sie trotzdem gleich nach dem Start, darum gehen alle auch ohne Netz
def angaben(f, t):
    n = os.path.basename(f)[:-3]; m = re.search(r'(?:V\.sicht\.reg\(|\bdef\s*=\s*)\{(.*?)\bstart\s*[(,:]', t, re.S)
    if not m or t.count('V.sicht.reg(') != 1: return None
    d = {}
    for a in ('id', 'gruppe', 'name', 'satz', 'kennt', 'bild', 'welt', 'host'):
        w = re.search(rf"(?<![\w.]){a}:\s*(?:'((?:[^'\\]|\\.)*)'|(false|true|ID\b))", m[1])
        if w: d[a] = n if w[2] == 'ID' else w[2] == 'true' if w[2] else re.sub(r'\\(.)', r'\1', w[1])
    return d if d.get('id') == n and d.get('name') and d.get('satz') else None
def adressen(t, ordner, ziel):  # url() in einem Stil von einem Ordner auf einen anderen umrechnen
    return re.sub(r'url\((["\']?)([^)"\']+)\1\)', lambda m: m[0] if re.match(r'(data:|https?:|#|/)', m[2]) else f'url({m[1]}{os.path.relpath(os.path.normpath(os.path.join(ordner, m[2])), ziel)}{m[1]})', t)
einzeln, stil_weg = {}, set()
def ohne_loch(t):  # Kartenbilder, die es noch nicht gibt, gar nicht erst anfordern. Die Karte kommt gut ohne aus
    return re.sub(r"(\bbild:\s*)'(img/sicht/[\w-]+\.webp)'", lambda m: m[0] if os.path.isfile(f'{Z}/{m[2]}') else m[1] + "''", t)
for s in [x for x in skripte if x.startswith('js/sicht/') and os.path.isfile(f'{Z}/{x}')]: schreibe(f'{Z}/{s}', ohne_loch(lese(f'{Z}/{s}')))
for s in [x for x in skripte if x.startswith('js/sicht/')]:
    t = lese(f'{Z}/{s}') if os.path.isfile(f'{Z}/{s}') else ''; d = angaben(s, t)
    if not d: print('bleibt im Grundprogramm, Angaben nicht lesbar:', s); continue
    heil(f'{Z}/{s}'); c = f'css/sicht/{d["id"]}.css'
    if os.path.isfile(f'{Z}/{c}'): t = f'/* {c} */\n{{ const s = document.createElement("style"); s.textContent = {json.dumps(adressen(lese(f"{Z}/{c}"), "css/sicht", "."), ensure_ascii=False)}; document.head.append(s); }}\n' + t; stil_weg.add(c)
    einzeln[s] = (d, f'/* {s} */\n' + t); skripte.remove(s)
ANGABEN = lambda: '\ntry{V.sicht.vormerken(' + json.dumps([{**d, 'datei': f'{s}?f={hashlib.sha256(t.encode()).hexdigest()[:8]}'} for s, (d, t) in einzeln.items()], ensure_ascii=False) + ')}catch(e){console.error(e)}'
buendel = {'js/bibliothek.js': [], 'js/inhalt.js': [], 'js/spiel.js': []}
for s in skripte:
    p = f'{Z}/{s}'
    if not os.path.isfile(p): sys.exit(f'Skript fehlt: {s}')
    buendel['js/bibliothek.js' if s.startswith('vendor/') else 'js/inhalt.js' if s.startswith(('data/', 'firmen/')) else 'js/spiel.js'].append(s)
# Die Reihenfolge der Seite bleibt gültig: erst Bibliothek, dann alles in Seitenreihenfolge. Inhalte stehen dort vor dem Spiel, zwei Kernskripte dazwischen kommen mit zu den Inhalten
i = max((k for k, s in enumerate(skripte) if s.startswith(('data/', 'firmen/'))), default=-1)
buendel['js/inhalt.js'] = [s for s in skripte[:i + 1] if not s.startswith('vendor/')]; buendel['js/spiel.js'] = [s for s in skripte[i + 1:] if not s.startswith('vendor/')]
# Skripte ohne Kommentare und Einrückung ausliefern (rund 100 KB weniger auf der Leitung). Namen und Ablauf bleiben. Fehlt das Werkzeug, geht es unverkleinert: npm install --prefix tools/web
ESB = next((p for p in (os.environ.get('ESBUILD', ''), f'{HIER}/node_modules/.bin/esbuild') if p and os.access(p, os.X_OK)), None)
def klein(t):
    if not ESB: return t
    r = subprocess.run([ESB, '--minify-whitespace', '--charset=utf8', '--legal-comments=inline', '--log-level=error'], input=t, capture_output=True, text=True)
    if r.returncode: sys.exit('Verkleinern ging schief:\n' + r.stderr[:600])
    return r.stdout
if not ESB: print('Hinweis: Skripte bleiben unverkleinert, npm install --prefix tools/web fehlt')
einzeln = {s: (d, klein(t)) for s, (d, t) in einzeln.items()}
fertig = {}
for ziel, teile in buendel.items():
    for s in teile: heil(f'{Z}/{s}')
    fertig[ziel] = ('window.V = window.V || {};' if ziel == 'js/inhalt.js' else '') + ''.join((lambda t: '\n;' + t + '\n;' if s.startswith('vendor/') else huelle(s, t))(lese(f'{Z}/{s}')) + (ANGABEN() if s == 'js/sicht.js' else '') for s in teile)
# Bögen mit Bildschirmbildern im Hintergrund entpacken lassen. Sonst steht das Bild auf dem Handy still, sobald der erste Ausschnitt gezeichnet wird (Wunsch an js/state.js, bis dahin hier)
BOGEN = 'i.onload = () => ja(i);'
if fertig['js/inhalt.js'].count(BOGEN) == 1: fertig['js/inhalt.js'] = fertig['js/inhalt.js'].replace(BOGEN, 'i.onload = () => { const f = () => ja(i); i.decode ? i.decode().then(f, f) : f(); };')
VORHER = 'https://github.com/fintaro-ai/macro-offline-demo'  # Ursprung des Macro-Clients, steht so in LIZENZEN.txt und im Menü
if QUELLE:
    t = fertig['js/spiel.js'].replace(f"a.href = '{VORHER}'", f"a.href = {json.dumps(QUELLE)}")
    if t == fertig['js/spiel.js']: print('Hinweis: Der Verweis im Menü wurde nicht gefunden, der Verweis der App bleibt.')
    fertig['js/spiel.js'] = t
    # Auch in der Lizenzliste steht, wo der vollständige Quelltext dieser Fassung liegt. Das Ursprungsprojekt bleibt daneben genannt
    t = lese(f'{Z}/LIZENZEN.txt'); t2 = t.replace(f'   Quelltext: {VORHER}\n', f'   Vollständiger Quelltext dieser Fassung: {QUELLE}\n   Projekt, aus dem der Client stammt: {VORHER}\n', 1)
    if t == t2: sys.exit('In LIZENZEN.txt fehlt die Zeile „Quelltext: …“ zum Macro-Client')
    schreibe(f'{Z}/LIZENZEN.txt', t2)
# Die vorbereitete Verbindung zu einem Sprachdienst im Netz gehört nicht in die öffentliche Fassung. Sie ist ohnehin gesperrt (connect-src self), hier fällt auch die Adresse weg
for ziel in fertig: fertig[ziel] = re.sub(r'''(["'`])wss://[^"'`\s]*\1''', r'\1\1', fertig[ziel]) if ziel != 'js/bibliothek.js' else fertig[ziel]
# Von den Einzeldateien bleibt nichts, auch keine, die nirgends eingebunden waren
for o in ('js', 'data', 'firmen', 'vendor'): shutil.rmtree(f'{Z}/{o}', ignore_errors=True)
for ziel, t in [*((z, klein(t) if z != 'js/bibliothek.js' else t) for z, t in fertig.items()), *((s, t) for s, (d, t) in einzeln.items()), *((d, klein(t)) for d, t in lose.items())]: schreibe(f'{Z}/{ziel}', t); heil(f'{Z}/{ziel}')
if einzeln and 'V.sicht.vormerken([' not in fertig['js/spiel.js']: sys.exit('js/sicht.js liegt nicht im Spiel')

# ---------- 3. Stile: ein Bündel in css/, Bildadressen umgerechnet
stile = [s for s in re.findall(r'<link rel="stylesheet" href="([^"]+)">', seite) if s not in stil_weg] + ['css/app.css']
alles = [f'/* {s} */\n' + adressen(lese(f'{Z}/{s}'), os.path.dirname(s), 'css') for s in stile]
for f in list(dateien(f'{Z}/css')):
    if f.endswith('.css'): os.remove(f'{Z}/css/{f}')
shutil.rmtree(f'{Z}/css/sicht', ignore_errors=True); schreibe(f'{Z}/css/spiel.css', '\n'.join(alles))
# Ältere Browser (iPhone vor iOS 17.5) kennen light-dark() nicht: eine zweite Stildatei, die nur sie laden (start.js)
AELTER = os.path.isdir(f'{HIER}/node_modules/lightningcss')
if AELTER:
    r = subprocess.run(['node', f'{HIER}/aeltere.js', f'{Z}/css/spiel.css', f'{Z}/css/aelter.css'], capture_output=True, text=True)
    if r.returncode: sys.exit('Stile für ältere Browser gingen schief:\n' + r.stderr[:600])
    print(r.stdout.strip())
else: print('ACHTUNG: Stile für ältere Browser fehlen, npm install --prefix tools/web')

# ---------- 4. Pfade in den mitgelieferten Bauskripten
q = f'{Z}/macro/kira/quelle'
for f in os.listdir(q) if os.path.isdir(q) else []:  # Ordnernamen des Baurechners gehören nicht ins Netz
    t = lese(f'{q}/{f}'); t2 = re.sub(r'/home/[\w-]+/(?:[\w-]+/)*?(?=macro-offline-demo|pages/|game/)', './', t)
    # Die Suchmuster darin nennen genau die Adressen, die sie aus dem Client entfernen. Der Anbieter wird zum Platzhalter, das Muster findet weiter dasselbe
    t2 = re.sub(r'@(?:gmail|gmx|outlook|hotmail|web|yahoo|icloud)(?=\\\.)', '@[a-z]+', t2)
    if t != t2: schreibe(f'{q}/{f}', t2)

# In den Word-Dateien der Beispielfirma steht als letzter Bearbeiter der Autor der Vorlage, mit der sie erzeugt wurden. Ein echter Name, der hier nichts zu suchen hat
for f in list(dateien(Z)):
    if not f.endswith(('.docx', '.xlsx', '.pptx')): continue
    with zipfile.ZipFile(f'{Z}/{f}') as z: teile = [(i, z.read(i)) for i in z.infolist()]
    neu = [(i, re.sub(rb'(<cp:lastModifiedBy>)[^<]*', rb'\1Alpenblick Software GmbH', b) if i.filename == 'docProps/core.xml' else b) for i, b in teile]
    if neu != teile:
        with zipfile.ZipFile(f'{Z}/{f}', 'w', zipfile.ZIP_DEFLATED) as z:
            for i, b in neu: z.writestr(i, b)

# ---------- 5. Zeichen, Startbilder, Bildschirmfotos, Lizenzseite, Fehlerseite
shutil.copytree(f'{HIER}/zeichen', f'{Z}/app/zeichen', ignore=shutil.ignore_patterns('vorlage', 'laden-*')); shutil.copytree(f'{HIER}/bilder', f'{Z}/app/bilder')
da = lambda id: f'js/sicht/{id}.js' in einzeln or f'/* js/sicht/{id}.js */' in fertig['js/spiel.js']
verweis = QUELLE or VORHER
for f in ('lizenzen.html', '404.html'):
    schreibe(f'{Z}/{f}', lese(f'{HIER}/{f}').replace('@@QUELLE@@', html.escape(verweis, True)).replace('@@URSPRUNG@@', VORHER).replace('@@START@@', html.escape(ADRESSE or './', True)).replace('@@SCHRIFTEN@@', '\n'.join(f'<li><a href="css/fonts/{o}">Lizenz der Schrift {o[4:-4]}</a></li>' for o in sorted(os.listdir(f'{Z}/css/fonts')) if o.startswith('OFL-'))))

# ---------- 6. Kopf der Startseite
m = json.loads(lese(f'{HIER}/manifest.json'))
m['shortcuts'] = [s for s in m['shortcuts'] if da(s['url'].split('=')[1])]
m['screenshots'] = [s for s in m['screenshots'] if os.path.isfile(f"{Z}/{s['src']}")]
schreibe(f'{Z}/manifest.webmanifest', json.dumps(m, ensure_ascii=False, indent=1))
start = json.loads(lese(f'{HIER}/startbilder.json')); links = []
for g in start:  # Startbilder für iPhone und iPad: hell und dunkel, genau ein Bild passt je Gerät
    for lage in g['lagen']:
        b, h = (g['b'], g['h']) if lage == 'portrait' else (g['h'], g['b'])
        for farbe in ('light', 'dark'):
            links.append(f'<link rel="apple-touch-startup-image" media="(device-width:{g["b"]}px) and (device-height:{g["h"]}px) and (-webkit-device-pixel-ratio:{g["x"]}) and (orientation:{lage}) and (prefers-color-scheme:{farbe})" href="app/zeichen/start-{b * g["x"]}x{h * g["x"]}-{"hell" if farbe == "light" else "dunkel"}.png">')
kopf = lese(f'{HIER}/kopf.html').replace('@@STARTBILDER@@', '\n'.join(links))
teilen = f'<meta property="og:url" content="{html.escape(ADRESSE, True)}">\n<meta property="og:image" content="{html.escape(ADRESSE, True)}app/bilder/teilen.jpg">\n<meta name="twitter:card" content="summary_large_image">' if ADRESSE else ''
# Die Grundschrift (--f) schon mit dem Stil holen, damit der erste Text gleich richtig dasteht
css = lese(f'{Z}/css/spiel.css'); f = re.search(r'--f:\s*["\']?([\w ]+)', css); f = f and f[1].strip()
woff = next((u[1] for g in re.findall(r'@font-face\s*\{[^}]*\}', css) if f and re.search(rf'font-family:\s*["\']?{re.escape(f)}["\']?;', g) and (u := re.search(r'url\(["\']?([^)"\']+\.woff2)', g)) and '-ext-' not in u[1]), None)
if not woff: print('Hinweis: Grundschrift nicht gefunden, sie wird nicht vorgeladen')
kopf = kopf.replace('@@TEILEN@@', teilen).replace('@@SCHRIFT@@', f'<link rel="preload" href="css/{woff}" as="font" type="font/woff2" crossorigin>' if woff else '')
a = seite.index('<meta charset="utf-8">') + len('<meta charset="utf-8">'); e = seite.index('</head>')
koerper = seite[e:]; koerper = re.sub(r'\n?<script[^>]*>.*?</script>', '', koerper, flags=re.S)  # alle Skripte kommen aus den Bündeln
koerper = koerper.replace('</body>', '@@SKRIPTE@@\n</body>')
sicht = re.search(r'<meta name="viewport"[^>]*>', seite); sicht = sicht[0] if sicht else '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
assert 'viewport-fit=cover' in sicht
schreibe(f'{Z}/index.html', seite[:a] + '\n' + kopf.replace('@@SICHT@@', sicht).strip() + '\n' + koerper)

# ---------- 7. Fassung: Prüfsumme über alles, was ausgeliefert wird. Gleicher Inhalt, gleiche Fassung, kein unnötiger Hinweis auf Neues
if os.path.isfile(f'{Z}/thumb.jpg'): os.replace(f'{Z}/thumb.jpg', f'{Z}/app/bilder/teilen.jpg')  # Vorschau beim Teilen, sonst nirgends gebraucht
VORLAGE = lese(f'{HIER}/sw.js'); summe = {f: hashlib.sha256(open(f'{Z}/{f}', 'rb').read()) for f in dateien(Z)}
fassung = hashlib.sha256(''.join(f + summe[f].hexdigest() for f in sorted(summe)).encode() + VORLAGE.encode() + lese(f'{HIER}/start.js').encode()).hexdigest()[:10]
heute = datetime.date.today().isoformat()
try: alt = json.loads(lese(f'{ZIEL}/fassung.json')); heute = alt['datum'] if alt['fassung'] == fassung else heute
except (OSError, KeyError, ValueError): pass
h8 = lambda f: summe[f].hexdigest()[:8]
laden = ''.join(f'<script src="{s}?f={h8(s)}" defer></script>\n' for s in buendel).strip()  # die Prüfsumme in der Adresse hält alte Fassungen aus dem Zwischenspeicher des Browsers fern
erste = 'js/sicht/zuschauen.js'  # damit beginnt jeder, der zum ersten Mal kommt (V.sicht.empfohlen)
vorab = f'<link rel="preload" as="script" href="{erste}?f={h8(erste)}">\n' if erste in einzeln else ''
if AELTER:
    t = klein(lese(f'{HIER}/start.js').replace('@@AELTER@@', f'css/aelter.css?f={h8("css/aelter.css")}')); schreibe(f'{Z}/js/start.js', t); summe['js/start.js'] = hashlib.sha256(t.encode())
start = f'\n<script src="js/start.js?f={h8("js/start.js")}"></script>' if AELTER else ''
s = lese(f'{Z}/index.html').replace('<link rel="stylesheet"', vorab + '<link rel="stylesheet"', 1).replace('@@SKRIPTE@@', laden).replace('@@FASSUNG@@', fassung).replace('@@DATUM@@', heute).replace('<link rel="stylesheet" href="css/spiel.css">', f'<link rel="stylesheet" href="css/spiel.css?f={h8("css/spiel.css")}">{start}')
offen = re.findall(r'@@\w+@@', s)
if offen: sys.exit(f'Platzhalter übrig: {offen}')
schreibe(f'{Z}/index.html', s); summe['index.html'] = hashlib.sha256(s.encode()); schreibe(f'{Z}/fassung.json', json.dumps({'fassung': fassung, 'datum': heute})); schreibe(f'{Z}/.nojekyll', '')

# ---------- 8. Service Worker mit der Liste aller Dateien, ihren Prüfsummen und Größen
NIE = re.compile(r'^(sw\.js|fassung\.json|\.nojekyll|404\.html)$|^app/zeichen/start-|^app/bilder/|^macro/kira/(quelle/|AENDERUNGEN)|/OFL')
g = lambda f: os.path.getsize(f'{Z}/{f}'); liste = {f: [h8(f), g(f)] for f in sorted(summe) if not NIE.search(f)}
grund = ['index.html', 'manifest.webmanifest', 'css/spiel.css', 'js/start.js', *buendel, *einzeln, *(f for f in liste if f.startswith('css/fonts/') and not re.search(r'inter-latin-ext', f)), *(f for f in liste if re.fullmatch(r'app/zeichen/(zeichen-(192|512)|apfel-180)\.png', f)), *(f for f in liste if f.startswith('img/')), 'lizenzen.html', 'LIZENZEN.txt']
grund = [f for f in dict.fromkeys(grund) if f in liste]
if sum(map(g, grund)) > 6e6:  # Bilder nach Größe weglassen, bis das Grundgerüst klein genug ist. Sie kommen dann beim ersten Ansehen dazu
    for f in sorted((f for f in grund if f.startswith('img/')), key=g, reverse=True):
        if sum(map(g, grund)) <= 6e6: break
        grund.remove(f)
if sum(map(g, grund)) > 6e6: print('Hinweis: Das Grundgerüst ist größer als 6 MB, der erste Besuch lädt im Hintergrund entsprechend mehr')
macrostart = sorted({'macro/index.html', *('macro/' + x for x in re.findall(r'(?:src|href)="\./([^"]+)"', lese(f'{Z}/macro/index.html')) if f'macro/{x}' in liste)}) if os.path.isfile(f'{Z}/macro/index.html') else []
paket = {'bilder': [f for f in liste if f.startswith('packs/')], 'macro': [f for f in liste if f.startswith('macro/')], 'stimme': [f for f in liste if f.startswith('stimme/') and f.endswith('.mp3')]}
paket = {k: v for k, v in paket.items() if v}
teil = {k: v for k, v in {'bilder': 'packs/', 'macro': 'macro/', 'stimme': 'stimme/'}.items() if k in paket}
kompakt = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
siegel = {f: 'sha256-' + base64.b64encode(summe[f].digest()).decode() for f in grund}
sw = VORLAGE.replace("'@@FASSUNG@@'", f"'{fassung}'").replace("'@@DATUM@@'", f"'{heute}'").replace("'@@LISTE@@'", kompakt(liste)).replace("'@@GRUND@@'", kompakt(siegel)).replace("'@@PAKETE@@'", kompakt(teil)).replace("'@@MACROSTART@@'", kompakt(macrostart))
assert '@@' not in sw, 'Platzhalter im Service Worker übrig'
schreibe(f'{Z}/sw.js', sw); heil(f'{Z}/sw.js')
print(f'Fassung {fassung} vom {heute}: Grundgerüst {len(grund)} Dateien, {mb(sum(map(g, grund)))} · ' + ' · '.join(f'{k} {len(v)} Dateien, {mb(sum(map(g, v)))}' for k, v in paket.items()))
if not QUELLE: print('ACHTUNG: QUELLE ist leer. Der Verweis „Quelltext“ zeigt auf das Ursprungsprojekt, dort fehlen unsere Änderungen. Vor dem Veröffentlichen setzen, die AGPL v3 verlangt es (WEB.md)')
print('Verknüpfungen:', ', '.join(s['name'] for s in m['shortcuts']) or 'keine', '· Quelltext:', verweis)
