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
dieses Stands anbieten (§13). Das Repo bleibt privat; bei Bedarf den Stand auf Anfrage herausgeben.
