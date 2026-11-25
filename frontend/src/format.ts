import type { Level } from "./api";

const tenge = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

export const money = (v: number) => `${tenge.format(Math.round(v))} ₸`;
export const pct = (v: number, digits = 0) => `${(v * 100).toFixed(digits).replace(".", ",")}%`;
export const num = (v: number, digits = 2) => v.toFixed(digits).replace(".", ",");
export const signedPoints = (v: number) => {
  const p = Math.round(v * 100);
  if (p === 0) return "0 п.п.";
  return `${p > 0 ? "+" : "−"}${Math.abs(p)} п.п.`;
};
export const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

export const LEVELS: Level[] = ["allow", "warn", "hold", "block"];

export const LEVEL_TEXT: Record<Level, string> = {
  allow: "Пропустить",
  warn: "Предупредить",
  hold: "Пауза",
  block: "Остановить",
};

export const LEVEL_STYLE: Record<Level, { text: string; bg: string; soft: string; border: string }> = {
  allow: { text: "text-allow", bg: "bg-allow", soft: "bg-allow-soft", border: "border-allow" },
  warn: { text: "text-warn", bg: "bg-warn", soft: "bg-warn-soft", border: "border-warn" },
  hold: { text: "text-hold", bg: "bg-hold", soft: "bg-hold-soft", border: "border-hold" },
  block: { text: "text-block", bg: "bg-block", soft: "bg-block-soft", border: "border-block" },
};

export const daysLabel = (d: number) => {
  const n = Math.round(d);
  const mod10 = n % 10;
  const mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? "день" : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "дня" : "дней";
  return `${n} ${word}`;
};
