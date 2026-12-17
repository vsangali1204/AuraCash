import { expect, test, type Page } from "@playwright/test";
import { registerViaUI } from "./helpers";

const CANVAS = "rgb(12, 11, 20)";

async function outlineInfo(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const s = getComputedStyle(el);
    return { tag: el.tagName, id: el.id, type: (el as HTMLInputElement).type, fv: el.matches(":focus-visible"), cls: el.className.slice(0,80), w: parseFloat(s.outlineWidth), style: s.outlineStyle, color: s.outlineColor, shadow: s.boxShadow };
  });
}

test.describe("identidade visual Cash Íris", () => {
  test("fundo escuro (canvas) e fontes novas carregadas", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(CANVAS);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe(CANVAS);
    await page.evaluate(() => document.fonts.ready);
    const todas = await page.evaluate(() => [...document.fonts].map((f) => `${f.family}:${f.status}`));
    expect(todas.join("|")).toMatch(/Manrope/i);
    expect(todas.join("|")).toMatch(/Space Grotesk/i);
    const corpo = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(corpo).toMatch(/Manrope/);
  });

  test("foco visível ao navegar com Tab no login", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "avancada", "teclado: persona avançada");
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      const o = await outlineInfo(page);
      if (["INPUT", "BUTTON", "A"].includes(o.tag)) {
        const visivel = (o.style !== "none" && o.w >= 2) || (o.shadow && o.shadow !== "none");
        expect(visivel, `foco em ${o.tag} sem indicador (${JSON.stringify(o)})`).toBeTruthy();
      }
    }
  });

  test("foco visível no Novo lançamento e Esc fecha", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "avancada", "teclado: persona avançada");
    await registerViaUI(page);
    await page.getByRole("button", { name: "Novo lançamento" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    let checados = 0;
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      const o = await outlineInfo(page);
      if (["INPUT", "BUTTON", "SELECT", "TEXTAREA"].includes(o.tag) && o.type !== "date") {
        checados++;
        expect((o.style !== "none" && o.w >= 2) || (o.shadow && o.shadow !== "none"), `sem foco em ${JSON.stringify(o)}`).toBeTruthy();
      }
    }
    expect(checados).toBeGreaterThanOrEqual(2);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("celular: sem rolagem horizontal em 360px, alvos >=44px e modal cabe", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "celular", "só celular");
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    const hs = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await hs(), "login").toBeLessThanOrEqual(0);
    const btn = await page.getByRole("button", { name: "Entrar" }).boundingBox();
    expect(btn!.height, "botão Entrar").toBeGreaterThanOrEqual(44);

    await registerViaUI(page);
    expect(await hs(), "dashboard").toBeLessThanOrEqual(0);
    const nav = page.getByRole("navigation", { name: "Navegação principal" });
    await expect(nav).toBeVisible();
    const pequenos: string[] = [];
    for (const el of await nav.locator("a, button").all()) {
      const b = await el.boundingBox();
      if (b && (b.height < 44 || b.width < 44)) pequenos.push(`${(await el.getAttribute("aria-label")) ?? (await el.innerText())} ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    expect(pequenos, "alvos de toque <44px na nav inferior").toEqual([]);

    await nav.getByRole("button", { name: "Novo lançamento" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    expect(box!.y + box!.height).toBeLessThanOrEqual(740 + 1);
    expect(await hs(), "modal").toBeLessThanOrEqual(0);
    const valor = dialog.getByLabel(/valor/i).first();
    const modo = (await valor.count()) ? await valor.getAttribute("inputmode") : "decimal";
    test.info().annotations.push({ type: "atrito", description: `campo Valor: inputmode=${modo}, type=${await valor.getAttribute("type")}` });
  });
});
