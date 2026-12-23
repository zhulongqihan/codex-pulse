export type Observation = { model: string; effort: string | null; at: string | null };
export type ModelEvidence = {
  at: string | null;
  settings: Observation | null;
  context: Observation | null;
  previous: Observation | null;
  routes: [string, Observation][];
  usage: Observation[];
  usageCount: number;
  missingModels: number;
  partial: boolean;
};
export type LiveTurn = ModelEvidence & { key: string };
export type ModelThread = {
  key: string;
  thread: string | null;
  parent: string | null;
  window: string | null;
  role: "main" | "child" | "unknown";
  turns: LiveTurn[];
  partial: boolean;
};
export type MonitorSnapshot = {
  source: string;
  checkedAt: string;
  unreadable: number;
  threads: ModelThread[];
};
export type Verdict = "routed" | "different" | "consistent" | "limited" | "alias" | "auto";

function auto(model: string) {
  return /(?:^|[-_:/])(?:auto|router|default|latest|automatic)(?:$|[-_:/])/i.test(model);
}

// Never infer that variants, providers or dates are interchangeable. Even a
// versioned snapshot of the same slug is a reason to check the mapping.
export function compareModels(a?: string, b?: string): Verdict {
  if (!a || !b) return "limited";
  if (auto(a) || auto(b)) return "auto";
  if (a === b) return "consistent";
  const family = (model: string) => model.toLowerCase().replace(/^openai\//, "")
    .replace(/[-_:](?:\d{4}-\d\d-\d\d|\d{8})$/, "").replace(/[._]/g, "-");
  return family(a) === family(b) ? "alias" : "different";
}

export function inspectTurn(turn: ModelEvidence, preceding?: ModelEvidence) {
  const before = turn.previous ?? preceding?.context;
  const change = compareModels(before?.model, turn.context?.model);
  const switched = change === "different";
  const identifiers = [...new Set(turn.usage.map(s => s.model))];
  const comparisons = identifiers.map(model => compareModels(turn.context?.model, model));
  const verdict: Verdict = turn.routes.length ? "routed"
    : comparisons.includes("different") ? "different"
    : comparisons.includes("auto") ? "auto"
    : comparisons.includes("alias") ? "alias"
    : !comparisons.length || comparisons.includes("limited") || turn.missingModels || turn.partial ? "limited"
    : "consistent";
  // A named variant can be an alias. No alarm based on settings alone, a
  // change of context between turns, a truncated sample or a routing event.
  const alertable = verdict === "different" && !turn.partial && !turn.missingModels
    && !comparisons.includes("auto") && !comparisons.includes("alias")
    && !identifiers.some(id => id === turn.previous?.model);
  const settingsDiffer = compareModels(turn.settings?.model, turn.context?.model) === "different"
    || !!(turn.settings?.effort && turn.context?.effort && turn.settings.effort !== turn.context.effort);
  return { verdict, before, switched, identifiers, alertable, settingsDiffer };
}

export function monitorReport(thread: ModelThread, checkedAt: string) {
  return JSON.stringify({
    format: "codex-pulse-model-observations-v1", checkedAt,
    source: "Codex local rollouts", partial: thread.partial, role: thread.role,
    limits: "Local identifiers only. No independent proof of backend weights, picker choice or downgrade.",
    turns: thread.turns.map(({ key: _key, ...turn }) => {
      const { verdict, switched } = inspectTurn(turn);
      return { ...turn, verdict, switched };
    }),
  }, null, 2);
}

export type Receipt = {
  origin: "ChatGPT" | "Responses";
  selected?: string;
  requested?: string;
  reported?: string;
  intermediate?: string;
  timestamp?: string;
  verdict: Verdict;
};

// Only user-provided, allowlisted metadata from a single response. No
// recursive search through message content, request headers or conversations.
export function parseReceipt(raw: string, selected: string, requested: string): Receipt | null {
  if (!raw.trim() || raw.length > 8192) return null;
  const slug = (s: unknown) => typeof s === "string" && /^[\w.:-]+(?:\/[\w.:-]+)?$/.test(s) && s.length <= 128 ? s : undefined;
  try {
    const parsed = JSON.parse(raw);
    const obj = parsed?.type === "response.completed" ? parsed.response : parsed;
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    const api = obj.object === "response";
    const meta = api ? obj : obj.metadata ?? obj;
    const picked = slug(selected.trim()) ?? (!api ? slug(meta.default_model_slug) : undefined);
    const sent = slug(requested.trim()) ?? (!api ? slug(meta.requested_model_slug) : undefined);
    const reported = api ? slug(meta.model) : slug(meta.resolved_model_slug);
    const intermediate = !api ? slug(meta.model_slug) : undefined;
    if (!reported && !intermediate) return null;
    const seconds = api ? obj.created_at : obj.create_time;
    const timestamp = typeof seconds === "number" && seconds > 0 && seconds < 1e11 ? new Date(seconds * 1000).toISOString() : undefined;
    return { origin: api ? "Responses" : "ChatGPT", selected: picked, requested: sent, reported, intermediate, timestamp,
      verdict: compareModels(sent ?? picked, reported) };
  } catch {
    return null;
  }
}

export function freshAlerts(previous: MonitorSnapshot | null, next: MonitorSnapshot) {
  if (!previous || previous.source !== next.source) return [];
  return next.threads.flatMap(thread => thread.turns.flatMap(turn => {
    if (!inspectTurn(turn).alertable) return [];
    const old = previous.threads.find(t => t.key === thread.key)?.turns.find(t => t.key === turn.key);
    if (old && inspectTurn(old).alertable) return [];
    const time = turn.usage.find(s => compareModels(turn.context?.model, s.model) === "different")?.at;
    // An append can reach disk after its timestamp. Accept a new sample in
    // an already observed turn, but don't alert on newly indexed old files.
    const appended = old && turn.usageCount > old.usageCount;
    if (next.unreadable && !appended) return [];
    if (!time || !Number.isFinite(Date.parse(time)) || Date.parse(time) > Date.parse(next.checkedAt)) return [];
    if (!appended && Date.parse(time) <= Date.parse(previous.checkedAt)) return [];
    return [{ thread: thread.key, turn: turn.key }];
  }));
}
