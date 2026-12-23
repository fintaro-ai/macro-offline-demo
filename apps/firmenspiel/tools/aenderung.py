#!/usr/bin/env python3
"""Vergleicht ausgabe/ mit einer gespeicherten Dateiliste des Artifacts:  python3 tools/aenderung.py <Liste> <Ziel.json>"""
import sys, re, os, json, hashlib
s = open(sys.argv[1], encoding='utf8').read(); alt = dict(re.findall(r'"path":"([^"]+)","size":\d+,"content_type":"[^"]*","sha256":"([0-9a-f]{64})"', s)); neu = {}
for d, _, fs in os.walk('ausgabe'):
    for f in fs: p = os.path.join(d, f); neu[os.path.relpath(p, 'ausgabe')] = (hashlib.sha256(open(p, 'rb').read()).hexdigest(), os.path.getsize(p))
ge = sorted(p for p in neu if alt.get(p) != neu[p][0]); weg = [p for p in alt if p not in neu]
json.dump({'files': [{'as': p, 'path': os.path.abspath('ausgabe/' + p)} for p in ge], 'remove': weg}, open(sys.argv[2], 'w'))
print(len(alt), 'online,', len(neu), 'neu,', len(ge), 'geändert,', round(sum(neu[p][1] for p in ge) / 1e6, 1), 'MB, weg:', len(weg)); print(' '.join(p for p in ge if not p.startswith('img/leute'))); print(json.dumps(weg))
