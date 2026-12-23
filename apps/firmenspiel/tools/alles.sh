#!/bin/sh
# Baut alles, was aus Vorlagen entsteht: Marke im Macro-Client (mit Prüfung), Logo in die Bilder, Wege und Bildpakete, Startseite
cd "$(dirname "$0")/.." && python3 tools/kira.py && python3 tools/logo.py tools/logo.png && python3 tools/touren.py && python3 tools/seite.py
