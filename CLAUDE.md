# Cash (AuraCash)

Gestão financeira pessoal. Monorepo:

- `backend/`: Django 5 + Strawberry GraphQL + PostgreSQL. Um endpoint `POST /graphql/` com JWT e um `GET /health/`. Apps em `backend/apps/<domínio>/` (models, schema, services).
- `frontend/`: React 18 + TypeScript + Vite + Tailwind + Apollo Client. Páginas em `src/pages`, queries em `src/graphql/queries`.
- `improvements/`: backlog de melhorias já mapeadas (P1–P3, features, ux), cada uma com critérios de aceite.
- Produção: servidor próprio em https://cash.vsio.com.br, atualizado com o comando `deploy cash` executado no servidor. **Não existe staging por padrão.**

Idioma do código, dos commits, dos issues e dos PRs: português.

## Fluxo de trabalho

O projeto, por enquanto, é só de uso do dono. Na sessão principal:

- Trabalhar **sempre direto na `main`**. Não criar branch nem PR, nem propor isso.
- Antes do push, `npm run check` e `npm run e2e:smoke` precisam passar.
- O Claude **não pode ser autor nem coautor** de commits: nada de `Co-Authored-By` nem de assinatura "Generated with Claude Code".

O fluxo com branch, issue e PR descrito em "Empresa de agentes" vale só quando o dono lançar os agentes.

## Comandos

Os comandos funcionam no Windows, no macOS e no Linux e devem ser rodados **na raiz** do repositório. São `npm run <tarefa>`, que chama `scripts/tarefas.mjs`. O `make <tarefa>` também funciona no Linux e no macOS.

| Ação | Comando |
|---|---|
| Instalar | `npm run setup` (venv em `backend/.venv`, `npm ci`, Chromium do Playwright). Para preparar a máquina do zero: `scripts/setup-local.ps1` (Windows) ou `scripts/setup-local.sh` |
| Lint | `npm run lint` (ruff no backend + `tsc --noEmit` no frontend) |
| Testes unitários/integração | `npm run test` (pytest + pytest-django, SQLite descartável; o CI usa Postgres) |
| E2E (3 personas) | `npm run e2e`, ou `npm run e2e:smoke`. Sobe Django na porta 8020 e Vite na 5173. Para usar um ambiente já no ar: `E2E_BASE_URL=... npm run e2e` |
| Build | `npm run build` (build do Vite + `manage.py check`) |
| Tudo menos E2E | `npm run check` |
| Desenvolvimento manual | `npm run dev:backend` (SQLite em `backend/dev.db`, porta 8020) + `npm run dev:frontend` (http://localhost:5173) |
| Staging local | `npm run staging:up` / `npm run staging:down` (Docker: Postgres + gunicorn com `DEBUG=False` em http://localhost:8100) |
| Carga | `STAGING_URL=... npm run load` (k6). **Somente staging**: o local (`http://localhost:8100`) ou um remoto que não seja produção |

**Lançar os agentes manualmente:** `scripts/empresa.ps1 <comando>` (Windows) ou `scripts/empresa.sh <comando>`. Os comandos são `propor`, `planejar`, `trabalhar`, `revisar <pr>`, `carga` e `objetivo "<texto>"`. Detalhes em `AMBIENTE_LOCAL.md`.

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
- Nunca fazer force-push em nenhuma branch.
- Push na `main`: permitido só na sessão principal, para o trabalho que o dono pediu, com `npm run check` e `npm run e2e:smoke` passando antes. Os agentes (`dev`, `gerente` etc.) continuam trabalhando por branch e PR.
- Deploy em produção (`deploy cash`, no servidor próprio): permitido só na sessão principal, a pedido do dono e depois do push na `main`. Render e Fly continuam proibidos, assim como disparar workflows de deploy.
- Nunca criar, ler, alterar ou apagar secrets/variáveis do GitHub, `.env` ou credenciais.
- Nunca alterar `.github/workflows/` nem `.claude/settings.json` sem pedido explícito do dono.
- Teste de carga roda **apenas** contra `STAGING_URL`: o staging local `http://localhost:8100` ou um staging remoto. Se ela não estiver definida, ou se parecer produção (`onrender.com`, `fly.dev`, `cash.vsio.com.br`), não rode.
- Nunca pular, desabilitar ou afrouxar teste para deixar o CI verde.

### Branches e commits

As regras de branch, issue e PR abaixo valem só para os agentes. O padrão das mensagens de commit vale para todos; o `(#<issue>)` só entra quando houver issue.

- Uma branch por issue, a partir da `main` atualizada (ou da branch-base indicada pelo gerente, quando houver dependência entre issues): `agente/issue-<número>-<slug-curto>` (ex.: `agente/issue-42-validar-valor-fatura`).
- Um issue por PR. O PR referencia o issue com `Closes #<número>`.
- Commits no padrão já usado no repo, em português e no imperativo: `feat: ...`, `fix: ...`, `refactor: ...`, `test: ...`, `chore: ...`, `docs: ...`, terminando com `(#<issue>)`. Ex.: `fix: impede pagamento acima do valor da fatura (#42)`.
- Antes de abrir PR, rodar `npm run lint` e `npm run test`. Se mexer em telas, rodar também `npm run e2e:smoke`.

### GitHub em sessões na nuvem

Em sessões do Claude Code na nuvem só funciona `gh api` (REST). `gh issue`/`gh pr` (GraphQL) são recusados. Por isso os agentes usam `gh api repos/vsangali1204/auracash/...`. Por exemplo:

- Listar issues "pronto": `gh api "repos/vsangali1204/auracash/issues?labels=pronto&state=open"`.
- Comentar: `gh api repos/vsangali1204/auracash/issues/N/comments -f body=...`.
- Trocar rótulo: `POST .../issues/N/labels` e `DELETE .../issues/N/labels/<nome>`.
- Abrir PR: `gh api repos/vsangali1204/auracash/pulls -f title=... -f head=... -f base=main -f body=...`.

Para textos longos (corpo de issue, PR ou comentário), grave o texto num arquivo temporário e passe com `-F body=@arquivo.md`, em vez de colocar o texto inline no comando.

Todo comentário de agente no GitHub termina com a assinatura `— agente <nome> (Claude Code)`.
