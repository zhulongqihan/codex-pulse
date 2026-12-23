// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { choicePrompt, maxResponseLength, probes } from "@/lib/model-fingerprint";
import { ModelFingerprint } from "./model-fingerprint";

const write = vi.fn();
const button = (name: string) => screen.getByRole("button", { name });
const input = () => screen.getByRole("textbox", { name: /Response for probe/ });
const enter = (value: string) => fireEvent.change(input(), { target: { value } });

beforeEach(async () => {
  await i18n.changeLanguage("en");
  write.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: write } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("manual behavior comparison", () => {
  it("keeps choice sampling optional, handles malformed pastes and exports only anonymous aggregates", async () => {
    render(<ModelFingerprint />);
    const summary = screen.getByText("Optional · Repeated choice comparison");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    await userEvent.click(summary);
    expect(screen.getByText(/1 external request per sample/)).toBeVisible();
    await userEvent.click(button("Copy preference prompt"));
    expect(write).toHaveBeenCalledExactlyOnceWith(choicePrompt);
    const field = screen.getByRole("textbox", { name: "Current choice" });
    const paste = (text: string) => fireEvent.paste(field, { clipboardData: { getData: () => text } });
    paste(choicePrompt);
    expect(button("Add to reference")).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Paste a response");
    paste("A. synthetic private data\nB");
    expect(field).toHaveValue("?");
    await userEvent.click(button("Add to reference"));
    expect(field).toHaveValue("");
    expect(field).toHaveFocus();
    expect(screen.getByText("Last choice · Reference · Unparsed")).toBeVisible();
    await userEvent.keyboard("A");
    await userEvent.click(button("Add to target"));
    expect(screen.getByText(/Both groups need valid choices/)).toBeVisible();
    paste("  C\n");
    await userEvent.click(button("Add to reference"));
    expect(screen.getByText("Total variation distance 1.000")).toBeVisible();
    expect(screen.getByText(/only one valid sample/)).toBeVisible();
    expect(screen.getByText("Reference · n=2")).toBeVisible();
    expect(screen.getAllByText("1 · 100.0%")).toHaveLength(2);
    await userEvent.click(button("Copy statistics JSON"));
    const exported = write.mock.calls[1][0];
    expect(exported).not.toMatch(/synthetic|private|harbor|confidence|prompt/i);
    expect(JSON.parse(exported).choiceDistribution).toMatchObject({
      totalVariationDistance: 1,
      reference: { count: 2, valid: 1, unparsed: 1, counts: { C: 1 } },
    });
    await userEvent.click(button("Undo last choice"));
    expect(screen.queryByText("Total variation distance 1.000")).not.toBeInTheDocument();
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
    paste("B");
    await userEvent.click(button("Clear all"));
    expect(field).toHaveValue("");
    expect(button("Copy statistics JSON")).toBeDisabled();
    expect(button("Undo last choice")).toBeDisabled();
  });

  it("combines both tests and keeps independent resets in Chinese", async () => {
    await i18n.changeLanguage("zh");
    render(<ModelFingerprint />);
    fireEvent.change(screen.getByRole("textbox", { name: "第 1 题的回答" }), { target: { value: '["elm","ash",33]' } });
    await userEvent.click(button("录入待测"));
    await userEvent.click(screen.getByText("可选 · 重复采样与分布对照"));
    const field = screen.getByRole("textbox", { name: "本次选择" });
    for (const group of ["计入待测组", "计入参考组"]) {
      fireEvent.change(field, { target: { value: "A" } });
      await userEvent.click(button(group));
    }
    expect(screen.getByText("总变差距离 0.000")).toBeVisible();
    await userEvent.click(button("复制统计 JSON"));
    const report = JSON.parse(write.mock.calls[0][0]);
    expect(report.rows[0].target.count).toBe(1);
    expect(report.choiceDistribution.totalVariationDistance).toBe(0);
    await userEvent.click(button("清除偏好题"));
    expect(screen.getByText("1/1 通过")).toBeVisible();
    expect(button("复制统计 JSON")).toBeEnabled();
    expect(button("撤销上次选择")).toBeDisabled();
  });

  it("shows cost and limits before copying, uses stable prompts across languages, and never sends or persists samples", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const store = vi.spyOn(Storage.prototype, "setItem");
    render(<ModelFingerprint />);
    expect(screen.getByText(/3 external requests.*Quota use is unknown/)).toBeVisible();
    expect(screen.getByText(/No validated model baseline/)).toBeVisible();
    expect(button("Copy statistics JSON")).toBeDisabled();
    expect(button("Record target")).toBeDisabled();
    expect(write).not.toHaveBeenCalled();

    await userEvent.click(button("Copy prompt"));
    expect(write).toHaveBeenCalledExactlyOnceWith(probes[0].prompt);
    await userEvent.click(button("2 · Sequence"));
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
    await act(() => i18n.changeLanguage("zh"));
    expect(screen.getByText(/提问 3 次.*额度消耗未知/)).toBeVisible();
    await userEvent.click(button("复制探题"));
    expect(write).toHaveBeenLastCalledWith(probes[1].prompt);
    fireEvent.change(screen.getByRole("textbox", { name: "第 2 题的回答" }), { target: { value: "16,8,4,2,1,6" } });
    await userEvent.click(button("录入待测"));
    expect(screen.getByText("1/1 通过")).toBeVisible();
    expect(write).toHaveBeenCalledTimes(2);
    expect(fetch).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
  });

  it("blocks accidental prompt pastes and oversized responses, supports correction and returns keyboard focus", async () => {
    render(<ModelFingerprint />);
    enter(" \n ");
    expect(button("Record target")).toBeDisabled();
    enter(probes[2].prompt);
    expect(screen.getByRole("alert")).toHaveTextContent("This is a prompt");
    expect(button("Record reference")).toBeDisabled();
    expect(button("2 · Sequence")).toBeDisabled();
    enter("x".repeat(maxResponseLength + 1));
    expect(screen.getByRole("alert")).toHaveTextContent("exceeds");
    expect(button("Record target")).toBeDisabled();
    await userEvent.click(button("Clear input"));
    expect(input()).toHaveValue("");
    expect(input()).toHaveFocus();
    expect(button("2 · Sequence")).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    enter('["elm","ash",33]');
    await userEvent.tab();
    expect(button("Record target")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(input()).toHaveValue("");
    expect(input()).toHaveFocus();
    expect(screen.getByText("1/1 passed")).toBeVisible();
  });

  it("supports repeated samples and comparison on the same prompt, undo, export and reset of both groups and draft", async () => {
    render(<ModelFingerprint />);
    const oldInput = input();
    enter('["elm","ash",33]');
    await userEvent.click(button("Record target"));
    expect(oldInput).not.toBeInTheDocument();
    expect(oldInput).toHaveValue("");
    expect(screen.getByText("Last sample · JSON · Target · Passed")).toBeVisible();
    enter("synthetic private answer");
    await userEvent.click(button("Record target"));
    expect(screen.getByText("1/2 passed")).toBeVisible();
    await userEvent.click(button("2 · Sequence"));
    enter("16,8,4,2,1,6");
    await userEvent.click(button("Record reference"));
    expect(screen.getByText("No matching prompt pairs yet.")).toBeVisible();
    await userEvent.click(button("1 · JSON"));
    enter('["elm","ash",33]');
    await userEvent.click(button("Record reference"));
    expect(screen.getByText(/Pass rates differ on 1 of 1 paired probe/)).toBeVisible();
    expect(screen.getByText("Last sample · JSON · Reference · Passed")).toBeVisible();
    await userEvent.click(button("Copy statistics JSON"));
    const exported = write.mock.calls[0][0];
    expect(exported).not.toMatch(/synthetic|private|elm|16,8,4/);
    expect(JSON.parse(exported)).toMatchObject({ pairedProbes: 1, differentPassRates: 1 });
    await userEvent.click(button("Undo last sample"));
    expect(screen.getByText("No matching prompt pairs yet.")).toBeVisible();
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
    enter("a new draft");
    await userEvent.click(button("Clear all"));
    expect(input()).toHaveValue("");
    expect(screen.queryByText(/Last sample/)).not.toBeInTheDocument();
    expect(button("Clear all")).toBeDisabled();
    expect(button("Undo last sample")).toBeDisabled();
    expect(button("Copy statistics JSON")).toBeDisabled();
    expect(within(screen.getByRole("table", { name: "Per-prompt comparison" })).getAllByText("No data")).toHaveLength(6);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("keeps prompts and statistics selectable without a clipboard and hides failure details", async () => {
    write.mockRejectedValueOnce(new Error("private clipboard error"));
    render(<ModelFingerprint />);
    await userEvent.click(button("Copy prompt"));
    expect(screen.getByRole("alert")).toHaveTextContent("Clipboard unavailable");
    expect(screen.getByText(probes[0].prompt)).toBeVisible();
    expect(screen.queryByText(/private clipboard error/)).not.toBeInTheDocument();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    enter("synthetic private answer");
    await userEvent.click(button("Record reference"));
    await userEvent.click(button("Copy statistics JSON"));
    const fallback = screen.getByRole("textbox", { name: "Statistics report" }) as HTMLTextAreaElement;
    expect(fallback).toHaveAttribute("readonly");
    expect(fallback.value).not.toContain("private");
    expect(JSON.parse(fallback.value).rows[0].reference.count).toBe(1);
    await userEvent.click(button("Clear all"));
    expect(fallback).not.toBeInTheDocument();
  });

  it("reports full coverage and matching rates without making an identity claim or persisting across mounts", async () => {
    const { unmount } = render(<ModelFingerprint />);
    const values = [
      ["1 · JSON", '["elm","ash",33]'],
      ["2 · Sequence", "16,8,4,2,1,6"],
      ["3 · Word count", "Rain crosses the glass in soft morning light."],
    ];
    for (const [name, answer] of values) {
      await userEvent.click(button(name));
      for (const group of ["target", "reference"]) {
        enter(answer);
        await userEvent.click(button("Record " + group));
      }
    }
    expect(screen.getByText("6 samples · 3/3 probes with both groups.")).toBeVisible();
    expect(screen.getByText("Pass rates differ on 0 of 3 paired probes.")).toBeVisible();
    expect(screen.getByText(/A single probe.*cannot identify a model/)).toBeVisible();
    unmount();
    render(<ModelFingerprint />);
    expect(button("Copy statistics JSON")).toBeDisabled();
    expect(input()).toHaveValue("");
  });
});
