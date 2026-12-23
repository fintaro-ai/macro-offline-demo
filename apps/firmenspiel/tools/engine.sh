#!/bin/sh
# Übernimmt die geprüften Bausteine aus research/code in das Spiel.
cd "$(dirname "$0")/.." && c() { cp research/code/$1.js js/engine/$2.js; }
c stufen-regler stufen; c shader-kit stoffkit; c shader-material stoff; c shader-ao ao; c shader-post post; c schweben-himmel himmel; c schweben-strom strom; c schweben-holo holo; c figuren-crowd figuren; c sims-leben leben; c wirkung-ton ton; c wirkung-regie regie; c live-fenster live
ls -la js/engine | awk '{print $5,$9}'
