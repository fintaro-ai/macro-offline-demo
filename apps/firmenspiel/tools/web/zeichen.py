# Macht aus den Vorlagen (tools/web/zeichen.js) alle App-Zeichen und Startbilder, klein gerechnet mit wenigen Farben: python3 tools/web/zeichen.py
import json, os
from PIL import Image, ImageDraw
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/zeichen')
lade = lambda n: Image.open(f'vorlage/{n}.png').convert('RGBA'); hell, dunkel = lade('wort-hell'), lade('wort-dunkel'); hell, dunkel = (i.crop(i.getbbox()) for i in (hell, dunkel))
GRUND = ((39, 47, 60), (20, 25, 34))  # Schiefer aus dem Logo, nach unten dunkler
def flaeche(n, rund=0):
    i = Image.new('RGB', (1, 256)); i.putdata([tuple(round(a + (b - a) * y / 255) for a, b in zip(*GRUND)) for y in range(256)]); i = i.resize((n, n)).convert('RGBA')
    if rund:
        m = Image.new('L', (n * 4, n * 4)); ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), round(n * 4 * rund), 255); i.putalpha(m.resize((n, n), Image.LANCZOS))
    return i
def mitte(i, w, breite, y=0):
    w = w.resize((round(breite), round(breite * w.height / w.width)), Image.LANCZOS); i.alpha_composite(w, ((i.width - w.width) // 2, (i.height - w.height) // 2 + y)); return i
def balken(i, breite, y, h):  # ein kleiner Bildschirmstrich unter dem Namen: hier läuft Arbeit
    n = 4; m = Image.new('RGBA', (i.width * n, i.height * n)); x = (i.width - breite) / 2; ImageDraw.Draw(m).rounded_rectangle((x * n, y * n, (x + breite) * n, (y + h) * n), h * n / 2, (255, 255, 255, 60)); ImageDraw.Draw(m).rounded_rectangle((x * n, y * n, (x + breite * .62) * n, (y + h) * n), h * n / 2, (255, 174, 0, 255)); i.alpha_composite(m.resize(i.size, Image.LANCZOS)); return i
def app(n, rund, anteil): i = mitte(flaeche(n, rund), dunkel, n * anteil, -round(n * .045)); return balken(i, n * anteil, n * .655, max(2, n * .042))
def sichern(i, name): (i if i.mode == 'RGBA' else i.quantize(256, method=Image.Quantize.MEDIANCUT, dither=0)).save(name + '.png', optimize=True)  # runde Zeichen in vollen Farben, sonst gibt es Streifen im Verlauf
for n in (192, 512): sichern(app(n, .22, .78), f'zeichen-{n}'); sichern(app(n, 0, .6).convert('RGB'), f'maske-{n}')  # Maske: alles Wichtige in den inneren 80 %
sichern(app(180, 0, .78).convert('RGB'), 'apfel-180')
sichern(app(1024, 0, .74).convert('RGB'), 'laden-1024')  # nur für mobil/, kommt nicht in die Web-Fassung
for farbe, grund, wort in (('hell', (245, 245, 245), hell), ('dunkel', (14, 14, 14), dunkel)):  # Startbild der echten App (mobil/), sonst sieht man beim Öffnen das Zeichen des Werkzeugs. Quadratisch, am Handy bleibt davon gut die mittlere Hälfte
    mitte(Image.new('RGBA', (2732, 2732), grund + (255,)), wort, 2732 * .22).convert('RGB').quantize(16, method=Image.Quantize.MEDIANCUT, dither=0).save(f'laden-start-{farbe}.png', optimize=True); wort.resize((480, round(480 * wort.height / wort.width)), Image.LANCZOS).save(f'laden-wort-{farbe}.png', optimize=True)
k = dunkel.crop((0, 0, round(dunkel.width * .272), dunkel.height)); i = flaeche(128, .24); k = k.resize((round(76 * k.width / k.height), 76), Image.LANCZOS); i.alpha_composite(k, ((128 - k.width) // 2, 20)); balken(i, 72, 104, 9); i.resize((32, 32), Image.LANCZOS).save('zeichen-32.png', optimize=True)
w = dunkel.resize((400, round(400 * dunkel.height / dunkel.width)), Image.LANCZOS); i = Image.new('RGBA', (512, 512), (255, 255, 255, 0)); weiss = Image.new('RGBA', w.size, (255, 255, 255, 255)); weiss.putalpha(w.getchannel('A')); i.alpha_composite(weiss, (56, (512 - w.height) // 2)); i.save('einfarbig-512.png', optimize=True)
for n in ('fern', 'zuschauen', 'nachrichten'): sichern(mitte(flaeche(96, .5), lade(n), 54), f'kurz-{n}')
for f in os.listdir('.'):
    if f.startswith('start-'): os.remove(f)
for g in json.load(open('../startbilder.json')):
    for lage in g['lagen']:
        b, h = (g['b'] * g['x'], g['h'] * g['x']) if lage == 'portrait' else (g['h'] * g['x'], g['b'] * g['x'])
        for farbe, grund, wort in (('hell', (245, 245, 245), hell), ('dunkel', (14, 14, 14), dunkel)):
            i = mitte(Image.new('RGBA', (b, h), grund + (255,)), wort, min(b, h) * (.4 if g['x'] == 3 or g['b'] < 500 else .3)); i.convert('RGB').quantize(16, method=Image.Quantize.MEDIANCUT, dither=0).save(f'start-{b}x{h}-{farbe}.png', optimize=True)
l = {f: os.path.getsize(f) for f in os.listdir('.') if f.endswith('.png')}; s = [v for k, v in l.items() if k.startswith('start-')]; print(len(l), 'Dateien,', sum(l.values()) // 1000, 'KB, Startbilder im Schnitt', sum(s) // len(s) // 1000, 'KB, größtes', max(s) // 1000, 'KB')
