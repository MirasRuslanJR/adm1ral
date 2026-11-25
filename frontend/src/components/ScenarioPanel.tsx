import type { ReactNode } from "react";
import type { ClientCard, Meta, Scenario, SessionContext } from "../api";
import { hourLabel, LEVEL_STYLE, LEVEL_TEXT, money } from "../format";

interface Props {
  meta: Meta;
  scenarioId: string | null;
  edited: boolean;
  clientId: string;
  hour: number;
  context: SessionContext;
  onScenario: (s: Scenario) => void;
  onClient: (id: string) => void;
  onHour: (h: number) => void;
  onContext: (patch: Partial<SessionContext>) => void;
}

export function ScenarioPanel(p: Props) {
  const client = p.meta.clients.find((c) => c.id === p.clientId) as ClientCard;
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="sc-title">
        <h2 id="sc-title" className="mb-2 text-sm font-semibold">
          Демо-сценарии
        </h2>
        <ol className="flex flex-col gap-1.5">
          {p.meta.scenarios.map((s, i) => {
            const active = s.id === p.scenarioId;
            return (
              <li key={s.id}>
                <button
                  onClick={() => p.onScenario(s)}
                  aria-pressed={active}
                  className={`flex min-h-[44px] w-full items-start gap-3 rounded-md border px-3 py-2 text-left transition-colors ${
                    active ? "border-brand bg-surface" : "border-transparent hover:border-line hover:bg-surface"
                  }`}
                >
                  <span className="num mt-0.5 text-xs text-ink-2">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-snug">{s.title}</span>
                    <span className={`mt-0.5 block text-xs ${LEVEL_STYLE[s.expected].text}`}>
                      ожидаем: {LEVEL_TEXT[s.expected]}
                      {s.expected_after_confirmation && ` → ${LEVEL_TEXT[s.expected_after_confirmation]} после подтверждения`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {p.scenarioId && (
          <p className="mt-3 rounded-md bg-surface p-3 text-sm leading-relaxed text-ink-2">
            {p.meta.scenarios.find((s) => s.id === p.scenarioId)?.story}
            {p.edited && <span className="mt-2 block font-medium text-ink">Параметры изменены вручную.</span>}
          </p>
        )}
      </section>

      <section aria-labelledby="ctx-title" className="flex flex-col gap-3">
        <div>
          <h2 id="ctx-title" className="text-sm font-semibold">
            Сигналы сессии
          </h2>
          <p className="text-xs text-ink-2">В реальном приложении их передаёт SDK мобильного банка. Здесь их можно менять вручную.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="client" className="label">
              Клиент
            </label>
            <select id="client" className="field" value={p.clientId} onChange={(e) => p.onClient(e.target.value)}>
              {p.meta.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.age}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="hour" className="label">
              Время операции
            </label>
            <select id="hour" className="field num" value={p.hour} onChange={(e) => p.onHour(Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="text-xs leading-relaxed text-ink-2">
          {client.note}. Обычный перевод около {money(client.median_amount)}, активна с {hourLabel(client.hours[0])} до {hourLabel(client.hours[1])}.
        </div>

        <Group title="Звонок">
          <Toggle id="call_active" label="Идёт телефонный звонок" checked={p.context.call_active} onChange={(v) => p.onContext({ call_active: v })} />
          <Toggle
            id="call_unknown_number"
            label="Номер не из контактов"
            checked={p.context.call_unknown_number}
            disabled={!p.context.call_active}
            onChange={(v) => p.onContext({ call_unknown_number: v })}
          />
          <Toggle
            id="session_started_during_call"
            label="Приложение открыто во время звонка"
            checked={p.context.session_started_during_call}
            disabled={!p.context.call_active}
            onChange={(v) => p.onContext({ session_started_during_call: v })}
          />
          <NumberField
            id="call_duration_min"
            label="Длительность звонка, мин"
            value={p.context.call_duration_min}
            disabled={!p.context.call_active}
            onChange={(v) => p.onContext({ call_duration_min: v })}
          />
        </Group>
        <Group title="Устройство и доступ">
          <Toggle id="remote_access_app" label="Приложение удалённого доступа" checked={p.context.remote_access_app} onChange={(v) => p.onContext({ remote_access_app: v })} />
          <Toggle id="new_device" label="Новое устройство" checked={p.context.new_device} onChange={(v) => p.onContext({ new_device: v })} />
          <Toggle
            id="credentials_changed_24h"
            label="Пароль менялся за 24 часа"
            checked={p.context.credentials_changed_24h}
            onChange={(v) => p.onContext({ credentials_changed_24h: v })}
          />
        </Group>
        <Group title="Поведение и получатель">
          <Toggle id="paste_recipient" label="Реквизиты вставлены из буфера" checked={p.context.paste_recipient} onChange={(v) => p.onContext({ paste_recipient: v })} />
          <Toggle id="name_mismatch" label="Имя владельца не совпадает" checked={p.context.name_mismatch} onChange={(v) => p.onContext({ name_mismatch: v })} />
          <NumberField
            id="confirm_hesitation_sec"
            label="Пауза перед подтверждением, сек"
            value={p.context.confirm_hesitation_sec}
            onChange={(v) => p.onContext({ confirm_hesitation_sec: v })}
          />
          <NumberField
            id="session_duration_sec"
            label="Длительность сессии, сек"
            value={p.context.session_duration_sec}
            min={1}
            onChange={(v) => p.onContext({ session_duration_sec: v })}
          />
        </Group>
      </section>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-md border border-line bg-surface p-3">
      <legend className="px-1 text-xs font-semibold text-ink-2">{title}</legend>
      <div className="flex flex-col gap-1">{children}</div>
    </fieldset>
  );
}

function Toggle({ id, label, checked, disabled, onChange }: { id: string; label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className={`flex min-h-[40px] items-center justify-between gap-3 text-sm ${disabled ? "opacity-50" : ""}`}>
      <span>{label}</span>
      <span className="relative inline-flex">
        <input
          id={id}
          type="checkbox"
          role="switch"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          aria-hidden="true"
          className="h-6 w-10 rounded-full bg-line transition-colors peer-checked:bg-brand peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-4"
        />
      </span>
    </label>
  );
}

function NumberField({
  id,
  label,
  value,
  disabled,
  min = 0,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  disabled?: boolean;
  min?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className={`flex min-h-[44px] items-center justify-between gap-3 ${disabled ? "opacity-50" : ""}`}>
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        className="field num w-24 text-right"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Math.max(min, Number(e.target.value) || min))}
      />
    </div>
  );
}
