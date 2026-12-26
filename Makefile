# CI contract: .github/workflows/ci.yml runs these targets. Run `npm ci` once before.
.PHONY: check lint typecheck test build image docs

check: lint typecheck test build

lint:
	npm run lint

typecheck:
	npm run typecheck

test:
	npm test

build:
	npm run build

# Builds the container image and checks that it starts. Needs Docker.
image:
	docker build -t kairos:local .
	./scripts/check-image.sh kairos:local

docs:
	cd docs/site && npm ci && npm run build
