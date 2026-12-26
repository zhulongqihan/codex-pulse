// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emit } from "@tauri-apps/api/event";
import type { MonitorSnapshot } from "@/lib/model-monitor";
import { widgetRefreshEvent, type LocalRefresh } from "@/lib/tray-popover";
import { localRefreshReading, WidgetRefresh } from "./widget-refresh";
import { latestUsageAt } from "./widget-model";

vi.mock("@tauri-apps/api/event", () => ({ emit: vi.fn().mockResolvedValue(undefined) }));
const now = Date.parse("2026-01-01T10:00:00Z");
const success = { through: now - 5000, completedAt: now };
const state: LocalRefresh = { success, intervalMinutes: 10, busy: false, failed: false };
const status = (s: LocalRefresh | undefined, activity = 0, t = now) => localRefreshReading("zh", s, activity, t).status;
const view = (s: LocalRefresh) => <WidgetRefresh state={s} language="zh" usageAt={0} visible failed={false}/>;

describe("local widget refresh", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); vi.clearAllMocks(); });
  afterEach(() => { vi.useRealTimers(); });

  it("distinguishes actual activity, elapsed time, missed updates, and failed reads", () => {
    expect(status(undefined)).toBe("尚未刷新");
    expect(status(state, success.through)).toBe("刚刚刷新");
    expect(status(state, success.through + 1)).toBe("新用量待刷新");
    expect(status(state, now + 1)).toBe("刚刚刷新");
    expect(status(state, 0, now + 599_999)).toBe("9 分钟未刷新");
    expect(status(state, 0, now + 600_000)).toBe("待刷新");
    expect(status({ ...state, failed: true }, now)).toBe("刷新失败");
    expect(status({ ...state, failed: true, busy: true })).toBe("刷新中");
    expect(status({ ...state, success: { through: now, completedAt: NaN } })).toBe("尚未刷新");
    expect(status({ ...state, success: { through: now, completedAt: now + 60_000 } })).toBe("尚未刷新");
  });

  it("uses the most recent recorded usage, never a model selection or polling time", () => {
    const snapshot = { checkedAt: new Date(now).toISOString(), threads: [
      { turns: [{ usage: [{ at: "invalid" }], context: { at: new Date(now).toISOString() } }] },
      { turns: [{ usage: [{ at: new Date(now - 5000).toISOString() }, { at: null }] }] },
    ] } as unknown as MonitorSnapshot;
    expect(latestUsageAt(null)).toBe(0);
    expect(latestUsageAt(snapshot)).toBe(now - 5000);
  });

  it("does not treat event dispatch as a completed scan and deduplicates repeated clicks", async () => {
    const { rerender } = render(view(state));
    const button = screen.getByRole("button", { name: /刷新统计/ });
    fireEvent.click(button); fireEvent.click(button);
    expect(emit).toHaveBeenCalledExactlyOnceWith(widgetRefreshEvent);
    expect(button).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("刷新中");
    rerender(view({ ...state, busy: true }));
    act(() => vi.advanceTimersByTime(15_000));
    expect(button).toBeDisabled();
    rerender(view({ ...state, failed: true }));
    expect(screen.getByRole("status")).toHaveTextContent("刷新失败");
    expect(screen.getByRole("status").title).toContain(new Date(now).toLocaleString("zh"));
    expect(screen.getByRole("button", { name: /重试/ })).toBeEnabled();
    fireEvent.click(button);
    rerender(view({ ...state, success: { through: now + 10_000, completedAt: now + 15_000 } }));
    expect(screen.getByRole("status")).toHaveTextContent("刚刚刷新");
    expect(button).toBeEnabled();
    act(() => vi.advanceTimersByTime(600_000));
    expect(screen.getByRole("status")).toHaveTextContent("待刷新");
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it("recovers if the main window does not acknowledge the request or delivery fails", async () => {
    render(view(state));
    const button = screen.getByRole("button");
    fireEvent.click(button);
    act(() => vi.advanceTimersByTime(12_000));
    expect(button).toBeEnabled();
    expect(button).toHaveTextContent("重试");
    vi.mocked(emit).mockRejectedValueOnce(new Error("not connected"));
    await act(async () => fireEvent.click(button));
    expect(button).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent("刷新失败");
  });
});
