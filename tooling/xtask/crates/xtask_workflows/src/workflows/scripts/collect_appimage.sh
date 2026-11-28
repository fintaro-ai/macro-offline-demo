set -euo pipefail
mkdir -p artifacts
shopt -s nullglob
appimages=("$CARGO_TARGET_DIR"/release/bundle/appimage/*.AppImage)
if [ "${#appimages[@]}" -ne 1 ]; then
  echo "Expected one Tauri AppImage, found ${#appimages[@]}" >&2
  exit 1
fi
release=apps/web/tauri/desktop-release.json
version=$(jq -er .version "$release")
install -m0755 "${appimages[0]}" "artifacts/Macro-$version-x86_64-linux.AppImage"
cp "$release" artifacts/linux-x86_64.release.json
(cd artifacts && sha256sum -- "Macro-$version-x86_64-linux.AppImage" > macro-appimage-SHA256SUMS)
