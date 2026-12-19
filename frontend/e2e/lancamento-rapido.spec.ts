import { expect, test, type Page } from "@playwright/test";
import { registerViaUI } from "./helpers";

async function preparaConta(page: Page) {
  await registerViaUI(page);
  await expect(page.getByText("Conta criada com sucesso!")).toBeHidden({ timeout: 10_000 });
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Nova conta" }).click();
  await page.getByLabel("Nome da conta").fill("Banco Teste");
  await page.getByLabel("Saldo inicial (R$)").fill("1000");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Banco Teste").first()).toBeVisible();
  await page.goto("/categories");
  await page.getByRole("button", { name: "Nova categoria" }).first().click();
  await page.getByLabel("Nome").fill("Alimentação");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Alimentação").first()).toBeVisible();
  await page.goto("/");
}

test.describe("lançamento pelo botão + (todas as telas)", () => {
  test("reabrir depois de lançar começa vazio, sugere pelo histórico e lembra o pagamento", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "avancada", "fluxo de teclado: persona avançada");
    await preparaConta(page);
    const dialog = page.getByRole("dialog");
    const abrir = () => page.getByRole("button", { name: "Novo lançamento" }).first().click();

    // 1º lançamento: escolhe Dinheiro e categoria à mão
    await abrir();
    await dialog.getByLabel("Descrição").fill("Padaria do bairro");
    await dialog.getByLabel("Valor (R$)").fill("12.5");
    await dialog.getByRole("radio", { name: "Dinheiro" }).click();
    await dialog.getByLabel("Categoria").selectOption({ label: "Alimentação" });
    await dialog.getByRole("button", { name: "Criar lançamento" }).click();
    await expect(page.getByText("Lançamento criado!")).toBeVisible();
    await expect(dialog).toBeHidden();

    // Bug relatado: o modal reabria com os dados do lançamento anterior
    await abrir();
    await expect(dialog.getByLabel("Descrição")).toHaveValue("");
    await expect(dialog.getByLabel("Valor (R$)")).toHaveValue("");
    await expect(dialog.getByLabel("Categoria")).toHaveValue("");
    // ...mas lembra a forma de pagamento usada por último
    await expect(dialog.getByRole("radio", { name: "Dinheiro" })).toHaveAttribute("aria-checked", "true");

    // Sugestão do histórico: escolher preenche categoria e pagamento (não o valor) e leva o foco ao valor
    await dialog.getByLabel("Descrição").pressSequentially("pada");
    const opcao = dialog.getByRole("option", { name: /Padaria do bairro/ });
    await expect(opcao).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(dialog.getByLabel("Descrição")).toHaveValue("Padaria do bairro");
    await expect(dialog.getByLabel("Valor (R$)")).toHaveValue("");
    await expect(dialog.getByLabel("Valor (R$)")).toBeFocused();
    await expect(dialog.getByLabel("Categoria").locator("option:checked")).toHaveText("Alimentação");

    // "Salvar e novo" grava e deixa o formulário limpo, aberto para o próximo
    await page.keyboard.type("8");
    await dialog.getByRole("button", { name: "Salvar e novo" }).click();
    await expect(page.getByText("Lançamento criado!").first()).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Descrição")).toHaveValue("");
    await expect(dialog.getByLabel("Descrição")).toBeFocused();

    // Descrição idêntica a uma anterior já puxa a categoria sozinha
    await dialog.getByLabel("Descrição").fill("padaria do bairro");
    await expect(dialog.getByLabel("Categoria").locator("option:checked")).toHaveText("Alimentação");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.goto("/transactions");
    await expect(page.getByText("Padaria do bairro")).toHaveCount(2);
  });

  test("editar pela página de lançamentos e depois criar não reaproveita os dados", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "novata", "desktop");
    await preparaConta(page);
    const dialog = page.getByRole("dialog");
    await page.goto("/transactions");
    await page.getByRole("button", { name: "Novo lançamento" }).first().click();
    await dialog.getByLabel("Descrição").fill("Mercado");
    await dialog.getByLabel("Valor (R$)").fill("40");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Editar Mercado" }).first().click();
    await expect(dialog.getByRole("heading", { name: "Editar lançamento" })).toBeVisible();
    await expect(dialog.getByLabel("Descrição")).toHaveValue("Mercado");
    await dialog.getByRole("button", { name: "Cancelar" }).click();

    // botão da própria página (o toast pode cobrir o "+" da barra superior)
    await page.getByRole("main").getByRole("button", { name: "Novo lançamento" }).first().click();
    await expect(dialog.getByRole("heading", { name: "Novo lançamento" })).toBeVisible();
    await expect(dialog.getByLabel("Descrição")).toHaveValue("");
    await expect(dialog.getByLabel("Valor (R$)")).toHaveValue("");
  });
});
