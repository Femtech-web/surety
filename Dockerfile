FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.10.2 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY eval/harness/holdout ./eval/harness/holdout
COPY scripts/prepare_corpora.sh ./scripts/
RUN ./scripts/prepare_corpora.sh && rm -rf var/sources eval/keys
COPY corpora/ipps-fy2027 ./corpora/ipps-fy2027
COPY corpora/sample-port-rules ./corpora/sample-port-rules
COPY corpora.json README.md ./
COPY surety ./surety
RUN uv sync --frozen --no-dev
ENV SURETY_VAR=/data SURETY_CORPORA=/app/corpora.json
EXPOSE 8080
CMD ["sh", "-c", "exec uv run --no-sync uvicorn surety.api.server:app --host 0.0.0.0 --port ${PORT:-8080} --limit-concurrency 400"]
