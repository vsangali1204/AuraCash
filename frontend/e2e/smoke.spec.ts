import { expect, test } from "@playwright/test";
import { registerViaUI } from "./helpers";

test.describe("@smoke fumaça", () => {
  test("tela de login carrega", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("cadastro leva ao dashboard em tempo aceitável", async ({ page }) => {
    const { elapsedMs } = await registerViaUI(page);
    // atrito de usabilidade: mais de 3s entre "Criar conta" e o dashboard é lentidão percebida
    expect(elapsedMs, "tempo cadastro → dashboard (ms)").toBeLessThan(3000);
  });

  test("login com senha errada mostra mensagem compreensível", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mail", { exact: true }).fill("ninguem@example.com");
    await page.getByLabel("Senha", { exact: true }).fill("senha-errada");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText(/inválid|incorret/i).first()).toBeVisible();
  });
});

test("celular: navegação inferior e atalho de novo lançamento", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "celular", "só para a persona celular");
  await registerViaUI(page);
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("button", { name: "Novo lançamento" })).toBeVisible();
});
