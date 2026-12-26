import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { monitorKey, preference } from "@/hooks/use-model-monitor";
import { inspectTurn, type MonitorSnapshot } from "@/lib/model-monitor";
import { pulseWidgetAction } from "@/lib/pulse-appearance";

/** Reuse observations the visible monitor already reads. Never poll just for a reminder. */
export function latestUsageAt(snapshot: MonitorSnapshot | null): number {
  let latest = 0;
  for (const thread of snapshot?.threads ?? []) {
    for (const turn of thread.turns) {
      for (const observation of turn.usage) {
        const at = Date.parse(observation.at ?? "");
        if (Number.isFinite(at) && at > latest) latest = at;
      }
    }
  }
  return latest;
}

export function useWidgetModel(visible: boolean, language: string, onFailure: () => void,
  showMain: () => Promise<void> = () => pulseWidgetAction("showMain"),
  onUsage?: (time: number) => void) {
  const [prefs, setPrefs] = useState(preference);
  const [snapshot, setSnapshot] = useState<MonitorSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const demo = document.documentElement.dataset.demo === "true" && !isTauri();
  const active = (visible || demo) && prefs.enabled && prefs.widget;
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === monitorKey) setPrefs(preference()); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (!active) { setSnapshot(null); setFailed(false); return; }
    let stopped = false, timer = 0;
    const read = async () => {
      try {
        const data = await invoke<MonitorSnapshot | null>("read_model_monitor", { enabled: true, refresh: false });
        if (!stopped) { setSnapshot(data); setFailed(false); }
      } catch { if (!stopped) setFailed(true); }
      if (!stopped) timer = window.setTimeout(read, 10000);
    };
    void read();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [active, prefs.pinned]);
  useEffect(() => {
    if (onUsage) onUsage(active && !failed ? latestUsageAt(snapshot) : 0);
  }, [active, failed, onUsage, snapshot]);
  if (!active) return null;
  const thread = prefs.pinned ? snapshot?.threads.find(t => t.key === prefs.pinned) : snapshot?.threads[0];
  const turn = thread?.turns[0];
  const reading = turn?.context ?? turn?.usage.at(-1);
  const zh = language.startsWith("zh");
  const label = failed ? (zh ? "读取失败" : "Read failed") : !snapshot ? (zh ? "读取中…" : "Loading…")
    : !thread && prefs.pinned ? (zh ? "所选会话不在近期列表" : "Thread unavailable")
    : reading?.model ?? (zh ? "暂无型号" : "No model ID");
  const role = thread?.role === "child" ? (zh ? "子代理" : "Child") : thread?.role === "main" ? (zh ? "主代理" : "Main") : "Codex";
  const verdict = turn && inspectTurn(turn).verdict;
  const marker = verdict === "different" ? "△ " : verdict === "routed" ? "⇄ " : "";
  const effort = failed ? null : reading?.effort;
  const at = reading?.at;
  const date = at ? new Date(at) : null;
  const stamp = date?.toLocaleString() ?? "";
  const when = date && (date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", hour12:false })
    : date.toLocaleDateString([], { month: "numeric", day: "numeric" }));
  const description = [zh ? "跟踪此会话并查看依据" : "Track this thread and inspect evidence", role, thread?.thread, label, effort, stamp,
    reading && (turn?.context ? "turn_context" : "token_usage_record")].filter(Boolean).join(" · ");
  async function open() {
    try {
      if (demo) {
        sessionStorage.setItem("pulse-demo-companion-action", "model");
        location.hash = ""; location.reload(); return;
      }
      await showMain();
      await emit("pulse-open-model", { thread: thread?.key ?? prefs.pinned, turn: turn?.key ?? "" });
    } catch { onFailure(); }
  }
  return <button type="button" className="widget-model" data-testid="widget-model" title={description} aria-label={description} onClick={() => void open()}>
    <span>{marker}{label}</span>{effort && <b>{effort}</b>}
    <small>{role}{when && !failed ? " · " + when : ""}</small>
  </button>;
}
