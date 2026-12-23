#!/bin/sh
# Baut die öffentliche, installierbare Fassung (PWA) aus dem Projekt: sh tools/web.sh [Zielordner]
# Ergebnis sind nur statische Dateien mit relativen Adressen. Sie laufen in jedem Unterordner, zum Beispiel auf GitHub Pages. Mehr dazu in WEB.md.
#
# Einstellungen, alle auch als Umgebungsvariable setzbar:
QUELLE="${QUELLE:-}"      # Adresse des vollständigen Quelltexts zu genau dieser Fassung (AGPL v3 verlangt ihn). Leer: es bleibt der vorhandene Verweis
ADRESSE="${ADRESSE:-}"    # Adresse, unter der das Spiel öffentlich liegt, mit / am Ende. Nur für Vorschaubilder beim Teilen. Leer: ohne
SICHTEN="${SICHTEN:-}"    # nur bestimmte Ansichten, zum Beispiel "zuschauen fern satz". Leer: alle, die es gibt
STRENG="${STRENG:-1}"     # 1: Bei Funden mit Zugangsdaten, zu großen Dateien oder kaputten Skripten wird nicht veröffentlicht. 0: nur melden
set -e
ZIEL="$(realpath -m "${1:-$(dirname "$0")/../../game-web}")"; cd "$(dirname "$0")/.."
case "$ZIEL" in "$PWD"|"$PWD"/*|/) echo "Nicht in den Projektordner schreiben: $ZIEL"; exit 1;; esac
if [ -e "$ZIEL" ] && [ -n "$(ls -A "$ZIEL")" ] && [ ! -f "$ZIEL/sw.js" ]; then echo "Der Ordner ist keine alte Web-Fassung: $ZIEL"; exit 1; fi
export QUELLE ADRESSE SICHTEN
# Zuerst in einen Zwischenordner, erst wenn alles stimmt ans Ziel. So ist die alte Fassung nie halb überschrieben
NEU="$(mktemp -d "${TMPDIR:-/tmp}/kira-web.XXXXXX")"; trap 'rm -rf "$NEU"' EXIT INT TERM
sh tools/ausgabe.sh "$NEU/web" >/dev/null
python3 tools/web/bauen.py "$NEU/web" "$ZIEL"
python3 tools/web/pruefen.py "$NEU/web" || [ "$STRENG" = 0 ]
python3 tools/web/bauen.py --abgleich "$NEU/web" "$ZIEL"
