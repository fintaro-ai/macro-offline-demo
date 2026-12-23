# Prüft die Web-Fassung vor dem Veröffentlichen: persönliche Daten, Zugangsdaten, interne Adressen, Pfade, Größen, fehlende Bilder.
#   python3 tools/web/pruefen.py <Ordner> [-v]      Ende mit 1, wenn etwas nicht veröffentlicht werden darf
import collections, io, os, re, sys, zipfile
Z = sys.argv[1]; LANG = '-v' in sys.argv; HIER = os.path.dirname(os.path.abspath(__file__)); TEXT = {'.js', '.css', '.html', '.txt', '.json', '.svg', '.webmanifest', '.md'}
MUSTER = {
    'mail': re.compile(r'(?<![\w.%+-])[A-Za-z0-9][\w.%+-]{0,60}@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,12}\b'),
    'pfad': re.compile(r'(?:/home/|/root/|/Users/|/tmp/claude|[A-Z]:\\\\?Users\\)[\w./-]*'),
    'intern': re.compile(r'\b(?:https?|wss?)://(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?|(?:https?|wss?)://[\w.-]+\.(?:internal|local|lan)\b|[\w-]+(?:\.[\w-]+)*\.(?:ts\.net|fly\.dev|workers\.dev|run\.app|ngrok\.io|vercel\.app|amazonaws\.com|supabase\.co)\b'),
    'geheim': re.compile(r'(?<![\w-])(?:sk-(?:ant-|proj-|live-)?(?=[\w-]*\d)(?=[\w-]*[A-Z])[A-Za-z0-9_-]{24,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AIza[0-9A-Za-z_-]{30,}|xox[abprs]-[\w-]{12,}|eyJ[\w-]{12,}\.eyJ[\w-]{12,}\.[\w-]{12,}|[sp]k_live_\w{12,}|glpat-[\w-]{16,}|hf_[A-Za-z0-9]{30,}|phc_[A-Za-z0-9]{30,})|-----BEGIN [A-Z ]*PRIVATE KEY'),
    'schluesselwort': re.compile(r'''(?i)(?:api[_-]?key|apikey|secret|passwor[dt]|token)["'`]?\s*[:=]\s*["'`](?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[a-z])[A-Za-z0-9+/_-]{28,}["'`]'''),
    'name': re.compile(r'fintaro', re.I),
}
bekannt = [z.rstrip('\n').split('|', 1) for z in open(f'{HIER}/bekannt.txt', encoding='utf8') if z.strip() and not z.startswith('#')]
bekannt = [(a, *r.rsplit('|', 1)) for a, r in bekannt]
grund = lambda art, was, wo: next((w for a, m, w in bekannt if a == art and re.search(m, was if '#' not in m else f'{was}#{wo}')), None)  # Muster mit # prüfen auch den Dateinamen: Fund#Datei
funde, meta, groesse, dateien = collections.defaultdict(collections.Counter), [], {}, []
for d, u, fs in os.walk(Z):
    for f in fs:
        p = os.path.join(d, f); r = os.path.relpath(p, Z).replace(os.sep, '/'); groesse[r] = os.path.getsize(p); e = os.path.splitext(f)[1].lower()
        if e in TEXT:
            s = open(p, encoding='utf8', errors='replace').read()
            if r.startswith('macro/kira/'): s = s.replace('\\.', '.')  # Suchmuster in Bauskripten schreiben Punkte mit Schrägstrich, die Adresse dahinter ist dieselbe
            for art, m in MUSTER.items():
                for t in m.finditer(s): funde[art][(t[0][:90], r)] += 1
        elif e == '.wasm':  # Übersetzte Programmteile enthalten Pfade ihres Baurechners. Dateinamen aus lauter Bibliotheken sind harmlos, ein Benutzername wäre es nicht
            s = open(p, 'rb').read().decode('latin1')
            for art, m in MUSTER.items():
                for t in m.finditer(s): funde[art][(t[0][:90], r)] += 1
        elif e in ('.docx', '.xlsx', '.pptx'):
            z = zipfile.ZipFile(p)
            for n in z.namelist():
                if n.startswith('docProps/') and n.endswith('.xml'): meta += [(r, a, w) for a, w in re.findall(r'<(dc:creator|cp:lastModifiedBy|Company|Manager)>([^<]+)', z.read(n).decode('utf8', 'replace'))]
        elif e == '.pdf': meta += [(r, a.decode(), w.decode('latin1')) for a, w in re.findall(rb'/(Author)\s*\(([^)]{1,80})\)', open(p, 'rb').read())]
        elif e in ('.png', '.jpg', '.jpeg', '.webp'):
            try:
                from PIL import Image
                k = [x for x in Image.open(p).info if x in ('exif', 'xmp', 'XML:com.adobe.xmp', 'comment', 'Author', 'parameters')]
                if k: meta.append((r, 'Bildangaben', ', '.join(k)))
            except Exception as x: meta.append((r, 'Bild nicht lesbar', str(x)[:60]))
stopp = []; summe = sum(groesse.values()); mb = lambda n: f'{n / 1e6:.1f} MB'.replace('.', ',')
print(f'Größe: {len(groesse)} Dateien, {mb(summe)}, größte: ' + ', '.join(f'{f} {mb(g)}' for f, g in sorted(groesse.items(), key=lambda x: -x[1])[:3]))
if summe > 900e6: stopp.append('Das Paket ist größer als 900 MB')
stopp += [f'{f} ist größer als 95 MB' for f, g in groesse.items() if g > 95e6]
titel = {'mail': 'E-Mail-Adressen', 'pfad': 'Pfade eines Rechners', 'intern': 'Interne oder lokale Adressen', 'geheim': 'Zugangsdaten', 'schluesselwort': 'Lange Werte neben Wörtern wie token', 'name': 'Name des Ursprungsprojekts im Text'}
for art, t in titel.items():
    neu, alt = collections.Counter(), collections.Counter()
    for (w, r), n in funde[art].items():
        g = grund(art, w, r)
        if g: alt[g] += n
        else: neu[(w if art != 'name' else 'Name', r)] += n
    print(f'{t}: ' + (f'{sum(neu.values())} neu' if neu else 'nichts Neues') + (', erklärt: ' + '; '.join(f'{n} × {g}' for g, n in alt.most_common()) if alt else ''))
    for (w, r), n in list(neu.most_common())[:None if LANG else 25]: print(f'   {n:4} × {w}  in {r}')
    if art == 'geheim' and neu: stopp.append('Zugangsdaten gefunden')
print('Angaben in Dokumenten und Bildern: ' + ('; '.join(f'{n} × {a} „{w}“' for (a, w), n in collections.Counter((a, w) for _, a, w in meta).most_common()) or 'keine'))
# Bilder, die das Spiel nennt, die es aber nicht gibt
s = ''.join(open(f'{Z}/{f}', encoding='utf8').read() for f in groesse if f.startswith('js/')); fehlt = sorted({x for x in re.findall(r"['\"`](img/[\w/-]+\.(?:webp|png|jpg))['\"`]", s) if x not in groesse})
if fehlt: print('Bilder fehlen noch (Karte bleibt ohne Bild): ' + ', '.join(fehlt))
tot = sorted({x for x in re.findall(r'''(?<!console\.error\()['"`]((?:data|js|css|firmen|vendor|packs|stimme)/[\w/.-]+\.(?:js|css|json|webp|mp3))(?:\?[^'"`]*)?['"`]''', s) if x not in groesse})
if tot: stopp.append('Das Spiel lädt Dateien, die es hier nicht gibt: ' + ', '.join(tot))
fremd = collections.Counter(re.findall(r'(?:https?|wss?)://[\w.-]+', s)); print('Adressen im Spielcode (nur Verweise und Beispiele): ' + ', '.join(sorted(fremd)))
dienst = [x for x in fremd if x.startswith('ws')]
if dienst: stopp.append('Das Spiel kennt einen Dienst im Netz: ' + ', '.join(dienst))
if stopp: print('STOPP: ' + '; '.join(stopp)); sys.exit(1)
