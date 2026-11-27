set -euo pipefail
# The AppImage ships no libc. It must not need a glibc newer than the oldest
# host we support (Ubuntu 24.04, glibc 2.39), and must start there and on
# Debian 13.
appimage=$(ls artifacts/*.AppImage)
extract_dir=$(mktemp -d)
(cd "$extract_dir" && "$OLDPWD/$appimage" --appimage-extract >/dev/null)
python3 nix/appimage/glibc_floor.py check "$extract_dir/squashfs-root" --max 2.39
for image in ubuntu:24.04 debian:13; do
  nix/appimage/smoke_start.sh "$image" "$extract_dir/squashfs-root"
done
