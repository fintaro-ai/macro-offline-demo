#!/usr/bin/env python3
"""Stellt den Quelltext für ein öffentliches Repository zusammen: python3 tools/quelle.py <Zielordner>
Draußen bleiben: fertige Ausgaben, Zwischenbilder, Recherche, der interne Funktionskatalog, das Aufnahmewerkzeug und installierte Pakete.
README.md, AGENTS.md und CLAUDE.md im Ziel bleiben, wie sie sind. Danach prüft der Lauf auf Pfade dieses Rechners."""
import os, re, shutil, sys
VON = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ORDNER = ['.claude/agents', 'css', 'data', 'firmen', 'img', 'js', 'macro', 'mobil', 'packs', 'stimme', 'tools', 'vendor']
EINZELN = r'^(index\.tpl\.html|index\.html|thumb\.jpg|LIZENZEN\.txt|[A-Z0-9-]+\.md)$'
OHNE = re.compile(r'(^|/)(node_modules|__pycache__|bak)/|\.(bak|neu|log|tmp|orig|pyc)$|~$|^data/FORMAT\.md$|^tools/(tour/|touren\.py$|katalog\.js$|pruefen/zwischen)')
BLEIBT = {'README.md', 'AGENTS.md', 'CLAUDE.md'}
if len(sys.argv) < 2: sys.exit(__doc__)
Z = os.path.realpath(sys.argv[1])
if Z == '/' or Z == VON or Z.startswith(VON + '/') or VON.startswith(Z + '/'): sys.exit(f'Nicht hierhin schreiben: {Z}')
if os.path.isdir(Z) and set(os.listdir(Z)) - BLEIBT and not os.path.isfile(f'{Z}/index.tpl.html'): sys.exit(f'Der Ordner ist keine frühere Quelle: {Z}')
def alle(w):
    for d, u, fs in os.walk(w):
        u.sort()
        for f in sorted(fs): yield os.path.relpath(os.path.join(d, f), w).replace(os.sep, '/')
soll = [f for f in os.listdir(VON) if re.match(EINZELN, f) and f not in BLEIBT] + [f'{o}/{f}' for o in ORDNER if os.path.isdir(f'{VON}/{o}') for f in alle(f'{VON}/{o}')]
soll = {f for f in soll if not OHNE.search(f)}; neu = 0
for f in list(alle(Z)) if os.path.isdir(Z) else []:
    if f not in soll and f not in BLEIBT and 'node_modules/' not in f: os.remove(f'{Z}/{f}')
for f in sorted(soll):
    a, b = f'{VON}/{f}', f'{Z}/{f}'
    if os.path.isfile(b) and os.path.getsize(a) == os.path.getsize(b) and open(a, 'rb').read() == open(b, 'rb').read(): continue
    os.makedirs(os.path.dirname(b), exist_ok=True); shutil.copy(a, b); neu += 1
for d, u, fs in os.walk(Z, topdown=False):
    if not os.listdir(d): os.rmdir(d)
pfad = re.compile(rb'/home/user|/tmp/claude|/root/\.c'); schlecht = [f for f in sorted(soll) if not re.search(r'\.(webp|jpg|png|m4a|ogg|mp3|woff2|wasm|bin)$', f) and not f.startswith('macro/') and pfad.search(open(f'{VON}/{f}', 'rb').read())]
print(len(soll), 'Dateien,', round(sum(os.path.getsize(f'{VON}/{f}') for f in soll) / 1e6), 'MB,', neu, 'neu'); print('Pfade dieses Rechners in:', schlecht or 'keiner Datei')
