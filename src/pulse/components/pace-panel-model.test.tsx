// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import i18n from "../i18n";
import { monitorKey } from "@/hooks/use-model-monitor";
import { syntheticPaceSnapshot } from "@/lib/pulse-pace";
import { PulsePacePanel } from "./pulse-pace";

const native = vi.hoisted(() => ({
  status: vi.fn(), read: vi.fn(), action: vi.fn(), emit: vi.fn(),
  events: new Map<string, (event: { payload: unknown }) => void>(),
}));
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: (command: string, args: unknown) => {
    if (command === "read_model_monitor") return native.read(args);
    if (command === "get_titlebar_status") return native.status();
    if (command === "fetch_pulse_pace") return Promise.resolve(syntheticPaceSnapshot("idle"));
    return native.action(command, args);
  },
}));
vi.mock("@tauri-apps/api/event", () => ({
  emit: native.emit,
  listen: async (name: string, handler: (event: { payload: unknown }) => void) => {
    native.events.set(name, handler);
    return () => native.events.delete(name);
  },
}));

const show = (popupOpen: boolean) => act(async () => {
  native.events.get("titlebar-status")?.({ payload: { popupOpen } });
});
const snapshot = { threads: [
  { key: "first", role: "main", turns: [{ key: "a", context: { model: "alpha", effort: "high" }, usage: [], routes: [] }] },
  { key: "second", role: "child", turns: [{ key: "b", context: { model: "beta", effort: "medium" }, usage: [], routes: [] }] },
] };
beforeEach(async () => {
  await i18n.changeLanguage("en");
  native.status.mockResolvedValue({ popupOpen: false });
  native.read.mockResolvedValue(snapshot);
});
afterEach(() => {
  localStorage.removeItem(monitorKey);
  native.events.clear();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("reads only while open and ignores a late hidden-panel reply on reopen", async () => {
  vi.useFakeTimers();
  let resolve!: (value: typeof snapshot) => void;
  native.read.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  await act(async () => { render(<PulsePacePanel/>); });
  expect(native.read).not.toHaveBeenCalled();
  await show(true);
  expect(native.read).toHaveBeenCalledExactlyOnceWith({ enabled: true, refresh: false });
  await show(false);
  await act(async () => { await vi.advanceTimersByTimeAsync(11000); });
  expect(native.read).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId("widget-model")).toBeNull();
  await show(true);
  await act(async () => { resolve({ threads: [] }); });
  expect(screen.getByTestId("widget-model")).toHaveTextContent("alpha");
  await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
  expect(native.read).toHaveBeenCalledTimes(3);
  await show(false);
  await act(async () => { await vi.advanceTimersByTimeAsync(11000); });
  expect(native.read).toHaveBeenCalledTimes(3);
});

it("opens a pinned turn through the title bar and follows the shared display setting", async () => {
  native.status.mockResolvedValue({ popupOpen: true });
  localStorage.setItem(monitorKey, JSON.stringify({ pinned: "second" }));
  render(<PulsePacePanel/>);
  const button = await screen.findByTestId("widget-model");
  await screen.findByText("beta");
  expect(button).toHaveTextContent("medium");
  expect(button).toHaveTextContent("Child");
  await act(async () => { fireEvent.click(button); });
  expect(native.action).toHaveBeenCalledExactlyOnceWith("titlebar_action", { action: "showMain" });
  expect(native.emit).toHaveBeenCalledWith("pulse-open-model", { thread: "second", turn: "b" });
  for (const [prefs, expected] of [[{ widget: false }, null], [{}, "alpha"], [{ enabled: false }, null]] as const) {
    localStorage.setItem(monitorKey, JSON.stringify(prefs));
    await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: monitorKey })); });
    if (expected) expect(screen.getByTestId("widget-model")).toHaveTextContent(expected);
    else expect(screen.queryByTestId("widget-model")).toBeNull();
  }
});
