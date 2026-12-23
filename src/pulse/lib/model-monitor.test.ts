import { describe, expect, it } from "vitest";
import {
  compareModels, freshAlerts, inspectTurn, monitorReport, parseReceipt,
  type LiveTurn, type MonitorSnapshot,
} from "./model-monitor";

const start = "2026-02-01T00:00:00Z", at = "2026-02-01T00:00:05Z", end = "2026-02-01T00:00:10Z";
const reading = (model: string) => ({ model, effort: "high", at });
const turn = (usage = "new-model"): LiveTurn => ({
  key: "private-turn", context: reading("new-model"), settings: reading("prior-setting"),
  previous: null, at, usage: [reading(usage)], usageCount: 1, missingModels: 0, partial: false, routes: [],
});
const snap = (item: LiveTurn, checkedAt = end): MonitorSnapshot => ({
  checkedAt, source: "test", unreadable: 0,
  threads: [{ key: "private-file", thread: "private-thread", window: "private-window",
    role: "child", parent: "private-parent", partial: false, turns: [item] }],
});

describe("local evidence boundaries", () => {
  it("uses exact IDs without a model list and keeps a switch separate from a conflict", () => {
    expect(inspectTurn(turn(), { ...turn(), context: reading("last-model") })).toMatchObject({
      verdict: "consistent", switched: true, alertable: false,
    });
    expect(inspectTurn({ ...turn(), previous: reading("last-model") }).switched).toBe(true);
    expect(inspectTurn(turn("lower")).verdict).toBe("different");
    expect(inspectTurn({ ...turn(), usage: [reading("other"), reading("new-model")] }).verdict).toBe("different");
    expect(inspectTurn({ ...turn(), context: null }).verdict).toBe("limited");
    expect(inspectTurn({ ...turn(), missingModels: 1 }).verdict).toBe("limited");
    expect(inspectTurn({ ...turn(), partial: true }).verdict).toBe("limited");
  });
  it("treats a route as explicit evidence, suppresses aliases, and never ranks model names", () => {
    expect(inspectTurn({ ...turn("other"), routes: [["new-model", reading("other")]] }))
      .toMatchObject({ verdict: "routed", alertable: false });
    expect(compareModels("m-1.2", "m-1-2-2026-01-01")).toBe("alias");
    expect(compareModels("m-1", "m-1-20260101")).toBe("alias");
    expect(compareModels("m-1", "m-2")).toBe("different");
    expect(compareModels("new-auto-thinking", "lite")).toBe("auto");
    expect(compareModels(undefined, "lite")).toBe("limited");
  });
  it("alerts only for newly observed, comparable conflicts within the same source", () => {
    const prior = snap(turn(), start), next = snap(turn("other"));
    expect(freshAlerts(prior, next)).toHaveLength(1);
    expect(freshAlerts(null, next)).toEqual([]);
    expect(freshAlerts(next, next)).toEqual([]);
    expect(freshAlerts(prior, { ...next, source: "changed" })).toEqual([]);
    expect(freshAlerts(prior, { ...next, unreadable: 1 })).toEqual([]);
    expect(freshAlerts(snap(turn(), end), next)).toEqual([]);
    expect(freshAlerts(prior, snap({ ...turn("other"), partial: true }))).toEqual([]);
    expect(freshAlerts(prior, snap(turn("auto")))).toEqual([]);
    expect(freshAlerts(prior, snap(turn("new-model-20261102")))).toEqual([]);
    expect(freshAlerts(prior, snap({ ...turn(), previous: reading("old") }))).toEqual([]);
    const pending = snap({ ...turn(), usage: [], usageCount: 0 }, end);
    expect(freshAlerts(pending, { ...next, unreadable: 1 })).toHaveLength(1);
    expect(freshAlerts(prior, { ...next, threads: [...next.threads, { ...next.threads[0], key: "peer" }] })).toHaveLength(2);
  });
  it("omits file, thread, parent, turn and context identifiers from clipboard reports", () => {
    const snapshot = snap(turn());
    const report = monitorReport(snapshot.threads[0], snapshot.checkedAt);
    expect(report).not.toContain("private");
    expect(JSON.parse(report).turns[0].verdict).toBe("consistent");
  });
});

describe("voluntary receipt inspection", () => {
  it("does not treat model_slug or system_fingerprint as a final model", () => {
    expect(parseReceipt('{"model_slug":"hop"}', "chosen", "")).toMatchObject({verdict:"limited", intermediate:"hop"});
    expect(parseReceipt('{"system_fingerprint":"x","model":"text"}', "", "")).toBeNull();
    expect(parseReceipt('{"message":{"model":"text"}}', "", "")).toBeNull();
    expect(parseReceipt("not JSON", "", "")).toBeNull();
  });
  it("compares reported metadata with the request and keeps the picker separate", () => {
    const result = parseReceipt('{"metadata":{"default_model_slug":"choice","requested_model_slug":"auto","resolved_model_slug":"final","content":"private"}}', "", "");
    expect(result).toMatchObject({selected:"choice",requested:"auto",reported:"final",verdict:"auto"});
    expect(JSON.stringify(result)).not.toContain("private");
    expect(parseReceipt('{"type":"response.completed","response":{"object":"response","model":"final"}}', "choice", "final"))
      .toMatchObject({origin:"Responses",verdict:"consistent",selected:"choice"});
  });
});
