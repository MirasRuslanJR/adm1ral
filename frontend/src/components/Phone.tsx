import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import type { ClientCard, Decision, RecipientCard, SessionContext } from "../api";
import { hourLabel, money } from "../format";
import { Ladder } from "./Ladder";
import { STATIC } from "../motion";

export type Phase = "form" | "checking" | "decision" | "sent" | "cancelled" | "error";

interface Props {
  client: ClientCard;
  recipients: RecipientCard[];
  recipientId: string;
  amount: number;
  hour: number;
  context: SessionContext;
  thresholds: { warn: number; hold: number; block: number };
  phase: Phase;
  decision: Decision | null;
  sentNote: string | null;
  error: string | null;
  onRecipient: (id: string) => void;
  onAmount: (v: number) => void;
  onSubmit: () => void;
  onAnswers: (answers: Record<string, string>) => Promise<void>;
  onFinish: (outcome: "sent" | "cancelled", note?: string) => void;
  onNew: () => void;
}

const screen = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -24 },
  transition: { duration: 0.2 },
};

export function Phone(p: Props) {
  const key = p.phase === "decision" ? `decision-${p.decision?.id}-${p.decision?.level}` : p.phase;
  return (
    <div className="mx-auto w-full max-w-[380px]">
      <div className="overflow-hidden rounded-[28px] border-[10px] border-[#161b20] bg-surface dark:border-[#3a454b] shadow-[0_24px_48px_-24px_rgb(0_0_0/0.45)]">
        <StatusBar hour={p.hour} context={p.context} />
        <div className="flex items-center justify-between border-b border-line bg-brand px-4 py-3 text-brand-ink">
          <div>
            <div className="text-[11px] opacity-80">Демо-банк · перевод</div>
            <div className="text-sm font-semibold">{p.client.name}</div>
          </div>
          <div className="text-right">
            <div className="text-[11px] opacity-80">Баланс</div>
            <div className="num text-sm font-medium">{money(p.client.balance)}</div>
          </div>
        </div>
        <div className="relative min-h-[540px] overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={key} {...(STATIC ? {} : screen)} className="p-4">
              {p.phase === "form" && <FormScreen {...p} />}
              {p.phase === "checking" && <CheckingScreen />}
              {p.phase === "error" && <ErrorScreen message={p.error} onRetry={p.onSubmit} onBack={p.onNew} />}
              {p.phase === "sent" && <SentScreen p={p} />}
              {p.phase === "cancelled" && <CancelledScreen p={p} />}
              {p.phase === "decision" && p.decision?.level === "warn" && <WarnScreen p={p} d={p.decision} />}
              {p.phase === "decision" && p.decision?.level === "hold" && <HoldScreen p={p} d={p.decision} />}
              {p.phase === "decision" && p.decision?.level === "block" && <BlockScreen p={p} d={p.decision} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-ink-2">Имитация экрана мобильного банка. Данные синтетические.</p>
    </div>
  );
}

function StatusBar({ hour, context }: { hour: number; context: SessionContext }) {
  return (
    <div className="bg-brand text-brand-ink">
      <div className="flex items-center justify-between px-5 pb-1 pt-2 text-[11px] font-medium">
        <span className="num">{hourLabel(hour)}</span>
        {context.call_active ? (
          <span className="rounded-full bg-allow px-2 py-0.5 text-on-signal">
            Звонок · {context.call_unknown_number ? "неизвестный номер" : "контакт"} · {Math.round(context.call_duration_min)} мин
          </span>
        ) : (
          <span className="opacity-70">нет звонка</span>
        )}
      </div>
      {context.remote_access_app && (
        <div className="bg-block px-4 py-1 text-center text-[11px] font-medium text-on-signal">Экран транслируется в приложение удалённого доступа</div>
      )}
    </div>
  );
}

function FormScreen(p: Props) {
  const known = p.recipients.filter((r) => p.client.known.includes(r.id));
  const others = p.recipients.filter((r) => !p.client.known.includes(r.id));
  const tooMuch = p.amount > p.client.balance;
  const invalid = !(p.amount > 0) || tooMuch;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!invalid) p.onSubmit();
      }}
    >
      <h2 className="text-lg font-semibold">Перевод по номеру карты</h2>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="recipient" className="label">
          Кому
        </label>
        <select id="recipient" className="field" value={p.recipientId} onChange={(e) => p.onRecipient(e.target.value)}>
          <optgroup label="Контакты клиента">
            {known.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {r.hint}
              </option>
            ))}
          </optgroup>
          <optgroup label="Новые получатели">
            {others.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {r.hint}
              </option>
            ))}
          </optgroup>
        </select>
        <div className="num text-xs text-ink-2">{p.recipients.find((r) => r.id === p.recipientId)?.masked}</div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="amount" className="label">
          Сумма, ₸
        </label>
        <input
          id="amount"
          className="field num text-base"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={Number.isFinite(p.amount) ? p.amount : ""}
          onChange={(e) => p.onAmount(Number(e.target.value))}
          aria-describedby="amount-hint"
        />
        <div id="amount-hint" className={`text-xs ${tooMuch ? "text-block" : "text-ink-2"}`}>
          {tooMuch ? "Сумма больше доступного баланса" : `Доступно ${money(p.client.balance)}`}
        </div>
      </div>
      <button type="submit" className="btn-primary mt-2 w-full" disabled={invalid}>
        Перевести {p.amount > 0 ? money(p.amount) : ""}
      </button>
      <p className="text-xs leading-relaxed text-ink-2">
        Перед отправкой перевод проверяет Toqta. Обычные переводы проходят без задержки.
      </p>
    </form>
  );
}

function CheckingScreen() {
  return (
    <div className="flex min-h-[480px] flex-col items-center justify-center gap-4 text-center" role="status" aria-live="polite">
      <div className="flex h-3 w-40 gap-[3px]" aria-hidden="true">
        {["bg-allow", "bg-warn", "bg-hold", "bg-block"].map((c, i) => (
          <motion.div
            key={c}
            className={`h-full flex-1 rounded-sm ${c}`}
            animate={{ opacity: [0.25, 1, 0.25] }}
            transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </div>
      <div className="font-semibold">Проверяем перевод</div>
      <div className="max-w-[240px] text-sm text-ink-2">Контекст сессии, получатель и ваша обычная активность</div>
    </div>
  );
}

function ErrorScreen({ message, onRetry, onBack }: { message: string | null; onRetry: () => void; onBack: () => void }) {
  return (
    <div className="flex min-h-[480px] flex-col justify-center gap-4" role="alert">
      <h2 className="text-lg font-semibold">Не удалось проверить перевод</h2>
      <p className="text-sm text-ink-2">{message ?? "Неизвестная ошибка"}</p>
      <p className="text-sm text-ink-2">Деньги не списаны.</p>
      <button className="btn-primary" onClick={onRetry}>
        Повторить проверку
      </button>
      <button className="btn-quiet" onClick={onBack}>
        Вернуться к форме
      </button>
    </div>
  );
}

function Outcome({ tone, title, children }: { tone: "allow" | "neutral"; title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[480px] flex-col justify-center gap-3" role="status">
      <div
        className={`flex h-12 w-12 items-center justify-center rounded-full ${tone === "allow" ? "bg-allow-soft text-allow" : "bg-surface-2 text-ink-2"}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4">
          {tone === "allow" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M6 6l12 12M18 6L6 18" />}
        </svg>
      </div>
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </div>
  );
}

function SentScreen({ p }: { p: Props }) {
  const r = p.recipients.find((x) => x.id === p.recipientId);
  return (
    <Outcome tone="allow" title="Перевод отправлен">
      <div className="num text-2xl font-medium">{money(p.amount)}</div>
      <div className="text-sm text-ink-2">Получатель: {r?.name}</div>
      {p.sentNote && <div className="rounded-md bg-surface-2 p-3 text-sm text-ink-2">{p.sentNote}</div>}
      <button className="btn-quiet mt-4" onClick={p.onNew}>
        Новый перевод
      </button>
    </Outcome>
  );
}

function CancelledScreen({ p }: { p: Props }) {
  return (
    <Outcome tone="neutral" title="Перевод отменён">
      <div className="text-sm text-ink-2">Деньги остаются на вашем счёте.</div>
      <button className="btn-quiet mt-4" onClick={p.onNew}>
        Новый перевод
      </button>
    </Outcome>
  );
}

function Banner({ tone, title }: { tone: "warn" | "hold" | "block"; title: string }) {
  const map = { warn: "bg-warn-soft text-warn", hold: "bg-hold-soft text-hold", block: "bg-block-soft text-block" };
  return (
    <div className={`-mx-4 -mt-4 mb-4 px-4 py-4 ${map[tone]}`}>
      <div className="text-xs font-semibold">{tone === "warn" ? "Предупреждение" : tone === "hold" ? "Пауза безопасности" : "Операция остановлена"}</div>
      <h2 className="mt-1 text-lg font-semibold leading-snug text-ink">{title}</h2>
    </div>
  );
}

function useCountdown(seconds: number, active = true) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (!active) return;
    setLeft(seconds);
    const t = setInterval(() => setLeft((v) => (v > 0 ? v - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [seconds, active]);
  return left;
}

function WarnScreen({ p, d }: { p: Props; d: Decision }) {
  const left = useCountdown(3);
  const iv = d.intervention!;
  return (
    <div className="flex flex-col gap-3" role="region" aria-labelledby="warn-title">
      <Banner tone="warn" title={iv.title} />
      <p id="warn-title" className="text-sm leading-relaxed">
        {iv.body}
      </p>
      {iv.checks && (
        <ul className="flex flex-col gap-2 text-sm">
          {iv.checks.map((c) => (
            <li key={c} className="flex gap-2">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />
              {c}
            </li>
          ))}
        </ul>
      )}
      <Ladder risk={d.risk} level={d.level} thresholds={p.thresholds} compact />
      <button className="btn-primary mt-2" onClick={() => p.onFinish("cancelled")}>
        Отменить перевод
      </button>
      <button
        className="btn-quiet"
        disabled={left > 0}
        onClick={() => p.onFinish("sent", "Перевод отправлен после предупреждения.")}
      >
        {left > 0 ? `Я проверил(а), перевести (${left})` : "Я проверил(а), перевести"}
      </button>
    </div>
  );
}

function HoldScreen({ p, d }: { p: Props; d: Decision }) {
  const iv = d.intervention!;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [notified, setNotified] = useState(false);
  const answered = d.answers !== null;
  const waitLeft = useCountdown(8, answered);
  const allAnswered = (iv.questions ?? []).every((q) => answers[q.id]);
  const trusted = d.client.id === "demo_bolat" ? "Жанна Т. (дочь)" : "Даурен М. (друг)";

  if (!answered) {
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setSending(true);
          try {
            await p.onAnswers(answers);
          } finally {
            setSending(false);
          }
        }}
      >
        <Banner tone="hold" title={iv.title} />
        <p className="text-sm leading-relaxed">{iv.body}</p>
        {(iv.questions ?? []).map((q) => (
          <fieldset key={q.id} className="rounded-md border border-line p-3">
            <legend className="px-1 text-sm font-medium">{q.text}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {q.options.map((o) => (
                <label
                  key={o.id}
                  className={`flex min-h-[44px] items-center gap-2 rounded-md border px-3 text-sm ${
                    answers[q.id] === o.id ? "border-brand bg-surface-2 font-medium" : "border-line"
                  }`}
                >
                  <input
                    type="radio"
                    name={q.id}
                    value={o.id}
                    checked={answers[q.id] === o.id}
                    onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))}
                    className="accent-[rgb(var(--brand))]"
                  />
                  {o.text}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <button type="submit" className="btn-primary" disabled={!allAnswered || sending}>
          {sending ? "Отправляем ответы" : "Ответить"}
        </button>
        <button type="button" className="btn-quiet" onClick={() => p.onFinish("cancelled")}>
          Отменить перевод
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Banner tone="hold" title="Перевод удержан" />
      <p className="text-sm leading-relaxed">
        Деньги не списаны. Перевод будет доступен через {iv.cooling_off_min} минут. Если вас торопят, это повод остановиться.
      </p>
      <div className="rounded-md bg-surface-2 p-3 text-xs text-ink-2">
        В демо пауза сокращена до нескольких секунд, чтобы показать весь сценарий.
      </div>
      <button className="btn-quiet" onClick={() => setNotified(true)} disabled={notified}>
        {notified ? `Уведомление отправлено: ${trusted} (имитация)` : "Попросить доверенное лицо проверить перевод"}
      </button>
      <button className="btn-primary" onClick={() => p.onFinish("cancelled")}>
        Отменить перевод
      </button>
      <button
        className="btn-quiet"
        disabled={waitLeft > 0}
        onClick={() => p.onFinish("sent", "Перевод отправлен после паузы безопасности и проверочных вопросов.")}
      >
        {waitLeft > 0 ? `Перевести после паузы (${waitLeft})` : "Перевести после паузы"}
      </button>
    </div>
  );
}

function BlockScreen({ p, d }: { p: Props; d: Decision }) {
  const iv = d.intervention!;
  return (
    <div className="flex flex-col gap-3" role="region" aria-labelledby="block-body">
      <Banner tone="block" title={iv.title} />
      <p id="block-body" className="text-sm leading-relaxed">
        {iv.body}
      </p>
      <div className="rounded-md border border-line p-3 text-sm">
        <div className="text-ink-2">На счёте остаётся</div>
        <div className="num text-lg font-medium">{money(d.client.balance)}</div>
      </div>
      {d.escalated_by.length > 0 && (
        <div className="text-xs text-ink-2">Решение принято после ваших ответов на проверочные вопросы.</div>
      )}
      <button className="btn-primary mt-2" onClick={p.onNew}>
        Понятно
      </button>
    </div>
  );
}
