import { defineConfig, devices } from "@playwright/test";

/**
 * E2E de usabilidade do Cash.
 * - Sem E2E_BASE_URL: sobe backend Django (SQLite descartável, porta 8020) e o Vite (5173).
 * - Com E2E_BASE_URL: roda contra um ambiente já no ar (somente staging/local — nunca produção).
 *
 * Personas (projetos):
 *   novata   — primeiro acesso, sem dados, desktop
 *   avancada — usuária frequente com pressa, desktop, usa teclado
 *   celular  — uso com uma mão no celular (Pixel 7, nav inferior)
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:5173";
const startLocal = !process.env.E2E_BASE_URL;
const python =
  process.env.PYTHON ??
  (process.platform === "win32" ? "..\\backend\\.venv\\Scripts\\python.exe" : "../backend/.venv/bin/python");

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "off",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  projects: [
    { name: "novata", use: { ...devices["Desktop Chrome"] } },
    { name: "avancada", use: { ...devices["Desktop Chrome"] } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
  webServer: startLocal
    ? [
        {
          command: `"${python}" manage.py migrate --noinput && "${python}" manage.py runserver 8020 --noreload`,
          cwd: "../backend",
          url: "http://localhost:8020/health/",
          env: { DATABASE_URL: "sqlite:///e2e.db", DEBUG: "True" },
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
        {
          command: "npm run dev -- --port 5173 --strictPort",
          url: "http://localhost:5173",
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      ]
    : undefined,
});
