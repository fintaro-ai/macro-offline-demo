#!/usr/bin/env python3
"""Findet Regeln in css/sicht/*.css, die auch andere Ansichten treffen: Jede Regel muss mit der Vorsilbe der Ansicht oder mit body[data-sicht=…] beginnen.
Aufruf: python3 tools/pruefen/klassen.py   (Rückgabe 1, wenn etwas gefunden wurde)"""
import re, glob, os, collections, sys
HIER = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
def teile(s):
    out, tief, cur = [], 0, ''
    for c in s:
        if c in '([': tief += 1
        if c in ')]': tief -= 1
        if c == ',' and not tief: out.append(cur); cur = ''
        else: cur += c
    return out + [cur]
funde = 0
for f in sorted(glob.glob(HIER + '/css/sicht/*.css')):
    n = os.path.basename(f)[:-4]; t = re.sub(r'/\*.*?\*/', '', open(f, encoding='utf8').read(), flags=re.S); t = re.sub(r'@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}', '', t)
    erste = collections.Counter(); regeln = []
    for sel in re.findall(r'([^{};]+)\{', t):
        if sel.strip().startswith('@'): continue
        for s in teile(sel):
            s = s.strip(); regeln.append(s)
            for k in set(re.findall(r'\.([a-z]+)(?=-|[ .:>\[,)+~]|$)', s)): erste[k] += 1
    vor = next((k for k, _ in erste.most_common() if k not in ('ic', 'btn', 'rk', 'av')), '')
    for s in regeln:
        if 'data-sicht' in s or re.search(r'\.' + vor + r'(-|[ .:>\[,)+~]|$)', s) or re.match(r'^(from|to|\d+%)', s): continue
        print(f'{n} ({vor}-): {s[:140]}'); funde += 1
print(f'{funde} Regeln ohne Vorsilbe'); sys.exit(1 if funde else 0)
