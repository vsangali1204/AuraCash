#!/usr/bin/env bash
# Lança agentes da empresa do Cash manualmente (Linux/macOS/WSL). Veja scripts/empresa.ps1 para Windows.
#   ./scripts/empresa.sh <comando> [argumento] [--sozinho]
set -euo pipefail
cd "$(dirname "$0")/.."
cmd="${1:-ajuda}"; arg="${2:-}"; sozinho=""
for a in "$@"; do [[ "$a" == "--sozinho" ]] && sozinho=1; done
[[ "$arg" == "--sozinho" ]] && arg=""

case "$cmd" in
  propor)    agente=produto;   prompt="Proponha até ${arg:-5} melhorias como issues 'proposta' (P1–P3), sem duplicar issues existentes." ;;
  planejar)  agente=arquiteto; prompt="Planeje ${arg:+o issue #$arg}${arg:-os issues com rótulo 'aprovado' (até 2)} e mude o rótulo para 'pronto'." ;;
  trabalhar) agente=gerente;   prompt="Implemente até ${arg:-2} issues com rótulo 'pronto' (P1 > P2 > P3): dev abre PR, qa + revisor + usuario (+ carga se tocar backend) validam, máx. 2 voltas. Termine com o resumo do gerente." ;;
  revisar)   [[ -n "$arg" ]] || { echo "Informe o número do PR."; exit 1; }
             agente=gerente;   prompt="Revise o PR #$arg: rode qa, revisor e usuario (e carga se tocar backend e STAGING_URL existir). Devolva ao dev o que for reprovado (máx. 2 voltas) e faça o resumo." ;;
  carga)     export STAGING_URL="${STAGING_URL:-http://localhost:8100}"
             agente=carga;     prompt="Rode o teste de carga contra STAGING_URL, registre em tests/load/historico.md (em branch + PR) e abra issue se houver regressão > 20%." ;;
  objetivo)  agente=gerente;   prompt="$arg" ;;
  *) cat <<'TXT'
Comandos: propor [n] | planejar [issue] | trabalhar [n] | revisar <pr> | carga | objetivo "<texto>"
Opção: --sozinho (sem interação). 'aprovado' e merge são sempre seus.
TXT
     exit 0 ;;
esac

git fetch origin --quiet || true
if [[ -n "$sozinho" ]]; then
  claude --agent "$agente" --permission-mode acceptEdits -p "$prompt"
else
  claude --agent "$agente" "$prompt"
fi
