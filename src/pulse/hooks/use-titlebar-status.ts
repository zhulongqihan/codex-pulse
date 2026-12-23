import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

type TitlebarStatus = { enabled: boolean; supported: boolean; popupOpen: boolean; reason: string };

// Windows keeps the panel WebView mounted between opens. Document visibility
// alone cannot tell us whether the native title-bar controller is showing it.
export function useTitlebarStatus() {
  const [status, setStatus] = useState<TitlebarStatus | "browser" | "loading" | "unavailable">("loading");
  useEffect(() => {
    if (!isTauri() || new URLSearchParams(location.search).get("demo") === "1") {
      setStatus("browser");
      return;
    }
    let active = true;
    let revision = 0;
    let unlisten: (() => void) | undefined;
    void (async () => {
      try {
        const cleanup = await listen<TitlebarStatus>("titlebar-status", ({ payload }) => {
          revision++;
          if (active) setStatus(payload);
        });
        if (!active) { cleanup(); return; }
        unlisten = cleanup;
      } catch { /* Keep the initial status read available. */ }
      const before = revision;
      try {
        const current = await invoke<TitlebarStatus>("get_titlebar_status");
        if (active && before === revision) setStatus(current ?? "unavailable");
      } catch {
        if (active && before === revision) setStatus("unavailable");
      }
    })();
    return () => { active = false; unlisten?.(); };
  }, []);
  return status;
}
