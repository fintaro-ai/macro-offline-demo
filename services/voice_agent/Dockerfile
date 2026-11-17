FROM ghcr.io/astral-sh/uv:0.9.30-python3.13-bookworm-slim@sha256:531f855bda2c73cd6ef67d56b733b357cea384185b3022bd09f05e002cd144ca
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY audio.py config.py control.py lifecycle.py vccli_media.py worker.py handoff.py executor.py backend_registrar.py privacy.py owner_session.py ./
USER 65532:65532
ENTRYPOINT ["/app/.venv/bin/python"]
CMD ["-c", "raise SystemExit('choose backend_registrar.py or executor.py explicitly; see docs/INSTALL.md')"]
