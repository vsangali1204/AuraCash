# Testes de carga (k6)

- `graphql-critico.js`: login + `dashboardSummary` (endpoint `POST /graphql/`).
- Roda **somente** contra `STAGING_URL`; aborta se a URL parecer produção.
- Variáveis: `STAGING_URL` (obrigatória), `VUS` (padrão 10), `LOAD_USER_EMAIL`/`LOAD_USER_PASSWORD`.
- Resultado da última execução: `ultimo-resultado.json` (ignorado pelo git); histórico: `historico.md`.

```
STAGING_URL=https://seu-staging make load
```
