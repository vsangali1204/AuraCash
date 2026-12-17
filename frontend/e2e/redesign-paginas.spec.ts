import { expect, test, type Page } from "@playwright/test";
import { registerViaUI } from "./helpers";

const ROTAS = [
  "/", "/accounts", "/transactions", "/categories", "/credit-cards", "/invoices",
  "/recurrences", "/receivables", "/goals", "/calendar", "/reports", "/simulator",
];

async function aguardaToast(page: Page) {
  await expect(page.getByText("Conta criada com sucesso!")).toBeHidden({ timeout: 10_000 });
}

test.describe("redesign Cash Íris: páginas internas (#5)", () => {
  test("avancada: conta, categoria e lançamentos só com teclado; sinais, cores e badges", async ({ page }) => {
    test.skip(test.info().project.name !== "avancada");
    await registerViaUI(page);
    await aguardaToast(page);

    // Conta
    await page.goto("/accounts");
    await page.getByRole("button", { name: "Nova conta" }).click();
    await page.getByLabel("Nome da conta").fill("Banco Teste");
    await page.getByLabel("Saldo inicial (R$)").fill("1000");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Banco Teste").first()).toBeVisible();

    // Categoria
    await page.goto("/categories");
    await page.getByRole("button", { name: "Nova categoria" }).first().click();
    await page.getByLabel("Nome").fill("Mercado");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Mercado").first()).toBeVisible();

    // Despesa pelo modal, teclado
    await page.goto("/transactions");
    await page.getByRole("button", { name: "Novo lançamento" }).first().click();
    const modal = page.getByRole("dialog");
    await expect(modal.getByLabel("Descrição")).toBeFocused();
    await page.keyboard.type("Compra mercado");
    await page.keyboard.press("Tab");
    await page.keyboard.type("50.25");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Lançamento criado!")).toBeVisible();
    await expect(modal).toBeHidden();

    // Receita
    await page.getByRole("button", { name: "Novo lançamento" }).first().click();
    await page.getByRole("button", { name: "Receita", exact: true }).click();
    await page.getByLabel("Descrição").fill("Salário");
    await page.getByLabel("Valor (R$)").fill("300");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Salário").first()).toBeVisible();

    // Lançamentos: sinal e cor
    const despesa = page.locator("p", { hasText: /^[−-]\s?R\$\s?50,25/ }).first();
    const receita = page.locator("p", { hasText: /^\+\s?R\$\s?300,00/ }).first();
    await expect(despesa).toBeVisible();
    await expect(receita).toBeVisible();
    const cor = (l: typeof despesa) => l.evaluate((e) => getComputedStyle(e).color);
    expect(await cor(despesa)).not.toBe(await cor(receita));

    // Dashboard: valores e badges por texto (não só cor)
    await page.goto("/");
    await expect(page.getByText(/50,25/).first()).toBeVisible();
    await expect(page.getByText(/300,00/).first()).toBeVisible();
    await expect(page.getByText("Compra mercado")).toBeVisible();
    const linha = (d: string) => page.locator("div", { hasText: d }).filter({ hasText: /Despesa|Receita/ }).last();
    await expect(linha("Compra mercado")).toContainText("Despesa");
    await expect(linha("Salário")).toContainText("Receita");
  });

  test("novata: todas as páginas internas abrem sem erro de console e sem texto técnico", async ({ page }) => {
    test.skip(test.info().project.name !== "novata");
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") erros.push(`console: ${m.text()}`); });
    await registerViaUI(page);
    await aguardaToast(page);
    for (const rota of ROTAS) {
      await page.goto(rota);
      await expect(page.locator("h1:visible").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page.getByText(/GraphQL|Exception|Traceback|undefined|NaN/)).toHaveCount(0);
      const texto = (await page.locator("main").innerText()).trim();
      expect(texto.length, `${rota} sem conteúdo`).toBeGreaterThan(20);
    }
    expect(erros).toEqual([]);
  });

  test("novata: contas vazias explica e oferece ação", async ({ page }) => {
    test.skip(test.info().project.name !== "novata");
    await registerViaUI(page);
    await page.goto("/accounts");
    await expect(page.getByText("Nenhuma conta cadastrada.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Criar conta" })).toBeVisible();
  });

  test("celular: campo Valor com teclado decimal, título Metas e menu >=44px", async ({ page }) => {
    test.skip(test.info().project.name !== "celular");
    await registerViaUI(page);
    await aguardaToast(page);
    await page.goto("/goals");
    await expect(page.locator("header h1")).toHaveText("Metas");
    for (const nome of ["Abrir menu", /menu do usuário/]) {
      const box = await page.getByRole("button", { name: nome }).boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const menu = page.getByRole("button", { name: /menu do usuário/ });
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Novo lançamento" }).first().click();
    // Requisito revisado (revisão do PR #9): `inputmode="decimal"` foi removido porque, no iOS pt-BR,
    // o teclado decimal só oferece vírgula e `type="number"` não a aceita (impediria centavos).
    // O campo precisa ser number com step 0.01 e NÃO pode ter inputmode.
    const valor = page.getByLabel("Valor (R$)");
    await expect(valor).toHaveAttribute("type", "number");
    await expect(valor).toHaveAttribute("step", "0.01");
    await expect(valor).not.toHaveAttribute("inputmode", /.*/);
    const m = await page.getByRole("dialog").boundingBox();
    expect(m!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  });

  test("celular: sem rolagem horizontal em 360px e gráficos renderizam", async ({ page }) => {
    test.skip(test.info().project.name !== "celular");
    await page.setViewportSize({ width: 360, height: 780 });
    await registerViaUI(page);
    await aguardaToast(page);
    for (const rota of ROTAS) {
      await page.goto(rota);
      await page.waitForLoadState("networkidle");
      const ok = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      expect(ok, `rolagem horizontal em ${rota}`).toBe(true);
    }
    for (const rota of ["/", "/reports"]) {
      await page.goto(rota);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("svg.recharts-surface").first(), `gráfico em ${rota}`).toBeVisible();
    }
  });
});
