set -euo pipefail
: "${RAW_REF:?the build ref is required}"
if [ "${GITHUB_ACTIONS:-}" = true ]; then
  : "${VITE_POSTHOG_API_KEY:?the desktop release needs POSTHOG_API_KEY}"
fi

runtime=${CONTAINER_RUNTIME:-docker}
image=ubuntu:24.04@sha256:9a04f13b3f80ef056361e30868593b1cfd2279fe19e4081cb93a90bf56819d6a
"$runtime" run --rm --platform linux/amd64 \
  --volume "$PWD:/workspace" --workdir /workspace \
  --env RAW_REF --env VITE_POSTHOG_API_KEY --env VITE_OTEL_EXPORTER_URL --env VITE_OTEL_ENV \
  "$image" bash tooling/xtask/crates/xtask_workflows/src/workflows/scripts/build_appimage_in_container.sh
