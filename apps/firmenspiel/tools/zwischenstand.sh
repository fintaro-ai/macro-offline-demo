#!/bin/sh
# Zwischenstand zum Veröffentlichen: nur fertige Ansichten.  sh tools/zwischenstand.sh "zuschauen tag bruecke buero" [Dateigrenze]
cd "$(dirname "$0")/.."; export SICHTEN="$1"
sh tools/ausgabe.sh "$PWD/ausgabe" >/dev/null; rm -f ausgabe/firmen/_vorlage.js
# STIMME=0: noch unvollständige Tondateien weglassen, dann liest claude.ai oder das Gerät vor
[ "$STIMME" = 0 ] && { rm -rf ausgabe/stimme; echo "V.stimme = { p: [], b: [], s: {} };" > ausgabe/data/stimme.js; }
for f in ausgabe/js/sicht/*.js ausgabe/css/sicht/*.css ausgabe/img/sicht/*; do n=$(basename "$f"); n=${n%%.*}; case " $SICHTEN wahl luft " in *" $n "*|*" ${n%%-*} "*) ;; *) rm -f "$f";; esac; done
node tools/ordnen.js ausgabe/css   # eine Schriftleiter und vier Strichstärken für alle Ansichten
ZIEL=ausgabe/index.html python3 tools/seite.py
python3 tools/packen.py ausgabe || exit 1
python3 tools/buendeln.py ausgabe "${2:-505}"
find ausgabe -type f | wc -l; du -sh ausgabe | cut -f1
