import { useEffect, useState } from "react";
import { api, type Meta, type ModelMetrics } from "../api";
import { LEVEL_STYLE, LEVEL_TEXT, num, pct } from "../format";

export function ModelView({ meta }: { meta: Meta }) {
  const [m, setM] = useState<ModelMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    api
      .model()
      .then(setM)
      .catch((e) => setError((e as Error).message));
  }, [attempt]);

  if (error)
    return (
      <div className="card flex flex-col items-start gap-2 p-5" role="alert">
        <p className="text-sm">{error}</p>
        <button className="btn-quiet" onClick={() => setAttempt((a) => a + 1)}>
          Повторить
        </button>
      </div>
    );
  if (!m)
    return (
      <div className="card p-5 text-sm text-ink-2" role="status">
        Загружаем метрики модели
      </div>
    );

  const short = Object.fromEntries(meta.classes.map((c) => [c.key, c.short]));
  const maxImp = Math.max(...m.group_importance.map((g) => g.value));

  return (
    <div className="flex flex-col gap-6">
      <header className="max-w-3xl">
        <h2 className="text-lg font-semibold">Модель и её проверка</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-2">
          HistGradientBoostingClassifier, 6 классов (обычная операция и 5 схем). Обучение на {m.dataset.train_rows.toLocaleString("ru-RU")}{" "}
          попытках переводов, проверка на {m.dataset.test_rows.toLocaleString("ru-RU")} попытках клиентов, которых модель не видела (
          {m.dataset.test_clients.toLocaleString("ru-RU")} клиентов). Seed {m.dataset.seed}.
        </p>
        <p className="mt-3 rounded-md border border-warn bg-warn-soft p-3 text-sm leading-relaxed">
          Все данные синтетические, и генератор написан нами. Метрики показывают, что конвейер работает и модель различает заложенные
          схемы. Точность в реальном банке они не доказывают.
        </p>
      </header>

      <section aria-labelledby="cmp" className="card overflow-x-auto p-4">
        <h3 id="cmp" className="text-sm font-semibold">
          Сравнение с базовыми подходами
        </h3>
        <table className="mt-3 w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-2">
              <th className="py-2 pr-3 font-medium">Подход</th>
              <th className="py-2 pr-3 text-right font-medium">ROC-AUC</th>
              <th className="py-2 pr-3 text-right font-medium">PR-AUC</th>
              <th className="py-2 text-right font-medium">Recall при FPR 1%</th>
            </tr>
          </thead>
          <tbody className="num">
            <tr className="border-b border-line">
              <td className="py-2 pr-3 font-sans font-medium">Toqta: контекст + сеть + личная норма</td>
              <td className="py-2 pr-3 text-right">{num(m.model.roc_auc, 3)}</td>
              <td className="py-2 pr-3 text-right">{num(m.model.pr_auc, 3)}</td>
              <td className="py-2 text-right">{pct(m.model.recall_at_1pct_fpr, 1)}</td>
            </tr>
            <tr className="border-b border-line">
              <td className="py-2 pr-3 font-sans">Та же модель, только транзакционные признаки</td>
              <td className="py-2 pr-3 text-right">{num(m.transaction_only.roc_auc, 3)}</td>
              <td className="py-2 pr-3 text-right">{num(m.transaction_only.pr_auc, 3)}</td>
              <td className="py-2 text-right">{pct(m.transaction_only.recall_at_1pct_fpr, 1)}</td>
            </tr>
            <tr>
              <td className="py-2 pr-3 font-sans">Статические правила</td>
              <td className="py-2 pr-3 text-right text-ink-2">нет</td>
              <td className="py-2 pr-3 text-right text-ink-2">нет</td>
              <td className="py-2 text-right text-ink-2">
                recall {pct(m.rules.recall, 1)} при FPR {pct(m.rules.fpr, 1)}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="mt-3 text-xs leading-relaxed text-ink-2">
          Правила: {m.rules.description}. При той же доле затронутых честных клиентов ({pct(m.rules.fpr, 1)}) модель находит{" "}
          {pct(m.rules.model_recall_at_same_fpr, 1)} мошеннических переводов против {pct(m.rules.recall, 1)} у правил.
        </p>
      </section>

      <section aria-labelledby="abl" className="card overflow-x-auto p-4">
        <h3 id="abl" className="text-sm font-semibold">
          За что отвечает каждая линза: абляционный анализ
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-ink-2">
          Та же модель, обученная без одной из линз, на тех же данных и той же проверочной выборке.
        </p>
        <table className="mt-3 w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-2">
              <th className="py-2 pr-3 font-medium">Модель</th>
              <th className="py-2 pr-3 text-right font-medium">PR-AUC</th>
              <th className="py-2 pr-3 text-right font-medium">Recall при FPR 1%</th>
              <th className="py-2 pr-3 text-right font-medium">Схема угадана</th>
              <th className="py-2 text-right font-medium">Захват аккаунта распознан</th>
            </tr>
          </thead>
          <tbody className="num">
            {m.ablation.map((r) => (
              <tr key={r.key} className="border-b border-line last:border-0">
                <td className={`py-2 pr-3 font-sans ${r.key === "all" ? "font-medium" : ""}`}>{r.label}</td>
                <td className="py-2 pr-3 text-right">{num(r.pr_auc, 3)}</td>
                <td className="py-2 pr-3 text-right">{pct(r.recall_at_1pct_fpr, 1)}</td>
                <td className="py-2 pr-3 text-right">{pct(r.typology_accuracy, 1)}</td>
                <td className="py-2 text-right">{pct(r.takeover_recognized, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs leading-relaxed text-ink-2">
          Получатель и сеть отвечают на вопрос «ловить ли»: без них полнота падает сильнее всего. Контекст сессии отвечает на вопрос «что
          происходит»: без него модель хуже различает схемы, а от схемы зависит, что увидит клиент. В нашей синтетике контекст добавляет к
          полноте немного; его вклад на реальных данных покажет только теневой режим.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="roc" className="card p-4">
          <h3 id="roc" className="text-sm font-semibold">
            ROC-кривая в зоне низких ложных срабатываний
          </h3>
          <p className="mt-1 text-xs text-ink-2">Для банка важна левая часть графика: доля честных клиентов, которых беспокоят, до 10%.</p>
          <RocChart a={m.curves.roc_model} b={m.curves.roc_transaction_only} />
        </section>

        <section aria-labelledby="imp" className="card p-4">
          <h3 id="imp" className="text-sm font-semibold">
            На что модель опирается в мошеннических случаях
          </h3>
          <p className="mt-1 text-xs text-ink-2">
            Средний модуль вклада группы (значения Шепли) на 300 мошеннических переводах из проверочной выборки. Это доля в итоговом риске, а
            не ответ на вопрос «что будет без группы»: его даёт абляционный анализ выше.
          </p>
          <ul className="mt-4 flex flex-col gap-2.5">
            {m.group_importance.map((g) => (
              <li key={g.group} className="grid grid-cols-[150px_1fr_56px] items-center gap-2 text-sm">
                <span>{g.label}</span>
                <span className="h-3 rounded-sm bg-surface-2">
                  <span className="block h-full rounded-sm bg-brand" style={{ width: `${(g.value / maxImp) * 100}%` }} />
                </span>
                <span className="num text-right text-xs">{Math.round(g.value * 100)} п.п.</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="thr" className="card overflow-x-auto p-4">
        <h3 id="thr" className="text-sm font-semibold">
          Пороги лестницы реакций
        </h3>
        <table className="mt-3 w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-2">
              <th className="py-2 pr-3 font-medium">Ступень и выше</th>
              <th className="py-2 pr-3 text-right font-medium">Порог</th>
              <th className="py-2 pr-3 text-right font-medium">Recall</th>
              <th className="py-2 pr-3 text-right font-medium">Precision</th>
              <th className="py-2 pr-3 text-right font-medium">FPR</th>
              <th className="py-2 pr-3 text-right font-medium">Precision при 1% мош.</th>
              <th className="py-2 text-right font-medium">при 0,1% мош.</th>
            </tr>
          </thead>
          <tbody className="num">
            {(["warn", "hold", "block"] as const).map((k) => {
              const t = m.thresholds[k];
              return (
                <tr key={k} className="border-b border-line last:border-0">
                  <td className={`py-2 pr-3 font-sans font-medium ${LEVEL_STYLE[k].text}`}>{LEVEL_TEXT[k]}</td>
                  <td className="py-2 pr-3 text-right">{num(t.threshold)}</td>
                  <td className="py-2 pr-3 text-right">{pct(t.recall, 1)}</td>
                  <td className="py-2 pr-3 text-right">{pct(t.precision, 1)}</td>
                  <td className="py-2 pr-3 text-right">{pct(t.fpr, 2)}</td>
                  <td className="py-2 pr-3 text-right">{pct(t.precision_at_prevalence["0.01"], 1)}</td>
                  <td className="py-2 text-right">{pct(t.precision_at_prevalence["0.001"], 1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs leading-relaxed text-ink-2">
          В синтетике мошенничество составляет {pct(m.dataset.fraud_share, 1)} попыток, в реальном потоке намного меньше. Последние две колонки
          пересчитывают точность по формуле Байеса для предполагаемой доли мошенничества 1% и 0,1%. Это допущение, а не измерение. Поэтому
          мягкие ступени (предупреждение, пауза) нужны: при редком мошенничестве большинство предупреждений получат честные клиенты, и
          реакция должна их не обижать.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="cm" className="card overflow-x-auto p-4">
          <h3 id="cm" className="text-sm font-semibold">
            Распознавание типа схемы
          </h3>
          <p className="mt-1 text-xs text-ink-2">
            Точность {pct(m.typology.accuracy, 1)}, macro-F1 {num(m.typology.macro_f1)}. Строки: настоящая схема, столбцы: предсказанная.
          </p>
          <table className="num mt-3 w-full min-w-[460px] text-xs">
            <thead>
              <tr>
                <th className="p-1" />
                {m.typology.labels.map((l) => (
                  <th key={l} className="p-1 text-right font-sans font-medium text-ink-2">
                    {short[l]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {m.typology.confusion.map((row, i) => {
                const total = row.reduce((s, v) => s + v, 0) || 1;
                return (
                  <tr key={i}>
                    <th className="p-1 text-left font-sans font-medium text-ink-2">{short[m.typology.labels[i]]}</th>
                    {row.map((v, j) => (
                      <td
                        key={j}
                        className={`p-1 text-right ${i === j ? "font-semibold" : ""}`}
                        style={{ background: `rgb(var(--brand) / ${(v / total) * 0.45})` }}
                      >
                        {v}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="ds" className="card p-4">
          <h3 id="ds" className="text-sm font-semibold">
            Данные и обучение
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-ink-2">Попыток переводов</dt>
            <dd className="num">{m.dataset.rows.toLocaleString("ru-RU")}</dd>
            {Object.entries(m.dataset.class_counts).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ink-2">{short[k]}</dt>
                <dd className="num">{v.toLocaleString("ru-RU")}</dd>
              </div>
            ))}
            <dt className="text-ink-2">Разбиение</dt>
            <dd>{m.dataset.split}</dd>
            <dt className="text-ink-2">Итераций бустинга</dt>
            <dd className="num">{m.n_iter}</dd>
            <dt className="text-ink-2">Генерация и обучение</dt>
            <dd className="num">{num(m.train_seconds, 1)} с</dd>
          </dl>
        </section>
      </div>
    </div>
  );
}

function RocChart({ a, b }: { a: [number, number][]; b: [number, number][] }) {
  const W = 420;
  const H = 260;
  const L = 44;
  const B = 36;
  const xMax = 0.1;
  const x = (v: number) => L + (Math.min(v, xMax) / xMax) * (W - L - 12);
  const y = (v: number) => H - B - v * (H - B - 12);
  const path = (pts: [number, number][]) =>
    pts
      .filter(([fx]) => fx <= xMax)
      .map(([fx, ty], i) => `${i ? "L" : "M"}${x(fx).toFixed(1)},${y(ty).toFixed(1)}`)
      .join("");
  const lastA = a.filter(([fx]) => fx <= xMax).at(-1) ?? [0, 0];
  const midB = b.filter(([fx]) => fx <= xMax / 2).at(-1) ?? [0, 0];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full" role="img" aria-label="ROC-кривые модели Toqta и модели только на транзакционных признаках">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={L} x2={W - 12} y1={y(t)} y2={y(t)} className="stroke-line" />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" className="fill-ink-2 text-[10px]">
            {Math.round(t * 100)}%
          </text>
        </g>
      ))}
      {[0, 0.025, 0.05, 0.075, 0.1].map((t) => (
        <text key={t} x={x(t)} y={H - B + 16} textAnchor="middle" className="fill-ink-2 text-[10px]">
          {(t * 100).toString().replace(".", ",")}%
        </text>
      ))}
      <text x={(L + W) / 2} y={H - 4} textAnchor="middle" className="fill-ink-2 text-[10px]">
        FPR: доля честных переводов с вмешательством
      </text>
      <text x={12} y={(H - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(H - B) / 2})`} className="fill-ink-2 text-[10px]">
        Recall
      </text>
      <path d={path(b)} fill="none" className="stroke-ink-2" strokeWidth={2} strokeDasharray="5 4" />
      <path d={path(a)} fill="none" className="stroke-brand" strokeWidth={2.5} />
      <text x={x(lastA[0]) - 4} y={y(lastA[1]) - 8} textAnchor="end" className="fill-brand text-[11px] font-semibold">
        Toqta
      </text>
      <text x={x(midB[0]) + 6} y={y(midB[1]) + 22} textAnchor="start" className="fill-ink-2 text-[11px]">
        только транзакция
      </text>
    </svg>
  );
}
