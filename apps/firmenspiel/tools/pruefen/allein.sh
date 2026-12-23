#!/bin/sh
# Browserprüfungen mit begrenzter Zahl gleichzeitig (3 Plätze), damit der Rechner nicht überläuft: sh tools/pruefen/allein.sh node skript.js
# VOR=1: eigener Platz für kurze, dringende Prüfungen
[ "$VOR" = 1 ] && exec flock -w 300 /tmp/kira-browser-vor.lock timeout "${ZEIT:-110}" "$@"
n=0; while [ $n -lt 600 ]; do for p in "" -2 -3; do
  exec 9>"/tmp/kira-browser$p.lock"; if flock -n 9; then timeout "${ZEIT:-110}" "$@" 9>&-; r=$?; flock -u 9; exit $r; fi; exec 9>&-
done; sleep 1; n=$((n+1)); done; echo "Kein freier Platz nach zehn Minuten" >&2; exit 1
