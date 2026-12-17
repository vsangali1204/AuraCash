#!/usr/bin/env node
// Executor de tarefas multiplataforma (Windows, macOS, Linux) do Cash.
// Uso: node scripts/tarefas.mjs <tarefa>   (ou: npm run <tarefa> na raiz)
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BACKEND = path.join(ROOT, "backend");
const FRONTEND = path.join(ROOT, "frontend");
const WIN = process.platform === "win32";
const VENV_BIN = path.join(BACKEND, ".venv", WIN ? "Scripts" : "bin");
const PY = path.join(VENV_BIN, WIN ? "python.exe" : "python");
const TEST_DB = "sqlite:///test.db";
const STAGING_COMPOSE = path.join(ROOT, "docker-compose.staging.yml");
const LOCAL_STAGING_URL = "http://localhost:8100";

function run(cmd, args, opts = {}) {
  const label = [cmd, ...args].join(" ");
  console.log(`\n› ${label}${opts.cwd ? `  (em ${path.relative(ROOT, opts.cwd) || "."})` : ""}`);
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    shell: WIN, // no Windows, npm/npx são .cmd e precisam de shell
    ...opts,
    env: { ...process.env, ...(opts.env || {}) },
  });
  if (r.status !== 0) {
    console.error(`\n✖ falhou: ${label}`);
    process.exit(r.status ?? 1);
  }
}

function needVenv() {
  if (!existsSync(PY)) {
    console.error("✖ backend/.venv não existe. Rode primeiro: npm run setup");
    process.exit(1);
  }
}

const pythonSystem = () => (WIN ? "py" : "python3");

const tasks = {
  setup() {
    if (!existsSync(PY)) run(pythonSystem(), WIN ? ["-3", "-m", "venv", ".venv"] : ["-m", "venv", ".venv"], { cwd: BACKEND });
    run(PY, ["-m", "pip", "install", "-q", "--upgrade", "pip"], { cwd: BACKEND });
    run(PY, ["-m", "pip", "install", "-q", "-r", "requirements-dev.txt"], { cwd: BACKEND });
    run("npm", ["ci"], { cwd: FRONTEND });
    run("npx", ["playwright", "install", "chromium"], { cwd: FRONTEND });
    console.log("\n✔ ambiente pronto");
  },
  lint() {
    needVenv();
    run(PY, ["-m", "ruff", "check", "."], { cwd: BACKEND });
    run("npm", ["run", "lint"], { cwd: FRONTEND });
  },
  test() {
    needVenv();
    run(PY, ["-m", "pytest"], { cwd: BACKEND, env: { DATABASE_URL: TEST_DB } });
    rmSync(path.join(BACKEND, "test.db"), { force: true });
    // testes de frontend sem navegador (ex.: tokens e contraste), se existirem
    const scriptsDir = path.join(FRONTEND, "scripts");
    const nodeTests = existsSync(scriptsDir)
      ? readdirSync(scriptsDir).filter((f) => f.endsWith(".test.mjs")).map((f) => path.join("scripts", f))
      : [];
    if (nodeTests.length) run("node", ["--test", ...nodeTests], { cwd: FRONTEND });
  },
  e2e() {
    needVenv();
    run("npx", ["playwright", "test", "--trace", "off", ...process.argv.slice(3)], { cwd: FRONTEND, env: { PYTHON: PY } });
  },
  "e2e-smoke"() {
    needVenv();
    run("npx", ["playwright", "test", "--grep", "@smoke", "--trace", "off"], { cwd: FRONTEND, env: { PYTHON: PY } });
  },
  build() {
    needVenv();
    run("npm", ["run", "build"], { cwd: FRONTEND });
    run(PY, ["manage.py", "check"], { cwd: BACKEND, env: { DATABASE_URL: TEST_DB } });
  },
  check() {
    tasks.lint();
    tasks.test();
    tasks.build();
  },
  // Backend local para desenvolvimento manual (SQLite em backend/dev.db, porta 8020 usada pelo proxy do Vite)
  "dev-backend"() {
    needVenv();
    const env = { DATABASE_URL: "sqlite:///dev.db", DEBUG: "True" };
    run(PY, ["manage.py", "migrate", "--noinput"], { cwd: BACKEND, env });
    run(PY, ["manage.py", "runserver", "8020"], { cwd: BACKEND, env });
  },
  "dev-frontend"() {
    run("npm", ["run", "dev"], { cwd: FRONTEND });
  },
  // Staging local: Postgres + gunicorn em Docker, DEBUG=False, em http://localhost:8100
  "staging-up"() {
    run("docker", ["compose", "-f", STAGING_COMPOSE, "up", "-d", "--build", "--wait"]);
    console.log(`\n✔ staging local no ar: ${LOCAL_STAGING_URL}  (use STAGING_URL=${LOCAL_STAGING_URL})`);
  },
  "staging-down"() {
    run("docker", ["compose", "-f", STAGING_COMPOSE, "down"]);
  },
  load() {
    const url = process.env.STAGING_URL;
    if (!url) {
      console.error(`✖ STAGING_URL não definida. Teste de carga só roda em staging.\n  Staging local: npm run staging-up e depois STAGING_URL=${LOCAL_STAGING_URL}`);
      process.exit(1);
    }
    run("k6", ["run", "--no-usage-report", path.join("tests", "load", "graphql-critico.js")], { cwd: ROOT });
  },
};

const name = process.argv[2];
if (!tasks[name]) {
  console.log(`Tarefas: ${Object.keys(tasks).join(", ")}`);
  process.exit(name ? 1 : 0);
}
tasks[name]();
