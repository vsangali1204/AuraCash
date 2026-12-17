#!/usr/bin/env bash
# Prepara o ambiente local do Cash e da empresa de agentes (Linux, macOS, WSL).
# Uso: bash scripts/setup-local.sh
set -euo pipefail
cd "$(dirname "$0")/.."

falta=()
for c in git python3 node npm gh k6 docker; do
  if command -v "$c" >/dev/null; then echo "ok  $c"; else falta+=("$c"); fi
done
command -v claude >/dev/null || npm install -g @anthropic-ai/claude-code
if ((${#falta[@]})); then
  echo "FALTA instalar: ${falta[*]}  (k6: https://grafana.com/docs/k6/latest/set-up/install-k6/)"
fi

node scripts/tarefas.mjs setup
node scripts/tarefas.mjs check
gh auth status >/dev/null 2>&1 || echo "Rode: gh auth login"
echo
echo "✔ Pronto. Próximos passos: claude (login) · npm run staging:up · ./scripts/empresa.sh ajuda"
