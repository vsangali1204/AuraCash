# Ambiente local da empresa de agentes

Este guia monta o ambiente no seu PC (Windows). Assim os agentes desenvolvem, testam e abrem PRs a partir dele, e você os aciona manualmente sempre que quiser.

## 1. Instalação (uma vez)

No PowerShell, na pasta do repositório:

```powershell
git clone https://github.com/vsangali1204/AuraCash.git
cd AuraCash
powershell -ExecutionPolicy Bypass -File scripts\setup-local.ps1
```

O script faz o seguinte:

- Instala pelo `winget` o que faltar: Git, Python 3.12, Node LTS, GitHub CLI, k6, Docker Desktop e Claude Code.
- Cria `backend\.venv`, roda `npm ci` e baixa o Chromium do Playwright.
- Roda `npm run check` (lint, testes e build) para confirmar que está tudo funcionando.

Depois, autentique duas vezes:

```powershell
gh auth login     # os agentes criam issues, PRs e comentários com a sua conta
claude            # faça login no Claude Code e saia com /exit
```

> Se o `winget` instalar algo novo, feche e reabra o PowerShell antes de continuar.

## 2. Dia a dia: acionar os agentes

```powershell
.\scripts\empresa.ps1 ajuda
.\scripts\empresa.ps1 propor 5          # produto cria até 5 issues "proposta"
#  → no GitHub, aplique "aprovado" nas que quiser
.\scripts\empresa.ps1 planejar          # arquiteto planeja os "aprovado" → "pronto"
.\scripts\empresa.ps1 trabalhar 2       # gerente: dev → PR → qa + revisor + usuario (+ carga)
.\scripts\empresa.ps1 revisar 12        # valida de novo o PR 12
.\scripts\empresa.ps1 carga             # k6 no staging local
.\scripts\empresa.ps1 objetivo "melhorar a tela de faturas no celular"
```

- **Sem `-Sozinho`**: abre uma sessão interativa. Você acompanha e aprova os comandos que estiverem fora da lista permitida.
- **Com `-Sozinho`**: roda sem interação. Deixe o PC ligado e confira o resultado depois nos issues e PRs. Comandos fora da allowlist de `.claude/settings.json` são negados automaticamente.

O merge e o rótulo `aprovado` continuam sendo **sempre seus**.

## 3. Desenvolver e testar manualmente

| Para | Comando (na raiz) |
|---|---|
| Rodar o app | `npm run dev:backend` (terminal 1) + `npm run dev:frontend` (terminal 2) → http://localhost:5173 |
| Lint + testes + build | `npm run check` |
| E2E das 3 personas | `npm run e2e` (ou `npm run e2e -- --project celular`) |
| Ver o relatório do E2E | `cd frontend; npx playwright show-report` |
| Subir o staging local | `npm run staging:up` (com o Docker Desktop aberto) → http://localhost:8100 |
| Teste de carga | `$env:STAGING_URL="http://localhost:8100"; npm run load` |
| Derrubar o staging | `npm run staging:down` |

O app em modo de desenvolvimento usa SQLite (`backend\dev.db`), então não precisa de banco instalado. O staging local usa Postgres dentro do Docker, com dados descartáveis.

## 4. Opcional: rodar sozinho em horários fixos no PC

Se quiser que o PC ligado rode os agentes sem você, crie uma tarefa no Agendador de Tarefas do Windows (`taskschd.msc`) com esta ação:

```
Programa:   powershell.exe
Argumentos: -ExecutionPolicy Bypass -File C:\caminho\AuraCash\scripts\empresa.ps1 trabalhar 2 -Sozinho
Iniciar em: C:\caminho\AuraCash
```

As tarefas agendadas na nuvem (claude.ai/code/routines) fazem a mesma coisa sem depender do PC. Pause uma das duas para não rodar em dobro.
