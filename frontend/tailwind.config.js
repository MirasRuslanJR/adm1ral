/** Цвета берутся из CSS-переменных, чтобы светлая и тёмная темы шли из одного источника. */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["class"],
  theme: {
    extend: {
      colors: {
        bg: v("bg"),
        surface: v("surface"),
        "surface-2": v("surface-2"),
        ink: v("ink"),
        "ink-2": v("ink-2"),
        line: v("line"),
        brand: v("brand"),
        "brand-ink": v("brand-ink"),
        "on-signal": v("on-signal"),
        accent: v("accent"),
        allow: v("allow"),
        warn: v("warn"),
        hold: v("hold"),
        block: v("block"),
        "allow-soft": v("allow-soft"),
        "warn-soft": v("warn-soft"),
        "hold-soft": v("hold-soft"),
        "block-soft": v("block-soft"),
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
