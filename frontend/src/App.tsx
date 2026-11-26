import { MotionConfig } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { api, type Decision, type Meta, type Scenario, type SessionContext } from "./api";
import { AnalystPanel } from "./components/AnalystPanel";
import { GraphView } from "./components/GraphView";
import { JournalView } from "./components/JournalView";
import { ModelView } from "./components/ModelView";
import { Phone, type Phase } from "./components/Phone";
import { ScenarioPanel } from "./components/ScenarioPanel";

type Tab = "transfer" | "journal" | "graph" | "model";
const TABS: { id: Tab; label: string }[] = [
  { id: "transfer", label: "Перевод" },
  { id: "journal", label: "Журнал" },
  { id: "graph", label: "Граф" },
  { id: "model", label: "Модель" },
];

const MIN_CHECK_MS = 650;

function readParams() {
  const q = new URLSearchParams(window.location.search);
  return { tab: (q.get("tab") as Tab | null) ?? null, scenario: q.get("scenario"), run: q.get("run") === "1", theme: q.get("theme") };
}

function initialTheme(): "light" | "dark" {
  const forced = readParams().theme;
  if (forced === "dark" || forced === "light") return forced;
  try {
    const saved = localStorage.getItem("toqta-theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    /* хранилище недоступно */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme);
  const [tab, setTab] = useState<Tab>(readParams().tab ?? "transfer");

  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const [edited, setEdited] = useState(false);
  const [clientId, setClientId] = useState("demo_aigerim");
  const [recipientId, setRecipientId] = useState("D_MOM");
  const [amount, setAmount] = useState(40000);
  const [hour, setHour] = useState(13);
  const [context, setContext] = useState<SessionContext | null>(null);

  const [phase, setPhase] = useState<Phase>("form");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [sentNote, setSentNote] = useState<string | null>(null);

  const [journal, setJournal] = useState<Decision[] | null>(null);
  const [journalError, setJournalError] = useState<string | null>(null);
  const [journalSel, setJournalSel] = useState<string | null>(null);
  const [graphAccount, setGraphAccount] = useState("D_NURLAN");
  const [graphVersion, setGraphVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [autoRun, setAutoRun] = useState(readParams().run);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("toqta-theme", theme);
    } catch {
      /* хранилище недоступно */
    }
  }, [theme]);

  const applyScenario = useCallback((s: Scenario) => {
    setScenarioId(s.id);
    setEdited(false);
    setClientId(s.client_id);
    setRecipientId(s.recipient_id);
    setAmount(s.amount);
    setHour(s.hour);
    setContext({ ...s.context });
    setPhase("form");
    setDecision(null);
    setSentNote(null);
  }, []);

  const loadMeta = useCallback(() => {
    setMetaError(null);
    api
      .meta()
      .then((m) => {
        setMeta(m);
        const wanted = readParams().scenario;
        const s = m.scenarios.find((x) => x.id === wanted) ?? m.scenarios[0];
        applyScenario(s);
      })
      .catch((e) => setMetaError((e as Error).message));
  }, [applyScenario]);

  useEffect(loadMeta, [loadMeta]);

  const refreshJournal = useCallback(() => {
    setJournalError(null);
    api
      .decisions()
      .then(setJournal)
      .catch((e) => setJournalError((e as Error).message));
  }, []);

  useEffect(() => {
    if (tab === "journal") refreshJournal();
  }, [tab, refreshJournal]);

  const refreshMeta = useCallback(() => api.meta().then(setMeta).catch(() => undefined), []);

  const markEdited = () => setEdited(true);

  const submit = useCallback(async () => {
    if (!context) return;
    setPhase("checking");
    setCheckError(null);
    setSentNote(null);
    const started = performance.now();
    try {
      const d = await api.assess({ client_id: clientId, recipient_id: recipientId, amount, hour, context, scenario_id: edited ? null : scenarioId });
      const wait = MIN_CHECK_MS - (performance.now() - started);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      setDecision(d);
      setPhase(d.level === "allow" ? "sent" : "decision");
      if (d.level === "allow") setSentNote("Проверка не нашла признаков мошенничества, перевод прошёл без задержки.");
    } catch (e) {
      setCheckError((e as Error).message);
      setPhase("error");
    }
  }, [amount, clientId, context, edited, hour, recipientId, scenarioId]);

  useEffect(() => {
    if (autoRun && meta && context && phase === "form") {
      setAutoRun(false);
      void submit();
    }
  }, [autoRun, meta, context, phase, submit]);

  const onAnswers = async (answers: Record<string, string>) => {
    if (!decision) return;
    try {
      const d = await api.answer(decision.id, answers);
      setDecision(d);
    } catch (e) {
      setToast((e as Error).message);
    }
  };

  const onFeedback = async (id: string, label: "fraud" | "legit") => {
    const res = await api.feedback(id, label);
    if (decision?.id === id) setDecision(res.decision);
    setJournal((j) => (j ? j.map((x) => (x.id === id ? res.decision : x)) : j));
    setGraphVersion((v) => v + 1);
    await refreshMeta();
    return res.effect;
  };

  const resetDemo = async () => {
    try {
      await api.reset();
      setJournal([]);
      setJournalSel(null);
      setGraphVersion((v) => v + 1);
      const m = await api.meta();
      setMeta(m);
      applyScenario(m.scenarios.find((s) => s.id === scenarioId) ?? m.scenarios[0]);
      setToast("Демо сброшено: журнал очищен, подтверждения аналитика отменены.");
    } catch (e) {
      setToast((e as Error).message);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const openGraph = (id: string) => {
    setGraphAccount(id);
    setTab("graph");
    window.scrollTo({ top: 0 });
  };

  if (metaError) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 p-6" role="alert">
        <h1 className="text-xl font-semibold">Toqta не может подключиться к сервису</h1>
        <p className="text-sm text-ink-2">{metaError}</p>
        <p className="text-sm text-ink-2">Запустите backend командой из README и повторите.</p>
        <button className="btn-primary self-start" onClick={loadMeta}>
          Повторить подключение
        </button>
      </main>
    );
  }
  if (!meta || !context) {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-ink-2" role="status">
        Загружаем модель и сценарии
      </main>
    );
  }

  const client = meta.clients.find((c) => c.id === clientId)!;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
            <div className="flex items-baseline gap-3">
              <h1 className="text-xl font-bold tracking-tight">Toqta</h1>
              <span className="hidden text-sm text-ink-2 md:inline">останавливает мошенника, а не клиента</span>
            </div>
            <nav aria-label="Разделы" className="order-3 w-full overflow-x-auto sm:order-none sm:w-auto">
              <div role="tablist" className="flex gap-1">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    role="tab"
                    id={`tab-${t.id}`}
                    aria-selected={tab === t.id}
                    aria-controls={`panel-${t.id}`}
                    onClick={() => setTab(t.id)}
                    className={`min-h-[44px] whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors ${
                      tab === t.id ? "bg-brand text-brand-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <button className="btn-quiet px-3" onClick={resetDemo}>
                Сбросить демо
              </button>
              <button
                className="btn-quiet w-11 px-0"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
                title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  {theme === "dark" ? (
                    <>
                      <circle cx="12" cy="12" r="4.5" />
                      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
                    </>
                  ) : (
                    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === "transfer" && (
              <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,400px)_minmax(0,1fr)] lg:items-start">
                <aside className="order-3 lg:order-1">
                  <ScenarioPanel
                    meta={meta}
                    scenarioId={scenarioId}
                    edited={edited}
                    clientId={clientId}
                    hour={hour}
                    context={context}
                    onScenario={(s) => {
                      applyScenario(s);
                      if (window.matchMedia("(max-width: 1023px)").matches) {
                        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                        document.getElementById("phone")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
                      }
                    }}
                    onClient={(id) => {
                      setClientId(id);
                      markEdited();
                      setPhase("form");
                    }}
                    onHour={(h) => {
                      setHour(h);
                      markEdited();
                    }}
                    onContext={(patch) => {
                      setContext({ ...context, ...patch });
                      markEdited();
                    }}
                  />
                </aside>
                <section id="phone" className="order-1 scroll-mt-4 lg:order-2" aria-label="Телефон клиента">
                  <Phone
                    client={client}
                    recipients={meta.recipients}
                    recipientId={recipientId}
                    amount={amount}
                    hour={hour}
                    context={context}
                    thresholds={meta.thresholds}
                    phase={phase}
                    decision={decision}
                    sentNote={sentNote}
                    error={checkError}
                    onRecipient={(id) => {
                      setRecipientId(id);
                      markEdited();
                    }}
                    onAmount={(v) => {
                      setAmount(v);
                      markEdited();
                    }}
                    onSubmit={submit}
                    onAnswers={onAnswers}
                    onFinish={(outcome, note) => {
                      setSentNote(note ?? null);
                      setPhase(outcome);
                    }}
                    onNew={() => {
                      setPhase("form");
                      setSentNote(null);
                    }}
                  />
                </section>
                <section className="order-2 lg:order-3" aria-label="Решение для аналитика">
                  <AnalystPanel
                    meta={meta}
                    decision={decision}
                    loading={phase === "checking"}
                    onFeedback={(label) => (decision ? onFeedback(decision.id, label) : Promise.resolve(null))}
                    onOpenGraph={openGraph}
                  />
                </section>
              </div>
            )}
            {tab === "journal" && (
              <JournalView
                meta={meta}
                items={journal}
                error={journalError}
                selectedId={journalSel}
                onSelect={setJournalSel}
                onFeedback={onFeedback}
                onOpenGraph={openGraph}
                onRetry={refreshJournal}
              />
            )}
            {tab === "graph" && (
              <GraphView recipients={meta.recipients} accountId={graphAccount} onAccount={setGraphAccount} version={graphVersion} />
            )}
            {tab === "model" && <ModelView meta={meta} />}
          </div>
        </main>

        <footer className="mx-auto max-w-[1440px] px-4 pb-8 text-xs text-ink-2 sm:px-6">
          Прототип для ITU HACKATHON-2026. Не подключён к банковским системам; клиенты, счета и операции синтетические.
        </footer>

        {toast && (
          <div className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2 rounded-md bg-ink px-4 py-3 text-sm text-bg shadow-lg" role="status">
            {toast}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
