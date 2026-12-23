# Stimmen nach einer Textänderung nacherzeugen

Jeder feste Satz liegt als Tondatei in `stimme/`. Welcher Satz wo steht, sagt `data/stimme.js`. Der Schlüssel hängt an Person und Text. Ändert sich ein Text, fehlt sein Ton. Dann spricht im Spiel die Stimme von claude.ai oder die des Geräts, bis hier neu erzeugt wurde.

## Einmal einrichten

    python3 -m venv ~/.cache/stimme/v
    ~/.cache/stimme/v/bin/pip install supertonic num2words numpy soundfile pyloudnorm librosa soxr jiwer sherpa-onnx faster-whisper huggingface_hub
    ~/.cache/stimme/v/bin/hf download Supertone/supertonic-3 --local-dir ~/.cache/stimme/mod/supertonic-3
    ~/.cache/stimme/v/bin/hf download csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8 --local-dir ~/.cache/stimme/mod/parakeet
    ~/.cache/stimme/v/bin/hf download Systran/faster-whisper-small --local-dir ~/.cache/stimme/mod/faster-whisper-small

Dazu braucht es `node` und `ffmpeg` mit libmp3lame. Eine Grafikkarte braucht es nicht.

## Nach jeder Textänderung

    ~/.cache/stimme/v/bin/python tools/stimme/erzeuge.py

Das Skript sammelt alle Sätze und spricht nur neue und geänderte. Dann hört es sie zurück (Parakeet, bei Zweifeln zusätzlich Whisper), spricht Ausreißer bis zu dreimal neu und baut die Pakete. Verwaiste Sätze und alte Pakete fallen weg. Was am Ende noch auffällt, steht als `AUFFÄLLIG` in der Ausgabe. Danach `stimme/` und `data/stimme.js` zusammen veröffentlichen: Die Paketnamen enthalten eine Prüfsumme, alte Dateien dürfen weg.

- `--nur-bauen` baut nur aus dem, was schon da ist.
- `--gruppen ka` spricht nur bestimmte Gruppen: k KI-Kollegen und neue Ansichten, a Einstieg und Aufträge, r Morgenrunde, s ihre Folgen, b Bitten und Ergebnisse, c Klickwege, t Sätze mit Auftragstitel, d Alarme und Seltenes, x gerade neu aufgenommene Wege (Liste in `saetze.js`).
- `--faeden 3` spricht mit drei Kernen, ohne Angabe ist es einer. Es läuft immer nur ein Prozess, er braucht unter 2 GB Speicher.
- `--neu 'Muster'` spricht passende Sätze noch einmal, zum Beispiel nach einer Änderung an der Aussprache oder an einer Stimme (`--neu '^paul\|'`).
- `--arbeit ORDNER` oder `STIMME_ARBEIT` legt den Arbeitsordner fest. Fehlt er, holt das Skript vorhandene Sätze aus den Paketen zurück.

## Was wo steht

- `saetze.js` sammelt die Sätze so, wie der Code sie an `V.voice.say` gibt. Kommt im Code ein neuer fester Satz dazu, gehört er hier hinein. Das Skript meldet feste Sätze, die im Code nicht mehr vorkommen.
- `aussprache.py` übersetzt Bildschirmtext in Sprechtext (Macro, Zahlen, Uhrzeiten, Abkürzungen).
- `figuren.py` ordnet jeder Person Stimme und Tempo zu.
- `motor.py` spricht, `erzeuge.py` steuert alles.

Die Lizenz steht in `stimme/LIZENZ.txt`.
