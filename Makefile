.PHONY: setup test verify corpora serve web

setup:            ## install the engine and its test dependencies
	uv sync --extra dev

test:             ## every engine test: unit, integration, regression, end to end
	uv run pytest tests

corpora:          ## rebuild the Nightshift holdout corpus from its pinned public source
	./scripts/prepare_corpora.sh

verify:           ## re-derive every recorded investigation from its receipt, with no model
	uv run python scripts/verify_recordings.py


serve:            ## run the API locally (needs SUBQ_API_KEY for live investigations)
	uv run uvicorn surety.api.server:app --reload --port 8080

web:              ## run the workspace locally
	cd web && pnpm install && pnpm dev
