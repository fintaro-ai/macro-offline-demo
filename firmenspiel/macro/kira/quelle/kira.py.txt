#!/usr/bin/env python3
"""Stellt den Macro-Client auf die Marke KIRA um. Mehrfach ausführbar: python3 tools/kira.py [Ordner]
Bricht ab, ohne etwas zu schreiben, wenn eine erwartete Stelle fehlt oder danach noch ein anderer Markenname sichtbar wäre.
Übersetzungsschlüssel, Kennungen und der Hinweis auf die Quelle (AGPL) bleiben: Sie stehen nie auf dem Bildschirm oder müssen bleiben."""
import os, re, sys, zipfile

DE, EN, ZH = 'start-B0vwF-_3.js', 'start-Y7EjjUku.js', 'teil-12-C1p_wbdd.js'
MARKEN, VORLAGEN, KAPITEL, GELD, FENSTER = 'start-Bzza9cT_.js', 'teil-15-CMQN3UmK.js', 'teil-25-BR6RIpo1.js', 'seite-finance-CYPJzNie.js', 'teil-26-B635clES.js'
KIRA = r'(?<![\w$])Kira(?![\w$])'  # „Kira“ als Wort, nicht in Schlüsseln wie linkPresetKiraFocus
FREMD = r'fintaro-(angebot|postfach|termin)\b'  # Kapitel, stehen in kopierten Links

# Datei: (Muster, neu, Anzahl der Stellen)
TAUSCH = {
    DE: [
        (r'(fintaroAddressee:`)fintaro\|', r'\1', 1),
        (r'(brandFintaro:`)Fintaro`', r'\1KIRA`', 1),
        (r'`Fintaro Finance`', '`KIRA Finanzen`', 1),
        (r'Konten und Planung im blauen Finance-Theme\.', 'Konten und Planung.', 1),
        (r'`Fintaro · ', '`KIRA · ', 2),
        (r'`Fintaro auf Deutsch, angemeldet: Fintaro spielt', '`KIRA auf Deutsch, angemeldet: KIRA spielt', 1),
        (KIRA, 'KIRA', 10)],
    EN: [
        (r'(fintaroAddressee:`)fintaro\|', r'\1', 1),
        (r'(brandFintaro:`)Fintaro`', r'\1KIRA`', 1),
        (r'`Fintaro Finance`', '`KIRA Finance`', 1),
        (r'accounts and planning in the blue Finance theme\.', 'accounts and planning.', 1),
        (r'`Fintaro · ', '`KIRA · ', 2),
        (r'`Fintaro in German, signed in: Fintaro plays', '`KIRA in German, signed in: KIRA plays', 1),
        (FREMD, r'kira-\1', 7),
        (KIRA, 'KIRA', 10)],
    ZH: [(r'(fintaroAddressee:`)fintaro\|', r'\1kira|', 2)],
    # Name der KI-Figur; die leeren Fremdmarken stehen nicht mehr im Branding Studio
    MARKEN: [
        (r'(id:`fintaro`,name:`)Fintaro`', r'\1KIRA`', 1),
        (r'(id:`kira`,name:`)Kira`', r'\1KIRA`', 1),
        (r'(brands:\[)`fintaro-workspace`,`fintaro-finance`,`fintaro-website`,', r'\1', 1)],
    # Vorlagen für Links und Galerie: auf die Marke kira, die doppelte Vorlage „Gesamter Ablauf“ fällt weg
    VORLAGEN: [
        (r'\{id:`fintaro-gesamter-ablauf`,.*?tour:`gesamter-ablauf`\}\},', '', 1),
        (r'(\{id:`)fintaro-rechnung(`.*?brand:`)fintaro-workspace`', r'\1kira-rechnung\2kira`', 1),
        (r'(\{id:`)fintaro-finance(`.*?brand:`)fintaro-finance`', r'\1kira-finanzen\2kira`', 1),
        (r'(H\$3=\[`macro`,`kira`),`fintaro`\]', r'\1]', 1)],
    KAPITEL: [(r'`fintaro\*`', '`kira*`', 1), (FREMD, r'kira-\1', 3)],
    GELD: [
        (r'aus dem Fintaro-CSV-Export', 'aus dem KIRA-CSV-Export', 1),
        (r'`Fintaro-Q4-2026\.csv`', '`KIRA-Q4-2026.csv`', 1),
        (r'`Soll Fintaro die', '`Soll KIRA die', 1),
        (r'`Allow Fintaro to', '`Allow KIRA to', 1)],
    # Nachgestelltes Gespräch (?meeting-live) und Übersicht der Demo-Steuerung
    FENSTER: [
        (r'(Meeting Live · )Fintaro`', r'\1KIRA`', 1),
        (r'`Fintaro einladen`,`Invite Fintaro`', '`KIRA einladen`,`Invite KIRA`', 1),
        (r'Laden Sie Fintaro ein', 'Laden Sie KIRA ein', 1),
        (r'Invite Fintaro to start', 'Invite KIRA to start', 1),
        (r'</span>Fintaro`', '</span>KIRA`', 1),
        (r'aria-label=Fintaro>', 'aria-label=KIRA>', 1),
        (r'`Fintaro in einem simulierten', '`KIRA in einem simulierten', 1),
        (r'`Try Fintaro in', '`Try KIRA in', 1),
        (r'`meeting live fintaro ', '`meeting live kira ', 1),
        (r'(?<=\[`kira`),`fintaro`(?=\]\.find)', '', 1)],
}

# Was „fintaro“ heißen darf, weil es niemand liest: Schlüssel, Kennungen, Attribute für CSS und Prüfungen
TECHNIK = [re.compile(m) for m in (
    r'\bfintaro[A-Z]\w*', r'\blinkPresetFintaro\w+', r'\bbrandFintaro\b', r'\bFINTARO_[A-Z_]+', r'\b_leer_fintaro_\w+', r'\binit__leer_fintaro_\w+',
    r'\bfintaro-(workspace|finance|website)\b', r'\bfintaro-(introduce|train|replay-lesson|offer|inbox|booking|lessons)\b', r'\bdata-demo-fintaro-[a-z-]+',
    r'(?<=id:`)fintaro(?=`)', r'(?<=startsWith\(`)fintaro(?=`)', r'(?<=\}:)fintaro(?=`)', r'(?<=[,{])fintaro(?=:)', r'(?<=\br\.)fintaro\b',
    r'(?<=VITE_DEMO_SITE_URL:`)https://fintaro-ai\.github\.io/macro-offline-demo/(?=`)',  # wird nirgends gelesen
    r'<!-- Macro-Webclient, GNU AGPL v3, aus https://github\.com/fintaro-ai/macro-offline-demo\..*?-->')]  # Quelle, Pflicht nach AGPL
LIZENZ = ('LICENSE.txt', 'kira/AENDERUNGEN.txt', 'kira/quelle/')  # gehören zur Lizenzansicht, nicht zur Oberfläche


def sichtbar(text):
    """Alle Fundstellen, die keine technische Kennung sind"""
    frei = [m.span() for t in TECHNIK for m in t.finditer(text)]
    return [text[max(0, m.start() - 60):m.end() + 60].replace('\n', ' ') for m in re.finditer('fintaro', text, re.I) if not any(a <= m.start() and m.end() <= b for a, b in frei)]


def mache(ordner):
    neu = {}
    for f, liste in TAUSCH.items():
        s = t = open(os.path.join(ordner, f), encoding='utf8').read(); zahl = 0
        for muster, ersatz, soll in liste:
            t, n = re.subn(muster, ersatz, t)
            if n not in (0, soll): sys.exit(f'{f}: {n} statt {soll} Stellen für {muster}')
            zahl += n
        if s != t: neu[f] = t
        print(f'{f}: {zahl} Stellen auf KIRA umgestellt')
    schlecht = []
    for w, _, namen in os.walk(ordner):
        for n in namen:
            p = os.path.join(w, n); f = os.path.relpath(p, ordner).replace(os.sep, '/')
            if f.startswith(LIZENZ): continue
            if re.search('fintaro', f, re.I): schlecht.append(f'{f}: Dateiname')
            if n.endswith(('.docx', '.xlsx', '.pptx')):
                with zipfile.ZipFile(p) as z: texte = [re.sub('<[^>]+>', '', z.read(x).decode('utf8', 'ignore')) for x in z.namelist() if x.endswith(('.xml', '.rels'))]
            elif n.endswith(('.js', '.css', '.html', '.svg', '.json', '.txt')): texte = [neu.get(f) or open(p, encoding='utf8').read()]
            else: continue
            schlecht += [f'{f}: …{x}…' for t in texte for x in sichtbar(t)]
    # Gegenprobe: Jede neue Fassung muss wirklich drin sein, sonst hat ein Muster still nichts gefunden
    for f, muss in (((DE, '`KIRA Finanzen`'), (EN, '`KIRA Finance`'), (ZH, 'fintaroAddressee:`kira|'), (MARKEN, 'id:`fintaro`,name:`KIRA`'), (VORLAGEN, 'id:`kira-finanzen`'), (KAPITEL, '`kira-angebot`'), (GELD, '`Soll KIRA die'), (FENSTER, 'Meeting Live · KIRA'))):
        if muss not in (neu.get(f) or open(os.path.join(ordner, f), encoding='utf8').read()): schlecht.append(f'{f}: {muss} fehlt')
    if schlecht: sys.exit('ABBRUCH, nichts geschrieben. Noch sichtbar:\n' + '\n'.join(schlecht))
    for f, t in neu.items():  # erst daneben schreiben, dann tauschen: Der Client ist nie halb da
        p = os.path.join(ordner, f)
        with open(p + '.neu', 'w', encoding='utf8') as d: d.write(t)
        os.replace(p + '.neu', p)
    print('KIRA: keine sichtbare Fremdmarke,', len(neu), 'Dateien geändert')


if __name__ == '__main__': mache(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'macro'))
