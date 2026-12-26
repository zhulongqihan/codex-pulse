import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { RefreshCw } from "lucide-react";
import { getLanguage } from "@/lib/languages";
import { useEffect, useRef, useState } from "react";
import { widgetRefreshEvent, type LocalRefresh } from "@/lib/tray-popover";

const labels = {
  zh: { action: "刷新统计", scope: "本机统计", none: "尚未刷新", busy: "刷新中", fresh: "刚刚刷新", pending: "新用量待刷新", failed: "刷新失败", retry: "重试", ago: "{n} 分钟未刷新", late: "待刷新", last: "上次成功" },
  "zh-Hant": { action: "重新整理統計", scope: "本機統計", none: "尚未更新", busy: "更新中", fresh: "剛剛更新", pending: "新用量待更新", failed: "更新失敗", retry: "重試", ago: "{n} 分鐘未更新", late: "待更新", last: "上次成功" },
  en: { action: "Refresh stats", scope: "Local stats", none: "Not refreshed", busy: "Refreshing", fresh: "Just now", pending: "New usage", failed: "Refresh failed", retry: "Retry", ago: "{n}m ago", late: "Update due", last: "Last success" },
  de: { action: "Aktualisieren", scope: "Lokale Statistik", none: "Noch offen", busy: "Lädt…", fresh: "Gerade eben", pending: "Neue Nutzung", failed: "Fehlgeschlagen", retry: "Erneut", ago: "Vor {n} Min.", late: "Ausstehend", last: "Letzter Erfolg" },
  ja: { action: "統計を更新", scope: "ローカル統計", none: "未更新", busy: "更新中", fresh: "更新済み", pending: "新しい使用量あり", failed: "更新失敗", retry: "再試行", ago: "{n} 分前に更新", late: "更新待ち", last: "前回の成功" },
  ko: { action: "통계 새로고침", scope: "로컬 통계", none: "아직 갱신 안 됨", busy: "갱신 중", fresh: "방금 갱신", pending: "새 사용량 있음", failed: "갱신 실패", retry: "다시 시도", ago: "{n}분 전", late: "갱신 필요", last: "마지막 성공" },
};

export function localRefreshReading(language: string, state: LocalRefresh | undefined, usageAt: number, now: number) {
  const copy = labels[getLanguage(language)];
  const success = state?.success;
  const age = success && Number.isFinite(success.completedAt) && success.completedAt <= now + 5000
    ? Math.max(0, Math.floor((now - success.completedAt) / 60_000)) : null;
  const pending = success && usageAt > success.through && usageAt <= now;
  const due = age != null && state && age >= state.intervalMinutes;
  const time = age == null || !success ? null : new Date(success.completedAt);
  const short = time?.toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit", hour12: false });
  const status = state?.busy ? copy.busy : state?.failed ? copy.failed
    : age == null ? copy.none : pending ? copy.pending : due ? copy.late
    : age ? copy.ago.replace("{n}", String(age)) : copy.fresh;
  const last = time ? copy.last + " " + time.toLocaleString(language) : copy.none;
  return {
    status, last, short, scope: copy.scope,
    action: state?.failed && !state.busy ? copy.retry : copy.action,
    attention: !state?.busy && (age == null || !!pending || !!due || !!state?.failed),
  };
}

type Props = {
  language: string;
  state?: LocalRefresh;
  usageAt: number;
  failed: boolean;
  visible: boolean;
  compact?: boolean;
};

export function WidgetRefresh({ language, state, failed, usageAt, visible, compact }: Props) {
  const [clock, setClock] = useState(Date.now);
  const [waiting, setWaiting] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [demoSuccess, setDemoSuccess] = useState<LocalRefresh["success"]>(null);
  const lock = useRef(false);
  const previous = useRef(state);
  const demo = !isTauri() && document.documentElement.dataset.demo === "true";
  const busy = waiting || !!state?.busy;

  useEffect(() => {
    if (!visible && !demo) return;
    const tick = () => setClock(Date.now());
    tick();
    const timer = window.setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [visible, demo, usageAt, state?.success?.completedAt, demoSuccess?.completedAt]);
  useEffect(() => {
    // Sending an event alone is not evidence that any files were read.
    const advanced = state?.success?.through !== previous.current?.success?.through;
    const newFailure = state?.failed && !previous.current?.failed;
    previous.current = state;
    if (state?.busy || advanced || newFailure) {
      lock.current = false;
      setWaiting(false);
      setSendFailed(false);
    }
  }, [state]);
  useEffect(() => {
    if (!waiting) return;
    const timeout = setTimeout(() => {
      lock.current = false;
      setWaiting(false);
      setSendFailed(true);
    }, 12_000);
    return () => clearTimeout(timeout);
  }, [waiting]);

  const refresh = async () => {
    if (busy || lock.current) return;
    lock.current = true;
    setSendFailed(false);
    setWaiting(true);
    try {
      if (demo) {
        const scan = await invoke<{ scannedAt: string }>("scan_usage");
        setDemoSuccess({ through: Date.parse(scan.scannedAt), completedAt: Date.now() });
        lock.current = false;
        setWaiting(false);
      } else {
        await emit(widgetRefreshEvent);
      }
    } catch {
      lock.current = false;
      setWaiting(false);
      setSendFailed(true);
    }
  };

  const reading = localRefreshReading(language, {
    busy, failed: sendFailed || failed || !!state?.failed,
    success: demoSuccess ?? state?.success ?? null,
    intervalMinutes: state?.intervalMinutes ?? 5,
  }, usageAt, clock);
  const title = [reading.scope, reading.status, reading.short && reading.last].filter(Boolean).join(" · ");
  return <div className="widget-refresh" data-attention={reading.attention} data-testid="widget-refresh">
    <span role="status" aria-live="polite" aria-atomic="true" title={title}>
      <span className="sr-only">{reading.scope} </span>{reading.status}
      {!compact && reading.short && <span className="widget-refresh-time"> · {reading.short}</span>}
    </span>
    <button type="button" onClick={() => void refresh()} aria-busy={busy} disabled={busy}
      aria-label={reading.action + " · " + reading.scope} title={reading.action + " · " + title}>
      <RefreshCw size={13} aria-hidden="true"/>{reading.action}
    </button>
  </div>;
}
