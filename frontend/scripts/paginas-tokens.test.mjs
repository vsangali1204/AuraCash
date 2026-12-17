// Verificações automáticas dos critérios de aceite do issue #5 (páginas internas para tokens).
// Rodar: node --test frontend/scripts/paginas-tokens.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..");
const read = (p) => readFileSync(join(root, p), "utf8");

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const files = walk(join(root, "src")).filter((f) => /\.(tsx?|css)$/.test(f));
const rel = (f) => relative(root, f).replaceAll("\\", "/");

function grep(re, { only } = {}) {
  const hits = [];
  for (const f of files) {
    if (only && !only(rel(f))) continue;
    read(rel(f)).split("\n").forEach((line, i) => {
      if (re.test(line)) hits.push(`${rel(f)}:${i + 1}: ${line.trim()}`);
    });
  }
  return hits;
}
const vazio = (hits, msg) => assert.deepEqual(hits, [], `${msg}:\n${hits.join("\n")}`);

test("nenhum sky- em src", () => vazio(grep(/sky-/), "sky- encontrado"));

test("nenhum (emerald|red|amber|gray)-N em src", () =>
  vazio(grep(/(emerald|red|amber|gray)-[0-9]/), "classe de cor antiga"));

test("nenhuma outra família de cor do Tailwind em src", () =>
  vazio(
    grep(/\b(slate|zinc|neutral|stone|orange|yellow|lime|green|teal|cyan|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]/),
    "família de cor fora dos tokens",
  ));

test("sem surface, text-white e bg/border/divide/shadow/ring white|black", () =>
  vazio(grep(/surface|text-white|\b(bg|border|divide|shadow|ring)-(white|black)/), "classe órfã/antiga"));

test("hex #rrggbb só nas exceções justificadas", () => {
  const permitidos = new Set([
    "src/pages/CategoriesPage.tsx",
    "src/pages/AccountsPage.tsx",
    "src/pages/GoalsPage.tsx",
    "src/components/reports/ReceivablesPDFReport.tsx",
    "src/components/ui/Logo.tsx", // marca (#3)
    "src/lib/theme.ts", // chaves de CALENDAR_EVENT_TONE
  ]);
  const hits = grep(/#[0-9a-fA-F]{6}\b/, { only: (f) => /\.tsx?$/.test(f) && !permitidos.has(f) });
  vazio(hits, "hex fora das exceções");
  // theme.ts: hex só nas chaves do mapa do calendário
  const fora = read("src/lib/theme.ts")
    .split("\n")
    .filter((l) => /#[0-9a-fA-F]{6}\b/.test(l) && !/^\s*"#[0-9a-fA-F]{6}":\s*"[\w-]+",\s*$/.test(l)
      && !/^\s*if \(!c\) return "#[0-9a-fA-F]{6}";/.test(l)); // fallback hex válido de tokenHex
  vazio(fora, "hex em theme.ts fora das chaves de CALENDAR_EVENT_TONE");
});

test("sem rgba( em .tsx fora do PDF", () =>
  vazio(
    grep(/rgba\(/, { only: (f) => f.endsWith(".tsx") && f !== "src/components/reports/ReceivablesPDFReport.tsx" }),
    "rgba( em tsx",
  ));

test("tailwind.config.js sem aliases nem hex antigos", () => {
  const cfg = read("tailwind.config.js");
  // ignora comentários
  const code = cfg.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
  assert.doesNotMatch(code, /\bsurface\b/);
  assert.doesNotMatch(code, /\bgray\b/);
  assert.doesNotMatch(code, /\bsky\b/);
  for (const hex of ["#0f0f0f", "#181818", "#1e1e1e", "#303030", "#242424"]) {
    assert.ok(!cfg.toLowerCase().includes(hex), `hex antigo ${hex} no tailwind.config.js`);
  }
  assert.doesNotMatch(cfg, /TODO\(#5\)/);
});

// ---- lib/theme.ts e lib/utils.ts (lidos como texto) ----
const theme = read("src/lib/theme.ts");
const utils = read("src/lib/utils.ts");

function calendarMap() {
  const body = theme.match(/CALENDAR_EVENT_TONE[^=]*=\s*\{([\s\S]*?)\n\};/)[1];
  const map = {};
  for (const m of body.matchAll(/"(#[0-9a-fA-F]{6})":\s*"([\w-]+)"/g)) map[m[1].toLowerCase()] = m[2];
  return map;
}

test("CALENDAR_EVENT_TONE cobre todos os hex emitidos por calendarEvents no backend", () => {
  const src = readFileSync(join(repo, "backend/apps/transactions/schema.py"), "utf8");
  const ini = src.indexOf("CalendarEvent(");
  assert.ok(ini > 0, "CalendarEvent não encontrado no schema");
  // trecho do resolver de eventos do calendário
  const resolver = src.slice(src.lastIndexOf("def calendar_events", ini) >= 0 ? src.lastIndexOf("def calendar_events", ini) : ini - 3000);
  const emitidos = new Set([...resolver.matchAll(/["'](#[0-9a-fA-F]{6})["']/g)].map((m) => m[1].toLowerCase()));
  assert.ok(emitidos.size >= 5, `esperava >=5 hex no backend, achei ${[...emitidos]}`);
  const mapa = calendarMap();
  for (const hex of emitidos) assert.ok(mapa[hex], `hex ${hex} emitido pelo backend sem tom em CALENDAR_EVENT_TONE`);
});

test("CALENDAR_EVENT_TONE aponta só para tokens existentes no tipo ColorToken e no CSS", () => {
  const tipo = theme.match(/type ColorToken =([\s\S]*?);/)[1];
  const css = read("src/index.css");
  for (const tok of Object.values(calendarMap())) {
    assert.ok(new RegExp(`"${tok}"`).test(tipo), `token ${tok} fora de ColorToken`);
    assert.ok(new RegExp(`--${tok}\\s*:`).test(css), `--${tok} não definido no CSS`);
  }
});

test("todo ColorToken tem CSS variable definida", () => {
  const tipo = theme.match(/type ColorToken =([\s\S]*?);/)[1];
  const css = read("src/index.css");
  const toks = [...tipo.matchAll(/"([\w-]+)"/g)].map((m) => m[1]);
  assert.ok(toks.length >= 20);
  for (const t of toks) assert.ok(new RegExp(`--${t}\\s*:`).test(css), `--${t} ausente no index.css`);
});

test("--chart-1..6 definidos e chartTheme expõe as 6 séries", () => {
  const css = read("src/index.css");
  for (let i = 1; i <= 6; i++) assert.ok(new RegExp(`--chart-${i}\\s*:`).test(css), `--chart-${i} ausente`);
  for (let i = 1; i <= 6; i++) assert.ok(theme.includes(`"chart-${i}"`), `chart-${i} fora do theme.ts`);
});

test("invoiceStatusColor cobre todos os status do backend com tokens distintos", () => {
  const models = readFileSync(join(repo, "backend/apps/credit_cards/models.py"), "utf8");
  const bloco = models.match(/class Invoice[\s\S]*?class Status\(models\.TextChoices\):([\s\S]*?)\n\n/)[1];
  const status = [...bloco.matchAll(/=\s*"(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(status.sort(), ["closed", "open", "paid", "partial"]);
  const fn = utils.match(/function invoiceStatusColor[\s\S]*?\n\}/)[0];
  const mapa = {};
  for (const m of fn.matchAll(/(\w+):\s*"(text-[\w-]+)"/g)) mapa[m[1]] = m[2];
  for (const s of status) assert.ok(mapa[s], `status ${s} sem cor`);
  assert.equal(new Set(status.map((s) => mapa[s])).size, status.length, "status com a mesma cor");
  const tokensValidos = /^text-(info|warning|positive|negative|brand-soft|fg-muted)$/;
  for (const c of Object.values(mapa)) assert.match(c, tokensValidos);
  assert.match(fn, /\?\?\s*"text-fg-muted"/, "fallback text-fg-muted");
});

test("tokenHex/tokenRgb: formato de saída e fallback", () => {
  assert.match(theme, /rgba\(\$\{c\[0\]\}, \$\{c\[1\]\}, \$\{c\[2\]\}, \$\{alpha\}\)/);
  assert.match(theme, /padStart\(2, "0"\)/);
  assert.equal((theme.match(/"currentColor"/g) ?? []).length, 1, "fallback currentColor só em tokenRgb");
  // tokenHex é concatenado com alfa (`+ "22"`): o fallback precisa ser hex válido, nunca currentColor
  assert.match(theme, /function tokenHex[\s\S]*?if \(!c\) return "#[0-9a-fA-F]{6}"/, "tokenHex com fallback hex válido");
  assert.match(theme, /cursor: \{ fill: tokenRgb\("hover", 0\.5\) \}/, "cursor do gráfico via tokenRgb");
});

// Contraste AA (revisão do PR #9): texto pequeno `text-fg-muted` sobre fundo `*-muted` sólido
// (brand/positive/negative/warning-muted) cai abaixo de 4,5:1. Heurística: na mesma linha, sem
// contar variantes (`hover:bg-...`), não pode haver `bg-*-muted` junto com `text-fg-muted`.
test("sem text-fg-muted na mesma linha de bg-*-muted sólido", () =>
  vazio(
    grep(/(^|[\s"'`])bg-(brand|positive|negative|warning|info)-muted\b/, {
      only: (f) => f.endsWith(".tsx"),
    }).filter((h) => {
      // remove ternários de literais (`? "a" : "b"`): ramos alternativos não se sobrepõem
      const l = h
        .replace(/\?\s*(["'`])[^"'`]*\1\s*:\s*(["'`])[^"'`]*\2/g, "")
        .replace(/(hover|focus|group-hover|disabled):[\w/[\]-]+/g, "");
      return /(^|[\s"'`])bg-(brand|positive|negative|warning|info)-muted\b/.test(l) && /(^|[\s"'`])text-fg-muted\b/.test(l);
    }),
    "text-fg-muted sobre fundo *-muted sólido (use text-fg-secondary)",
  ));

// Checagem estrutural (por bloco): `text-fg-muted` em QUALQUER descendente de um elemento com
// `bg-*-muted` sólido, mesmo em linhas diferentes. Heurística por indentação: o elemento começa na
// linha de abertura da tag (`<tag`) cujos atributos contêm o bg; o bloco vai até a primeira linha
// seguinte com indentação <= à da abertura (a tag de fechamento). Ícones (`size=`) são exceção
// (não textuais, 3:1) e ramos de ternário com text-fg-secondary/text-fg na outra ponta também.
const BG_SOLIDO = /(^|[\s"'`])bg-(brand|positive|negative|warning|info)-muted\b/;
const TXT_MUDO = /(^|[\s"'`])text-fg-muted\b/;
export function blocosMutedSolidos(src) {
  const L = src.split("\n");
  const ind = (s) => s.match(/^\s*/)[0].length;
  const hits = new Set();
  for (let i = 0; i < L.length; i++) {
    if (!BG_SOLIDO.test(L[i].replace(/(hover|focus|group-hover|disabled):[\w/[\]-]+/g, ""))) continue;
    let s = i;
    while (s > 0 && !/^\s*<[A-Za-z]/.test(L[s])) s--;
    const I = ind(L[s]);
    let aberturaOk = true;
    for (let k = s + 1; k <= i; k++) if (L[k].trim() !== "" && ind(L[k]) <= I) aberturaOk = false;
    if (!aberturaOk) continue; // bg numa const/ternário fora de uma tag
    let fimAbertura = i;
    while (fimAbertura + 1 < L.length && L[fimAbertura].trim() !== "" && !/(^|[^=])>\s*$/.test(L[fimAbertura])) fimAbertura++;
    let e = fimAbertura + 1;
    while (e < L.length && (L[e].trim() === "" || ind(L[e]) > I)) e++;
    for (let k = fimAbertura + 1; k <= Math.min(e, L.length - 1); k++) {
      const l = L[k].replace(/\?\s*"[^"]*text-fg(-secondary)?\b[^"]*"\s*:\s*"[^"]*"|\?\s*"[^"]*"\s*:\s*"[^"]*text-fg(-secondary)?\b[^"]*"/g, (m) => m.replace(/text-fg-muted/g, ""));
      if (TXT_MUDO.test(l) && !/<[A-Z]\w*\s[^>]*size=/.test(l)) hits.add(`${k + 1}: ${L[k].trim()}`);
    }
  }
  return [...hits];
}

test("blocosMutedSolidos detecta text-fg-muted em descendente de bg-*-muted (autoteste)", () => {
  const ruim = [
    '<div className="rounded bg-brand-muted p-3">',
    "  <div>",
    '    <p className="text-xs text-fg-muted">x</p>',
    "  </div>",
    "</div>",
  ].join("\n");
  assert.equal(blocosMutedSolidos(ruim).length, 1);
  const bom = ruim.replace("text-fg-muted", "text-fg-secondary");
  assert.equal(blocosMutedSolidos(bom).length, 0);
  const fora = ruim.replace("bg-brand-muted", "bg-card");
  assert.equal(blocosMutedSolidos(fora).length, 0);
  const multi = ['<div', '  className={cn("a", ativo ? "bg-brand-muted" : "bg-card")}', ">", '  <p className="text-fg-muted">x</p>', "</div>"].join("\n");
  assert.equal(blocosMutedSolidos(multi).length, 1);
});

test("sem text-fg-muted em descendentes de bg-*-muted sólido (por bloco)", () => {
  const hits = [];
  for (const f of files.filter((f) => f.endsWith(".tsx"))) {
    for (const h of blocosMutedSolidos(readFileSync(f, "utf8"))) hits.push(`${rel(f)}:${h}`);
  }
  vazio(hits, "text-fg-muted dentro de bloco com fundo *-muted sólido (use text-fg-secondary)");
});
