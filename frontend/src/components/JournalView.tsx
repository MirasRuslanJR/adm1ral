import type { Decision, Effect, Meta } from "../api";
import { hourLabel, money, pct } from "../format";
import { AnalystPanel } from "./AnalystPanel";
import { Ladder, LevelChip } from "./Ladder";

interface Props {
  meta: Meta;
  items: Decision[] | null;
  error: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onFeedback: (id: string, label: "fraud" | "legit") => Promise<Effect | null>;
  onOpenGraph: (id: string) => void;
  onRetry: () => void;
}

export function JournalView({ meta, items, error, selectedId, onSelect, onFeedback, onOpenGraph, onRetry }: Props) {
  const selected = items?.find((d) => d.id === selectedId) ?? null;
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_420px]">
      <section aria-labelledby="journal-title" className="flex flex-col gap-3">
        <div>
          <h2 id="journal-title" className="text-lg font-semibold">
            Журнал решений
          </h2>
          <p className="text-sm text-ink-2">Все проверки в этой демо-сессии. Выберите строку, чтобы разметить решение.</p>
        </div>
        {error && (
          <div className="card flex flex-col items-start gap-2 p-4" role="alert">
            <p className="text-sm">{error}</p>
            <button className="btn-quiet" onClick={onRetry}>
              Повторить
            </button>
          </div>
        )}
        {!error && items === null && (
          <div className="card p-4 text-sm text-ink-2" role="status">
            Загружаем журнал
          </div>
        )}
        {!error && items !== null && items.length === 0 && (
          <div className="card p-6 text-sm text-ink-2">Пока нет ни одной проверки. Запустите перевод на вкладке «Перевод».</div>
        )}
        {items && items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {items.map((d) => (
              <li key={d.id}>
                <button
                  onClick={() => onSelect(d.id)}
                  aria-pressed={d.id === selectedId}
                  className={`card grid w-full grid-cols-[1fr_auto] gap-x-4 gap-y-2 p-3 text-left transition-colors hover:bg-surface-2 sm:grid-cols-[56px_1fr_120px_130px] sm:items-center ${
                    d.id === selectedId ? "border-brand" : ""
                  }`}
                >
                  <span className="num text-xs text-ink-2">{d.id}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {d.client.name} → {d.recipient.name}
                    </span>
                    <span className="num block text-xs text-ink-2">
                      {money(d.amount)} · {hourLabel(d.hour)} · {d.level === "allow" ? "без вмешательства" : d.typology.short}
                    </span>
                  </span>
                  <span className="col-span-2 sm:col-span-1">
                    <Ladder risk={d.risk} level={d.level} thresholds={meta.thresholds} compact />
                    <span className="num mt-1 block text-xs text-ink-2">риск {pct(d.risk, 1)}</span>
                  </span>
                  <span className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:justify-end">
                    <LevelChip level={d.level} />
                    {d.feedback && (
                      <span className="text-xs text-ink-2">{d.feedback.label === "fraud" ? "мошенничество" : "ложное"}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="lg:sticky lg:top-4 lg:self-start">
        {selected ? (
          <AnalystPanel
            meta={meta}
            decision={selected}
            loading={false}
            onFeedback={(label) => onFeedback(selected.id, label)}
            onOpenGraph={onOpenGraph}
          />
        ) : (
          <div className="card p-6 text-sm text-ink-2">Выберите решение в журнале.</div>
        )}
      </div>
    </div>
  );
}
