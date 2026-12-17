# Cash (AuraCash)

Gestão financeira pessoal. Monorepo:

- `backend/`: Django 5 + Strawberry GraphQL + PostgreSQL. Um endpoint `POST /graphql/` com JWT e um `GET /health/`. Apps em `backend/apps/<domínio>/` (models, schema, services).
- `frontend/`: React 18 + TypeScript + Vite + Tailwind + Apollo Client. Páginas em `src/pages`, queries em `src/graphql/queries`.
- `improvements/`: backlog de melhorias já mapeadas (P1–P3, features, ux), cada uma com critérios de aceite.
- Deploy: backend no Render/Fly a partir da `main`, frontend na Vercel. **Não existe staging por padrão.**

Idioma do código, dos commits, dos issues e dos PRs: português.

## Comandos

| Ação | Comando |
|---|---|
| Instalar | `make setup` (venv em `backend/.venv` + `npm ci`) |
| Lint | `make lint` (ruff no backend + `tsc --noEmit` no frontend) |
| Testes unitários/integração | `make test` (pytest + pytest-django, SQLite descartável; o CI usa Postgres) |
| E2E (3 personas) | `make e2e`, ou `make e2e-smoke`. Sobe Django na porta 8020 e Vite na 5173. Para usar um ambiente já no ar: `E2E_BASE_URL=... make e2e` |
| Build | `make build` (build do Vite + `manage.py check`) |
| Carga | `STAGING_URL=... make load` (k6). **Somente staging.** |
| Tudo menos E2E | `make check` |

- Testes do backend ficam em `backend/tests/` (fixtures `gql` e `auth_token` em `conftest.py`).
- Testes E2E ficam em `frontend/e2e/`. Scripts de carga ficam em `tests/load/`.
- O CI (`.github/workflows/ci.yml`) roda em todo PR: ruff, checagem de migrações, pytest com Postgres, tsc, build e Playwright.

## Empresa de agentes

Os agentes ficam em `.claude/agents/`. O `gerente` orquestra e roda como agente principal (`claude --agent gerente "<objetivo>"`), porque subagentes não chamam subagentes. Os demais são subagentes: `produto`, `arquiteto`, `dev`, `qa`, `usuario`, `carga` e `revisor`.

### Fluxo de rótulos

```
proposta ──(dono aprova)──► aprovado ──(arquiteto)──► pronto ──(dev)──► PR ──(qa+usuario+revisor[+carga])──► merge (dono)
                                                           ▲                         │ REPROVADO / bloqueante
                                                           └──── dev corrige ◄───────┘ (máx. 2 voltas, depois "bloqueado")
```

- `proposta`: criado pelo agente `produto`. Vem com prioridade `P1`, `P2` ou `P3`.
- `aprovado`: **somente o dono do repositório aplica.** Nenhum agente aplica nem remove esse rótulo.
- `pronto`: o `arquiteto` aplica depois de comentar o plano técnico no issue.
- `bloqueado`: aplicado quando o fluxo trava (2 voltas esgotadas, dúvida de produto, dependência externa). Exige decisão humana.
- O **merge é feito somente pelo dono.**

### Proibições (valem para todos os agentes)

- Nunca fazer merge de PR, nem por `gh`, nem pela API, nem por `git merge` na `main`.
- Nunca dar push na `main` nem force-push em nenhuma branch.
- Nunca fazer deploy (Render, Fly, Vercel) nem disparar workflows de deploy.
- Nunca criar, ler, alterar ou apagar secrets/variáveis do GitHub, `.env` ou credenciais.
- Nunca alterar `.github/workflows/` nem `.claude/settings.json` sem pedido explícito do dono.
- Teste de carga roda **apenas** contra `STAGING_URL`. Se ela não estiver definida, ou se parecer produção (`onrender.com`, `fly.dev`, `vercel.app`), não rode.
- Nunca pular, desabilitar ou afrouxar teste para deixar o CI verde.

### Branches e commits

- Uma branch por issue, a partir da `main` atualizada: `agente/issue-<número>-<slug-curto>` (ex.: `agente/issue-42-validar-valor-fatura`).
- Um issue por PR. O PR referencia o issue com `Closes #<número>`.
- Commits no padrão já usado no repo, em português e no imperativo: `feat: ...`, `fix: ...`, `refactor: ...`, `test: ...`, `chore: ...`, `docs: ...`, terminando com `(#<issue>)`. Ex.: `fix: impede pagamento acima do valor da fatura (#42)`.
- Antes de abrir PR, rodar `make lint && make test`. Se mexer em telas, rodar também `make e2e-smoke`.

### GitHub em sessões na nuvem

Em sessões do Claude Code na nuvem só funciona `gh api` (REST). `gh issue`/`gh pr` (GraphQL) são recusados. Por isso os agentes usam `gh api repos/vsangali1204/auracash/...`. Por exemplo:

- Listar issues "pronto": `gh api "repos/vsangali1204/auracash/issues?labels=pronto&state=open"`.
- Comentar: `gh api repos/vsangali1204/auracash/issues/N/comments -f body=...`.
- Trocar rótulo: `POST .../issues/N/labels` e `DELETE .../issues/N/labels/<nome>`.
- Abrir PR: `gh api repos/vsangali1204/auracash/pulls -f title=... -f head=... -f base=main -f body=...`.

Todo comentário de agente no GitHub termina com a assinatura `— agente <nome> (Claude Code)`.
