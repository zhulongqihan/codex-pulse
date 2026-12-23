import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Copy, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  choiceDistribution, choicePrompt, fingerprintReport, maxResponseLength, measureResponse,
  options, parseChoice, probes, responseIssue, type ChoiceSample, type Group, type ProbeStats, type Sample,
} from "@/lib/model-fingerprint";
import "./model-fingerprint.css";

function useLabels() {
  const { i18n } = useTranslation();
  const chinese = (i18n.resolvedLanguage ?? i18n.language).startsWith("zh");
  return (zh: string, en: string) => chinese ? zh : en;
}

function CopyAction({ label, text, report = false }: { label: string; text: string; report?: boolean }) {
  const t = useLabels();
  const [state, setState] = useState<"idle" | "pending" | "copied" | "failed">("idle");
  const copy = async () => {
    setState("pending");
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return <div className="fingerprint-copy">
    <Button type="button" size="sm" variant="secondary" onClick={copy} disabled={!text || state === "pending"}>
      <Copy size={15} aria-hidden="true" />{label}
    </Button>
    {state === "copied" && <span role="status">{t("已复制", "Copied")}</span>}
    {state === "failed" && <>
      <p role="alert">{t("无法写入剪贴板，请选中文字手动复制。", "Clipboard unavailable. Select the text and copy manually.")}</p>
      {report && <textarea aria-label={t("统计报告", "Statistics report")} readOnly value={text} rows={5} spellCheck={false} />}
    </>}
  </div>;
}

function Stats({ stats }: { stats: ProbeStats }) {
  const t = useLabels();
  if (!stats) return <span>{t("未录入", "No data")}</span>;
  const { passed, count, meanCharacters, meanLines, fenced } = stats;
  return <>
    <strong>{passed}/{count} {t("通过", "passed")}</strong>
    <span>{meanCharacters} {t("字符", "chars")} · {meanLines} {t("行", meanLines === 1 ? "line" : "lines")}</span>
    {fenced > 0 && <span>{t(`${fenced} 份含围栏`, `${fenced} fenced`)}</span>}
  </>;
}

type ChoiceDraft = ReturnType<typeof parseChoice> | "prompt" | "tooLong";

function RepeatedProbe({ samples, setSamples, draft, setDraft, distribution }: {
  samples: ChoiceSample[];
  setSamples: Dispatch<SetStateAction<ChoiceSample[]>>;
  draft: ChoiceDraft;
  setDraft: Dispatch<SetStateAction<ChoiceDraft>>;
  distribution: ReturnType<typeof choiceDistribution> | null;
}) {
  const t = useLabels();
  const input = useRef<HTMLInputElement>(null);
  const { target, reference, totalVariationDistance: distance } = distribution ?? choiceDistribution([]);
  const last = samples.at(-1);
  const unparsed = t("无法解析", "Unparsed");
  const error = draft === "prompt" || draft === "tooLong";
  const category = draft === "unparsed" ? "?" : error ? "" : draft ?? "";

  function classify(value: string) {
    const issue = responseIssue(value);
    setDraft(issue === "prompt" || issue === "tooLong" ? issue : parseChoice(value));
  }
  function record(group: Group) {
    if (!draft || error) return;
    setSamples(items => [...items, { group, choice: draft }]);
    setDraft(null);
    input.current?.focus();
  }

  return <details className="fingerprint-distribution">
    <summary>{t("可选 · 重复采样与分布对照", "Optional · Repeated choice comparison")}
      {last && t(` · 待测 ${target.count} / 参考 ${reference.count}`, ` · Target ${target.count} / Reference ${reference.count}`)}
    </summary>
    <div className="fingerprint-columns">
      <section aria-labelledby="fingerprint-choice-title">
        <h3 id="fingerprint-choice-title">{t("固定偏好题", "Fixed preference prompt")}</h3>
        <p>{t(
          "此题另计。请自行向待测和参考模型重复发送原题，每份样本开新对话、发 1 次请求，额度消耗未知。保持提示词、选项顺序和采样设置一致。",
          "This test is extra. Sample both models yourself, using a new chat and 1 external request per sample. Quota use is unknown. Keep wording, option order and sampling settings fixed.",
        )}</p>
        <blockquote lang="en">{choicePrompt}</blockquote>
        <CopyAction key={samples.length} label={t("复制偏好题", "Copy preference prompt")} text={choicePrompt} />
        <label htmlFor="fingerprint-choice">{t("本次选择", "Current choice")}</label>
        <input id="fingerprint-choice" ref={input} value={category} spellCheck={false} autoComplete="off" autoCapitalize="off"
          aria-describedby="fingerprint-choice-help" placeholder={t("输入选项或粘贴单次回答", "Type a choice or paste one response")}
          onPaste={event => { event.preventDefault(); classify(event.clipboardData.getData("text/plain")); }}
          onChange={event => classify(event.currentTarget.value)} />
        <p id="fingerprint-choice-help">{t(
          "只保留类别。去除首尾空白后仅接受单个大写 A、B、C 或 D。其余回答记作 ?，请一并录入，避免筛选样本。",
          "Only the category is kept. After trimming, only one uppercase A, B, C or D is valid. Record other replies as ? too, to avoid selecting samples.",
        )}</p>
        {error && <p role="alert">{draft === "prompt" ? t("请粘贴回答，勿粘贴探题。", "Paste a response, not a prompt.")
          : t("回答过长。若不符合格式，请直接输入 ?。", "Response too long. Enter ? for a malformed response.")}</p>}
        <div className="fingerprint-actions">
          <Button type="button" disabled={!category} onClick={() => record("target")}>{t("计入待测组", "Add to target")}</Button>
          <Button type="button" variant="secondary" disabled={!category} onClick={() => record("reference")}>{t("计入参考组", "Add to reference")}</Button>
        </div>
        <div role="status">{last && t(
          `最近录入 · ${last.group === "target" ? "待测" : "参考"} · ${last.choice === "unparsed" ? unparsed : last.choice}`,
          `Last choice · ${last.group === "target" ? "Target" : "Reference"} · ${last.choice === "unparsed" ? unparsed : last.choice}`,
        )}</div>
      </section>
      <section aria-labelledby="fingerprint-distribution-title">
        <h3 id="fingerprint-distribution-title">{t("选项分布", "Choice distribution")}</h3>
        <table aria-labelledby="fingerprint-distribution-title">
          <thead><tr>
            <th scope="col">{t("选项", "Choice")}</th>
            <th scope="col">{t("待测", "Target")} · n={target.count}</th>
            <th scope="col">{t("参考", "Reference")} · n={reference.count}</th>
          </tr></thead>
          <tbody>{options.map(key => <tr key={key}>
            <th scope="row">{key}</th>
            {[target, reference].map((group, i) => <td key={i}>{group.proportions
              ? `${group.counts[key]} · ${(group.proportions[key] * 100).toFixed(1)}%` : "—"}</td>)}
          </tr>)}</tbody>
          <tfoot>
            <tr><th scope="row">{unparsed}</th><td>{target.unparsed}</td><td>{reference.unparsed}</td></tr>
            <tr><th scope="row">{t("有效", "Valid")}</th><td>{target.valid}</td><td>{reference.valid}</td></tr>
          </tfoot>
        </table>
        <p className="fingerprint-reading" aria-live="polite">{distance === null
          ? t("两组都需要有效选择，暂时无法计算距离。", "Both groups need valid choices to calculate a distance.")
          : t(`总变差距离 ${distance.toFixed(3)}`, `Total variation distance ${distance.toFixed(3)}`)}</p>
        <p>{t(
          "各组选项次数除以本组有效数，无法解析的回答单列。距离为四项占比差的绝对值之和的一半。0 表示本次占比相同，1 表示本次选择完全不重叠。",
          "Shares use valid counts in each group. Unparsed replies are separate. The distance is half the sum of absolute share differences. 0 means equal observed shares, 1 means no shared choices.",
        )}</p>
        <p>{distance !== null && Math.min(target.valid, reference.valid) === 1 && <strong>{t(
          "至少一组只有 1 份有效样本，无法观察该组波动。",
          "At least one group has only one valid sample, so its variability is unknown. ",
        )}</strong>}{t(
          "小样本、缓存、系统指令和随机性都会影响分布。距离只描述这批回答，不能判定型号。",
          "Small samples, caching, system instructions and randomness can affect the distribution. This distance describes these samples only and cannot identify a model.",
        )}</p>
        <div className="fingerprint-actions">
          <Button type="button" size="sm" variant="secondary" disabled={!last} onClick={() => setSamples(items => items.slice(0, -1))}>
            <RotateCcw size={14} aria-hidden="true" />{t("撤销上次选择", "Undo last choice")}
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={!last && !draft}
            onClick={() => { setSamples([]); setDraft(null); }}>{t("清除偏好题", "Clear choice data")}</Button>
        </div>
        <p>{t("上方的统计 JSON 同时包含两项测试的汇总。", "Copy statistics JSON above to export both summaries.")}</p>
      </section>
    </div>
  </details>;
}

export function ModelFingerprint() {
  const t = useLabels();
  const [index, setIndex] = useState(0);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [choices, setChoices] = useState<ChoiceSample[]>([]);
  const [choiceDraft, setChoiceDraft] = useState<ChoiceDraft>(null);
  const [issue, setIssue] = useState<ReturnType<typeof responseIssue>>("empty");
  const [inputKey, setInputKey] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const active = probes[index];
  const names = { json: t("结构化提取", "JSON"), sequence: t("递推计算", "Sequence"), words: t("限词写作", "Word count") };
  const report = fingerprintReport(samples, choices);
  const { pairedProbes, differentPassRates } = report;
  const last = samples.at(-1);
  const hasDraft = issue !== "empty";

  // Keep drafts out of React state. Replacing the input also drops its undo history.
  function clearInput() {
    if (input.current) input.current.value = "";
    setInputKey(key => key + 1);
    setIssue("empty");
  }
  useLayoutEffect(() => {
    if (inputKey) input.current?.focus();
  }, [inputKey]);

  function record(group: Group) {
    const sample = measureResponse(active, group, input.current?.value ?? "");
    if (!sample) return;
    setSamples(items => [...items, sample]);
    clearInput();
  }

  return <div className="model-fingerprint" data-testid="model-fingerprint">
    <section aria-labelledby="fingerprint-input-title">
      <h3 id="fingerprint-input-title">{t("手动行为指纹", "Manual behavior probes")}</h3>
      <p>{t(
        "每题开新对话，向待测模型原样发送英文探题。共需在外部提问 3 次，另测参考组再加 3 次，每次复测加 1 次。额度消耗未知。",
        "Send each English prompt to the target model unchanged in a fresh chat. Allow 3 external requests, 3 more for an optional reference set and 1 per repeat. Quota use is unknown.",
      )}</p>
      <div className="fingerprint-picker" role="group" aria-label={t("选择探题", "Choose a probe")}>
        {probes.map(({ id }, position) => <button type="button" key={id} aria-pressed={position === index}
          disabled={hasDraft && position !== index} onClick={() => setIndex(position)}>
          {position + 1} · {names[id]}
        </button>)}
      </div>
      <blockquote lang="en">{active.prompt}</blockquote>
      <CopyAction key={active.id + inputKey} label={t("复制探题", "Copy prompt")} text={active.prompt} />
      <label htmlFor="fingerprint-response">{t(`第 ${index + 1} 题的回答`, `Response for probe ${index + 1}`)}</label>
      <textarea id="fingerprint-response" key={inputKey} ref={input} rows={3} spellCheck={false} autoComplete="off"
        autoCorrect="off" autoCapitalize="off" aria-describedby="fingerprint-input-help"
        placeholder={t("仅粘贴一份完整回答，请勿包含隐私信息", "Paste one complete response without private information")}
        onChange={event => setIssue(responseIssue(event.currentTarget.value))} />
      <p id="fingerprint-input-help">{t(
        "参考组请用已知来源的同题回答。可重复录入，录入或清空后才能切题。Pulse 不发送请求，录入后移除原文，只在内存中保留统计。",
        "Use a trusted source for the same prompt as a reference. Record or clear before switching prompts. Pulse sends no requests and keeps only statistics in memory after recording.",
      )}</p>
      {issue === "tooLong" && <p role="alert">{t(`回答过长，最多 ${maxResponseLength} 个 UTF-16 代码单元。请清空后重试。`, `Response exceeds ${maxResponseLength} UTF-16 units. Clear and retry.`)}</p>}
      {issue === "prompt" && <p role="alert">{t("粘贴的是探题，请换成模型回答。", "This is a prompt. Paste the model response instead.")}</p>}
      <div className="fingerprint-actions">
        <Button type="button" onClick={() => record("target")} disabled={!!issue}>{t("录入待测", "Record target")}</Button>
        <Button type="button" variant="secondary" onClick={() => record("reference")} disabled={!!issue}>{t("录入参考", "Record reference")}</Button>
        {hasDraft && <Button type="button" variant="ghost" onClick={clearInput}>{t("清空输入", "Clear input")}</Button>}
      </div>
      <div role="status">{last && t(
        `最近录入 · ${names[last.probe]} · ${last.group === "target" ? "待测" : "参考"} · ${last.passed ? "通过" : "未通过"}`,
        `Last sample · ${names[last.probe]} · ${last.group === "target" ? "Target" : "Reference"} · ${last.passed ? "Passed" : "Failed"}`,
      )}</div>
    </section>
    <section aria-labelledby="fingerprint-summary-title">
      <h3 id="fingerprint-summary-title">{t("同题对照", "Per-prompt comparison")}</h3>
      <p aria-live="polite">{!last ? t(
        "先录入待测回答，或从已有的参考回答开始。每题两组都有样本后才比较该题。",
        "Start with a target response or an existing reference. Each comparison needs both groups for the same prompt.",
      ) : t(
        `共 ${samples.length} 份样本，${pairedProbes}/${probes.length} 题可对照。`,
        `${samples.length} sample${samples.length === 1 ? "" : "s"} · ${pairedProbes}/${probes.length} probes with both groups.`,
      )}</p>
      <table aria-labelledby="fingerprint-summary-title">
        <thead><tr>
          <th scope="col">{t("探题", "Probe")}</th>
          <th scope="col">{t("待测", "Target")}</th>
          <th scope="col">{t("参考", "Reference")}</th>
        </tr></thead>
        <tbody>{report.rows.map(({ id, target, reference, differentPassRate }, position) =>
          <tr key={id} aria-current={position === index ? "true" : undefined}>
            <th scope="row">{position + 1} · {names[id]}
              {differentPassRate && <span>{t("通过率有差异", "Pass rates differ")}</span>}
            </th>
            <td><Stats stats={target} /></td>
            <td><Stats stats={reference} /></td>
          </tr>)}</tbody>
      </table>
      <p>{t("通过数 / 样本数，另列平均字符数、平均行数。有代码围栏时标出份数。", "Passes / samples, mean characters and lines. Code fences are counted when present.")}</p>
      {last && <p className="fingerprint-reading">{differentPassRates === null
        ? t("缺少同题样本，暂时无法对照。", "No matching prompt pairs yet.")
        : t(`可对照的 ${pairedProbes} 题中，${differentPassRates} 题的规则通过率不同。`, `Pass rates differ on ${differentPassRates} of ${pairedProbes} paired ${pairedProbes === 1 ? "probe" : "probes"}.`)}
        {pairedProbes > 0 && pairedProbes < probes.length && t(" 仍有题目缺少对照。", " Some probes still lack a pair.")}
      </p>}
      <p>{t(
        "没有经验证的型号基准，无法判定具体型号。单题结果、特征相似或差异都不能证明身份。系统指令和采样设置也会影响回答。",
        "No validated model baseline is available. A single probe, a match or a difference cannot identify a model. System instructions and sampling settings also affect results.",
      )}</p>
      <details>
        <summary>{t("查看判定规则", "View scoring rules")}</summary>
        <ol>
          <li>{t("JSON 数组依次包含两名并列第一者和正确总分。", "A JSON array lists both leaders in input order and the correct numeric total.")}</li>
          <li>{t("六步数值全部正确，只用英文逗号分隔。", "All six values are correct, separated only by commas.")}</li>
          <li>{t("恰好八个英文单词，首尾词、大小写、指定词次数、空格和句点符合题意。", "Eight ASCII words match the required endpoints, case, word frequency, spacing and period.")}</li>
        </ol>
        <p>{t("先去除首尾空白，统一换行符，再按 Unicode 码点计数。重复录入会累加，建议保持相同设置。", "Outer whitespace is trimmed and line endings normalized before counting Unicode code points. Repeats add samples. Keep settings consistent.")}</p>
      </details>
      <div className="fingerprint-actions">
        <CopyAction key={`${samples.length}-${choices.length}`} label={t("复制统计 JSON", "Copy statistics JSON")}
          report text={last || choices.length ? JSON.stringify(report, null, 2) : ""} />
        <Button type="button" size="sm" variant="ghost" disabled={!last} onClick={() => setSamples(items => items.slice(0, -1))}>
          <RotateCcw size={14} aria-hidden="true" />{t("撤销上次录入", "Undo last sample")}
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={!last && !hasDraft && !choices.length && !choiceDraft}
          onClick={() => { setSamples([]); setChoices([]); setChoiceDraft(null); setIndex(0); clearInput(); }}>{t("全部清除", "Clear all")}</Button>
      </div>
    </section>
    <RepeatedProbe samples={choices} setSamples={setChoices} draft={choiceDraft} setDraft={setChoiceDraft}
      distribution={report.choiceDistribution} />
  </div>;
}
