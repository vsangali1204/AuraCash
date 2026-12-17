# Comandos padrão do Cash — usados por humanos, agentes e CI.
PY      ?= backend/.venv/bin/python
TEST_DB ?= sqlite:///test.db
K6      ?= k6

.PHONY: setup lint test test-backend e2e e2e-smoke build load check

setup:            ## instala dependências locais (venv + npm + navegador do Playwright no CI)
	cd backend && python3 -m venv .venv && .venv/bin/pip install -q -r requirements-dev.txt
	cd frontend && npm ci

lint:             ## ruff no backend + checagem de tipos no frontend
	cd backend && .venv/bin/ruff check .
	cd frontend && npm run lint

test: test-backend ## testes unitários/integração

test-backend:
	cd backend && DATABASE_URL=$(TEST_DB) .venv/bin/pytest

e2e:              ## E2E Playwright (3 personas); sobe backend+frontend locais
	cd frontend && npx playwright test --trace off

e2e-smoke:
	cd frontend && npx playwright test --grep @smoke --trace off

build:            ## build de produção do frontend + checagem do Django
	cd frontend && npm run build
	cd backend && DATABASE_URL=$(TEST_DB) .venv/bin/python manage.py check

load:             ## k6 — SOMENTE staging (exige STAGING_URL)
	@test -n "$(STAGING_URL)" || (echo "STAGING_URL não definida — carga só roda em staging" && exit 1)
	STAGING_URL=$(STAGING_URL) $(K6) run --no-usage-report tests/load/graphql-critico.js

check: lint test build ## tudo que o CI roda, exceto E2E
