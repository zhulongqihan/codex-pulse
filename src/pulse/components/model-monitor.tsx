import { useEffect, useRef, useState } from "react";
import { Check, Copy, RefreshCw, ArrowRightLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import {
  compareModels, inspectTurn, monitorReport, parseReceipt,
  type ModelEvidence, type ModelThread, type Observation, type Receipt, type Verdict,
} from "@/lib/model-monitor";
import type { MonitorControl } from "@/hooks/use-model-monitor";
import "./model-monitor.css";

function useLabels() {
  const { i18n } = useTranslation();
  const zh = (i18n?.resolvedLanguage ?? i18n?.language ?? "en").startsWith("zh");
  const t = (cn: string, en: string) => zh ? cn : en;
  const status: Record<Verdict, string> = {
    consistent: t("可用记录一致", "Available records agree"),
    different: t("模型标识不一致", "Model IDs differ"),
    limited: t("证据不足", "Limited evidence"),
    alias: t("需核对版本或别名", "Check version or alias"),
    auto: t("自动选择或别名", "Automatic selection or alias"),
    routed: t("有路由变更记录", "Reroute recorded"),
  };
  const time = (value?: string | null) => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString(zh ? "zh-CN" : "en-GB", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "—";
  return { t, status, time };
}

function Reading({ name, source, value, missing }: { name: string; source?: string; value?: Observation | null; missing?: string }) {
  const { time } = useLabels();
  return <div><dt>{name}{source && <small>{source}</small>}</dt><dd>
    {value ? <>{value.model}{value.effort && " · " + value.effort}<small>{time(value.at)}</small></> : missing ?? "—"}
  </dd></div>;
}

function Evidence({ turn }: { turn: ModelEvidence }) {
  const { t, time, status } = useLabels();
  const [selection, setSelection] = useState("");
  const [count, setCount] = useState(10);
  const { identifiers } = inspectTurn(turn);
  return <div className="model-evidence">
    <dl>
      <div><dt>{t("我选择的型号", "My selection")}<small>{t("手动核对，仅本轮", "Manual, this turn only")}</small></dt>
        <dd><input value={selection} onChange={e => setSelection(e.target.value)} aria-label={t("我选择的型号", "My selection")} maxLength={128} autoComplete="off" spellCheck={false} placeholder={t("输入型号 ID（可选）", "Optional model ID")}/>
          {selection.trim() && <small role="status">{t("与请求对比", "vs request")} · {status[compareModels(selection.trim(), turn.context?.model)]}</small>}</dd></div>
      <Reading name={t("线程设置", "Thread settings")} source="thread_settings_applied" value={turn.settings}/>
      <Reading name={t("本轮请求上下文", "Request context")} source="turn_context" value={turn.context}/>
      <Reading name={t("服务端回执", "Server receipt")} missing={t("本地未取得", "Unavailable locally")}/>
      {turn.routes.map(([from, to], i) => <Reading key={i} name={t("路由变更", "Reroute")} source="model_reroute" value={{ ...to, model: from + " → " + to.model }}/>)}
      <div><dt>{t("用量记录", "Usage records")}<small>token_usage_record</small></dt>
        <dd>{identifiers.join(" · ") || "—"}<small>{turn.usageCount} {t("条", "records")}{turn.missingModels > 0 && t("，缺少型号 ", ", missing model ") + turn.missingModels}</small></dd></div>
    </dl>
    {turn.usage.length > 0 && <details><summary>{t("逐次采样时间与型号", "Sampling times and IDs")}</summary>
      <ol>{turn.usage.slice(-count).reverse().map((s, i) => <li key={i}><time>{time(s.at)}</time> {s.model}</li>)}</ol>
      {turn.usage.length > count && <button type="button" onClick={() => setCount(n => n + 50)}>{t("再看更早记录", "Show earlier records")}</button>}</details>}
    {turn.partial && <p>{t("此轮记录不全，最多展示最近 64 条带型号的采样。可打开会话回放查看完整轮次。", "Partial turn with up to 64 recent samples. Open session replay for the full turn.")}</p>}
    <p>{t("线程设置不代表手动选择。用量字段记录采样时的选择，压缩时可能沿用轮初型号。差异需要复核，无法据此认定降级。", "Settings may be automatic. Usage records reflect sampling choices. Compaction may reuse the initial model. Differences cannot establish a downgrade.")}</p>
  </div>;
}

export function ReplayModel({ turn, previous }: { turn?: ModelEvidence; previous?: ModelEvidence }) {
  const { t, status } = useLabels();
  const [open, setOpen] = useState(false);
  if (!turn) return <p className="text-xs text-muted-foreground">{t("本轮缺少可核对的模型记录。", "No model evidence for this turn.")}</p>;
  const { verdict, switched, before } = inspectTurn(turn, previous);
  return <details className="replay-model" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{t("模型依据", "Model evidence")} · {switched && before?.model + " → "}{turn.context?.model ?? "—"} {turn.context?.effort} · {status[verdict]}</summary>
    {open && <Evidence turn={turn}/>}
  </details>;
}

function ReceiptCheck() {
  const { t, status, time } = useLabels();
  const [result, setResult] = useState<Receipt | null | false>(null);
  return <details className="monitor-receipt" onToggle={event => {
    if (!event.currentTarget.open) { setResult(null); event.currentTarget.querySelector("form")?.reset(); }
  }}>
    <summary>{t("手动核对 ChatGPT 或 API 回执", "Check ChatGPT or API metadata")}</summary>
    <p>{t("只粘贴一条已脱敏的响应元数据 JSON。不要粘贴正文、请求头或密钥。仅本地解析，无法验证回执来源。", "Paste one redacted response metadata object. Exclude content, headers and keys. Local parsing cannot verify provenance.")}</p>
    <form autoComplete="off" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      setResult(parseReceipt(String(data.get("receipt")), String(data.get("picked")), String(data.get("sent"))) ?? false);
      form.reset();
    }}>
      <input name="picked" aria-label={t("所选型号", "Picked model")} placeholder={t("所选型号（选填）", "Picked ID (optional)")} maxLength={128}/>
      <input name="sent" aria-label={t("请求型号", "Requested model")} placeholder={t("请求型号（选填）", "Requested ID (optional)")} maxLength={128}/>
      <textarea name="receipt" required maxLength={8192} rows={3} spellCheck={false} aria-label={t("响应元数据", "Response metadata")} placeholder={'{"resolved_model_slug":"…"}\n{"object":"response","model":"…"}'}/>
      <Button size="sm" variant="secondary" type="submit">{t("核对标识", "Compare IDs")}</Button>
      <Button type="reset" size="sm" variant="ghost" onClick={() => setResult(null)}>{t("清除", "Clear")}</Button>
    </form>
    {result === false && <p role="alert">{t("无法检测。需要 ChatGPT 的 model_slug 或 resolved_model_slug，或 Responses 回执的 object 和 model。", "Cannot inspect. Include ChatGPT model_slug or resolved_model_slug, or a Responses object with model.")}</p>}
    {result && <div className="model-evidence" role="status">
      <strong>{result.origin} · {status[result.verdict]}</strong>
      <dl>
        <div><dt>{t("选择 / 请求", "Picked / requested")}</dt><dd>{result.selected ?? "—"} / {result.requested ?? "—"}</dd></div>
        {result.intermediate && <div><dt>model_slug</dt><dd>{result.intermediate}</dd></div>}
        <div><dt>{result.origin === "ChatGPT" ? "resolved_model_slug" : "response.model"}</dt><dd>{result.reported ?? "—"}</dd></div>
        <div><dt>{t("回执时间", "Receipt time")}</dt><dd>{time(result.timestamp)}</dd></div>
      </dl><p>{t("优先对比请求和回执，缺少请求时对比所选型号。中间路由字段不能单独确认最终型号。", "Compares the request (or selection if absent) with the reported ID. An intermediate slug alone is inconclusive.")}</p>
    </div>}
  </details>;
}

function CopyReport({ thread, at }: { thread: ModelThread; at: string }) {
  const { t } = useLabels();
  const [state, setState] = useState<"idle" | "ok" | "error">("idle");
  return <>
    <Button type="button" size="sm" variant="ghost" onClick={async () => {
      try { await navigator.clipboard.writeText(monitorReport(thread, at)); setState("ok"); }
      catch { setState("error"); }
    }}>{state === "ok" ? <Check size={15}/> : <Copy size={15}/>}{state === "ok" ? t("已复制", "Copied") : t("复制记录 JSON", "Copy log JSON")}</Button>
    {state === "error" && <textarea aria-label={t("本地记录", "Local records")} readOnly value={monitorReport(thread, at)} onFocus={e => e.target.select()}/>}
  </>;
}

export function ModelMonitor({ control }: { control: MonitorControl }) {
  const { t, status, time } = useLabels();
  const { prefs, configure, loading, snapshot, failure, jump, clearJump } = control;
  const pinned = prefs.pinned;
  const pin = (value: string) => configure({ pinned: value });
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState("");
  const target = useRef<HTMLDetailsElement>(null);
  const threads = snapshot?.threads ?? [];
  const thread = pinned ? threads.find(item => item.key === pinned) : threads[0];
  const latest = thread?.turns[0];
  const summary = latest && inspectTurn(latest);
  const current = latest?.context ?? latest?.usage.at(-1);
  const visible = thread?.turns.filter(item => {
    const { verdict, switched } = inspectTurn(item);
    return filter === "all" || (filter === "change" ? switched || verdict === "routed" : verdict === "different");
  });
  const role = (item: ModelThread) => item.role === "child" ? t("子代理", "Child") : item.role === "main" ? t("主代理", "Main") : t("角色未知", "Unknown");
  useEffect(() => {
    if (jump) { if (jump.thread && jump.thread !== pinned) pin(jump.thread); setOpen(jump.turn); setFilter("all"); clearJump(); }
  }, [jump, clearJump]);
  useEffect(() => {
    if (open) target.current?.querySelector("summary")?.focus();
  }, [open]);
  const setActive = control.setActive;
  useEffect(() => { setActive(true); return () => setActive(false); }, [setActive]);
  return <div className="model-monitor" data-testid="model-monitor">
    <section>
      <div className="monitor-tools">
        <label><input type="checkbox" checked={prefs.enabled} onChange={e => configure({ enabled: e.target.checked })}/>{t("本地监控", "Local monitor")}</label>
        <label><input type="checkbox" data-testid="monitor-widget" checked={prefs.widget} disabled={!prefs.enabled} onChange={e => configure({ widget: e.target.checked })}/>{t("悬浮窗和配速弹窗显示", "Show in widget and pace popup")}</label>
        <label><input type="checkbox" checked={prefs.alerts} disabled={!prefs.enabled} onChange={e => configure({ alerts: e.target.checked })}/>{t("应用内异常提醒", "In-app alerts")}</label>
        <Button data-testid="monitor-refresh" size="sm" variant="ghost" disabled={loading || !prefs.enabled} onClick={control.refresh}><RefreshCw size={14}/>{t("刷新", "Refresh")}</Button>
      </div>
      {control.savingFailed && <p role="alert">{t("偏好仅本次有效。", "Preference could not be saved.")}</p>}
      {!prefs.enabled ? <p>{t("实时监控已关闭。仍可手动核对回执或查看已有会话回放。", "Monitoring off. Manual receipt checks and session replay remain available.")}</p> : <>
        {failure && <p role="alert">{t("日志读取失败。检查设置中的本机来源后重试，已有记录可能过时。", "Read failed. Check the local source in Settings and retry. Existing records may be stale.")}</p>}
        {!!snapshot?.unreadable && <p role="alert">{t("部分索引或文件不可读。请检查本机来源并重新扫描。", "Some files or index entries are unavailable. Check the source and rescan.")}</p>}
        <label className="monitor-thread">{t("跟踪会话", "Track a thread")}
          <select data-testid="monitor-thread" value={pinned} onChange={e => { pin(e.target.value); setOpen(""); setFilter("all"); }}>
            <option value="">{t("跟随最近写入", "Follow last write")}</option>
            {pinned && !thread && <option value={pinned}>{t("已离开近期列表", "No longer recent")}</option>}
            {threads.map(item => <option key={item.key} value={item.key}>{role(item)} · {item.thread ?? item.key.slice(-8)} · {item.turns[0]?.context?.model ?? item.turns[0]?.usage.at(-1)?.model ?? "—"}{item.turns.some(turn => inspectTurn(turn).verdict === "different") && t(" · 有差异", " · IDs differ")}</option>)}
          </select>
        </label>
        {thread && latest && summary ? <div className="monitor-reading">
          <p>{role(thread)} · {thread.thread ?? thread.key.slice(-8)}{thread.parent && t(" · 上级 ", " · Parent ") + thread.parent}{thread.window && t(" · 上下文窗 ", " · Context ") + thread.window}</p>
          <div className="monitor-main"><h3>{current?.model ?? t("型号未知", "Unknown model")}</h3>{current?.effort && <span>{current.effort}</span>}</div>
          <p>{latest.context ? t("最近请求上下文", "Latest request context") : t("最近用量记录", "Latest usage entry")} · {time(current?.at ?? latest.at)}</p>
          <strong data-verdict={summary.verdict}>{status[summary.verdict]}</strong>
          {summary.identifiers.length > 0 && <p>{t("用量记录", "Usage IDs")} · {summary.identifiers.join(" / ")}</p>}
          {summary.settingsDiffer && <p>{t("线程设置与本轮不同，请展开核对。", "Settings differ from this turn. Expand to review.")}</p>}
          {latest.routes.map(([from, to], i) => <p key={i}>{from} → {to.model} · {time(to.at)}</p>)}
          <p>{t("当前日志没有独立服务端回执，无法确认实际运行的模型。", "No independent server receipt. The backend model remains unconfirmed.")}</p>
        </div> : <p role="status">{loading ? t("读取中…", "Reading…") : pinned ? t("此会话已离开近期列表。请选择其他会话或查看回放。", "Thread no longer recent. Choose another or open replay.") : t("没有近期轮次。请确认日志来源，或在会话回放中查看历史。", "No recent turns. Check the source or open a session replay.")}</p>}
        <p>{t("上次读取", "Last read")} · {time(snapshot?.checkedAt)}</p>
      </>}
      <details className="monitor-help"><summary>{t("监控范围与提醒规则", "Scope and alert rules")}</summary>
        <p>{t("按本机日志最近写入排序，不代表前台窗口。最多 12 个近期文件，每个从末尾 2 MiB 起读，保留最近 16 轮，长轮次可限量向前查找上下文。上下文窗 ID 不等于系统窗口。旧日志、压缩文件和完整采样请从会话回放查看。", "Last write does not identify the focused window. Up to 12 recent logs, starting from 2 MiB and keeping 16 turns each. Long turns allow a bounded context lookup. Context IDs are not OS windows. See replay for older or compressed logs.")}</p>
        <p>{t("本页、可见的悬浮窗和配速弹窗约每 10 秒读取变化。开启提醒后，其他页面约每 30 秒检查新增的请求与用量标识差异。首次读取、普通切换、明确路由及可识别的自动选择或版本别名不提醒。未识别的别名仍可能造成差异。", "This page, the visible widget and the open pace popup read changes about every 10 s. Alerts check new request/usage differences every 30 s elsewhere. No initial alerts, ordinary switches, reroutes or recognized auto/version aliases. Unknown aliases can still differ.")}</p>
        <p>{t("ChatGPT 和 Skydive 暂无接入的逐轮本地回执。共享额度不代表使用相同型号。", "No passive ChatGPT or Skydive receipts. Shared limits cannot identify a model.")}</p>
      </details>
      <ReceiptCheck/>
    </section>
    {prefs.enabled && thread && snapshot && <section className="monitor-timeline">
      <div className="monitor-tools"><h3>{t("逐轮记录", "Turn history")}</h3>
        <CopyReport key={thread.key} thread={thread} at={snapshot.checkedAt}/>
      </div>
      <div className="monitor-filter" role="group" aria-label={t("筛选轮次", "Filter turns")}>
        {[["all", t("全部", "All")], ["change", t("切换与路由", "Switches & routes")], ["different", t("标识差异", "Differences")]].map(([value, label]) =>
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setOpen(""); }}>{label}</button>)}
      </div>
      {thread.partial && <p>{t("仅显示部分记录。完整历史见会话回放。", "Partial history. See session replay for earlier records.")}</p>}
      {!visible?.length && <p role="status">{t("近期没有匹配的轮次。", "No matching recent turns.")}</p>}
      {visible?.map(turn => {
        const { verdict, switched, before } = inspectTurn(turn);
        const id = turn.key;
        return <details key={thread.key + id} ref={open === id ? target : undefined} open={open === id} className="monitor-turn">
          <summary onClick={event => { event.preventDefault(); setOpen(open === id ? "" : id); }}>
            <span>{turn.context?.model ?? turn.usage.at(-1)?.model ?? "—"} {turn.context?.effort}<small>{time(turn.at)} · {turn.usageCount} {t("条用量记录", "usage records")}</small></span>
            <span data-verdict={verdict}>{status[verdict]}</span>
            {switched && <small className="monitor-switch"><ArrowRightLeft aria-hidden size={13}/>{t("发生模型切换", "Model switch")} · {before?.model} → {turn.context?.model}</small>}
          </summary>
          {open === id && <Evidence turn={turn}/>}
        </details>;
      })}
    </section>}
  </div>;
}
