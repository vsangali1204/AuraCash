import { expect, type Page } from "@playwright/test";

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}+${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** Cria conta pela UI e espera cair no dashboard. Devolve o tempo (ms) até o dashboard aparecer. */
export async function registerViaUI(page: Page, name = "Pessoa Teste") {
  const email = uniqueEmail();
  const password = "senha-forte-123";
  await page.goto("/register");
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByLabel("Confirmar senha", { exact: true }).fill(password);
  const start = Date.now();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Sua vida financeira" })).toBeVisible();
  return { email, password, elapsedMs: Date.now() - start };
}
