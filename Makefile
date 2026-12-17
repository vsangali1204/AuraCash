# Atalhos para Linux/macOS/CI. No Windows use `npm run <tarefa>` na raiz (mesmas tarefas).
T = node scripts/tarefas.mjs

.PHONY: setup lint test e2e e2e-smoke build check load staging-up staging-down
setup: ; $(T) setup
lint: ; $(T) lint
test: ; $(T) test
e2e: ; $(T) e2e
e2e-smoke: ; $(T) e2e-smoke
build: ; $(T) build
check: ; $(T) check
staging-up: ; $(T) staging-up
staging-down: ; $(T) staging-down
load: ; STAGING_URL=$(STAGING_URL) $(T) load
