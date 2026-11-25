import { motion } from "framer-motion";
import type { Level } from "../api";
import { LEVELS, LEVEL_STYLE, LEVEL_TEXT, pct } from "../format";
import { STATIC } from "../motion";

interface Props {
  risk: number;
  level: Level;
  thresholds: { warn: number; hold: number; block: number };
  compact?: boolean;
}

/**
 * Лестница реакций: фирменный мотив Toqta. Ширина ступеней пропорциональна порогам,
 * поэтому видно, насколько риск близок к соседней ступени.
 */
export function Ladder({ risk, level, thresholds, compact = false }: Props) {
  const bounds = [0, thresholds.warn, thresholds.hold, thresholds.block, 1];
  const active = LEVELS.indexOf(level);
  return (
    <div className="w-full" aria-label={`Риск ${pct(risk, 1)}, ступень «${LEVEL_TEXT[level]}»`} role="img">
      <div className={`relative flex w-full gap-[3px] ${compact ? "h-1.5" : "h-3"}`}>
        {LEVELS.map((l, i) => (
          <div
            key={l}
            className={`h-full first:rounded-l-sm last:rounded-r-sm ${i <= active ? LEVEL_STYLE[l].bg : "bg-surface-2"}`}
            style={{ width: `${(bounds[i + 1] - bounds[i]) * 100}%`, opacity: i === active ? 1 : i < active ? 0.35 : 1 }}
          />
        ))}
        {!compact && (
          <motion.div
            className="absolute -top-1.5 h-6 w-[3px] rounded-full bg-ink"
            initial={STATIC ? false : { left: "0%" }}
            animate={{ left: `calc(${Math.min(risk, 0.998) * 100}% - 1px)` }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
        )}
      </div>
      {!compact && (
        <div className="mt-2 flex w-full gap-[3px] text-[11px] leading-tight">
          {LEVELS.map((l, i) => (
            <div
              key={l}
              style={{ width: `${(bounds[i + 1] - bounds[i]) * 100}%` }}
              className={`min-w-0 truncate ${i === active ? `font-semibold ${LEVEL_STYLE[l].text}` : "text-ink-2"}`}
            >
              {LEVEL_TEXT[l]}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LevelChip({ level, size = "sm" }: { level: Level; size?: "sm" | "md" }) {
  const s = LEVEL_STYLE[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm font-semibold ${s.soft} ${s.text} ${
        size === "md" ? "px-2.5 py-1 text-sm" : "px-2 py-0.5 text-xs"
      }`}
    >
      <span className={`inline-block h-2 w-2 rounded-[1px] ${s.bg}`} aria-hidden="true" />
      {LEVEL_TEXT[level]}
    </span>
  );
}
