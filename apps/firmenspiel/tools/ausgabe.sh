#!/bin/sh
# Stellt den Ordner zum Veröffentlichen zusammen: sh tools/ausgabe.sh <Ziel>
set -e; [ -n "$1" ] || exit 1; Z="$(realpath -m "$1")"; cd "$(dirname "$0")/.."
# Löscht nur eine frühere Ausgabe, nie das Projekt oder einen fremden Ordner
case "$Z" in "$PWD/ausgabe") ;; "$PWD"|"$PWD"/*) echo "Nicht in den Projektordner schreiben: $Z"; exit 1;; esac
if [ -e "$Z" ] && [ -n "$(ls -A "$Z")" ] && [ ! -f "$Z/index.html" ]; then echo "Der Ordner ist keine alte Ausgabe: $Z"; exit 1; fi
 rm -rf "$Z"; mkdir -p "$Z"
cp -r index.html thumb.jpg LIZENZEN.txt css js data firmen img packs vendor macro stimme "$Z"/; rm -f "$Z"/data/*.md "$Z"/js/engine/bruecke.js "$Z"/js/engine/regie.js; find "$Z" -type f | wc -l; du -sh "$Z" | cut -f1
