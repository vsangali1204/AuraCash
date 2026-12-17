/**
 * Leitura dos tokens de cor (CSS variables de src/index.css) para os pontos que não aceitam
 * classes Tailwind: Recharts, SVG (`fill`/`stroke`) e estilos inline.
 *
 * `var()` não é confiável em atributos de apresentação SVG, por isso os canais são lidos em
 * runtime. Os tokens são estáticos (só existe o tema escuro), então o cache nunca invalida.
 */

export type ColorToken =
  | "canvas"
  | "card"
  | "raised"
  | "hover"
  | "line"
  | "line-strong"
  | "fg"
  | "fg-secondary"
  | "fg-muted"
  | "brand"
  | "brand-soft"
  | "brand-muted"
  | "positive"
  | "negative"
  | "warning"
  | "info"
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5"
  | "chart-6";

const avisados = new Set<string>();
const channelCache = new Map<string, [number, number, number] | null>();

function channels(token: ColorToken): [number, number, number] | null {
  const cached = channelCache.get(token);
  if (cached !== undefined) return cached;
  let parsed: [number, number, number] | null = null;
  if (typeof document !== "undefined") {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(`--${token}`).trim();
    const parts = raw.split(/\s+/).map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      parsed = [parts[0], parts[1], parts[2]];
    }
  }
  if (!parsed && import.meta.env?.DEV && !avisados.has(token)) {
    avisados.add(token);
    console.warn(`[theme] token de cor ausente: --${token}`);
  }
  // Só guarda quando achou: se o CSS ainda não carregou, tenta de novo na próxima leitura.
  if (parsed) channelCache.set(token, parsed);
  return parsed;
}

/** `rgba(R, G, B, a)` do token (vírgulas: formato mais seguro para atributos SVG). */
export function tokenRgb(token: ColorToken, alpha = 1): string {
  const c = channels(token);
  return c ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})` : "currentColor";
}

/** `#rrggbb` do token, para quem concatena alfa em hex (`color + "22"`). */
export function tokenHex(token: ColorToken): string {
  const c = channels(token);
  if (!c) return "#8b8b9a"; // fallback hex válido (quem chama pode concatenar alfa)
  return "#" + c.map((n) => n.toString(16).padStart(2, "0")).join("");
}

/** Estilo dos tooltips do Recharts: HTML aceita `var()` direto. */
const TOOLTIP = {
  contentStyle: {
    background: "rgb(var(--raised))",
    border: "1px solid rgb(var(--line))",
    borderRadius: "12px",
    fontSize: "12px",
    boxShadow: "0 24px 64px -12px rgb(5 4 12 / 0.75)",
  },
  labelStyle: { color: "rgb(var(--fg))" },
  itemStyle: { color: "rgb(var(--fg-secondary))" },
} as const;

export function chartTheme() {
  return {
    grid: tokenRgb("line"),
    axisTick: { fill: tokenRgb("fg-muted") },
    income: tokenRgb("positive"),
    expense: tokenRgb("negative"),
    neutral: tokenRgb("fg-muted"),
    series: (["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6"] as const).map((t) => tokenRgb(t)),
    // `fill` é atributo SVG do Recharts: precisa de cor resolvida, não de var().
    tooltip: { ...TOOLTIP, cursor: { fill: tokenRgb("hover", 0.5) } },
  };
}

/**
 * Cores dos eventos do calendário. O contrato da API (`calendarEvents.color`, em
 * backend/apps/transactions/schema.py) devolve hex; aqui cada hex vira o token equivalente.
 * O backend fica intocado.
 */
export const CALENDAR_EVENT_TONE: Record<string, ColorToken> = {
  "#10b981": "positive",
  "#ef4444": "negative",
  "#3b82f6": "info",
  "#f97316": "warning",
  "#8b5cf6": "brand-soft",
};

export function calendarEventColor(color: string): string {
  const token = CALENDAR_EVENT_TONE[color.toLowerCase()];
  return token ? tokenRgb(token) : color;
}
