set -euo pipefail
shopt -s nullglob
appimages=(artifacts/Macro-*-x86_64-linux.AppImage)
test "${#appimages[@]}" -eq 1
(cd artifacts && sha256sum --check macro-appimage-SHA256SUMS)
for image in ubuntu:24.04 debian:13 ubuntu:26.04; do
  nix/appimage/smoke_start.sh "$image" "${appimages[0]}"
done
