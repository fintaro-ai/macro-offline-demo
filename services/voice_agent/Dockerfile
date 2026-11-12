FROM ghcr.io/astral-sh/uv:0.12.10-python3.13-bookworm-slim
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY audio.py config.py control.py lifecycle.py worker.py ./
USER 65532:65532
ENTRYPOINT ["/app/.venv/bin/python", "worker.py", "start"]
