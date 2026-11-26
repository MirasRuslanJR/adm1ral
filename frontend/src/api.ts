export type Level = "allow" | "warn" | "hold" | "block";

export interface SessionContext {
  call_active: boolean;
  call_unknown_number: boolean;
  call_duration_min: number;
  session_started_during_call: boolean;
  remote_access_app: boolean;
  new_device: boolean;
  credentials_changed_24h: boolean;
  paste_recipient: boolean;
  confirm_hesitation_sec: number;
  session_duration_sec: number;
  name_mismatch: boolean;
}

export interface Scenario {
  id: string;
  title: string;
  story: string;
  expected: Level;
  expected_after_confirmation?: Level;
  client_id: string;
  recipient_id: string;
  amount: number;
  hour: number;
  context: SessionContext;
}

export interface ClientCard {
  id: string;
  name: string;
  age: number;
  note: string;
  balance: number;
  median_amount: number;
  hours: [number, number];
  known: string[];
}

export interface RecipientCard {
  id: string;
  name: string;
  masked: string;
  hint?: string | null;
  age_days: number;
  unique_senders_7d: number;
  passthrough: number;
  network_risk: number;
  confirmed: boolean;
}

export interface Meta {
  clients: ClientCard[];
  recipients: RecipientCard[];
  scenarios: Scenario[];
  thresholds: { warn: number; hold: number; block: number };
  levels: Record<Level, string>;
  groups: { key: string; label: string }[];
  classes: { key: string; label: string; short: string }[];
  cooling_off_min: number;
}

export interface Question {
  id: string;
  text: string;
  options: { id: string; text: string }[];
}

export interface Intervention {
  level: Level;
  typology: string;
  title: string;
  body: string;
  checks?: string[];
  questions?: Question[];
  cooling_off_min?: number;
}

export interface Effect {
  label: "fraud" | "legit";
  text: string;
  affected_accounts?: number;
  top_affected?: { id: string; label: string; before: number; after: number }[];
}

export interface Decision {
  id: string;
  created_at: string;
  scenario_id: string | null;
  client: ClientCard;
  recipient: RecipientCard;
  amount: number;
  hour: number;
  risk: number;
  base_risk: number;
  model_level: Level;
  level: Level;
  level_label: string;
  typology: { key: string; label: string; short: string; share: number };
  class_probs: { key: string; label: string; p: number }[];
  contributions: { group: string; label: string; value: number }[];
  signals: { group: string; text: string; strong: boolean }[];
  guardrails: { id: string; text: string; min_level: Level }[];
  intervention: Intervention | null;
  analyst_note: string | null;
  features: Record<string, number>;
  answers: Record<string, string> | null;
  escalated_by: string[];
  feedback: Effect | null;
  latency_ms: number;
}

export interface GraphNode {
  id: string;
  label: string;
  masked: string;
  x: number;
  y: number;
  is_center: boolean;
  confirmed: boolean;
  risk: number;
  age_days: number;
  unique_senders_7d: number;
  passthrough: number;
  is_broker: boolean;
}

export interface GraphData {
  center: string;
  nodes: GraphNode[];
  edges: { source: string; target: string; kind: "transfer" | "device"; amount: number; count: number }[];
}

export interface ThresholdMetrics {
  threshold: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  fnr: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision_at_prevalence: Record<string, number>;
}

export interface ModelMetrics {
  dataset: {
    rows: number;
    train_rows: number;
    test_rows: number;
    fraud_share: number;
    class_counts: Record<string, number>;
    test_clients: number;
    seed: number;
    split: string;
  };
  model: { roc_auc: number; pr_auc: number; recall_at_1pct_fpr: number };
  transaction_only: { features: string[]; roc_auc: number; pr_auc: number; recall_at_1pct_fpr: number };
  rules: { description: string; precision: number; recall: number; fpr: number; model_recall_at_same_fpr: number };
  thresholds: Record<"warn" | "hold" | "block", ThresholdMetrics>;
  typology: { labels: string[]; accuracy: number; macro_f1: number; confusion: number[][] };
  curves: Record<"roc_model" | "roc_transaction_only" | "pr_model" | "pr_transaction_only", [number, number][]>;
  ablation: {
    key: string;
    label: string;
    roc_auc: number;
    pr_auc: number;
    recall_at_1pct_fpr: number;
    typology_accuracy: number;
    typology_macro_f1: number;
    takeover_recognized: number;
  }[];
  group_importance: { group: string; label: string; value: number }[];
  params: Record<string, number>;
  n_iter: number;
  train_seconds: number;
}

export interface AssessPayload {
  client_id: string;
  recipient_id: string;
  amount: number;
  hour: number;
  context: SessionContext;
  scenario_id?: string | null;
  dry_run?: boolean;
}

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...init });
  } catch {
    throw new ApiError("Сервис проверки недоступен. Запущен ли backend на порту 8000?");
  }
  if (!res.ok) {
    let detail = `Ошибка ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
      else if (Array.isArray(body.detail)) detail = "Проверьте поля формы: сумма должна быть больше нуля.";
    } catch {
      /* тело ответа не JSON */
    }
    throw new ApiError(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  meta: () => request<Meta>("/api/meta"),
  assess: (p: AssessPayload) => request<Decision>("/api/assess", { method: "POST", body: JSON.stringify(p) }),
  answer: (id: string, answers: Record<string, string>) =>
    request<Decision>(`/api/decisions/${id}/answers`, { method: "POST", body: JSON.stringify({ answers }) }),
  feedback: (id: string, label: "fraud" | "legit") =>
    request<{ decision: Decision; effect: Effect }>(`/api/decisions/${id}/feedback`, {
      method: "POST",
      body: JSON.stringify({ label }),
    }),
  decisions: () => request<Decision[]>("/api/decisions"),
  graph: (id: string) => request<GraphData>(`/api/graph/${id}`),
  model: () => request<ModelMetrics>("/api/model"),
  reset: () => request<{ status: string }>("/api/reset", { method: "POST" }),
};
