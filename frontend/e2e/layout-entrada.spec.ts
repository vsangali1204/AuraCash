import { expect, test, type Page } from "@playwright/test";
import { registerViaUI } from "./helpers";


async function fontesOk(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => ({
    manrope: document.fonts.check("16px Manrope"),
    display: document.fonts.check("16px 'Space Grotesk'"),
  }));
}

// O toast "Conta criada" cobre o menu do usuário por alguns segundos (atrito).
async function aguardaToast(page: Page) {
  await expect(page.getByText("Conta criada com sucesso!")).toBeHidden({ timeout: 10_000 });
}

async function semRolagemHorizontal(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

test.describe("layout e telas de entrada (#4)", () => {
  test("novata: cadastro leva ao dashboard com layout e fontes", async ({ page }, info) => {
    test.skip(info.project.name !== "novata");
    await registerViaUI(page, "Maria Silva");
    await expect(page.getByRole("heading", { name: "Sua vida financeira" })).toBeVisible();
    expect(await page.getByRole("link", { name: "Contas" }).count()).toBeGreaterThan(0);
    const f = await fontesOk(page);
    expect(f.manrope).toBe(true);
    expect(f.display).toBe(true);
  });

  test("novata: 404 explica e oferece caminho de volta", async ({ page }, info) => {
    test.skip(info.project.name !== "novata");
    await page.goto("/pagina-que-nao-existe");
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await page.getByRole("link", { name: "Voltar ao início" }).click();
    await expect(page).toHaveURL(/\/(login)?$/);
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("novata: 404 logada volta ao dashboard", async ({ page }, info) => {
    test.skip(info.project.name !== "novata");
    await registerViaUI(page);
    await page.goto("/xyz");
    await page.getByRole("link", { name: "Voltar ao início" }).click();
    await expect(page.getByRole("heading", { name: "Sua vida financeira" })).toBeVisible();
  });

  test("novata: esqueci a senha é compreensível e confirma envio", async ({ page }, info) => {
    test.skip(info.project.name !== "novata");
    await page.goto("/login");
    await page.getByRole("link", { name: /esqueci|esqueceu/i }).click();
    await expect(page).toHaveURL(/forgot-password/);
    await expect(page.getByRole("heading", { name: "Redefinir senha" })).toBeVisible();
    await expect(page.getByText(/enviaremos um link/i)).toBeVisible();
    await expect(page.getByLabel("E-mail")).toBeFocused();
    await page.getByLabel("E-mail").fill("nao-e-email");
    await page.getByRole("button", { name: "Enviar link" }).click();
    await expect(page.getByText(/e-?mail/i).last()).toBeVisible();
    await page.getByLabel("E-mail").fill("alguem@example.com");
    await page.getByRole("button", { name: "Enviar link" }).click();
    await expect(page.getByRole("heading", { name: "E-mail enviado!" })).toBeVisible();
    await page.getByRole("link", { name: "Voltar ao login" }).click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("novata: login com senha errada mostra erro em português", async ({ page }, info) => {
    test.skip(info.project.name !== "novata");
    await page.goto("/login");
    await page.getByLabel("E-mail", { exact: true }).fill("ninguem@example.com");
    await page.getByLabel("Senha", { exact: true }).fill("errada-123");
    await page.getByRole("button", { name: "Entrar" }).click();
    const alerta = page.getByText(/inválid|incorret|não encontrad|credenciais/i).first();
    await expect(alerta).toBeVisible();
    await expect(page.getByText(/GraphQL|Exception|Traceback/i)).toHaveCount(0);
  });

  test("avancada: sidebar por teclado, aria-current e recolher/expandir", async ({ page }, info) => {
    test.skip(info.project.name !== "avancada");
    await registerViaUI(page);
    const nav = page.locator("aside nav");
    await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    // Tab/Enter até Contas
    const contas = nav.getByRole("link", { name: "Contas" });
    await contas.focus();
    await expect(contas).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/accounts$/);
    await expect(nav.getByRole("link", { name: "Contas" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current", "page");
    // ativo identificável além da cor: indicador visual extra (peso/ barra)
    const ativo = await nav.getByRole("link", { name: "Contas" }).evaluate((el) => getComputedStyle(el).fontWeight);
    expect(Number(ativo)).toBeGreaterThanOrEqual(600);
    // recolher
    const aside = page.locator("aside").first();
    const larg1 = (await aside.boundingBox())!.width;
    await page.getByRole("button", { name: "Recolher menu" }).click();
    await expect(page.getByRole("button", { name: "Expandir menu" })).toHaveAttribute("aria-expanded", "false");
    await expect.poll(async () => (await aside.boundingBox())!.width).toBeLessThan(larg1 - 50);
    // links ainda acessíveis por nome (title) quando recolhido
    await expect(page.getByRole("link", { name: "Lançamentos" })).toBeVisible();
    await page.getByRole("link", { name: "Lançamentos" }).click();
    await expect(page).toHaveURL(/transactions/);
    await page.getByRole("button", { name: "Expandir menu" }).click();
    await expect(page.getByRole("button", { name: "Recolher menu" })).toBeVisible();
    await expect.poll(async () => (await aside.boundingBox())!.width).toBeGreaterThan(larg1 - 5);
  });

  test("avancada: menu do usuário abre, Esc fecha, Sair volta ao login", async ({ page }, info) => {
    test.skip(info.project.name !== "avancada");
    await registerViaUI(page, "Ana Souza");
    await aguardaToast(page);
    await page.getByRole("button", { name: /Ana/ }).click();
    await expect(page.getByRole("button", { name: "Sair da conta" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Sair da conta" })).toBeHidden();
    await page.getByRole("button", { name: /Ana/ }).click();
    await page.getByRole("button", { name: "Sair da conta" }).click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("avancada: login só com teclado (Enter envia)", async ({ page }, info) => {
    test.skip(info.project.name !== "avancada");
    const { email, password } = await registerViaUI(page);
    await aguardaToast(page);
    await page.getByRole("button", { name: /^PT/ }).click();
    await page.getByRole("button", { name: "Sair da conta" }).click();
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Sua vida financeira" })).toBeVisible();
  });

  test("celular: nav inferior com 5 alvos >=44px e item ativo com aria-current", async ({ page }, info) => {
    test.skip(info.project.name !== "celular");
    await registerViaUI(page);
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(nav).toBeVisible();
    const alvos = nav.locator("a, button");
    expect(await alvos.count()).toBe(5);
    for (let i = 0; i < 5; i++) {
      const b = (await alvos.nth(i).boundingBox())!;
      expect(b.width, `alvo ${i} largura`).toBeGreaterThanOrEqual(44);
      expect(b.height, `alvo ${i} altura`).toBeGreaterThanOrEqual(44);
    }
    await expect(nav.getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("link", { name: "Faturas" }).click();
    await expect(page).toHaveURL(/invoices/);
    await expect(nav.getByRole("link", { name: "Faturas" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Início" })).not.toHaveAttribute("aria-current", "page");
    expect(await semRolagemHorizontal(page)).toBe(true);
  });

  test("celular: drawer abre, navega, fecha; menu do usuário", async ({ page }, info) => {
    test.skip(info.project.name !== "celular");
    await registerViaUI(page);
    const abrir = page.getByRole("button", { name: "Abrir menu" });
    // Atrito (não bloqueia): alvo do botão de menu < 44px
    const alt = (await abrir.boundingBox())!;
    if (Math.min(alt.width, alt.height) < 44) {
      info.annotations.push({ type: "atrito", description: `Abrir menu com alvo ${alt.width}x${alt.height}px (<44)` });
    }
    await abrir.click();
    await expect(page.getByRole("button", { name: "Fechar menu" })).toBeVisible();
    const fechar = (await page.getByRole("button", { name: "Fechar menu" }).boundingBox())!;
    if (Math.min(fechar.width, fechar.height) < 44) {
      info.annotations.push({ type: "atrito", description: `Fechar menu com alvo ${fechar.width}x${fechar.height}px (<44)` });
    }
  });

  test("celular: drawer fecha e navega ao escolher item", async ({ page }, info) => {
    test.skip(info.project.name !== "celular");
    await registerViaUI(page);
    await page.getByRole("button", { name: "Abrir menu" }).click();
    await page.locator("aside").last().getByRole("link", { name: "Contas" }).click();
    await expect(page).toHaveURL(/accounts/);
    await expect(page.getByRole("button", { name: "Fechar menu" })).toBeHidden();
    await page.getByRole("button", { name: "Abrir menu" }).click();
    await page.getByRole("button", { name: "Fechar menu" }).click();
    await expect(page.getByRole("button", { name: "Fechar menu" })).toBeHidden();
  });

  test("celular: menu do usuário abre e fecha", async ({ page }, info) => {
    test.skip(info.project.name !== "celular");
    await registerViaUI(page, "Joana Lima");
    await aguardaToast(page);
    await page.getByRole("button", { name: /JL/ }).click();
    await expect(page.getByRole("button", { name: "Sair da conta" })).toBeVisible();
    await page.mouse.click(10, 300);
    await expect(page.getByRole("button", { name: "Sair da conta" })).toBeHidden();
  });

  for (const rota of ["/login", "/register", "/forgot-password", "/reset-password?token=abc", "/inexistente"]) {
    test(`celular: ${rota} sem rolagem horizontal em 360px`, async ({ page }, info) => {
      test.skip(info.project.name !== "celular");
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(rota);
      await page.waitForLoadState("networkidle");
      expect(await semRolagemHorizontal(page)).toBe(true);
      const f = await fontesOk(page);
      expect(f.manrope).toBe(true);
    });
  }

  test("celular: teclado do login e alvos dos botões de auth", async ({ page }, info) => {
    test.skip(info.project.name !== "celular");
    await page.goto("/login");
    const b = (await page.getByRole("button", { name: "Entrar" }).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByLabel("E-mail", { exact: true })).toHaveAttribute("type", "email");
  });
});
