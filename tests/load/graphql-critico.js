// Teste de carga dos fluxos críticos do Cash: login (mutation) + dashboardSummary (query mais pesada).
// SOMENTE contra staging. Uso: STAGING_URL=https://staging.exemplo k6 run tests/load/graphql-critico.js
import http from "k6/http";
import { check, fail, sleep } from "k6";

const BASE = (__ENV.STAGING_URL || "").replace(/\/+$/, "");
const PROD_PATTERNS = [/auracash-backend\.onrender\.com/i, /\.fly\.dev/i, /cash\.vsio\.com\.br/i, /backend-ancient-raindrop/i];

if (!BASE) fail("STAGING_URL não definida — teste de carga só roda em staging.");
if (PROD_PATTERNS.some((re) => re.test(BASE)) && __ENV.ALLOW_HOST !== "staging-confirmado") {
  fail(`STAGING_URL (${BASE}) parece ser produção. Abortado.`);
}

const GQL = `${BASE}/graphql/`;
const EMAIL = __ENV.LOAD_USER_EMAIL || "carga@example.com";
const PASSWORD = __ENV.LOAD_USER_PASSWORD || "senha-carga-123";

export const options = {
  scenarios: {
    dashboard: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "30s", target: Number(__ENV.VUS || 10) },
        { duration: "1m", target: Number(__ENV.VUS || 10) },
        { duration: "15s", target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{op:dashboard}": ["p(95)<800"],
    "http_req_duration{op:login}": ["p(95)<1000"],
  },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "max"],
};

function gql(query, variables, token, op) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return http.post(GQL, JSON.stringify({ query, variables }), { headers, tags: { op } });
}

const REGISTER = `mutation($input: RegisterInput!){ register(input:$input){ accessToken } }`;
const LOGIN = `mutation($input: LoginInput!){ login(input:$input){ accessToken } }`;
const DASHBOARD = `query($year:Int!,$month:Int!){ dashboardSummary(year:$year,month:$month){
  totalBalance monthIncome monthExpense projectedBalance
  expenseByCategory{ categoryName total } balanceHistory{ month income expense balance } } }`;

export function setup() {
  // cria o usuário de carga se ainda não existir (erro "já cadastrado" é esperado)
  gql(REGISTER, { input: { name: "Carga", email: EMAIL, password: PASSWORD } }, null, "setup");
  const r = gql(LOGIN, { input: { email: EMAIL, password: PASSWORD } }, null, "setup");
  const token = r.json("data.login.accessToken");
  if (!token) fail(`login do usuário de carga falhou: ${r.body}`);
  return { token };
}

export default function (data) {
  const now = new Date();
  const login = gql(LOGIN, { input: { email: EMAIL, password: PASSWORD } }, null, "login");
  check(login, { "login 200 sem erros": (r) => r.status === 200 && !r.json("errors") });

  const dash = gql(DASHBOARD, { year: now.getFullYear(), month: now.getMonth() + 1 }, data.token, "dashboard");
  check(dash, { "dashboard 200 sem erros": (r) => r.status === 200 && !r.json("errors") });
  sleep(1);
}

export function handleSummary(d) {
  const m = d.metrics;
  const out = {
    data: new Date().toISOString(),
    alvo: BASE,
    p95_ms: Math.round(m.http_req_duration.values["p(95)"]),
    taxa_erro: m.http_req_failed.values.rate,
    req_s: Number(m.http_reqs.values.rate.toFixed(2)),
  };
  return {
    stdout: `\nRESUMO_CARGA ${JSON.stringify(out)}\n`,
    "tests/load/ultimo-resultado.json": JSON.stringify(out, null, 2),
  };
}
