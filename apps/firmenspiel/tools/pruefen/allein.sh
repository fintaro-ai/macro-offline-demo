#!/bin/sh
# Browserprüfungen mit begrenzter Zahl gleichzeitig (4 Plätze), damit der Rechner nicht überläuft: sh tools/pruefen/allein.sh node skript.js
# Es geht der Reihe nach: Wer zuerst da war, bekommt den nächsten freien Platz. VOR=1: eigener Platz für kurze, dringende Prüfungen
[ "$VOR" = 1 ] && exec flock -w 300 /tmp/kira-browser-vor.lock timeout "${ZEIT:-110}" "$@"
R=/tmp/kira-schlange; mkdir -p $R; ich=$(date +%s%N)-$$; : >$R/$ich; trap 'rm -f $R/$ich' EXIT INT TERM HUP
n=0; while [ $n -lt 580 ]; do
  erster=; for z in $(ls $R); do if kill -0 "${z##*-}" 2>/dev/null; then erster=$z; break; else rm -f "$R/$z"; fi; done
  if [ "$erster" = "$ich" ] || [ -z "$erster" ]; then for p in "" -2 -3 -4; do
    exec 9>"/tmp/kira-browser$p.lock"; if flock -n 9; then rm -f $R/$ich; timeout "${ZEIT:-110}" "$@" 9>&-; r=$?; flock -u 9; exit $r; fi; exec 9>&-
  done; fi; sleep 1; n=$((n+1)); done; echo "Kein freier Platz nach zehn Minuten" >&2; exit 1
