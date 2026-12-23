import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { freshAlerts, type MonitorSnapshot } from "@/lib/model-monitor";

export const monitorKey = "codexpulse.model-monitor.v1";
export function preference() {
  try {
    const saved = JSON.parse(localStorage.getItem(monitorKey) ?? "{}");
    return { enabled: saved.enabled !== false, alerts: saved.alerts === true, widget: saved.widget !== false,
      pinned: typeof saved.pinned === "string" ? saved.pinned : "" };
  } catch { return { enabled: true, alerts: false, widget: true, pinned: "" }; }
}

export function useModelMonitor(source: string | undefined, visible: boolean) {
  const [prefs, setPrefs] = useState(preference);
  const [active, setActive] = useState(false);
  const [snapshot, setSnapshot] = useState<MonitorSnapshot | null>(null);
  const [failure, setFailure] = useState(false);
  const [savingFailed, setSavingFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alert, setAlert] = useState<{thread: string; turn: string} | null>(null);
  const [jump, setJump] = useState<typeof alert>(null);
  const [refresh, setRefresh] = useState(0);
  const previous = useRef<MonitorSnapshot | null>(null);
  const configure = (changes: Partial<typeof prefs>) => {
    const next = { ...prefs, ...changes };
    setPrefs(next);
    setAlert(null);
    if (prefs.alerts !== next.alerts || prefs.enabled !== next.enabled) previous.current = null;
    try { localStorage.setItem(monitorKey, JSON.stringify(next)); setSavingFailed(false); }
    catch { setSavingFailed(true); }
    if (!next.enabled) {
      setSnapshot(null);
      setJump(null);
      setFailure(false);
      void invoke("read_model_monitor", { enabled: false, refresh: false }).catch(() => {});
    }
  };
  useEffect(() => {
    previous.current = null;
    setSnapshot(null);
    setAlert(null);
    setJump(null);
  }, [source]);
  const foreground = visible && active;
  const running = prefs.enabled && (foreground || prefs.alerts);
  useEffect(() => {
    if (!running) return;
    let stale = false;
    let timer: number | undefined;
    const read = async (manual = false) => {
      if (manual) setLoading(true);
      try {
        const value = await invoke<MonitorSnapshot | null>("read_model_monitor", { enabled: true, refresh: manual });
        if (stale || !value) return;
        if (prefs.alerts) {
          if (previous.current?.source !== value.source) setAlert(null);
          const found = freshAlerts(previous.current, value);
          if (found.length) setAlert(found[0]);
        }
        previous.current = value;
        setSnapshot(value);
        setFailure(false);
      } catch {
        if (!stale) setFailure(true);
      } finally {
        if (!stale) {
          setLoading(false);
          timer = window.setTimeout(() => void read(), foreground ? 10000 : 30000);
        }
      }
    };
    void read(true);
    return () => { stale = true; window.clearTimeout(timer); };
  }, [running, foreground, source, prefs.alerts, refresh]);
  const clearJump = useCallback(() => setJump(null), []);
  return { prefs, configure, setActive, snapshot, failure, savingFailed, loading, alert,
    openFromWidget: setJump,
    dismiss: () => setAlert(null),
    reveal: () => { setJump(alert); setAlert(null); },
    jump, clearJump, refresh: () => setRefresh(v => v + 1) };
}

export type MonitorControl = ReturnType<typeof useModelMonitor>;
