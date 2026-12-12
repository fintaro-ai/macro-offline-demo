#!/usr/bin/env bash
# Assemble a local download from the pinned public frontend and the current source.
set -euo pipefail
if [ "$#" -ne 2 ]; then
  echo 'Usage: bash scripts/dashboard-builder/build-offline.sh GH_PAGES_CHECKOUT OUTPUT.html' >&2
  exit 2
fi
root="$(\cd "$(dirname "$0")/../.." && pwd)"
export MACRO_DEMO_FRONTEND="$(\cd "$1" && pwd)"
out="$(\cd "$(dirname "$2")" && pwd)/$(basename "$2")"
pin=7e9d863c7cebb2f4215040256ba1f912a2232e73
if [ "$(git -C "$MACRO_DEMO_FRONTEND" rev-parse HEAD)" != "$pin" ]; then
  echo "This incremental build requires the published frontend at $pin." >&2
  exit 1
fi
if ! git -C "$MACRO_DEMO_FRONTEND" diff --quiet "$pin" --; then
  echo 'Use a clean checkout of the published frontend.' >&2
  exit 1
fi
if [ -e "$out" ] || [ -e "$out.report.json" ]; then
  echo 'Choose an unused output path.' >&2
  exit 1
fi
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
# Export tracked public files only. Do not copy any local changes or secrets.
git -C "$MACRO_DEMO_FRONTEND" archive "$pin" -- . ':!web-hosted' ':!warmthunder-original' | tar -xf - -C "$tmp"
\cd "$root/apps/web"
for module in dss provider native-ui; do
  node "$root/scripts/dashboard-builder/linked/patch-$module.cjs" "$tmp"
done
node --check "$tmp/startup-app-3-Ocx2BRA2.js"
\cd "$root"
python3 - "$tmp" <<'PY'
from pathlib import Path
import base64, sys
root = Path(sys.argv[1])
# Local files require a classic worker. Supply the WASM through its bundle.
entry = root / 'startup-app-canvasRender-7-D01f-r9n.js'
original = entry.read_text()
assert original.count('new Worker(Ls,{type:`module`})') == 1
entry.write_text(original.replace('new Worker(Ls,{type:`module`})','new Worker(Ls)'))
worker = root / 'fold.worker-BfJl3ORE.js'
source = worker.read_text()
i = source.index('await import(')
j = source.index(',t=new URL(new URL(`assets/agent_fold_bg', i)
k = source.index(';return await e.default({module_or_path:t})', j)
wasm = base64.b64encode((root/'assets/agent_fold_bg-B6dAli10.wasm').read_bytes()).decode('ascii')
worker.write_text(source[:i] + 'await import("./assets/agent_fold-D8iX2lOw.js"),t=Uint8Array.fromBase64?Uint8Array.fromBase64(OFFLINE_AGENT_WASM):Uint8Array.from(atob(OFFLINE_AGENT_WASM),x=>x.charCodeAt(0))' + source[k:] + '\nconst OFFLINE_AGENT_WASM="' + wasm + '";\n')
PY
MACRO_DEPS="$root" GOMAXPROCS=2 node --max-old-space-size=2000 scripts/offline-html/pack.cjs "$tmp" "$out" --dashboard-builder
node -e 'if(JSON.parse(require("node:fs").readFileSync(process.argv[1])).unresolved.length) throw Error("Unresolved module references")' "$out.report.json"
