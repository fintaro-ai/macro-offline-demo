# Build stage: uv only provides the binary; the runtime never contains uv or build tooling.
FROM ghcr.io/astral-sh/uv:0.9.30-python3.13-bookworm-slim@sha256:531f855bda2c73cd6ef67d56b733b357cea384185b3022bd09f05e002cd144ca AS uv

FROM python:3.13.18-slim-trixie@sha256:e48f59cdba69a3cbd9ed2cf0f348d90d45a8d350d98134cf1070bc106ee9ed90 AS build
COPY --from=uv /usr/local/bin/uv /usr/local/bin/uv
ENV UV_PYTHON_DOWNLOADS=never UV_PYTHON=/usr/local/bin/python3.13 UV_LINK_MODE=copy UV_COMPILE_BYTECODE=1
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# Runtime: same pinned Python base, Debian security updates applied at build time.
FROM python:3.13.18-slim-trixie@sha256:e48f59cdba69a3cbd9ed2cf0f348d90d45a8d350d98134cf1070bc106ee9ed90
RUN apt-get update \
 && apt-get -y --no-install-recommends upgrade \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/.venv /app/.venv
COPY audio.py config.py control.py lifecycle.py vccli_media.py worker.py handoff.py executor.py backend_registrar.py privacy.py owner_session.py pod_worker.py owner_token.py ./
USER 65532:65532
ENTRYPOINT ["/app/.venv/bin/python"]
CMD ["-c", "raise SystemExit('choose backend_registrar.py or executor.py explicitly; see docs/INSTALL.md')"]
