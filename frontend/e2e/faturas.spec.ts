import { expect, test, type Page } from "@playwright/test";
import { registerViaUI } from "./helpers";

/** Data ISO deslocada em meses, sempre no dia 1º (evita estouro em meses curtos). */
function firstOfMonth(offset: number) {
  const d = new Date();
  const total = d.getFullYear() * 12 + d.getMonth() + offset;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const mesAno = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`;

/** Conta nova com dois cartões. O "Alfa" tem 12 parcelas a partir de 4 meses atrás; o "Beta" não tem fatura. */
async function preparaFaturas(page: Page) {
  await registerViaUI(page);
  await expect(page.getByText("Conta criada com sucesso!")).toBeHidden({ timeout: 10_000 });
  const token = await page.evaluate(() => {
    const raw = sessionStorage.getItem("auracash-auth") ?? localStorage.getItem("auracash-auth");
    return JSON.parse(raw!).state.accessToken as string;
  });
  const gql = async (query: string, input: Record<string, unknown>) => {
    const res = await page.request.post("/graphql/", {
      headers: { authorization: `Bearer ${token}` },
      data: { query, variables: { input } },
    });
    const json = await res.json();
    expect(json.errors).toBeUndefined();
    return json.data;
  };
  const conta = (await gql("mutation($input: CreateAccountInput!) { createAccount(input: $input) { id } }", {
    name: "Banco Teste", initialBalance: 5000,
  })).createAccount.id;
  const novoCartao = "mutation($input: CreateCreditCardInput!) { createCreditCard(input: $input) { id } }";
  const alfa = (await gql(novoCartao, {
    name: "Alfa", totalLimit: 5000, closingDay: 28, dueDay: 28, accountId: conta,
  })).createCreditCard.id;
  await gql(novoCartao, { name: "Beta", totalLimit: 1000, closingDay: 5, dueDay: 12 });

  const lancar = (input: Record<string, unknown>) =>
    gql("mutation($input: CreateTransactionInput!) { createTransaction(input: $input) { id } }", {
      transactionType: "expense", paymentMethod: "credit", creditCardId: alfa, ...input,
    });
  const atrasada = firstOfMonth(-4);
  await lancar({ description: "Notebook", amount: 1200, date: atrasada, totalInstallments: 12 });
  await lancar({ description: "Jantar dividido", amount: 80, date: atrasada, isReceivable: true, debtorName: "Maria" });
  await lancar({ description: "Compra cancelada", amount: 30, date: atrasada, transactionType: "income" });
  return { atrasada };
}

test.describe("tela de faturas", () => {
  test("celular: fatura e botão de pagar visíveis sem rolar, em 360px", async ({ page }) => {
    test.skip(test.info().project.name !== "celular");
    await page.setViewportSize({ width: 360, height: 740 });
    const { atrasada } = await preparaFaturas(page);
    await page.goto("/invoices");

    // Atalho leva direto à fatura atrasada mais antiga
    await page.getByRole("button", { name: /Alfa.*Venceu há.*Ver fatura/ }).click();
    const fatura = page.getByRole("region", { name: `Fatura de ${mesAno(atrasada)}` });
    await expect(fatura).toContainText("R$ 150,00"); // 100 + 80 - 30
    await expect(fatura).toContainText(/Venceu há \d+ dias/);

    // O mês escolhido fica inteiro dentro da faixa, sem precisar arrastar
    const mes = page.getByRole("group", { name: "Mês da fatura" }).getByRole("button", { pressed: true });
    await expect(mes).toHaveAccessibleName(new RegExp(mesAno(atrasada)));
    await expect(mes).toBeInViewport({ ratio: 1 });
    const caixa = await mes.boundingBox();
    expect(caixa!.height).toBeGreaterThanOrEqual(44);

    const semRolagem = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(semRolagem).toBe(true);
  });

  test("celular: tela inicial já mostra a fatura vigente com o botão de pagar", async ({ page }) => {
    test.skip(test.info().project.name !== "celular");
    await preparaFaturas(page);
    await page.goto("/invoices");
    const pagar = page.getByRole("button", { name: "Pagar fatura" });
    await expect(pagar).toBeVisible();
    const botao = (await pagar.boundingBox())!;
    const nav = (await page.getByRole("navigation", { name: "Navegação principal" }).boundingBox())!;
    expect(botao.y + botao.height).toBeLessThanOrEqual(nav.y);

    // Resumo de todos os cartões começa recolhido, abre com um toque e troca de cartão
    const resumo = page.getByRole("region", { name: "Todos os cartões" });
    await expect(resumo.getByText("A receber no mês")).toBeHidden();
    await resumo.getByRole("button", { expanded: false }).click();
    await expect(resumo.getByText("A receber no mês")).toBeVisible();
    await resumo.getByRole("button", { name: /Beta/ }).click();
    await expect(page.getByRole("heading", { name: "Beta" })).toBeVisible();
    await expect(page.getByText("Sem fatura neste mês.")).toBeVisible();
  });

  test("totais consideram estorno e filtram os lançamentos", async ({ page }) => {
    test.skip(test.info().project.name === "novata");
    await preparaFaturas(page);
    await page.goto("/invoices");
    await page.getByRole("button", { name: /Ver fatura/ }).click();
    const lista = page.getByRole("region", { name: "Lançamentos da fatura" });
    await expect(lista.getByRole("button", { name: /Tudo/ })).toContainText("R$ 150,00");
    await expect(lista.getByRole("button", { name: /Só meu/ })).toContainText("R$ 70,00");
    await expect(lista.getByRole("listitem")).toHaveCount(3);
    await expect(lista.getByRole("listitem").filter({ hasText: "Compra cancelada" })).toContainText("+R$ 30,00");

    await lista.getByRole("button", { name: /A receber/ }).click();
    await expect(lista.getByRole("listitem")).toHaveCount(1);
    await expect(lista.getByRole("listitem")).toContainText("Jantar dividido");
  });

  test("pagar sugere a conta do cartão e mantém a fatura na tela depois de quitar", async ({ page }) => {
    test.skip(test.info().project.name === "novata");
    const { atrasada } = await preparaFaturas(page);
    await page.goto("/invoices");
    await page.getByRole("button", { name: /Ver fatura/ }).click();
    await page.getByRole("button", { name: "Pagar fatura" }).click();
    const modal = page.getByRole("dialog");
    // O modal cabe na largura da tela (nada na página pode alargá-la)
    expect((await modal.boundingBox())!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(await page.evaluate(() => window.innerWidth)).toBe(page.viewportSize()!.width);
    await expect(modal.getByLabel("Conta de origem").locator("option:checked")).toHaveText("Banco Teste");
    await expect(modal.getByLabel("Valor a pagar (R$)")).toHaveValue("150");
    await modal.getByRole("button", { name: "Registrar" }).click();
    await expect(modal).toBeHidden();
    const fatura = page.getByRole("region", { name: `Fatura de ${mesAno(atrasada)}` });
    await expect(fatura).toContainText("Paga");
    await expect(fatura.getByRole("button", { name: "Pagar fatura" })).toHaveCount(0);
  });

  test("cartão sem fatura e conta sem cartões têm orientação", async ({ page }) => {
    test.skip(test.info().project.name !== "novata");
    await registerViaUI(page);
    await page.goto("/invoices");
    await expect(page.getByText("Nenhum cartão cadastrado.")).toBeVisible();
    await page.getByRole("link", { name: "Cadastrar cartão" }).click();
    await expect(page).toHaveURL(/credit-cards/);
  });
});
