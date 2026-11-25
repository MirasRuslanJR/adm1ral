import { useEffect, useMemo, useState } from "react";
import { api, type GraphData, type GraphNode, type RecipientCard } from "../api";
import { daysLabel, money, pct } from "../format";

interface Props {
  recipients: RecipientCard[];
  accountId: string;
  onAccount: (id: string) => void;
  version: number;
}

const W = 640;
const H = 460;
const PAD = 36;

function nodeTone(n: GraphNode) {
  if (n.confirmed) return { fill: "fill-block", stroke: "stroke-block", text: "подтверждён" };
  if (n.risk >= 0.3) return { fill: "fill-hold", stroke: "stroke-hold", text: `сетевой риск ${pct(n.risk)}` };
  return { fill: "fill-surface", stroke: "stroke-ink-2", text: "нет связи с подтверждёнными" };
}

export function GraphView({ recipients, accountId, onAccount, version }: Props) {
  const [data, setData] = useState<GraphData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api
      .graph(accountId)
      .then((g) => alive && (setData(g), setSelected(g.center)))
      .catch((e) => alive && setError((e as Error).message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [accountId, version]);

  const pos = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    data?.nodes.forEach((n) => m.set(n.id, { x: PAD + n.x * (W - 2 * PAD), y: PAD + n.y * (H - 2 * PAD) }));
    return m;
  }, [data]);

  const sel = data?.nodes.find((n) => n.id === selected) ?? null;
  const maxAmount = Math.max(1, ...(data?.edges.map((e) => e.amount) ?? [1]));

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold">Граф получателя</h2>
          <p className="text-sm text-ink-2">
            Окружение счёта на два шага за последние 7 дней: кто переводил деньги, куда они ушли дальше, с какими счетами есть общее
            устройство.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Выбор счёта">
          {recipients.map((r) => (
            <button
              key={r.id}
              onClick={() => onAccount(r.id)}
              aria-pressed={r.id === accountId}
              className={`btn px-3 text-xs ${r.id === accountId ? "bg-brand text-brand-ink" : "border border-line bg-surface hover:bg-surface-2"}`}
            >
              {r.name}
              {r.confirmed && <span className="ml-1 h-2 w-2 rounded-full bg-block" aria-label="подтверждён" />}
            </button>
          ))}
        </div>
        <div className="card relative overflow-hidden">
          {loading && (
            <div className="flex h-[360px] items-center justify-center text-sm text-ink-2" role="status">
              Строим граф
            </div>
          )}
          {error && (
            <div className="flex h-[360px] flex-col items-center justify-center gap-2 p-6 text-center" role="alert">
              <p className="text-sm">{error}</p>
              <button className="btn-quiet" onClick={() => onAccount(accountId)}>
                Повторить
              </button>
            </div>
          )}
          {!loading && !error && data && data.nodes.length <= 1 && (
            <div className="flex h-[360px] items-center justify-center p-6 text-sm text-ink-2">У счёта нет связей за последние 7 дней.</div>
          )}
          {!loading && !error && data && data.nodes.length > 1 && (
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="group" aria-label="Граф связей счёта">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
                  <path d="M0 0L10 5L0 10z" className="fill-ink-2" />
                </marker>
              </defs>
              {data.edges.map((e, i) => {
                const a = pos.get(e.source)!;
                const b = pos.get(e.target)!;
                if (e.kind === "device") {
                  return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-accent" strokeWidth={2.5} strokeDasharray="6 5" />;
                }
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy) || 1;
                const shrink = 12;
                return (
                  <line
                    key={i}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x - (dx / len) * shrink}
                    y2={b.y - (dy / len) * shrink}
                    className="stroke-ink-2"
                    strokeOpacity={0.45}
                    strokeWidth={0.8 + (e.amount / maxAmount) * 3}
                    markerEnd="url(#arrow)"
                  />
                );
              })}
              {data.nodes.map((n) => {
                const p = pos.get(n.id)!;
                const t = nodeTone(n);
                const r = n.is_center ? 13 : 5 + Math.min(6, n.unique_senders_7d / 4);
                return (
                  <g
                    key={n.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`${n.label}: ${t.text}`}
                    onClick={() => setSelected(n.id)}
                    onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), setSelected(n.id))}
                    className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-accent"
                  >
                    <circle cx={p.x} cy={p.y} r={r + 8} fill="transparent" />
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={r}
                      className={`${t.fill} ${t.stroke}`}
                      strokeWidth={selected === n.id ? 3.5 : n.is_center ? 2.5 : 1.5}
                    />
                    {(n.is_center || n.label !== n.masked) && (
                      <text x={p.x} y={p.y - r - 6} textAnchor="middle" className="fill-ink text-[12px] font-semibold">
                        {n.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-2" aria-label="Легенда">
          <li className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full border-2 border-block bg-block" aria-hidden="true" /> подтверждён аналитиком
          </li>
          <li className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full border-2 border-hold bg-hold" aria-hidden="true" /> связан с подтверждёнными
          </li>
          <li className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full border-2 border-ink-2 bg-surface" aria-hidden="true" /> без сетевого риска
          </li>
          <li className="flex items-center gap-2">
            <span className="w-6 border-t-2 border-dashed border-accent" aria-hidden="true" /> вход с одного устройства
          </li>
          <li className="flex items-center gap-2">
            <span className="w-6 border-t-2 border-ink-2/50" aria-hidden="true" /> перевод (толщина = сумма)
          </li>
        </ul>
      </div>

      <aside className="card h-fit p-4" aria-live="polite">
        {sel ? (
          <div className="flex flex-col gap-3">
            <div>
              <div className="text-xs text-ink-2">{sel.is_center ? "Выбранный счёт" : "Связанный счёт"}</div>
              <div className="text-base font-semibold">{sel.label}</div>
              <div className="num text-xs text-ink-2">{sel.masked}</div>
            </div>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-ink-2">Возраст счёта</dt>
              <dd className="num">{daysLabel(sel.age_days)}</dd>
              <dt className="text-ink-2">Отправителей за 7 дн.</dt>
              <dd className="num">{sel.unique_senders_7d}</dd>
              <dt className="text-ink-2">Ушло дальше</dt>
              <dd className="num">{pct(sel.passthrough)}</dd>
              <dt className="text-ink-2">Сетевой риск</dt>
              <dd className={`num font-medium ${sel.confirmed ? "text-block" : sel.risk >= 0.3 ? "text-hold" : ""}`}>
                {sel.confirmed ? "подтверждён" : pct(sel.risk)}
              </dd>
            </dl>
            {data && (
              <div className="text-xs text-ink-2">
                Переводы выбранного счёта:{" "}
                {money(
                  data.edges.filter((e) => e.kind === "transfer" && (e.source === sel.id || e.target === sel.id)).reduce((s, e) => s + e.amount, 0),
                )}
              </div>
            )}
            <p className="text-xs leading-relaxed text-ink-2">
              Сетевой риск: каждый подтверждённый счёт передаёт подозрение соседям, ослабевая в 0,6 раза на каждом шаге по цепочке
              транзитных переводов или общих устройств (не дальше двух шагов, без прохода через крупные хабы).
            </p>
          </div>
        ) : (
          <p className="text-sm text-ink-2">Выберите узел графа, чтобы увидеть его характеристики.</p>
        )}
      </aside>
    </div>
  );
}
