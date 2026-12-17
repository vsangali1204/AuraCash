// Verificações automáticas dos critérios de aceite do issue #4 (layout e telas de entrada).
// Rodar: node --test frontend/scripts/layout-entrada.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const layoutDir = "src/components/Layout";
const layout = readdirSync(join(root, layoutDir)).filter((f) => f.endsWith(".tsx")).map((f) => `${layoutDir}/${f}`);
const authPages = ["Login", "Register", "ForgotPassword", "ResetPassword"].map((n) => `src/pages/${n}Page.tsx`);
const arquivos = [...layout, ...authPages, "src/pages/NotFoundPage.tsx"];

const offenders = (re) =>
  arquivos.flatMap((f) => read(f).split("\n").map((l, i) => (re.test(l) ? `${f}:${i + 1}: ${l.trim()}` : null)).filter(Boolean));

test("sem cores fixas de paleta, hex ou rgba nos arquivos do #4", () => {
  assert.deepEqual(offenders(/(sky|emerald|red|amber|gray|indigo|blue|violet|orange)-[0-9]|#[0-9a-fA-F]{6}|bg-\[#|rgba\(/), []);
});

test("sem aliases surface, text-white, bg/border/shadow white|black nem black/", () => {
  assert.deepEqual(offenders(/surface|text-white|(bg|border|shadow)-(white|black)|black\/|white\//), []);
});

test("logo.png não é referenciado em src", () => {
  const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]);
  const achados = walk("src").filter((f) => /\.(tsx?|css)$/.test(f) && read(f).includes("logo.png"));
  assert.deepEqual(achados, []);
});

test("Sidebar e telas de auth usam o componente Logo (SVG)", () => {
  assert.match(read(`${layoutDir}/Sidebar.tsx`), /<Logo\b/);
  assert.match(read(`${layoutDir}/AuthShell.tsx`), /<Logo\b/);
});

test("as 4 telas de autenticação usam AuthShell", () => {
  for (const f of authPages) {
    const s = read(f);
    assert.match(s, /import \{ AuthShell \}/, f);
    assert.match(s, /<AuthShell\b/, f);
  }
});

test('aria-label "Navegação principal" só no BottomNav (não na Sidebar)', () => {
  assert.doesNotMatch(read(`${layoutDir}/Sidebar.tsx`), /Navegação principal/);
  const com = layout.filter((f) => read(f).includes('aria-label="Navegação principal"'));
  assert.deepEqual(com, [`${layoutDir}/BottomNav.tsx`]);
});

test('"Novo lançamento" permanece dentro do nav do BottomNav', () => {
  const s = read(`${layoutDir}/BottomNav.tsx`);
  const nav = s.indexOf('<nav aria-label="Navegação principal"');
  assert.ok(nav >= 0);
  assert.ok(s.indexOf('aria-label="Novo lançamento"') > nav);
  assert.ok(s.indexOf("</nav>") > s.indexOf('aria-label="Novo lançamento"'));
  assert.match(read(`${layoutDir}/Navbar.tsx`), /aria-label="Novo lançamento"/);
});

test("textos e botões usados pelo E2E continuam", () => {
  assert.match(read("src/pages/LoginPage.tsx"), />\s*Entrar\s*</);
  assert.match(read("src/pages/RegisterPage.tsx"), /Criar conta/);
  assert.match(read("src/pages/LoginPage.tsx"), /Clareza para decidir melhor sobre seu dinheiro/);
});

test("Login tem um único botão cujo nome contém 'entrar' (strict mode do E2E)", () => {
  const s = read("src/pages/LoginPage.tsx");
  const botoes = [...s.matchAll(/<(?:Button|button)\b[^>]*>([\s\S]*?)<\/(?:Button|button)>/g)].filter((m) => /entrar/i.test(m[1]));
  assert.equal(botoes.length, 1);
});

test("item ativo da Sidebar não depende só de cor (barra, peso, aria-current)", () => {
  const s = read(`${layoutDir}/Sidebar.tsx`);
  assert.match(s, /font-semibold/);
  assert.match(s, /strokeWidth=\{isActive \? 2\.25 : 1\.75\}/);
  assert.match(s, /w-1\b/);
  const bn = read(`${layoutDir}/BottomNav.tsx`);
  assert.match(bn, /font-semibold/);
  assert.match(bn, /strokeWidth=\{isActive \? 2\.25 : 1\.75\}/);
});

test("App.tsx: spinner do Suspense sem sky/surface", () => {
  assert.doesNotMatch(read("src/App.tsx"), /surface-border|sky-\d/);
});

test("NotFound é tela cheia com tokens e mantém link 'Voltar ao início'", () => {
  const s = read("src/pages/NotFoundPage.tsx");
  assert.match(s, /min-h-screen/);
  assert.match(s, /bg-canvas/);
  assert.match(s, /Voltar ao início/);
});
