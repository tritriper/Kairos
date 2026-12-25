# CI contract: .github/workflows/ci.yml runs these targets. Replace each placeholder with the
# project's real command (e.g. `npm run lint`). Placeholders fail, so a green CI means real checks.
# A target the project does not need becomes `@true`, with a comment saying why.
.PHONY: check template-check lint typecheck test build docs

check: template-check lint typecheck test build

# Fails while texts of the template remain. Delete this target once the setup checklist is done.
template-check:
	@! git grep -nE 'TEMPLATE:|Project Name|OWNER/REPO|OWNER\.github\.io|tritriper/project-template' \
	  -- . ':!Makefile' ':!.github/workflows/ci.yml' \
	  || { echo "::error::template texts remain (listed above), see README > Using this template"; exit 1; }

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
