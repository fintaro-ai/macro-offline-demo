# Setzt index.html aus index.tpl.html und der Reihenfolge der Skripte zusammen: python3 tools/seite.py
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..')
E = 'stoffkit stoff ao post himmel strom holo figuren leben stufen'.split()
# SICHTEN="tag buero" und ZIEL=ordner/index.html bauen eine Ausgabe mit ausgewählten Ansichten
SICHTEN = os.environ.get('SICHTEN', 'zuschauen fern satz haus anruf tafel wissen lernen rundflug einrichten abteilungen nachrichten schreibtisch morgenblatt briefing-a briefing-b briefing-c stories level fensterraum miniatur kloetze comic brettspiel modellbahn zeittunnel leinwand landkarte eintauchen sternbild tag bruecke buero').split()
js = ['build'] + ['engine/' + e for e in E] + ['stadt', 'world', 'engine/haus', 'engine/ton', 'engine/live', 'voice', 'ui', 'echt', 'talk', 'games', 'macro', 'stage', 'flug', 'alarm', 'duell', 'leiste', 'auftrag', 'runde', 'arbeit', 'status', 'zeit', 'spiel', 'budget', 'freigabe', 'logos', 'abteilungen', 'avatar', 'fenster', 'drei', 'daumen', 'flaeche', 'level', 'rede', 'gefuehl', 'sicht', 'wahl'] + ['sicht/' + f for f in SICHTEN] + ['main']
js = [j for j in js if os.path.isfile(f'js/{j}.js')]
firmen = sorted(f for f in os.listdir('firmen') if f.endswith('.js') and not f.startswith('_'))
t = open('index.tpl.html', encoding='utf8').read()
css = '\n'.join(f'<link rel="stylesheet" href="css/{c}.css">' for c in ['fenster', 'drei'] + ['sicht/' + c for c in ['wahl'] + SICHTEN] if os.path.isfile(f'css/{c}.css'))
open(os.environ.get('ZIEL', 'index.html'), 'w', encoding='utf8').write(t.replace('@@CSS@@', css).replace('@@FIRMEN@@', '\n'.join(f'<script src="firmen/{f}"></script>' for f in firmen)).replace('@@JS@@', '\n'.join(f'<script src="js/{j}.js"></script>' for j in js)))
print(len(js), 'Skripte,', len(firmen) + 1, 'Firmen')
