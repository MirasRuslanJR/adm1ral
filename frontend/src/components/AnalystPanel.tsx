import { motion } from "framer-motion";
import { useState } from "react";
import { api, type Decision, type Effect, type Meta, type SessionContext } from "../api";
import { daysLabel, hourLabel, LEVEL_STYLE, money, pct, signedPoints } from "../format";
import { Ladder, LevelChip } from "./Ladder";
import { STATIC } from "../motion";

interface Props {
  meta: Meta;
  decision: Decision | null;
  loading: boolean;
  onFeedback: (label: "fraud" | "legit") => Promise<Effect | null>;
  onOpenGraph: (accountId: string) => void;
}

export function AnalystPanel({ meta, decision, loading, onFeedback, onOpenGraph }: Props) {
  if (loading && !decision) {
    return (
      <div className="card flex min-h-[320px] flex-col gap-3 p-5" role="status" aria-live="polite">
        <div className="h-4 w-32 animate-pulse rounded bg-surface-2" />
        <div className="h-10 w-48 animate-pulse rounded bg-surface-2" />
        <div className="h-3 w-full animate-pulse rounded bg-surface-2" />
        <span className="sr-only">Модель оценивает перевод</span>
      </div>
    );
  }
  if (!decision) {
    return (
      <div className="card flex min-h-[320px] flex-col justify-center gap-2 p-6">
        <h2 className="text-base font-semibold">Панель аналитика</h2>
        <p className="text-sm leading-relaxed text-ink-2">
          Выберите сценарий слева и нажмите «Перевести» в телефоне. Здесь появится решение модели: вероятность мошенничества, тип схемы и
          вклад каждой группы факторов.
        </p>
      </div>
    );
  }
  return <DecisionView key={decision.id + decision.level} meta={meta} d={decision} onFeedback={onFeedback} onOpenGraph={onOpenGraph} />;
}

function DecisionView({ meta, d, onFeedback, onOpenGraph }: { meta: Meta; d: Decision; onFeedback: Props["onFeedback"]; onOpenGraph: Props["onOpenGraph"] }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const style = LEVEL_STYLE[d.level];
  const groups = Object.fromEntries(meta.groups.map((g) => [g.key, g.label]));
  const maxAbs = Math.max(0.05, ...d.contributions.map((c) => Math.abs(c.value)));
  const sorted = [...d.contributions].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const topClasses = [...d.class_probs].filter((c) => c.key !== "legit").sort((a, b) => b.p - a.p).slice(0, 3);
  const fraudMass = d.class_probs.filter((c) => c.key !== "legit").reduce((s, c) => s + c.p, 0);

  const send = async (label: "fraud" | "legit") => {
    setBusy(true);
    setErr(null);
    try {
      await onFeedback(label);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card overflow-hidden" aria-labelledby="decision-title">
      <h2 className="sr-only">Решение для аналитика</h2>
      <header className={`border-b border-line px-5 py-4 ${style.soft}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
          <span className="num">
            Решение {d.id} · {d.latency_ms} мс
          </span>
          <LevelChip level={d.level} size="md" />
        </div>
        <div className="mt-2 flex items-end gap-3">
          <motion.div
            id="decision-title"
            className={`text-4xl font-semibold tabular-nums ${style.text}`}
            initial={STATIC ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {pct(d.risk, 1)}
          </motion.div>
          <div className="pb-1 text-sm text-ink-2">вероятность мошенничества</div>
        </div>
        <div className="mt-4">
          <Ladder risk={d.risk} level={d.level} thresholds={meta.thresholds} />
        </div>
        {d.model_level !== d.level && (
          <p className="mt-3 text-xs text-ink-2">
            Модель предложила «{meta.levels[d.model_level]}», ступень повышена {d.escalated_by.length ? "ответами клиента" : "правилом-ограничителем"}.
          </p>
        )}
      </header>

      <div className="flex flex-col gap-6 px-5 py-5">
        <section aria-labelledby="who">
          <h3 id="who" className="sr-only">
            Операция
          </h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-ink-2">Клиент</dt>
            <dd>
              {d.client.name}, {d.client.age}
            </dd>
            <dt className="text-ink-2">Получатель</dt>
            <dd>
              {d.recipient.name} <span className="num text-xs text-ink-2">{d.recipient.masked}</span>
            </dd>
            <dt className="text-ink-2">Сумма и время</dt>
            <dd className="num">
              {money(d.amount)} · {hourLabel(d.hour)}
            </dd>
            <dt className="text-ink-2">Счёт получателя</dt>
            <dd>
              {daysLabel(d.recipient.age_days)}, {d.recipient.unique_senders_7d} отпр. за 7 дн.
              {d.recipient.confirmed && <span className="ml-1 font-semibold text-block">подтверждён как мошеннический</span>}
            </dd>
          </dl>
        </section>

        {d.level !== "allow" && (
          <section aria-labelledby="typ">
            <h3 id="typ" className="text-sm font-semibold">
              Распознанная схема
            </h3>
            <p className="mt-1 text-base font-medium">{d.typology.label}</p>
            <ul className="mt-3 flex flex-col gap-1.5">
              {topClasses.map((c) => (
                <li key={c.key} className="grid grid-cols-[130px_1fr_44px] items-center gap-2 text-xs">
                  <span className={c.key === d.typology.key ? "font-semibold" : "text-ink-2"}>{c.label}</span>
                  <span className="h-1.5 rounded-full bg-surface-2">
                    <span className="block h-full rounded-full bg-ink" style={{ width: `${fraudMass > 0 ? (c.p / fraudMass) * 100 : 0}%` }} />
                  </span>
                  <span className="num text-right text-ink-2">{pct(fraudMass > 0 ? c.p / fraudMass : 0)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-2">Доли внутри мошеннических классов. От схемы зависит, какой текст и какие вопросы увидит клиент.</p>
          </section>
        )}

        <section aria-labelledby="why">
          <h3 id="why" className="text-sm font-semibold">
            Почему: вклад групп факторов
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-2">
            Точные значения Шепли по 6 группам. Отсчёт от обычной операции этого клиента ({pct(d.base_risk, 1)}) до этой операции (
            {pct(d.risk, 1)}).
          </p>
          <ul className="mt-3 flex flex-col gap-2">
            {sorted.map((c, i) => {
              const w = (Math.abs(c.value) / maxAbs) * 50;
              const pos = c.value >= 0;
              return (
                <li key={c.group} className="grid grid-cols-[minmax(0,140px)_1fr_64px] items-center gap-2 text-sm">
                  <span className="truncate">{c.label}</span>
                  <span className="relative h-4 rounded-sm bg-surface-2" aria-hidden="true">
                    <span className="absolute left-1/2 top-0 h-full w-px bg-line" />
                    <motion.span
                      className={`absolute top-0 h-full rounded-sm ${pos ? "bg-block" : "bg-allow"}`}
                      style={pos ? { left: "50%" } : { right: "50%" }}
                      initial={STATIC ? false : { width: 0 }}
                      animate={{ width: `${w}%` }}
                      transition={{ duration: 0.45, delay: 0.05 * i }}
                    />
                  </span>
                  <span className={`num text-right text-xs ${Math.abs(c.value) < 0.005 ? "text-ink-2" : pos ? "text-block" : "text-allow"}`}>
                    {signedPoints(c.value)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {d.signals.length > 0 && (
          <section aria-labelledby="sig">
            <h3 id="sig" className="text-sm font-semibold">
              Сигналы
            </h3>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {d.signals.map((s) => (
                <li key={s.text} className="flex gap-2">
                  <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${s.strong ? "bg-block" : "bg-ink-2"}`} aria-hidden="true" />
                  <span>
                    <span className="text-ink-2">{groups[s.group]}: </span>
                    <span className={s.strong ? "font-medium" : ""}>{s.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <WhatIf d={d} />

        {(d.guardrails.length > 0 || d.escalated_by.length > 0) && (
          <section aria-labelledby="rules">
            <h3 id="rules" className="text-sm font-semibold">
              Правила поверх модели
            </h3>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {d.guardrails.map((g) => (
                <li key={g.id}>
                  {g.text}: не ниже «{meta.levels[g.min_level]}»
                </li>
              ))}
              {d.escalated_by.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        )}

        {d.analyst_note && (
          <section aria-labelledby="todo" className="rounded-md bg-surface-2 p-3">
            <h3 id="todo" className="text-sm font-semibold">
              Рекомендация аналитику
            </h3>
            <p className="mt-1 text-sm leading-relaxed">{d.analyst_note}</p>
          </section>
        )}

        <section aria-labelledby="fb" className="flex flex-col gap-2 border-t border-line pt-4">
          <h3 id="fb" className="text-sm font-semibold">
            Разметка аналитика
          </h3>
          {d.feedback ? (
            <FeedbackResult effect={d.feedback} />
          ) : (
            <div className="flex flex-wrap gap-2">
              <button className="btn-danger" disabled={busy} onClick={() => send("fraud")}>
                Подтвердить мошенничество
              </button>
              <button className="btn-quiet" disabled={busy} onClick={() => send("legit")}>
                Ложное срабатывание
              </button>
            </div>
          )}
          {err && (
            <p role="alert" className="text-sm text-block">
              {err}
            </p>
          )}
          <button className="btn-quiet self-start" onClick={() => onOpenGraph(d.recipient.id)}>
            Открыть граф получателя
          </button>
        </section>
      </div>
    </article>
  );
}

function FeedbackResult({ effect }: { effect: Effect }) {
  return (
    <div className={`rounded-md p-3 text-sm ${effect.label === "fraud" ? "bg-block-soft" : "bg-allow-soft"}`} role="status">
      <p className="font-medium">{effect.text}</p>
      {effect.top_affected && effect.top_affected.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {effect.top_affected.map((a) => (
            <li key={a.id} className="num flex justify-between gap-2 text-xs">
              <span>{a.label}</span>
              <span>
                сетевой риск {pct(a.before)} → <strong>{pct(a.after)}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function contextWithoutCall(f: Record<string, number>): SessionContext {
  return {
    call_active: false,
    call_unknown_number: false,
    call_duration_min: 0,
    session_started_during_call: false,
    remote_access_app: false,
    new_device: Boolean(f.new_device),
    credentials_changed_24h: Boolean(f.credentials_changed_24h),
    paste_recipient: Boolean(f.paste_recipient),
    confirm_hesitation_sec: f.confirm_hesitation_sec,
    session_duration_sec: f.session_duration_sec,
    name_mismatch: Boolean(f.name_mismatch),
  };
}

/** Контрфактическая проверка: тот же перевод без сигналов звонка и удалённого доступа. */
function WhatIf({ d }: { d: Decision }) {
  const [res, setRes] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!d.features.call_active && !d.features.remote_access_app) return null;
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      setRes(
        await api.assess({
          client_id: d.client.id,
          recipient_id: d.recipient.id,
          amount: d.amount,
          hour: d.hour,
          context: contextWithoutCall(d.features),
          dry_run: true,
        }),
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="whatif" className="rounded-md border border-line p-3">
      <h3 id="whatif" className="text-sm font-semibold">
        Что, если бы клиенту не звонили?
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-ink-2">
        Тот же перевод тому же получателю, но без звонка и удалённого доступа. Проверка не записывается в журнал.
      </p>
      {res ? (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm" role="status">
          <span className="num">
            {pct(d.risk, 1)} → <strong>{pct(res.risk, 1)}</strong>
          </span>
          <LevelChip level={res.level} />
          <span className="text-xs text-ink-2">
            {d.risk - res.risk >= 0.2
              ? "решение изменил контекст сессии: без звонка перевод выглядел бы обычным"
              : "получатель и сумма подозрительны и без звонка, решение почти не меняется"}
          </span>
        </div>
      ) : (
        <button className="btn-quiet mt-2" onClick={run} disabled={busy}>
          {busy ? "Пересчитываем" : "Пересчитать без сигналов звонка"}
        </button>
      )}
      {err && (
        <p role="alert" className="mt-2 text-sm text-block">
          {err}
        </p>
      )}
    </section>
  );
}
