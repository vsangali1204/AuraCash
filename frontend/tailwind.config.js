/**
 * Identidade "Cash Íris (noite índigo)".
 *
 * Personalidade: calma, confiante e precisa, um "cofre noturno". O fundo é tinta índigo
 * quase preta (nada de cinza neutro) e a marca é um violeta-íris azulado (#6D4AFF), longe do
 * azul anterior. Estados financeiros bem separados: menta (entrou), coral (saiu),
 * açafrão (atenção) e azul-claro (informação).
 *
 * Os valores vivem como CSS variables em src/index.css (canais RGB, "R G B") e são lidos aqui
 * com <alpha-value>, para que modificadores de opacidade (bg-brand/20) continuem funcionando.
 */
const t = (v) => `rgb(var(--${v}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      screens: {
        xs: "360px",
      },
      colors: {
        canvas: t("canvas"),
        card: t("card"),
        raised: t("raised"),
        hover: t("hover"),
        line: { DEFAULT: t("line"), strong: t("line-strong") },
        fg: { DEFAULT: t("fg"), secondary: t("fg-secondary"), muted: t("fg-muted") },
        brand: {
          DEFAULT: t("brand"),
          hover: t("brand-hover"),
          fg: t("brand-fg"),
          soft: t("brand-soft"),
          muted: t("brand-muted"),
        },
        positive: { DEFAULT: t("positive"), muted: t("positive-muted") },
        negative: { DEFAULT: t("negative"), muted: t("negative-muted") },
        warning: { DEFAULT: t("warning"), muted: t("warning-muted") },
        info: { DEFAULT: t("info"), muted: t("info-muted") },
      },
      boxShadow: {
        elevated: "inset 0 1px 0 rgb(255 255 255 / 0.04), 0 8px 24px -8px rgb(5 4 12 / 0.6)",
        pop: "0 24px 64px -12px rgb(5 4 12 / 0.75)",
        glow: "0 8px 24px -8px rgb(var(--brand) / 0.55)",
      },
      fontFamily: {
        sans: ['"Manrope Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Space Grotesk Variable"', '"Manrope Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
