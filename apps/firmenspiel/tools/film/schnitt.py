"""Rohschnitt: setzt aufgenommene Szenen und Sprecherstimme zu einem Film zusammen. Aufruf: python3 tools/film/schnitt.py <Arbeitsordner> <ziel.mp4>"""
import json, os, subprocess, sys, wave
H = os.path.dirname(os.path.abspath(__file__)); W, Z = sys.argv[1], sys.argv[2]
B = json.loads(subprocess.check_output(['node', '-e', f"console.log(JSON.stringify(require('{H}/drehbuch.js')))"]))
T = json.load(open(W + '/zeiten.json')); C = W + '/clips'; O = W + '/schnitt'; os.makedirs(O, exist_ok=True)
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
NAME = {'luft':'Firma von oben','buero':'Das Büro','rundflug':'Rundflug','miniatur':'Miniatur','brettspiel':'Brettspiel','modellbahn':'Modellbahn','kloetze':'Klötzchenstadt','comic':'Comic-Büro','fensterraum':'Alle Bildschirme','zeittunnel':'Zeittunnel','haus':'Blick ins Haus','anruf':'Im Gespräch','tafel':'Pinnwand','schreibtisch':'Schreibtisch','nachrichten':'Nachrichten','abteilungen':'Abteilungen','bruecke':'Alles auf einen Blick','leinwand':'Großer Tisch','landkarte':'Landkarte','eintauchen':'Näher heran','sternbild':'Sternbild','wissen':'Firmengedächtnis','briefing-a':'Kurz anhören','briefing-b':'Unterschriftenmappe','briefing-c':'Wer entscheidet was','morgenblatt':'Morgenblatt','stories':'Karte für Karte','tag':'Dein Tag','einrichten':'Einziehen','lernen':'Lernweg','level':'Level'}
teile = []
def txt(s, i):
    p = f'{O}/t{i}.txt'; open(p, 'w').write(s); return p
def stueck(clip, dauer, unten=None, oben=None):
    n = len(teile); out = f'{O}/s{n:03}.mp4'; hand = clip.endswith('-hand')
    vf = 'scale=-2:1080,pad=1920:1080:(ow-iw)/2:0:color=0x272F3C' if hand else 'scale=1920:1080'
    vf += f',fps=30,tpad=stop_mode=clone:stop_duration={dauer:.3f}'
    for j, (s, y, g) in enumerate([(unten, 'h-th-70', 52), (oben, '56', 40)]):
        if s: vf += f",drawtext=fontfile={F}:textfile={txt(s, f'{n}-{j}')}:fontsize={g}:fontcolor=white:box=1:boxcolor=0x272F3C@0.92:boxborderw=22:x=(w-tw)/2:y={y}"
    subprocess.run(['ffmpeg','-v','error','-y','-framerate','30','-i',f'{C}/{clip}/%04d.jpg','-vf',vf,'-frames:v',str(max(1,round(dauer*30))),'-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p',out], check=True); teile.append(out)
ton = []
for s in B['szenen']:
    z = T[s['id']]; dauer = z['dauer'] + s.get('nach', .3) + .2; dauer = round(dauer * 30) / 30; ton.append((f"{W}/ton/{s['id']}.wav", dauer))
    if s['art'] == 'welten':
        ids = [b for b in s['bei'] if b]; vor = 1.0; rest = dauer - vor
        gew = [len(t) + 6 for t in z['text'][1:]]; stueck(ids[0], vor, s['gruppe'])
        for i, (w, g) in enumerate(zip(ids, gew)): stueck(w, rest * g / sum(gew), NAME.get(w, w), s['gruppe'])
    elif s['art'] == 'punkt': stueck(s['clip'], dauer, s['kopf'], f"{s['nr']} von 5")
    elif s['art'] == 'handy': stueck(s['clip'], dauer / 2, s['kopf'], '5 von 5'); stueck(s['hinten'], dauer / 2, s['kopf'], '5 von 5')
    elif s['art'] == 'titel': stueck('titel-luft', dauer, 'KIRA Firmenspiel', 'Ein Theme für Macro und SyncLogin')
    elif s['art'] == 'schichten': stueck('theme', dauer / 2, 'Außen: die Spielwelt'); stueck('macro', dauer / 2, 'Innen: Macro')
    elif s['art'] == 'schichten2': stueck('macro', dauer, 'SyncLogin: anmelden, verbinden, erlauben', 'Noch nicht angeschlossen')
    elif s['art'] == 'zahl': stueck('kloetze', dauer, 'Eine Firma, 34 Welten')
    elif s['art'] == 'geraete':
        for c in s['clips']: stueck(c, dauer / 3, 'Im Browser, am Handy und am Computer')
    else: stueck('titel-luft', dauer, 'Heute: Beispieldaten', 'Nächster Schritt: echtes Macro mit SyncLogin')
    print(s['id'], dauer, flush=True)
open(f'{O}/v.txt', 'w').write(''.join(f"file '{p}'\n" for p in teile))
# Ton: jede Szene auf ihre Länge auffüllen und aneinanderhängen
with wave.open(ton[0][0]) as a: sr = a.getframerate()
with wave.open(f'{O}/ton.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    for p, d in ton:
        with wave.open(p) as a: x = a.readframes(a.getnframes())
        vor = b'\0\0' * int(.2 * sr); n = int(d * sr) * 2; y = (vor + x)[:n]; w.writeframes(y + b'\0' * (n - len(y)))
subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',f'{O}/v.txt','-i',f'{O}/ton.wav','-c:v','copy','-c:a','aac','-b:a','128k','-movflags','+faststart','-shortest',Z], check=True); print('fertig', Z)
