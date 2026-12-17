// Verificações automáticas dos critérios de aceite do issue #3 (fundação visual).
// Rodar: node --test frontend/scripts/tokens.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const css = read("src/index.css");
const rootBlock = css.match(/:root\s*\{([\s\S]*?)\n\}/)[1];

const tokens = {};
for (const m of rootBlock.matchAll(/--([\w-]+):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/g)) {
  tokens[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
}
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [x, y] = [lum(tokens[a]), lum(tokens[b])].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("tokens existem como canais RGB no :root", () => {
  for (const t of ["canvas","card","raised","hover","line","fg","fg-secondary","fg-muted","brand","brand-hover","brand-fg","brand-muted",
    "positive","positive-muted","negative","negative-muted","warning","warning-muted","info","info-muted"]) {
    assert.ok(tokens[t], `token --${t} ausente ou fora do formato "R G B"`);
  }
});

test("tailwind.config expõe os tokens lidos de CSS variables", () => {
  const cfg = read("tailwind.config.js");
  for (const t of ["canvas","card","raised","hover","line","fg","brand","positive","negative","warning","info"]) {
    assert.match(cfg, new RegExp(`\\b${t}:`), `cor ${t} não exposta`);
  }
  assert.match(cfg, /<alpha-value>/);
  for (const t of ["positive","negative","warning","info","brand"]) assert.match(cfg, new RegExp(`t\\("${t}-muted"\\)`));
});

test("superfícies não são cinza neutro nem os valores antigos", () => {
  for (const k of ["canvas", "card", "raised", "hover", "line"]) {
    const [r, g, b] = tokens[k];
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) >= 8, `--${k} é praticamente cinza neutro`);
  }
  const old = ["15 15 15", "24 24 24", "30 30 30", "48 48 48", "36 36 36"];
  for (const k of ["canvas", "card", "raised", "hover", "line"]) assert.ok(!old.includes(tokens[k].join(" ")));
  assert.doesNotMatch(css + read("tailwind.config.js"), /#0f0f0f|#181818/i);
});

test("marca não é da família sky/azul-claro", () => {
  const [r, g, b] = tokens.brand;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  assert.ok(h < 190 || h > 250, `matiz da marca ${h.toFixed(0)} cai na faixa sky/azul (190-250)`);
});

const AA = 4.5;
const pairs = [];
for (const fg of ["fg", "fg-secondary"]) for (const bg of ["canvas", "card", "raised"]) pairs.push([fg, bg]);
pairs.push(["brand-fg", "brand"], ["brand-fg", "brand-hover"]);
for (const s of ["positive", "negative", "warning", "info"]) pairs.push([s, "card"], [s, `${s}-muted`]);
pairs.push(["fg-muted", "card"]);
for (const [f, b] of pairs) {
  test(`contraste AA ${f} sobre ${b}`, () => {
    const r = ratio(f, b);
    console.log(`  ${f} / ${b}: ${r.toFixed(2)}:1`);
    assert.ok(r >= AA, `${f} sobre ${b} = ${r.toFixed(2)}:1 (< ${AA})`);
  });
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

test("components/ui e index.css sem cores fixas sky/emerald/red/amber/gray", () => {
  const re = /(sky|emerald|red|amber|gray)-[0-9]/;
  for (const f of [...walk(join(root, "src/components/ui")), join(root, "src/index.css")]) {
    readFileSync(f, "utf8").split("\n").forEach((l, i) => assert.doesNotMatch(l, re, `${f}:${i + 1}`));
  }
});

test("sem hex hardcoded em App.tsx nem em components/ui (Logo.tsx é arte da marca, exceção)", () => {
  const ui = walk(join(root, "src/components/ui")).filter((p) => /\.tsx?$/.test(p) && !p.endsWith("Logo.tsx"));
  for (const f of [join(root, "src/App.tsx"), ...ui]) {
    readFileSync(f, "utf8").split("\n").forEach((l, i) => assert.doesNotMatch(l, /#[0-9a-fA-F]{3,8}\b/, `${f}:${i + 1}`));
  }
});

test("Inter removida e nova fonte aplicada ao body", () => {
  for (const p of ["src/index.css", "index.html", "tailwind.config.js"]) assert.doesNotMatch(read(p), /\bInter\b/, p);
  for (const f of walk(join(root, "src")).filter((p) => /\.(tsx?|css)$/.test(p))) assert.doesNotMatch(readFileSync(f, "utf8"), /\bInter\b|fonts\.googleapis/, f);
  assert.match(read("tailwind.config.js"), /fontFamily:\s*\{\s*sans:\s*\[\s*'"Manrope/);
  assert.match(css, /body\s*\{[^}]*font-sans/);
  assert.match(read("src/main.tsx"), /@fontsource/);
});

test("logo/favicon SVG e theme-color no index.html", () => {
  assert.ok(existsSync(join(root, "public/logo.svg")) && existsSync(join(root, "public/favicon.svg")));
  const html = read("index.html");
  assert.match(html, /rel="icon"[^>]*favicon\.svg/);
  assert.match(html, /name="theme-color"/);
});

test("sem flash claro: fundo escuro inline no html e igual ao canvas", () => {
  const html = read("index.html");
  const m = html.match(/html,body\{background:#([0-9a-fA-F]{6})\}/);
  assert.ok(m, "fundo inline ausente");
  const hex = m[1].match(/../g).map((x) => parseInt(x, 16));
  assert.deepEqual(hex, tokens.canvas);
  assert.equal(html.match(/theme-color" content="#([0-9a-fA-F]{6})"/)[1].toLowerCase(), m[1].toLowerCase());
});
