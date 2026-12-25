# CI contract: .github/workflows/ci.yml runs these targets. Replace each placeholder with the
# project's real command (e.g. `npm run lint`). Placeholders fail, so a green CI means real checks.
# A target the project does not need becomes `@true`, with a comment saying why.
.PHONY: check lint typecheck test build docs

check: lint typecheck test build

lint:
	@echo "::error::lint not configured, edit the Makefile"; exit 1

typecheck:
	@echo "::error::typecheck not configured, edit the Makefile"; exit 1

test:
	@echo "::error::tests not configured, edit the Makefile"; exit 1

build:
	@echo "::error::build not configured, edit the Makefile"; exit 1

docs:
	cd docs/site && npm ci && npm run build
