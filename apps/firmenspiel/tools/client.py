#!/usr/bin/env python3
"""Bereinigt den gepackten Macro-Client in macro/ vor der Veröffentlichung. Mehrfach ausführbar.
Fremder API-Schlüssel raus, Beispieladressen auf .example, Quellenangabe richtig, Anmeldeseite nicht erreichbar.
Stellt danach die Oberfläche auf die Marke KIRA um (kira.py) und bricht ab, wenn noch ein fremder Markenname sichtbar wäre."""
import os, re, shutil, sys
sys.dont_write_bytecode = True
import kira
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'macro'); lese = lambda f: open(os.path.join(D, f), encoding='utf8').read()
def schreibe(f, t):  # nur bei Änderung und in einem Zug, damit der Client dabei weiterläuft
    p = os.path.join(D, f)
    if os.path.isfile(p) and lese(f) == t: return
    with open(p + '.neu', 'w', encoding='utf8') as d: d.write(t)
    os.replace(p + '.neu', p)
def tausch(f, liste):
    s = t = lese(f)
    for muster, neu, soll in liste:
        t, n = re.subn(muster, neu, t); print(f, muster[:34], n)
        if n == 0 and not re.search(soll, t): sys.exit(f'Stelle fehlt in {f}: {muster}')
    if s != t: schreibe(f, t)
tausch('start-BPouFTJd.js', [(r'(oC\$2=`)[A-Za-z0-9]{40,}(`)', r'\1\2', r'oC\$2=``')])
tausch('start-I3CKm8A9.js', [(r'robert\.zach@gmail\.com', 'robert.zach@zach-beratung.example', 'zach-beratung'), (r'jana\.vogl@gmx\.at', 'jana.vogl@vogl-design.example', 'vogl-design')])
tausch('start-Bzza9cT_.js', [(r' Im Team auch Frida, Head of Woof\.', '', 'SecureSuite'), (r' The team also includes Frida, Head of Woof\.', '', 'SecureSuite')])
h = lese('index.html')
h = re.sub(r'<!-- Macro-Webclient \(AGPL v3\).*?-->', '<!-- Macro-Webclient, GNU AGPL v3, aus https://github.com/fintaro-ai/macro-offline-demo. Verändert am 22. Dezember 2026: siehe kira/AENDERUNGEN.txt, Lizenz: LICENSE.txt -->', h)
if 'kira/spiel.js' not in h: h = h.replace('<script src="./kira/bruecke.js" data-hilft data-eigen></script>', '<script src="./kira/bruecke.js" data-hilft data-eigen></script>\n    <script src="./kira/spiel.js"></script>', 1)
if 'kira/idb-ersatz.js' not in h: h = h.replace('<script src="./kira/bruecke.js"', '<script src="./kira/idb-ersatz.js" data-eigen></script>\n    <script src="./kira/bruecke.js"', 1)
assert 'kira/spiel.js' in h and os.path.isfile(os.path.join(D, 'kira/idb-ersatz.js')) and 'AENDERUNGEN' in h; schreibe('index.html', h)
schreibe('kira/spiel.js', """// Zusatz für das Spiel: Eine Abmeldung führt nicht zur Anmeldeseite, die hier ohnehin nur nachgestellt wäre, sondern zurück an den Anfang der Übung.
(() => { const zurueck = () => { if (/^#\\/login/.test(location.hash)) { history.replaceState(null, '', '#/home'); location.reload(); } }; addEventListener('hashchange', zurueck); setInterval(zurueck, 400); zurueck(); })();
""")
schreibe('kira/AENDERUNGEN.txt', """Macro-Webclient mit erfundenen Beispieldaten
Quelle: https://github.com/fintaro-ai/macro-offline-demo
Lizenz: GNU Affero General Public License, Version 3 (LICENSE.txt in diesem Ordner)

Veraendert am 22. Dezember 2026 fuer dieses Spiel:
- Pakete zusammengefasst, nicht benoetigte Schriften, Videos und Module weggelassen (quelle/pack.mjs, quelle/post.mjs, quelle/assemble.py)
- Logo ausgetauscht (kira/logo.css, kira/*.svg)
- Vornamen der Beispielpersonen durch erfundene ersetzt, zwei Beispieladressen auf .example gestellt
- Verbindung zum Spiel ergaenzt (kira/bruecke.js, kira/spiel.js)
- Eigener Speicher nur im Arbeitsspeicher, damit das Zuruecksetzen keine anderen Seiten derselben Adresse trifft (kira/idb-ersatz.js, aus fake-indexeddb, Apache-2.0)
- Schluessel fuer die GIF-Suche entfernt, Abmeldung fuehrt zurueck zum Anfang (quelle/client.py)
- Marke in der Oberflaeche auf KIRA umgestellt: Texte in Deutsch, Englisch und Chinesisch, Name der KI-Figur, Auswahllisten, Linkvorlagen und Name der CSV-Datei (quelle/kira.py)
""")
Q = os.path.join(D, 'kira', 'quelle'); os.makedirs(Q, exist_ok=True); R = sys.argv[1] if len(sys.argv) > 1 else None
if R:
    for n in ('pack.mjs', 'post.mjs', 'assemble.py'): shutil.copy(os.path.join(R, n), os.path.join(Q, n + '.txt'))
for n in ('client.py', 'kira.py'): shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), n), os.path.join(Q, n + '.txt'))
for n in ('kira/LIZENZ-AGPL.txt', 'manifest.json'):
    p = os.path.join(D, n)
    if os.path.isfile(p): os.remove(p)
kira.mache(D)
print('fertig', sum(len(f) for _, _, f in os.walk(D)), 'Dateien')
