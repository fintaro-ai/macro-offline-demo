# Fasst im fertigen Paket die kleinsten Bildbögen einer Abteilung zu zweit zusammen, bis die Dateizahl passt.
#   python3 tools/buendeln.py <Ausgabeordner> [Höchstzahl]
import json, os, re, sys, collections
from PIL import Image
Z, MAX = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 500
zahl = lambda: sum(len(f) for _, _, f in os.walk(Z)); T = f'{Z}/data/touren.js'; s = open(T, encoding='utf8').read(); m = re.search(r'\nV\.packs = (\{.*\});', s); pack = json.loads(m[1]); vorher = len(pack)
gr = collections.defaultdict(list)
for z in {v[0] for v in pack.values()}: gr[z.rsplit('-', 1)[0]].append(z)
g = lambda z: os.path.getsize(f'{Z}/packs/{z}.webp'); paare = []
for l in gr.values(): l.sort(key=g); paare += [(l[i], l[i + 1]) for i in range(0, len(l) - 1, 2)]
paare.sort(key=lambda p: g(p[0]) + g(p[1]))
for a, b in paare:
    if zahl() <= MAX: break
    A, B = (Image.open(f'{Z}/packs/{x}.webp').convert('RGB') for x in (a, b))
    if A.height + B.height > 12000: continue
    n = Image.new('RGB', (max(A.width, B.width), A.height + B.height)); n.paste(A, (0, 0)); n.paste(B, (0, A.height)); n.save(f'{Z}/packs/{a}.webp', 'WEBP', quality=84, method=4); os.remove(f'{Z}/packs/{b}.webp')
    for v in pack.values():
        if v[0] == b: v[0] = a; v[1] += A.height
assert len(pack) == vorher and all(os.path.isfile(f'{Z}/packs/{v[0]}.webp') for v in pack.values())
open(T, 'w', encoding='utf8').write(s[:m.start(1)] + json.dumps(pack, ensure_ascii=False, separators=(',', ':')) + s[m.end(1):]); print(zahl(), 'Dateien')
sys.exit(zahl() > MAX)
