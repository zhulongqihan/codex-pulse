import type { PulseIntegrationData } from "./pulse-integration";
import type { LocalUsageSummary } from "./local-usage-summary";

export const widgetRefreshEvent = "pulse-widget-refresh-local";

export type LocalRefresh = {
  // The scan watermark and the time we actually displayed it are distinct.
  success: { through: number; completedAt: number } | null;
  busy: boolean;
  failed: boolean;
  intervalMinutes: number;
};

export type TrayPopoverData = {
  localRefresh?: LocalRefresh;
  quotaIdentityRevision?: number;
  integration?: PulseIntegrationData;
  localUsage?: LocalUsageSummary | null;
  updatedAt?: string | null;
  stale?: boolean;
  account: string | null;
  membership: string | null;
  workspace: string | null;
  quotas: {
    kind: "5h" | "weekly" | "monthly" | "custom";
    label: string;
    remainingPercent: number | null;
    usedText: string;
    resetText: string;
  }[];
  tokens: { value: string; exact: string } | null;
  cost: string | null;
  labels: {
    remaining: string;
    today: string;
    cost: string;
    unavailable: string;
    showMain: string;
    quit: string;
  };
};
