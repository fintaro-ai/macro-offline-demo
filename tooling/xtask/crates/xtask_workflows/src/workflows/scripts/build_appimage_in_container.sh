#!/usr/bin/env bash
set -euo pipefail
test "$(getconf GNU_LIBC_VERSION)" = 'glibc 2.39'

export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq --no-install-recommends \
  binutils build-essential ca-certificates clang cmake curl file git jq \
  libayatana-appindicator3-dev libclang-dev libcurl4-openssl-dev libdbus-1-dev \
  libfuse2t64 libgtk-3-dev librsvg2-dev libssl-dev libudev-dev libwebkit2gtk-4.1-dev \
  libxdo-dev libxkbcommon-dev patchelf perl pkg-config python3 unzip xdg-utils xz-utils \
  gstreamer1.0-plugins-base gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-libav

# Keep the exact versions from the Ubuntu archive in the build log and in a
# local report without adding a package manifest to the release assets.
mkdir -p target/appimage
dpkg-query -W -f='${binary:Package}\t${Version}\n' | LC_ALL=C sort > target/appimage/apt-packages.tsv
cat target/appimage/apt-packages.tsv
pkg-config --modversion webkit2gtk-4.1 javascriptcoregtk-4.1

tools=$(mktemp -d)
trap 'rm -rf "$tools"' EXIT
fetch_tool() {
  local url=$1 digest=$2 destination=$3
  curl --fail --silent --show-error --location --retry 3 "$url" -o "$destination"
  printf '%s  %s\n' "$digest" "$destination" | sha256sum -c -
}
rustup_url=https://static.rust-lang.org/rustup/archive/1.29.0/x86_64-unknown-linux-gnu/rustup-init
fetch_tool "$rustup_url" 4acc9acc76d5079515b46346a485974457b5a79893cfb01112423c89aeb5aa10 "$tools/rustup-init"
chmod +x "$tools/rustup-init"
"$tools/rustup-init" -y --profile minimal --default-toolchain none --no-modify-path
export PATH="$HOME/.cargo/bin:$PATH"
rust_channel=$(sed -nE 's/^channel = "([^"]+)"/\1/p' rust-toolchain.toml)
rustup toolchain install "$rust_channel" --profile minimal --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN="$rust_channel"
export CARGO_BUILD_JOBS=4 JUST_JOBS=2

bun_url=https://github.com/oven-sh/bun/releases/download/bun-v1.3.13/bun-linux-x64.zip
fetch_tool "$bun_url" 79c0771fa8b92c33aae41e15a0e0d307ea99d0e2f00317c71c6c53237a78e25a "$tools/bun.zip"
unzip -qo "$tools/bun.zip" -d "$tools"
export PATH="$tools/bun-linux-x64:$PATH"

cargo install --locked --version 1.59.0 just
cargo install --locked --version 0.15.1 wasm-pack
cargo install --locked --version 2.11.0 tauri-cli
bun install --frozen-lockfile

git config --global --add safe.directory /workspace
release=apps/web/tauri/desktop-release.json
bun apps/web/scripts/desktop-release.mjs prepare "$RAW_REF"
GIT_SHA=$(jq -er .gitSha "$release")
BUNDLE_BUILD_NUMBER=$(jq -er .bundleBuild "$release")
export GIT_SHA BUNDLE_BUILD_NUMBER
export MIN_NATIVE_BUILD=0
export VITE_OTEL_EXPORTER_URL=${VITE_OTEL_EXPORTER_URL:-https://macro-prox-prod.macroverse.workers.dev/i/otlp/v1/traces}
export VITE_OTEL_ENV=${VITE_OTEL_ENV:-prod}
export CARGO_TARGET_DIR="$PWD/target/appimage"
export SQLX_OFFLINE=true OPENSSL_NO_VENDOR=1
export APPIMAGE_EXTRACT_AND_RUN=1 NO_STRIP=true

# Seed the cache that Tauri otherwise fills from mutable release URLs.
XDG_CACHE_HOME="$tools/cache"
export XDG_CACHE_HOME
bundler_tools="$XDG_CACHE_HOME/tauri"
mkdir -p "$bundler_tools"
tauri_releases=https://github.com/tauri-apps/binary-releases/releases/download
tauri_source=https://raw.githubusercontent.com/tauri-apps/tauri/tauri-cli-v2.11.0/crates/tauri-bundler/src/bundle/linux/appimage
fetch_tool "$tauri_releases/apprun-old/AppRun-x86_64" \
  f30140a43a0a59e46db21bdefdf749b9e9f2c6946e92afabbacf98b8ae73fb4f "$bundler_tools/AppRun-x86_64"
fetch_tool "$tauri_releases/linuxdeploy/linuxdeploy-x86_64.AppImage" \
  e762bea85c8eb0d4b3508d46e5c1f037f717d0f9303ae3b4aafc8b04991fa1ef "$bundler_tools/linuxdeploy-x86_64.AppImage"
fetch_tool "$tauri_source/linuxdeploy-plugin-gtk.sh" \
  06a56df39e65806170ebae570e593ea14ad9aecf97f668694c343f461482b4c4 "$bundler_tools/linuxdeploy-plugin-gtk.sh"
fetch_tool "$tauri_source/linuxdeploy-plugin-gstreamer.sh" \
  2a15ce9da8de6e20159e1ab27861a7a5ef8758c81a6278ba4ab30cefa1d74c9f "$bundler_tools/linuxdeploy-plugin-gstreamer.sh"
fetch_tool 'https://github.com/linuxdeploy/linuxdeploy-plugin-appimage/releases/download/1-alpha-20250213-1/linuxdeploy-plugin-appimage-x86_64.AppImage' \
  992d502a248e14ab185448ddf6f6e7d25558cb84d4623c354c3af350c25fccb3 "$bundler_tools/linuxdeploy-plugin-appimage.AppImage"
LDAI_RUNTIME_FILE="$tools/runtime-x86_64"
fetch_tool 'https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64' \
  2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d "$LDAI_RUNTIME_FILE"
chmod +x "$bundler_tools"/* "$LDAI_RUNTIME_FILE"
export LDAI_RUNTIME_FILE

cargo build --locked --release --package coding_agent_worker --bin macrod
install -Dm0755 "$CARGO_TARGET_DIR/release/macrod" apps/web/tauri/src-tauri/binaries/macrod-x86_64-unknown-linux-gnu
jq '{
  version,
  plugins: {
    "desktop-update": {enabled},
    "macro-bundle-updater": {nativeBuild},
    updater: {pubkey: .publicKey, endpoints: [.endpoint]}
  },
  bundle: {
    externalBin: ["binaries/macrod"],
    linux: {appimage: {bundleMediaFramework: true}}
  }
}' "$release" > "$tools/appimage-config.json"
(
  cd apps/web/tauri
  cargo tauri build --ci --bundles appimage --features tauri/custom-protocol \
    --config "$tools/appimage-config.json" -- --locked
)

if [ -n "${VITE_POSTHOG_API_KEY:-}" ] && ! grep -rqF -- "$VITE_POSTHOG_API_KEY" apps/web/dist; then
  echo 'VITE_POSTHOG_API_KEY was set but Vite did not inline it' >&2
  exit 1
fi

bash tooling/xtask/crates/xtask_workflows/src/workflows/scripts/collect_appimage.sh
appimage=$(realpath artifacts/Macro-*-x86_64-linux.AppImage)
glibc=/lib/x86_64-linux-gnu/libc.so.6
python3 nix/appimage/glibc_floor.py check "$appimage" --baseline-libc "$glibc"
(
  cd "$tools"
  "$appimage" --appimage-extract >/dev/null
)
python3 nix/appimage/glibc_floor.py check "$tools/squashfs-root" --baseline-libc "$glibc"
