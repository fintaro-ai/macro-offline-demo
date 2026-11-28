#!/usr/bin/env bash
# Start the exact AppImage with Xvfb in a fresh distro container.
set -euo pipefail
image=${1:?usage: smoke_start.sh <image> <AppImage> [seconds]}
appimage=$(realpath "${2:?missing AppImage}")
seconds=${3:-45}
runtime=${CONTAINER_RUNTIME:-docker}
test -f "$appimage"

tag="macro-appimage-smoke-$BASHPID"
trap '"$runtime" image rm "$tag" >/dev/null 2>&1 || true' EXIT
"$runtime" build --rm --build-arg "BASE=$image" --tag "$tag" - <<'CONTAINER'
ARG BASE
FROM ${BASE}
RUN apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
    xvfb xauth x11-utils ca-certificates fonts-dejavu-core \
    libgl1 libegl1 libgles2 libgl1-mesa-dri libglx-mesa0 libgbm1 libdrm2 \
    libx11-6 libx11-xcb1 libxcb1 libfribidi0 libharfbuzz0b libfreetype6 \
    libexpat1 libcom-err2 libgpg-error0 && rm -rf /var/lib/apt/lists/*
CONTAINER
"$runtime" run --rm --interactive --network none --user 65534:65534 \
  --volume "$appimage:/app.AppImage:ro" "$tag" bash -s -- "$seconds" <<'GUEST'
set -euo pipefail
. /etc/os-release
echo "$PRETTY_NAME"
getconf GNU_LIBC_VERSION
export HOME=/tmp/home XDG_RUNTIME_DIR=/tmp/runtime
mkdir -m 700 "$HOME" "$XDG_RUNTIME_DIR"
export APPIMAGE_EXTRACT_AND_RUN=1 NO_AT_BRIDGE=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 LIBGL_ALWAYS_SOFTWARE=1
xvfb-run -a bash -s -- "$1" <<'X11'
set -euo pipefail
timeout --kill-after=10s "$1" /app.AppImage >/tmp/app.log 2>&1 &
app=$!
window=0
while kill -0 "$app" 2>/dev/null; do
  while read -r id; do
    if xwininfo -id "$id" | grep -q 'Map State: IsViewable'; then
      window=1
      break
    fi
  done < <(xwininfo -root -tree | awk 'tolower($0) ~ /^[[:space:]]*0x[[:xdigit:]]+ "macro[^"]*":/ {print $1}')
  if [ "$window" -eq 1 ]; then
    break
  fi
  sleep 1
done
status=0
wait "$app" || status=$?
printf 'Visible Macro window: %s\nApp timeout exit: %s\n' "$window" "$status"
if grep -E 'error while loading shared libraries|symbol lookup error|version .* not found' /tmp/app.log; then
  exit 1
fi
if [ "$window" -ne 1 ] || [ "$status" -ne 124 ]; then
  tail -n 30 /tmp/app.log
  exit 1
fi
X11
GUEST
