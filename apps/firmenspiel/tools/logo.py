# Setzt in die aufgenommenen Bilder dasselbe KIRA-Logo, das auch der laufende Client zeigt (neben dem Einklappknopf). tours/ -> bild/
import os, glob, sys
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..'); os.makedirs('bild', exist_ok=True)
logo = Image.open(sys.argv[1]).convert('RGBA'); n = k = 0  # Logo als PNG, 63 x 20 CSS-Pixel in 3facher Größe
for f in sorted(glob.glob('tours/*.webp')):
    z = 'bild/' + os.path.basename(f)
    try:
        if os.path.isfile(z) and os.path.getmtime(z) >= os.path.getmtime(f): continue
        im = Image.open(f).convert('RGB')
    except (FileNotFoundError, OSError): continue  # wird gerade neu aufgenommen
    s = im.width / 1200; b = tuple(round(v * s) for v in (46, 10, 116, 34)); ex = im.crop(b).getextrema(); knopf = im.crop(tuple(round(v * s) for v in (14, 12, 34, 32))).getextrema()
    if all(h - l < 6 for l, h in ex) and any(h - l > 60 for l, h in knopf) and ex[0][0] > 200:
        l = logo.resize((round(63 * s), round(20 * s)), Image.LANCZOS); im.paste(l, (round(48 * s), round(12 * s)), l); k += 1
    im.save(z, 'WEBP', quality=93, method=1); n += 1
print(n, 'Bilder neu,', k, 'mit Logo')
