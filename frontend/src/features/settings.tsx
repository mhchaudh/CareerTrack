import { ArrowUpRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusIndicator } from "@/components/ui/status-indicator";
import type { ApiHealth } from "@/lib/api-health";
import type { ThemePreference } from "@/lib/theme";

export function SettingsPage({ preference, setTheme, health }: {
  preference: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  health: ApiHealth;
}) {
  return (
    <div className="max-w-3xl space-y-7">
      <section aria-labelledby="appearance-title">
        <header className="border-b border-border pb-2.5">
          <h2 id="appearance-title" className="font-display text-xl font-medium">Appearance</h2>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
          <div>
            <label htmlFor="color-theme" className="text-sm font-medium">Color theme</label>
            <p id="theme-description" className="text-sm text-muted-foreground">Saved in this browser.</p>
          </div>
          <Dropdown
            id="color-theme"
            aria-describedby="theme-description"
            value={preference}
            onChange={(event) => setTheme(event.currentTarget.value as ThemePreference)}
            className="min-w-32"
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Dropdown>
        </div>
      </section>

      <section aria-labelledby="api-status-title">
        <header className="border-b border-border pb-2.5">
          <h2 id="api-status-title" className="font-display text-xl font-medium">System status</h2>
        </header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border py-4">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">Backend API</div>
            <div className="font-mono text-xs text-muted-foreground">/api/health</div>
          </div>
          <div role="status" aria-label="Backend API health" className="flex">
            {health === "checking" ? (
              <>
                <span className="sr-only">Checking</span>
                <Skeleton className="h-5 w-22 rounded-full" />
              </>
            ) : (
              <StatusIndicator tone={health === "online" ? "positive" : "warning"}>
                {health === "online" ? "Operational" : "Unavailable"}
              </StatusIndicator>
            )}
          </div>
          <Button asChild variant="ghost" size="small" className="text-accent-foreground">
            <a href="/api/health">View response <ArrowUpRight aria-hidden="true" /></a>
          </Button>
        </div>
      </section>
    </div>
  );
}
