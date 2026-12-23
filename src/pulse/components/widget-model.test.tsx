// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { monitorKey } from "@/hooks/use-model-monitor";
import { useWidgetModel } from "./widget-model";

const native = vi.hoisted(() => ({ read: vi.fn(), action: vi.fn(), emit: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: native.read }));
vi.mock("@tauri-apps/api/event", () => ({ emit: native.emit }));
vi.mock("@/lib/pulse-appearance", () => ({ pulseWidgetAction: native.action }));

function Widget({ visible = true }: { visible?: boolean }) {
  return useWidgetModel(visible, "zh", () => { throw new Error("Failed to open monitor"); });
}
afterEach(() => { localStorage.removeItem(monitorKey); vi.clearAllMocks(); });

it("does not read logs when the widget or monitoring is off", () => {
  const view = render(<Widget visible={false}/>);
  expect(native.read).not.toHaveBeenCalled();
  view.unmount();
  localStorage.setItem(monitorKey, JSON.stringify({ enabled: false }));
  render(<Widget/>);
  expect(native.read).not.toHaveBeenCalled();
});

it("follows a pinned child and navigates to its turn without triggering an account request", async () => {
  localStorage.setItem(monitorKey, JSON.stringify({ pinned: "child" }));
  native.read.mockResolvedValue({ threads: [
    { key: "main", turns: [] },
    { key: "child", role: "child", turns: [{ key: "t", context: { model: "example-new", effort: "high" }, usage: [], routes: [] }] },
  ] });
  render(<Widget/>);
  const button = await screen.findByTestId("widget-model");
  await screen.findByText("example-new");
  expect(button).toHaveTextContent("high");
  expect(button).toHaveTextContent("子代理");
  expect(native.read).toHaveBeenCalledWith("read_model_monitor", { enabled: true, refresh: false });
  await act(async () => { fireEvent.click(button); });
  expect(native.action).toHaveBeenCalledWith("showMain");
  expect(native.emit).toHaveBeenCalledWith("pulse-open-model", { thread: "child", turn: "t" });
  localStorage.setItem(monitorKey, JSON.stringify({ widget: false }));
  act(() => { window.dispatchEvent(new StorageEvent("storage", { key: monitorKey })); });
  expect(screen.queryByTestId("widget-model")).not.toBeInTheDocument();
});
