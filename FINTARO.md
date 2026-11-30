# Fintaro-Stand von Macro

Privater Spiegel von [macro-inc/macro](https://github.com/macro-inc/macro) (AGPL-3.0) mit unseren Änderungen.
Betrieb und Deploy (Kubernetes, Images, Patches): [servas-ai/macro-deploy](https://github.com/servas-ai/macro-deploy).

## Branches

| Branch | Inhalt |
| --- | --- |
| `main` | Unveränderter Spiegel von `upstream/main`. Nie direkt committen. |
| `fintaro/main` | Fintaro-Stand: Upstream-Basis plus unsere Commits. Default-Branch. |

## Änderungen gegenüber Upstream

- `services/ai-editing-worker`: `EDIT_MODELS_OVERRIDE` (Modellketten pro Deployment überschreiben, z. B. Claude-only)
  und Claude-5.5-Kompatibilität (`src/claude-5-compat.ts`: adaptive Thinking statt `disabled`, `auto` statt erzwungener Tool-Wahl).
- Modellfreier Editierweg für Markdown-Dokumente: Worker-Endpoint `POST /document-ops` (`src/document-ops/`) und
  MCP-/Agent-Tool `ApplyDocumentEdits` (`crates/documents`). Strukturierte Ops, alles-oder-nichts, Revisionsprüfung.

- Upstream-Billing und Pro-/Max-Angebote sind im gemeinsamen Web-/iOS-Bundle standardmäßig ausgeblendet. Mit
  `VITE_ENABLE_UPSTREAM_BILLING=true` beim Build lässt sich die bisherige Oberfläche wieder einschalten.

## Upstream nachziehen

```sh
git remote add upstream https://github.com/macro-inc/macro.git   # einmalig
git remote set-url --push upstream DISABLED                        # nie nach upstream pushen
git fetch upstream
git push origin upstream/main:refs/heads/main                      # Spiegel aktualisieren
git switch fintaro/main && git rebase upstream/main                # oder merge, dann Image neu bauen
```

## Lizenz

AGPL-3.0 wie Upstream. Wer den Dienst über das Netz für Externe betreibt, muss ihnen den Quellcode
dieses Stands anbieten (§13). Das Arbeits-Repo bleibt privat; der freigegebene Release-Quellcode wird öffentlich angeboten.

## Öffentlicher Quellcode

Das Werkzeug unter [`tooling/fintaro/export-source/`](tooling/fintaro/export-source/README.md)
erzeugt einen Baum ohne private Git-Historie. Als Eingaben dienen der ausgelieferte
Quell-Commit, ein fester Deploy-Commit aus einem lokalen Klon und die private
Sperrliste `~/.config/fintaro/export-denylist.txt` (Modus 600). Es übernimmt die
geprüften Build-Dateien samt Lizenzen und schreibt ein Manifest mit Commits,
Dateiliste und SHA-256-Prüfsummen.

Vor Veröffentlichung müssen Gitleaks, die Suche nach internen Inhalten und die
Binärdatei-Prüfung ohne Befund durchlaufen. Befunde werden nur mit Pfad und Regel
berichtet. Trifft die Sperrliste einen Dateipfad, bricht der Export vor dem
Schreiben ab und nennt nur dessen SHA-256 und die Regel. Danach Web-Bundle und mindestens einen Rust-Dienst aus dem Export
bauen; Befehle, Exit-Codes und nicht mögliche Prüfungen festhalten. Den Quell-SHA
mit der Version im Über-Dialog abgleichen.

Die Veröffentlichung erfolgt erst nach eigener Freigabe: genau ein neuer
Snapshot-Commit pro Release im öffentlichen Spiegel `fintaro-ai/workspace`, dazu
Tag `v<YYYY-MM-DD>-<kurzer-Quell-SHA>`. Keine privaten Git-Objekte übertragen;
frühere Release-Tags behalten. Der Spiegel wird nie zurückgemergt. Das Werkzeug
legt kein Repo an, pusht nicht und veröffentlicht nichts. Der vollständige Ablauf
und die feste Deploy-Dateiliste stehen neben dem Skript.
