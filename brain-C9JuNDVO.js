import{J as e,Q as t,at as n,it as r,nt as i,rt as a,tt as o}from"./session-DYp3-Tyy.js";var s=`---
titel: So nutzen wir den Assistenten
autor: Alice Berger
aktualisiert: 2026-11-02
tags: [assistent, regeln, freigabe]
---
# So nutzen wir den Assistenten

Der Assistent läuft auf unserem eigenen Server im Haus. Nichts von dem, was wir fragen oder speichern, verlässt die Firma.

## Regeln
1. **Ins Brain kommt nur Freigegebenes.** Wer „Merken Sie sich …“ sagt, erzeugt einen Vorschlag. Freigeben dürfen die Verantwortlichen des jeweiligen Bereichs.
2. **Jeder sieht nur seinen Bereich.** Vertrieb sieht Vertrieb, Projektteams sehen ihr Projekt, Allgemeines sehen alle.
3. **Quellen nennen.** Der Assistent antwortet immer mit Quelle. Ohne Quelle: nachfragen.
4. **Keine Passwörter, keine IBANs** in Notizen.

## Ansprechpartnerin
Alice Berger (IT-Leitung) – bei Fragen zu Zugängen und Freigaben.
`,c=`---
titel: Alpenblick Maschinenbau GmbH – Überblick
autor: Geschäftsführung
aktualisiert: 2026-10-14
tags: [firma, vision, standorte]
---
# Alpenblick Maschinenbau GmbH

Familiengeführter Sondermaschinenbau aus Wels, gegründet 1987. **86 Mitarbeitende** in fünf Bereichen: Vertrieb, Konstruktion, Fertigung, Instandhaltung und Verwaltung.

## Vision
Wir bauen Anlagen, die 30 Jahre laufen – und wir wissen auch in 30 Jahren noch, warum sie so gebaut sind.

## Geschäftsbereiche
- **Kühl- und Prozessanlagen** für Lebensmittel und Pharma (rund 60 % des Umsatzes)
- **Fördertechnik** für Logistikzentren
- **Service und Ersatzteile** (wachsend, hohe Marge)

## Standorte
- Wels (Zentrale, Fertigung)
- Linz (Service-Stützpunkt)

## Wichtige Projekte 2026
- [[projekte/nordlicht/projektsteckbrief|Projekt Nordlicht]] – neuer Fertigungsleitstand für Linie 3
- Großangebot [[vertrieb/angebote/a-2026-114-polarwerk|Polarwerk Kühlanlage]]

Umsatz 2025: 31,2 Mio €. Ziel 2026: 34 Mio €.
`,l=`---
titel: Urlaub und Abwesenheit
autor: Dana Huber
aktualisiert: 2026-09-01
tags: [hr, urlaub]
---
# Urlaub und Abwesenheit

- Urlaub mindestens **zwei Wochen vorher** im HR-Portal beantragen, zwischen 15.12. und 6.1. vier Wochen vorher.
- Krankmeldung bis 9 Uhr telefonisch bei der Teamleitung, ab dem dritten Tag mit Bestätigung.
- Betriebsurlaub 2026: **24.12.2026 bis 6.1.2027**.
- Vertretung im Kalender eintragen; im Vertrieb zusätzlich Kunden-Abwesenheitsnotiz mit Vertretung.
`,u=`---
titel: Kritische Ersatzteile
autor: Erich Moser
aktualisiert: 2026-10-30
tags: [ersatzteile]
projekte: [nordlicht]
---
# Kritische Ersatzteile

| Teil | Lager | Lieferzeit | Bezugsquelle |
| --- | --- | --- | --- |
| CPU 945 (S5) | 1 Stück | nicht mehr lieferbar | Fa. Brandl, gebraucht |
| Hydraulikpumpe Presse | 0 | 6 Wochen | Hersteller |
| Kettenglied Querförderer | 40 | 1 Woche | Großhandel |
`,d=`---
titel: Linie 3 – Wartung und Eigenheiten
autor: Erich Moser
aktualisiert: 2026-10-30
tags: [linie-3, wartung, s5]
projekte: [nordlicht]
quelle: Wissensübergabe (Offboarding-Gespräch 2)
---
# Linie 3 – Wartung und Eigenheiten

- Die **S5-Steuerung** hat eine Sonderbelegung: Eingang E 4.7 ist nicht der Not-Aus, sondern die Lichtschranke am Auslauf. Der Not-Aus liegt auf E 5.0. Steht so in keinem Plan.
- Nach einem Stromausfall **immer zuerst den Hydraulikdruck prüfen** (Soll 160 bar), sonst fährt die Presse ruckartig an.
- Die Kette am Querförderer längt sich schneller als angegeben: alle **6 Monate** nachspannen, nicht jährlich.
- Ersatzteile für die S5 gibt es nur noch bei **Fa. Brandl in Steyr** (Herr Brandl junior).
`,f=`---
titel: Rufbereitschaft Instandhaltung
autor: Erich Moser
aktualisiert: 2026-11-02
tags: [bereitschaft, schicht]
---
# Rufbereitschaft Instandhaltung

- Bereitschaft wechselt **montags um 6 Uhr**, Übergabe im Schichtbuch.
- Erst die Elektrik (Florian Mayr) anrufen, bei Hydraulik direkt die Mechanik (Hannes Gruber).
- Einsätze über 2 Stunden am Wochenende werden im Folgemonat als Zeitausgleich abgegolten.
- Ab Jänner 2027 übernimmt Florian Mayr die Einteilung.
`,p=`---
titel: KI-Server – Betrieb
autor: Alice Berger
aktualisiert: 2026-11-05
tags: [assistent, server, betrieb]
---
# KI-Server

Synology im Serverraum Wels, Rack 2. Läuft als Docker-Compose-Projekt „assistent-nas“.

- Login für alle Dienste: **Pocket ID** mit Passkey
- Second Brain: Git-Server **Forgejo**, ein Repo pro Bereich
- Suche: Qdrant, Embeddings lokal mit EmbeddingGemma 2
- Fernwartung durch den Anbieter über Tailscale, keine offenen Ports
- Backup: nächtlich auf das zweite NAS im Gebäude B

Wartungsfenster: Dienstag 18–19 Uhr.
`,m=`---
titel: Gruppen und Zugänge
autor: Alice Berger
aktualisiert: 2026-11-05
tags: [rechte, gruppen]
---
# Gruppen und Zugänge

| Gruppe | Sieht | Darf freigeben |
| --- | --- | --- |
| alle | Allgemein | – |
| vertrieb | Vertrieb | Vertrieb |
| nordlicht | Projekt Nordlicht | Projekt Nordlicht |
| it | IT, Allgemein | IT, Allgemein |
| office | Instandhaltung (Übergabe), Allgemein | Allgemein, Instandhaltung |
| technik | Instandhaltung | – |

Neue Mitarbeitende bekommen beim Eintritt die Gruppe „alle“ und ihre Abteilung.
`,h=`---
titel: Projekt Nordlicht – Entscheidungen
autor: Clara Wimmer
aktualisiert: 2026-10-20
tags: [projekt, entscheidungen]
projekte: [nordlicht]
---
# Entscheidungen

- **12.05.2026** – Leitstand läuft auf eigenem Server im Haus, nicht in der Cloud. Grund: Netzwerk der Fertigung ist vom Internet getrennt.
- **03.09.2026** – Altsteuerung wird nicht ersetzt, sondern über ein Gateway angebunden. Ersparnis rund 180.000 €.
- **20.10.2026** – Go-live auf 15.01.2027 verschoben (vorher 01.12.2026).
`,g=`---
titel: Projekt Nordlicht – Meilensteine
autor: Clara Wimmer
aktualisiert: 2026-11-04
tags: [projekt, meilensteine]
projekte: [nordlicht]
---
# Meilensteine

| Meilenstein | Termin | Stand |
| --- | --- | --- |
| Anforderungen abgenommen | 30.04.2026 | erledigt |
| Hardware geliefert | 15.07.2026 | erledigt |
| Schnittstelle Altsteuerung S5 | 30.09.2026 | **verzögert**, neu 27.11.2026 |
| Testbetrieb Linie 3 | 07.12.2026 | offen |
| Schulung Schichtleiter | 11.01.2027 | offen |
| Go-live | 15.01.2027 | offen |
`,ee=`---
titel: Projekt Nordlicht – Steckbrief
autor: Clara Wimmer
aktualisiert: 2026-10-20
tags: [projekt, leitstand, linie-3]
projekte: [nordlicht]
---
# Projekt Nordlicht

Neuer **Fertigungsleitstand für Linie 3**: Maschinendaten live, Störungen sofort sichtbar, Wartung planbar.

| Feld | Wert |
| --- | --- |
| Projektleitung | Clara Wimmer |
| Budget | 1,2 Mio € |
| Verbraucht | 0,74 Mio € (62 %) |
| Start | 03/2026 |
| Go-live geplant | 15.01.2027 |
| Status | gelb – Schnittstelle zur Altsteuerung verzögert |

Weiter: [[projekte/nordlicht/meilensteine|Meilensteine]] · [[projekte/nordlicht/risiken|Risiken]] · [[projekte/nordlicht/entscheidungen|Entscheidungen]]
`,te=`---
titel: Projekt Nordlicht – Risiken
autor: Clara Wimmer
aktualisiert: 2026-11-04
tags: [projekt, risiken]
projekte: [nordlicht]
---
# Risiken

1. **Altsteuerung S5 auf Linie 3** – nur Erich Moser kennt die Sonderbelegung der Ein- und Ausgänge. Er geht Ende 2026 in Pension. → Wissensübergabe läuft (siehe Instandhaltung).
2. **Lieferzeit Industrie-PCs** – 10 Wochen, Puffer 2 Wochen.
3. **Schichtbetrieb** – Testbetrieb nur am Wochenende möglich.
`,ne=`---
titel: Projekt Polarwerk Graz-Süd – Vorplanung
autor: Clara Wimmer
aktualisiert: 2026-11-12
tags: [projekt, polarwerk, vorplanung]
projekte: [polarwerk]
---
# Projekt Polarwerk Graz-Süd – Vorplanung

Läuft parallel zum [[vertrieb/angebote/a-2026-114-polarwerk|Angebot A-2026-114]], damit wir bei Auftrag sofort starten können.

## Grobplan bei Auftrag Ende Dezember
| Phase | Zeitraum |
| --- | --- |
| Detailplanung und Bestellung Verdichter | Jänner–Februar 2027 |
| Fertigung Stränge in Wels | März–April 2027 |
| Montage vor Ort | Mai 2027 |
| Inbetriebnahme und Abnahme | Juni 2027 |

## Engpässe
- **Verdichter:** Lieferzeit derzeit 14 Wochen – Bestellung spätestens Mitte Februar.
- **Montageteam:** Im Mai ist das Team auch bei Hafenlogistik Berger eingeplant, falls dort ein Auftrag kommt. Entscheidung über Fremdmonteure bis Ende Jänner.
- **Kältetechnik CO₂:** Zwei Monteure mit Zertifikat; Schulung für einen dritten im Februar anfragen.
`,re=`---
titel: Angebot A-2026-114 – Kühlanlage Polarwerk Graz-Süd
autor: Bob Lindner
aktualisiert: 2026-10-28
tags: [angebot, polarwerk, gross]
projekte: [polarwerk]
---
# Angebot A-2026-114 – Kühlanlage Werk Graz-Süd

| Feld | Wert |
| --- | --- |
| Kunde | [[vertrieb/kunden/polarwerk|Polarwerk AG]] |
| Volumen | **4,4 Mio €** netto |
| Status | in Verhandlung |
| Abgabe | 14.10.2026 |
| Entscheidung erwartet | Ende Dezember 2026 |
| Wahrscheinlichkeit | 60 % |

## Inhalt
Zwei Verdichterstränge, CO₂-Kälte, Steuerung mit Fernwartung, Montage und Inbetriebnahme. Liefertermin Juni 2027.

## Offene Punkte
- Polarwerk fragt nach 8 % Nachlass. Laut [[vertrieb/preisrichtlinie|Preisrichtlinie]] braucht alles über 5 % eine Freigabe der Geschäftsführung.
- Option Wärmerückgewinnung (+ 380.000 €) noch nicht bewertet.
`,ie=`---
titel: Kunde Hafenlogistik Berger
autor: Bob Lindner
aktualisiert: 2026-09-30
tags: [kunde, foerdertechnik]
---
# Hafenlogistik Berger GmbH

Logistikdienstleister in Linz, Kunde seit 2021 (Fördertechnik).

- Ansprechpartnerin: **Claudia Berger**, Geschäftsführerin
- Offener Wunsch: Erweiterung der Sortieranlage, Budget laut Kundin „unter einer Million“
- Erstgespräch zur Erweiterung: 19.11.2026
- Zahlungsmoral gut, zahlt innerhalb von 14 Tagen
`,ae=`---
titel: Kunde Polarwerk AG
autor: Bob Lindner
aktualisiert: 2026-10-28
tags: [kunde, kuehlanlagen, a-kunde]
---
# Polarwerk AG

Tiefkühlhersteller aus Graz, **A-Kunde seit 2014**. Bisher drei Anlagen geliefert (2014, 2018, 2022), alle mit Servicevertrag.

## Ansprechpartner
- **Sabine Jansen** – Leitung Technik, entscheidet fachlich
- **Markus Reiter** – Einkauf, verhandelt Preise hart, will immer Skonto

## Laufendes
- Angebot [[vertrieb/angebote/a-2026-114-polarwerk|A-2026-114 Kühlanlage Werk Graz-Süd]]
- Servicevertrag läuft bis 31.03.2027, Verlängerung ansprechen

## Erfahrungen
- Entscheidungen fallen im Vorstand, meist in der letzten Woche eines Quartals.
- Liefertermine sind wichtiger als Preis: 2022 haben wir gegen einen billigeren Anbieter gewonnen, weil wir 6 Wochen früher liefern konnten.
`,oe=`---
titel: Vertriebs-Pipeline Q4 2026
autor: Bob Lindner
aktualisiert: 2026-11-03
tags: [pipeline, kennzahlen]
---
# Pipeline Q4 2026

| Kunde | Thema | Volumen | Phase | Wahrscheinlichkeit |
| --- | --- | --- | --- | --- |
| Polarwerk AG | Kühlanlage Graz-Süd | 4,4 Mio € | Verhandlung | 60 % |
| Hafenlogistik Berger | Erweiterung Sortieranlage | 0,9 Mio € | Erstgespräch | 30 % |
| Pharma Kremstal | Reinraum-Kühlung | 1,7 Mio € | Angebot | 40 % |
| Molkerei Innviertel | Service-Rahmenvertrag | 0,3 Mio € | Abschluss | 90 % |

Gewichtete Pipeline: **3,9 Mio €**. Ziel Auftragseingang Q4: 5 Mio €.
`,_=`---
titel: Preisrichtlinie Vertrieb
autor: Geschäftsführung
aktualisiert: 2026-01-15
tags: [preise, rabatt, freigabe]
---
# Preisrichtlinie

- Bis **5 % Nachlass**: entscheidet der Vertrieb selbst.
- **5 bis 10 %**: Freigabe durch die Geschäftsführung, mit Begründung.
- Über 10 %: nur mit Deckungsbeitragsrechnung und Beirat.
- Skonto 2 % bei Zahlung in 14 Tagen ist Standard und zählt nicht als Nachlass.
`,v={abteilungen:{allgemein:{titel:`Allgemein`,gruppen:[`alle`],freigeber:[`it`,`office`]},vertrieb:{titel:`Vertrieb`,gruppen:[`vertrieb`],freigeber:[`vertrieb`]},projekte:{titel:`Projekte`,gruppen:[`projekte`,`it`],freigeber:[`projekte`,`it`]},it:{titel:`IT`,gruppen:[`it`],freigeber:[`it`]},instandhaltung:{titel:`Instandhaltung`,gruppen:[`technik`,`office`,`it`],freigeber:[`office`,`it`]}},projekte:{nordlicht:{titel:`Projekt Nordlicht`,gruppen:[`nordlicht`]},polarwerk:{titel:`Projekt Polarwerk Graz-Süd`,gruppen:[`polarwerk`]}}},y=v.abteilungen,b=v.projekte,x=Object.entries(Object.assign({"./data/allgemein/assistent-nutzung.md":s,"./data/allgemein/firma.md":c,"./data/allgemein/urlaub-und-abwesenheit.md":l,"./data/instandhaltung/ersatzteile.md":u,"./data/instandhaltung/linie-3-wartung.md":d,"./data/instandhaltung/rufbereitschaft.md":f,"./data/it/ki-server.md":p,"./data/it/zugaenge.md":m,"./data/projekte/nordlicht/entscheidungen.md":h,"./data/projekte/nordlicht/meilensteine.md":g,"./data/projekte/nordlicht/projektsteckbrief.md":ee,"./data/projekte/nordlicht/risiken.md":te,"./data/projekte/polarwerk/vorplanung.md":ne,"./data/vertrieb/angebote/a-2026-114-polarwerk.md":re,"./data/vertrieb/kunden/hafenlogistik-berger.md":ie,"./data/vertrieb/kunden/polarwerk.md":ae,"./data/vertrieb/pipeline.md":oe,"./data/vertrieb/preisrichtlinie.md":_})).map(([e,t])=>({pfad:e.slice(7),inhalt:t})).sort((e,t)=>e.pfad.localeCompare(t.pfad));function S(){return e()}function C(){return t().vierAugen??[]}function w(e){let t=o(e);return t?{id:t.id,name:t.name,gruppen:t.gruppen}:null}var T=`brain-overlay`,E=`brain-vorschlaege`;function D(e){return(e||``).replace(/[[\]]/g,``).split(`,`).map(e=>e.trim()).filter(Boolean)}function O(e,t){let n=t.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/),r={},i=t;if(n){i=n[2];for(let e of n[1].split(`
`)){let t=e.indexOf(`:`);t>0&&(r[e.slice(0,t).trim()]=e.slice(t+1).trim())}}return{pfad:e,bereich:e.split(`/`)[0],projekte:D(r.projekte).filter(e=>b[e]),titel:r.titel||(e.split(`/`).pop()??e).replace(/\.md$/,``),autor:r.autor||`unbekannt`,aktualisiert:r.aktualisiert||``,tags:D(r.tags),inhalt:i.trim(),quelle:r.quelle}}function k(e,t){let n=y[t];return!!(n&&(n.gruppen.some(t=>e.gruppen.includes(t))||e.gruppen.includes(`freigabe:${t}`)))}function A(e,t){return!!b[t]?.gruppen.some(t=>e.gruppen.includes(t))}function j(e){return Object.keys(y).filter(t=>k(e,t))}function M(e){return Object.keys(b).filter(t=>A(e,t))}function N(e,t){return k(e,t.bereich)||(t.projekte??[]).some(t=>A(e,t))}function P(e,t){return!(t?.abteilung&&e.bereich!==t.abteilung||t?.projekt&&!(e.projekte??[]).includes(t.projekt))}function F(e,t){return[...L().entries()].map(([e,t])=>({raw:t,d:O(e,t)})).filter(({d:n})=>N(e,n)&&P(n,t))}function I(e,t){let n=y[t];return!n||!k(e,t)||e.gruppen.includes(`keine-freigabe:${t}`)?!1:e.gruppen.includes(`freigabe:${t}`)?!0:n.freigeber.some(t=>e.gruppen.includes(t))}function L(){let e=new Map(x.map(e=>[e.pfad,e.inhalt])),t=i(T,{});for(let[n,r]of Object.entries(t)){let t=r[r.length-1];t&&e.set(n,t.inhalt)}return e}function se(e,t){let n=`projekte: [${t.join(`, `)}]`,r=e.match(/^---\n([\s\S]*?)\n---/);if(!r)return e;let i=r[1];return i=/^projekte:.*$/m.test(i)?i.replace(/^projekte:.*$/m,n):/^tags:.*$/m.test(i)?i.replace(/^(tags:.*)$/m,`$1\n${n}`):`${i}\n${n}`,`---\n${i}\n---${e.slice(r[0].length)}`}var ce=new Set(`der die das und oder ein eine einer eines einem einen ist sind war wie was wer wo wann mit von zu zum zur im in am an auf für fur bei aus über uber unter nach vor des den dem es sich nicht noch auch nur als so wir ihr sie er ich du man hat haben wird werden kann können konnen soll mehr sehr dass daß bis`.split(` `));function R(e){return e.toLowerCase().replace(/ä/g,`ae`).replace(/ö/g,`oe`).replace(/ü/g,`ue`).replace(/ß/g,`ss`).replace(/[^a-z0-9,.\s-]/g,` `)}function z(e){return e.replace(/(ungen|ung|en|er|es|e|n|s)$/,``)||e}function B(e){return R(e).split(/[\s,.-]+/).filter(e=>e.length>1&&!ce.has(e)).map(z)}function V(e,t){let n=O(e,t);return n.inhalt.split(/\n(?=#{1,3} )|\n\n(?=\|)|\n\n/).map(e=>e.trim()).filter(e=>e.length>20).map(t=>({pfad:e,bereich:n.bereich,projekte:n.projekte??[],titel:n.titel,text:t,toks:B(`${n.titel} ${n.tags.join(` `)} ${t}`)}))}function H(e,t){let n=t.length||1,r=t.reduce((e,t)=>e+t.toks.length,0)/n,i=new Map;for(let e of t)for(let t of new Set(e.toks))i.set(t,(i.get(t)||0)+1);return t.map(t=>{let a=0;for(let o of e){let e=t.toks.filter(e=>e===o||o.length>4&&e.startsWith(o)).length;if(!e)continue;let s=Math.log(1+(n-(i.get(o)||0)+.5)/((i.get(o)||0)+.5));a+=s*(e*2.2/(e+1.2*(.25+.75*(t.toks.length/r))))}return a})}function U(e){let t=[];for(let n of e.matchAll(/(\d+(?:[.,]\d+)?)\s*(mio\.?|millionen|tsd\.?|tausend)?\s*(€|eur)/gi)){let e=Number.parseFloat(n[1].replace(/\./g,``).replace(`,`,`.`));/^(mio|millionen)/i.test(n[2]||``)&&(e*=1e6),/^(tsd|tausend)/i.test(n[2]||``)&&(e*=1e3),!n[2]&&/\d\.\d{3}/.test(n[1])&&(e=Number.parseFloat(n[1].replace(/\./g,``))),t.push(e)}return t}function W(e){return e>=1e6?`${(e/1e6).toLocaleString(`de-AT`,{maximumFractionDigits:2})} Mio €`:`${e.toLocaleString(`de-AT`)} €`}function le(e){return R(e).trim().replace(/[^a-z0-9]+/g,`-`).replace(/^-|-$/g,``).slice(0,60)||`notiz`}function G(){return new Date().toISOString()}function ue(e,t){let n=[];for(let[r,i]of t)r.startsWith(`${e.bereich}/`)&&n.push(...V(r,i));let r=H(B(`${e.titel} ${e.inhalt}`),n),i=n.map((e,t)=>({c:e,s:r[t]})).filter(e=>e.s>.8).sort((e,t)=>t.s-e.s),a=new Map;for(let{c:e,s:t}of i)a.has(e.pfad)||a.set(e.pfad,{titel:e.titel,s:t});let o=[...a.entries()].slice(0,3),s=U(e.inhalt),c=t.has(e.pfad)?`ergaenzung`:`neu`,l=t.has(e.pfad)?`Ergänzt eine bestehende Notiz.`:`Neues Wissen, das es so im Brain noch nicht gibt.`,u=`Übernehmen.`,d=`niedrig`,f=[];for(let[e,n]of o){let r=U(t.get(e)||``),i=(e,t,n)=>Math.abs(e-t)/Math.max(e,t)<n,a=s.find(e=>r.length>0&&!r.some(t=>i(t,e,.02))&&r.some(t=>i(t,e,.5))),o=a===void 0?void 0:r.find(e=>i(e,a,.5));a!==void 0&&o!==void 0&&n.s>2?(c=`widerspruch`,d=`hoch`,l=`Widerspricht „${n.titel}“: dort steht ${W(o)}, der Vorschlag nennt ${W(a)}.`,u=`Nicht ungeprüft übernehmen. Erst klären, welcher Wert gilt – Rückfrage an die Person, die die Notiz zuletzt bearbeitet hat.`,f.push({pfad:e,titel:n.titel,grund:`nennt ${W(o)}`})):f.push({pfad:e,titel:n.titel,grund:`behandelt dasselbe Thema`})}return c!==`widerspruch`&&/\b(nicht mehr|statt|verschoben|korrigier|falsch|neu ist|ab sofort)\b/i.test(e.inhalt)&&f.length?(c=`korrektur`,d=`mittel`,l=`Korrigiert „${f[0].titel}“.`,u=`Übernehmen und die betroffene Notiz anpassen.`):c===`neu`&&f.length&&(c=`ergaenzung`,l=`Ergänzt „${f[0].titel}“ um neue Details.`),{art:c,zusammenfassung:l,betroffen:f,empfehlung:u,risiko:d}}function K(e,t=[]){return S().filter(n=>N(n,{bereich:e,projekte:t})).map(e=>({id:e.id,name:e.name,titel:e.titel}))}var de=14;function fe(e,t){let n=R(`${e.titel} ${e.inhalt}`),r=[];for(let[e,n]of t)r.push(...V(e,n));let i=H(B(`${e.titel} ${e.inhalt}`),r),a={};return r.forEach((e,t)=>{for(let n of e.projekte)a[n]=Math.max(a[n]??0,i[t])}),Object.entries(b).filter(([e,t])=>[e,...R(t.titel).split(/[\s-]+/)].filter(e=>e.length>=5&&e!==`projekt`).some(e=>RegExp(`\\b${e}`).test(n))||(a[e]??0)>=de).map(([e])=>e)}var q=!1;function pe(){r(E,[]);let e=w(`sophie`)??{id:`bob`,name:`Bob Lindner`,gruppen:[`vertrieb`,`alle`]},t=w(`jonas`)??{id:`clara`,name:`Clara Wimmer`,gruppen:[`projekte`,`nordlicht`,`polarwerk`,`alle`]};Q.vorschlagen(e,{bereich:`vertrieb`,pfad:`vertrieb/angebote/a-2026-114-polarwerk.md`,titel:`Polarwerk: neues Volumen nach Telefonat`,inhalt:`Telefonat mit Markus Reiter (Einkauf) am 6.11.: Polarwerk will ohne Wärmerückgewinnung und mit kleinerem zweiten Strang bestellen. Neues Volumen 3,9 Mio € netto. Entscheidung weiterhin Ende Dezember.`,begruendung:`Aus dem Chat: „Merken Sie sich das zum Polarwerk-Angebot.“`,quelle:`chat`}),Q.vorschlagen({id:`vertriebs-agent`,name:`Vertriebs-Agent`,gruppen:[`vertrieb`,`alle`]},{bereich:`vertrieb`,pfad:`vertrieb/kunden/hafenlogistik-berger.md`,titel:`Hafenlogistik Berger: Budget und Termin`,inhalt:`Aus der Mail von Claudia Berger vom 7.11.: Budget für die Erweiterung liegt bei rund 1,1 Mio €, nicht unter einer Million. Erstgespräch bleibt am 19.11.2026, sie bringt ihren Lagerleiter mit.`,begruendung:`Vom Vertriebs-Agenten aus dem Posteingang vorgeschlagen`,quelle:`mcp`}),Q.vorschlagen(t,{bereich:`projekte`,pfad:`projekte/nordlicht/meilensteine.md`,titel:`Testbetrieb Linie 3 verschoben`,inhalt:`Der Testbetrieb auf Linie 3 ist verschoben auf 14.12.2026, weil das Gateway zur S5 erst am 27.11. kommt. Go-live 15.01.2027 bleibt.`,begruendung:`Aus dem Projekt-Jour-fixe`,quelle:`mcp`}),Q.vorschlagen({id:`erich`,name:`Erich Moser`,gruppen:[`technik`,`alle`]},{bereich:`instandhaltung`,titel:`Presse Linie 3: Anlauf nach Stromausfall`,inhalt:`Nach einem Stromausfall erst die Hydraulik auf 160 bar bringen und 2 Minuten warten, dann Presse im Einrichtbetrieb einmal ohne Teil fahren. Sonst schlägt das Werkzeug an. Gilt nur für Linie 3.`,begruendung:`Aus dem Offboarding-Gespräch 3 mit Erich Moser`,quelle:`offboarding`})}function J(){if(!q&&!i(E,null)){q=!0;try{pe()}finally{q=!1}}}function Y(e,t){if(!t||/%/.test(t))return null;let n=[];for(let e of t.replace(/\\/g,`/`).split(`/`))if(e&&e!==`.`){if(e===`..`)return null;n.push(e)}let r=n.join(`/`);return r.startsWith(`${e}/`)&&/\.md$/.test(r)?r:null}var X={uebernehmen:`übernommen`,ablehnen:`abgelehnt`,rueckfrage:`Rückfrage gestellt`,zuruecknehmen:`zurückgenommen`};function me(e,t){J();let r=L();if(!y[t.bereich])throw Error(`Unbekannter Bereich ${t.bereich}`);if(!j(e).includes(t.bereich))throw Error(`Kein Zugriff auf diesen Bereich`);if(t.pfad&&!Y(t.bereich,t.pfad))throw Error(`Der Pfad muss im gewählten Bereich liegen`);let i=Y(t.bereich,t.pfad)??`${t.bereich}/notizen/${le(t.titel)}.md`,o=[...new Set(t.projekte??[])],s=o.find(t=>!b[t]||!A(e,t));if(s)throw Error(b[s]?`Sie sind nicht im Projekt „${b[s].titel}“`:`Unbekanntes Projekt ${s}`);let c=r.get(i),l=c?O(i,c).projekte??[]:[],u=[...new Set([...l,...o])],d=ue({...t,pfad:i},r),f=fe(t,r).filter(e=>!u.includes(e));f.length&&(d.empfehlung+=` Passt vermutlich auch zu ${f.map(e=>`„${b[e].titel}“`).join(` und `)} – bei der Freigabe zuordnen, dann sehen es auch die Projektmitglieder.`);let p={id:n(`v_`),bereich:t.bereich,projekte:u,...f.length?{projektVorschlaege:f}:{},pfad:i,titel:t.titel,inhalt:t.inhalt,begruendung:t.begruendung,quelle:t.quelle,autor:{id:e.id,name:e.name},...t.geprueftVon?{geprueftVon:t.geprueftVon}:{},erstellt:G(),einschaetzung:d,sichtbarFuer:K(t.bereich,u),status:`offen`,verlauf:[{wann:G(),wer:e.name,aktion:`vorgeschlagen`,notiz:t.begruendung}]};return a(E,[],e=>[p,...e]),p}function he(e,t){let n=L().get(e.pfad)??null,r=new Date().toISOString().slice(0,10),i;if(n){let t=`\n\n## ${e.einschaetzung.art===`widerspruch`||e.einschaetzung.art===`korrektur`?`Aktualisierung`:`Ergänzung`} vom ${r.split(`-`).reverse().join(`.`)} (${e.autor.name})\n${e.inhalt}\n`;i=se(n.replace(/aktualisiert: .*/,`aktualisiert: ${r}`).trimEnd()+t,e.projekte??[])}else i=`---\ntitel: ${e.titel}\nautor: ${e.autor.name}\naktualisiert: ${r}\ntags: [${e.quelle}]\nprojekte: [${(e.projekte??[]).join(`, `)}]\n${e.quelle===`offboarding`?`quelle: Wissensübergabe
`:``}---\n# ${e.titel}\n\n${e.inhalt}\n`;a(T,{},r=>(r[e.pfad]??=[],r[e.pfad].push({inhalt:i,geaendert:G(),durch:t.name,vorher:n,vorschlag:e.id}),r))}function ge(e){a(T,{},t=>{let n=t[e.pfad]??[],r=n.findLastIndex(t=>t.vorschlag===e.id);if(r>=0&&r<n.length-1)throw Error(`Die Notiz wurde danach schon weiter geändert – bitte dort direkt korrigieren.`);return r>=0&&n.splice(r,1),n.length||delete t[e.pfad],t})}function Z(e,t,n,a,o){J();let s=i(E,[]),c=s.find(e=>e.id===t);if(!c)throw Error(`Vorschlag nicht gefunden`);if(!I(e,c.bereich))throw Error(`Keine Freigabe-Berechtigung für diesen Bereich`);if(!(n in X))throw Error(`Unbekannte Aktion`);if(c.autor.id===e.id)throw Error(`Vier-Augen-Prinzip: Eigene Vorschläge gibt jemand anderes frei.`);if(c.geprueftVon?.id===e.id)throw Error(`Vier-Augen-Prinzip: Sie haben das schon in der Übergabe geprüft – freigeben muss jemand anderes.`);if(!Y(c.bereich,c.pfad))throw Error(`Ungültiger Pfad`);if(n===`zuruecknehmen`&&c.status===`offen`)throw Error(`Da gibt es nichts zurückzunehmen`);if(n!==`zuruecknehmen`&&c.status!==`offen`&&c.status!==`rueckfrage`)throw Error(`Schon entschieden – erst zurücknehmen`);let l=``;if(n===`uebernehmen`&&Array.isArray(o?.projekte)){let t=[...new Set(o.projekte.map(String))],n=t.find(e=>!b[e]);if(n)throw Error(`Unbekanntes Projekt ${n}`);let r=c.projekte??[];(t.length!==r.length||t.some(e=>!r.includes(e)))&&(c.projekte=t,c.projektVorschlaege=(c.projektVorschlaege??[]).filter(e=>!t.includes(e)),c.sichtbarFuer=K(c.bereich,t),l=t.length?` · Projekte: ${t.map(e=>b[e].titel).join(`, `)}`:` · keinem Projekt zugeordnet`,c.ersteFreigabe&&(c.verlauf.push({wann:G(),wer:e.name,aktion:`Projekte geändert – die erste Freigabe von ${c.ersteFreigabe.name} gilt dafür nicht mehr`}),delete c.ersteFreigabe))}let u=C().includes(c.bereich),d=``;if(u&&n===`uebernehmen`&&!c.ersteFreigabe&&S().filter(e=>e.rolle!==`ausscheidend`&&e.id!==c.autor.id&&e.id!==c.geprueftVon?.id&&I(e,c.bereich)).length<2&&(u=!1,d=` (Vier Augen nicht möglich – nur eine weitere freigabeberechtigte Person)`),n===`uebernehmen`&&u&&!c.ersteFreigabe)return c.ersteFreigabe={id:e.id,name:e.name,wann:G()},c.verlauf.push({wann:G(),wer:e.name,aktion:`erste Freigabe – wartet auf eine zweite Person${l}`,notiz:a}),r(E,s),c;if(n===`uebernehmen`&&u&&c.ersteFreigabe?.id===e.id)throw Error(`Vier-Augen-Prinzip: Die zweite Freigabe muss eine andere Person geben.`);return n!==`uebernehmen`&&delete c.ersteFreigabe,n===`uebernehmen`?(he(c,e),c.status=`uebernommen`):n===`zuruecknehmen`?(c.status===`uebernommen`&&ge(c),c.status=`offen`):c.status=n===`ablehnen`?`abgelehnt`:`rueckfrage`,c.verlauf.push({wann:G(),wer:e.name,aktion:X[n]+d+l,notiz:a}),r(E,s),c}var Q={start(e){let t=F(e).map(e=>e.d),n=j(e);return{bereiche:Object.keys(y).filter(e=>n.includes(e)||t.some(t=>t.bereich===e)).map(r=>({id:r,titel:y[r].titel,dateien:t.filter(e=>e.bereich===r).length,darfFreigeben:I(e,r),voll:n.includes(r)})),projekte:M(e).map(e=>({id:e,titel:b[e].titel,dateien:t.filter(t=>t.projekte?.includes(e)).length})),zuletztGeaendert:t.sort((e,t)=>t.aktualisiert.localeCompare(e.aktualisiert)).slice(0,30).map(e=>({pfad:e.pfad,titel:e.titel,aktualisiert:e.aktualisiert,autor:e.autor,bereich:e.bereich,projekte:e.projekte??[]})),hinweis:`Beginne mit brain_suche als Einstieg und navigiere dann mit brain_ls und brain_lesen.`}},ls(e,t=``){let n=F(e),r=t?t.replace(/\/?$/,`/`):``;if(!r)return Object.keys(y).filter(e=>n.some(({d:t})=>t.bereich===e)).map(e=>({pfad:e,typ:`ordner`,titel:y[e].titel}));let i=new Map,a=new Map;for(let{d:e}of n){if(!e.pfad.startsWith(r))continue;let t=e.pfad.slice(r.length),n=t.split(`/`)[0],o=t.includes(`/`)?`ordner`:`datei`;i.set(r+n,o),o===`datei`&&a.set(r+n,e.titel)}return[...i.entries()].map(([e,t])=>({pfad:e,typ:t,titel:a.get(e)}))},lesen(e,t){let n=L(),r=n.has(t)?t:n.has(`${t}.md`)?`${t}.md`:null,i=r?n.get(r):void 0;if(!r||i===void 0)return null;let a=O(r,i);return N(e,a)?a:null},grep(e,t,n){let r=F(e,n?{abteilung:n}:void 0),i=String(t).slice(0,200).toLowerCase();if(!i.trim())return[];let a=[];for(let{d:e,raw:t}of r)t.split(`
`).forEach((t,n)=>{t.toLowerCase().includes(i)&&a.push({pfad:e.pfad,zeile:n+1,text:t.trim()})});return a.slice(0,50)},suche(e,t,n=6,r){let i=[];for(let{d:t,raw:n}of F(e))i.push(...V(t.pfad,n));let a=H(B(t),i),o=i.map((e,t)=>({d:e,i:t})).filter(({d:e})=>P(e,r)).map(({d:e,i:t})=>({pfad:e.pfad,bereich:e.bereich,projekte:e.projekte,titel:e.titel,ausschnitt:e.text.slice(0,420),score:Math.round(a[t]*100)/100})).filter(e=>e.score>.5).sort((e,t)=>t.score-e.score),s=new Set;return o.filter(e=>{let t=e.pfad+e.ausschnitt.slice(0,20);return!s.has(t)&&(s.add(t),!0)}).slice(0,n)},vorschlagen:me,vorschlaege(e){return J(),i(E,[]).filter(t=>I(e,t.bereich)||t.autor.id===e.id).map(t=>I(e,t.bereich)?t:{...t,projektVorschlaege:void 0})},zurueckziehen(e,t){J();let n=!1;return a(E,[],r=>{let i=r.find(e=>e.id===t);return!i||i.autor.id!==e.id&&i.geprueftVon?.id!==e.id||i.status!==`offen`&&i.status!==`rueckfrage`||(i.status=`zurueckgezogen`,i.verlauf.push({wann:G(),wer:e.name,aktion:`zurückgezogen`,notiz:`Prüfung in der Übergabe zurückgenommen`}),n=!0),r}),n},entscheiden:Z},_e=new Set([`assistent`,`projekt`,`kunde`]),$=80;function ve(e){let t=Q,n=[],r=(i,a)=>{if(!(a>3||n.length>=$))for(let o of t.ls(e,i))o.typ===`datei`?n.push(o.pfad):r(o.pfad,a+1)};for(let n of t.start(e).bereiche)r(n.id,0);let i=n.slice(0,$).map(n=>t.lesen(e,n)).filter(e=>e!==null),a=i.map(e=>({id:e.pfad,titel:e.titel,bereich:e.bereich,projekte:e.projekte??[],tags:e.tags})),o=new Set(a.map(e=>e.id.replace(/\.md$/,``))),s=[],c=new Set,l=(e,t,n,r)=>{let i=[e,t].sort().join(`|`);e===t||c.has(i)||(c.add(i),s.push({von:e,zu:t,art:n,grund:r}))};for(let e of i)for(let t of e.inhalt.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)){let n=t[1].trim();o.has(n)&&l(e.pfad,`${n}.md`,`link`,`verweist darauf`)}for(let e=0;e<a.length;e++)for(let t=e+1;t<a.length;t++){let n=a[e].tags.filter(e=>a[t].tags.includes(e)&&!_e.has(e));n.length&&l(a[e].id,a[t].id,`tag`,n.map(e=>`#${e}`).join(` `))}return{knoten:a,kanten:s}}function ye(){return Q}function be(e){return{id:e.id,name:e.name,gruppen:e.gruppen}}export{N as a,I as i,be as n,y as o,ve as r,b as s,ye as t};