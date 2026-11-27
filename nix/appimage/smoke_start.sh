#!/usr/bin/env bash
# Start an extracted AppImage in a container of an old distribution and fail if
# the dynamic loader or a missing symbol stops it. A healthy app keeps running
# until the timeout kills it (exit 124).
#
#   smoke_start.sh <image> <extracted-appdir> [seconds]
#   smoke_start.sh ubuntu:24.04 squashfs-root
set -euo pipefail
image=${1:?usage: smoke_start.sh <image> <extracted-appdir> [seconds]}
appdir=$(cd "${2:?missing extracted AppDir}" && pwd)
seconds=${3:-25}
runtime=${CONTAINER_RUNTIME:-$(command -v docker || command -v podman)}

log=$(mktemp)
trap 'rm -f "$log"' EXIT
set +e
"$runtime" run --rm -v "$appdir":/app:ro -e SECONDS_TO_RUN="$seconds" "$image" bash -c '
  export DEBIAN_FRONTEND=noninteractive
  # The desktop libraries any Ubuntu or Debian desktop installs and the
  # AppImage deliberately takes from the host.
  apt-get update -qq >/dev/null
  apt-get install -y -qq xvfb xauth ca-certificates fonts-dejavu-core \
    libgl1 libegl1 libgles2 libgl1-mesa-dri libglx-mesa0 libgbm1 libdrm2 \
    libx11-6 libx11-xcb1 libxcb1 libfribidi0 libharfbuzz0b libfreetype6 \
    libexpat1 libcom-err2 libgpg-error0 >/dev/null
  echo "host glibc: $(ldd --version | head -1)"
  cd /tmp
  export APPIMAGE=/tmp/Macro.AppImage NO_AT_BRIDGE=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1
  timeout "$SECONDS_TO_RUN" xvfb-run -a /app/AppRun
  echo "app exit code: $?"' >"$log" 2>&1
status=$?
set -e
sed -E 's/\x1b\[[0-9;]*m//g' "$log" | grep -vE '^\s+(at|in) ' | tail -n 25
if grep -qE 'error while loading shared libraries|symbol lookup error|version `[A-Za-z_0-9.]+'"'"' not found' "$log"; then
  echo "FAIL: $image: the loader rejected the AppImage" >&2
  exit 1
fi
if ! grep -q 'app exit code: 124' "$log"; then
  echo "FAIL: $image: the app did not keep running for ${seconds}s (container exit $status)" >&2
  exit 1
fi
echo "OK: $image: the app kept running for ${seconds}s"
