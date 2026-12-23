"""Aussprache: macht aus dem Text auf dem Bildschirm den Text, den die Sprachausgabe lesen soll.
Der Schlüssel eines Satzes hängt am Bildschirmtext, nicht an der Aussprache. Wer hier etwas ändert, erzeugt die betroffenen
Sätze mit  erzeuge.py --neu '<Muster>'  neu."""
import re
from num2words import num2words

# Wort im Text → so gesprochen. Ganze Wörter, Groß- und Kleinschreibung zählt. Alles andere liest die Stimme von selbst richtig
# (geprüft über Rückerkennung: KI, E-Mail, App, Chat, Link, Team, Drive, Thread, PDF, SMS, CRM, WhatsApp, SharePoint, Workspace, Pipeline)
WORT = {
    'Macro': 'Makro', 'Macros': 'Makros', 'KIRA': 'Kira', 'WLAN': 'Weh-Lahn', 'ID': 'Ai-Di', 'ZIP': 'Zipp', 'IT': 'Ih-Teh', 'GF': 'Geh-Eff', 'LH': 'El Ha', 'AVV': 'Ah-Vau-Vau',
    'CTA': 'Ze-Te-Ah', 'KPI': 'Kah-Peh-Ih', 'DATEV': 'Dahtef', 'RTX': 'Er-Te-Ix', 'AI': 'Äi-Ai', 'alp-109': 'Alp hundertneun', 'nova@agents': 'Nova Ät Agents', 'final_neu_wirklich_final': 'final, neu, wirklich, final',
    'R-4-870': 'Er, vier, achthundertsiebzig', '5070': 'fünfzig siebzig', '365': 'drei fünfundsechzig', 'MacBook': 'Mäckbuck', 'Mac': 'Mäck', 'Kovač': 'Kowatsch', 'GitHub': 'Gitthab', 'Byte': 'Bait', 'KIs': 'Kah-Ihs',
    'Add to Macro': 'Ädd to Makro', 'In 1 week': 'In one week', '1 reply': 'one reply', 'Used 2 tools': 'Used two tools', '30m': 'dreißig Emm', 'release-koordination': 'Rilies Koordination', 'bzw.': 'beziehungsweise', 'z. B.': 'zum Beispiel', 'usw.': 'und so weiter',
}
MONAT = 'Januar|Jänner|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember'
z = lambda n: num2words(int(n), lang='de')
def zahl(s):
    s = s.replace('.', '') if re.fullmatch(r'\d{1,3}(\.\d{3})+', s) else s
    if ',' in s: a, b = s.split(','); return f'{z(a)} Komma ' + ' '.join(z(c) for c in b)
    return 'eins' if s == '1' else z(s)
def ordnung(n): return num2words(int(n), lang='de', to='ordinal') + 'n'

def sprich(t):
    t = re.sub(r'[„“”"‚‘»«]', '', t).replace('…', '...')
    for a, b in sorted(WORT.items(), key=lambda x: -len(x[0])): t = re.sub(rf'(?<![\w]){re.escape(a)}(?![\w])', b, t)
    t = re.sub(r'\s+[–—]\s+', ', ', t); t = t.replace(' & ', ' und '); t = re.sub(r'(?<=\w)&(?=\w)', ' und ', t)
    t = re.sub(r'(?<!\w)@(?!\w)', 'Ät-Zeichen', t); t = re.sub(r'(\w)@(\w)', r'\1 ät \2', t); t = t.replace('_', ' ')
    t = re.sub(r'\b(\d{1,2}):(\d\d) Uhr\b', lambda m: f'{uhr(m[1])} Uhr' + (f' {z(m[2])}' if int(m[2]) else ''), t)
    t = re.sub(r'\bMinute (\d+):(\d\d)\b', lambda m: f'Minute {z(m[1])}, {z(m[2])}', t)
    t = re.sub(r'\b(\d{1,2}):(\d\d)\b', lambda m: f'{uhr(m[1])} Uhr' + (f' {z(m[2])}' if int(m[2]) else ''), t)
    t = re.sub(r'\b(\d{1,2}) Uhr\b', lambda m: f'{uhr(m[1])} Uhr', t)
    t = re.sub(rf'\b((?:[Dd]en|[Dd]em|[Aa]m|[Vv]om|[Zz]um|[Bb]is|[Aa]b|[Ss]eit) )?(\d{{1,2}})\. (?=(?:{MONAT})\b)', lambda m: (m[1] or '') + (ordnung(m[2]) if m[1] else ordnung(m[2])[:-1] + 'r') + ' ', t); t = re.sub(r'\b([Dd]en|[Aa]m|[Dd]em) (\d{1,2})\.(?=\s*$|\s+[A-Z])', lambda m: f'{m[1]} {ordnung(m[2])}.', t)
    t = re.sub(r'\b(\d+),(\d\d) (Euro|Dollar)\b', lambda m: f'{z(m[1])} {m[3]} {z(m[2])}', t); t = re.sub(r'(\d) ?€', r'\1 Euro', t); t = re.sub(r'(\d) ?%', r'\1 Prozent', t); t = re.sub(r'(\d+) min\b\.?', r'\1 Minuten', t)
    t = re.sub(r'\b(\d+)\.(\d{1,2})(?!\d)', lambda m: f'{z(m[1])} Punkt {z(m[2])}', t)
    t = re.sub(r'\d+(?:\.\d{3})+|\d+,\d+|\d+', lambda m: zahl(m[0]), t)
    return re.sub(r'\s+', ' ', t).strip()
def uhr(n): return 'ein' if int(n) == 1 else z(n)

if __name__ == '__main__':
    import sys, json
    for s in json.load(open(sys.argv[1], encoding='utf8')):
        if sprich(s['t']) != re.sub(r'[„“”"‚‘]', '', s['t']): print(s['p'], '|', sprich(s['t']))
