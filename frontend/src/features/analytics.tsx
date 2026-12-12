import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { careertrackRequest, localDate, statusLabels, type ApplicationStatus } from "./application-data";

const rateLabels = {
  responses: "Response rate", interviews: "Interview conversion", offers: "Offer rate", rejections: "Rejection rate",
} as const;
type Rate = keyof typeof rateLabels;
type Count = { start_date: string; submitted: number };
type AnalyticsData = {
  totals: Record<Rate, number> & {
    submitted: number;
    undated: number;
    missing_initial_history: number;
    response_samples: number;
    average_response_days: number | null;
  };
  rates: Record<Rate, number | null>;
  weekly: Count[];
  monthly: Count[];
  distribution: { status: ApplicationStatus; count: number }[];
  sources: ({ source: string | null; submitted: number } & Record<Rate, number>)[];
};

const tick = { fill: "var(--color-muted-foreground)", fontSize: 12 };
const tooltip = {
  backgroundColor: "var(--color-surface)", borderColor: "var(--color-border)",
  color: "var(--color-foreground)", borderRadius: "6px", fontSize: "14px",
};
const weekFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit", timeZone: "UTC" });

function SubmissionChart({ weekly, monthly }: { weekly: Count[]; monthly: Count[] }) {
  const [unit, setUnit] = useState<"week" | "month">("week");
  const series = unit === "week" ? weekly : monthly;
  const formatter = unit === "week" ? weekFormat : monthFormat;
  const formatLabel = (value: string) => formatter.format(new Date(value + "T00:00:00Z"));

  return (
    <section aria-labelledby="analytics-submissions" className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <h2 id="analytics-submissions" className="font-display text-xl sm:text-2xl">Submissions over time</h2>
        <div role="group" aria-label="Submission period" className="flex gap-1">
          {(["week", "month"] as const).map((period) => (
            <Button key={period} variant={unit === period ? "secondary" : "ghost"} size="small"
              aria-pressed={unit === period} onClick={() => setUnit(period)}>
              {period === "week" ? "Week" : "Month"}
            </Button>
          ))}
        </div>
      </div>
      {series.some((entry) => entry.submitted > 0) ? (
        <div className="h-56 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-border)" />
              <XAxis dataKey="start_date" tickFormatter={formatLabel} tick={tick} tickLine={false} minTickGap={8} />
              <YAxis allowDecimals={false} tick={tick} width={34} axisLine={false} tickLine={false} />
              <Tooltip labelFormatter={(label) => formatLabel(String(label))} contentStyle={tooltip}
                itemStyle={{ color: "var(--color-foreground)" }} cursor={{ fill: "var(--color-muted)" }} />
              <Bar dataKey="submitted" name="Submitted" fill="var(--color-primary)" maxBarSize={42}
                radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="py-4 text-sm text-muted-foreground">No dated submissions in the last {unit === "week" ? "eight weeks" : "six months"}.</p>}
    </section>
  );
}

function StatusChart({ distribution }: { distribution: AnalyticsData["distribution"] }) {
  const counts = new Map(distribution.map((row) => [row.status, row.count]));
  const data = (Object.keys(statusLabels) as ApplicationStatus[]).map((status) => ({
    status: statusLabels[status], count: counts.get(status) ?? 0,
  }));
  return (
    <section aria-labelledby="analytics-status" className="min-w-0">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
        <h2 id="analytics-status" className="font-display text-xl sm:text-2xl">Current statuses</h2>
        <span className="text-xs text-muted-foreground">All applications</span>
      </div>
      <div className="h-56 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke="var(--color-border)" />
            <XAxis type="number" allowDecimals={false} tick={tick} tickLine={false} />
            <YAxis type="category" dataKey="status" tick={tick} width={76} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={tooltip} itemStyle={{ color: "var(--color-foreground)" }} cursor={{ fill: "var(--color-muted)" }} />
            <Bar dataKey="count" name="Applications" fill="var(--color-primary)" maxBarSize={16}
              radius={[0, 3, 3, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function SourceOutcomes({ sources }: { sources: AnalyticsData["sources"] }) {
  return (
    <section aria-labelledby="analytics-sources" className="min-w-0">
      <h2 id="analytics-sources" className="border-b border-border pb-2 font-display text-xl sm:text-2xl">Outcomes by source</h2>
      {sources.length ? <>
        <p className="mb-2 pt-2 text-sm text-muted-foreground">An application can count toward more than one outcome.</p>
        <div className="overflow-x-auto">
          <Table aria-label="Application outcomes by source" className="min-w-[34rem]">
            <TableHeader>
              <TableRow>
                {["Source", "Submitted", "Responses", "Interviews", "Offers", "Rejections"].map((label) =>
                  <TableHead key={label} className={label === "Source" ? undefined : "text-right"}>{label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <tbody>
              {sources.map(({ source, submitted, ...outcomes }) => (
                <TableRow key={source ?? ""}>
                  <TableCell className="max-w-52 break-words font-semibold">{source ?? "No source"}</TableCell>
                  <TableCell className="text-right tabular-nums">{submitted}</TableCell>
                  {(Object.keys(rateLabels) as Rate[]).map((key) =>
                    <TableCell key={key} className="text-right tabular-nums">{outcomes[key]}</TableCell>)}
                </TableRow>
              ))}
            </tbody>
          </Table>
        </div>
      </> : <p className="py-4 text-sm text-muted-foreground">Source outcomes appear once you have submitted applications.</p>}
    </section>
  );
}

function AnalyticsReport({ data }: { data: AnalyticsData }) {
  const { totals, rates, weekly, monthly, distribution, sources } = data;
  if (!distribution.length) return <EmptyState title="No applications to analyze"
    description="Add and submit an application to start tracking your results." />;

  return (
    <div className="space-y-7">
      <section aria-label="Submission metrics">
        <dl className="grid grid-cols-2 gap-px border-y border-border bg-border sm:grid-cols-3 xl:grid-cols-6">
          <StatCard label="Submitted" value={totals.submitted} />
          {(Object.keys(rateLabels) as Rate[]).map((key) => (
            <StatCard key={key} label={rateLabels[key]} value={rates[key] === null ? "—" : `${rates[key]}%`}
              note={totals.submitted ? `${totals[key]} of ${totals.submitted} submitted` : undefined} />
          ))}
          <StatCard label="Avg. first response" value={totals.average_response_days === null ? "—" : `${totals.average_response_days} d`}
            note={totals.response_samples ? `${totals.response_samples} dated ${totals.response_samples === 1 ? "response" : "responses"}` : "No reliable dates yet"} />
        </dl>
        <p className="mt-2 text-sm text-muted-foreground">
          Rates use milestones recorded since an application last entered Saved or Applied.
          {totals.undated > 0 && ` ${totals.undated} undated ${totals.undated === 1 ? "submission is" : "submissions are"} excluded from date-based metrics.`}
          {totals.missing_initial_history > 0 && ` ${totals.missing_initial_history} ${totals.missing_initial_history === 1 ? "submission lacks" : "submissions lack"} an initial history entry.`}
        </p>
      </section>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <SubmissionChart weekly={weekly} monthly={monthly} />
        <StatusChart distribution={distribution} />
      </div>
      <SourceOutcomes sources={sources} />
    </div>
  );
}

export default function Analytics({ demo, base }: { demo: boolean; base: string }) {
  const [today] = useState(localDate);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; data?: AnalyticsData; failed?: boolean }>();
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ as_of: today, time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    careertrackRequest<AnalyticsData>(`/api/analytics?${params}`, "GET", { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ attempt, data });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ attempt, failed: true });
    });
    return () => controller.abort();
  }, [attempt, demo, today]);

  if (demo) return <EmptyState title="Analytics uses your account history"
    description="Sign in to see submission trends and outcomes across your applications." />;
  if (result?.attempt !== attempt) return <p role="status" className="text-sm text-muted-foreground">Loading analytics…</p>;
  if (result.failed || !result.data) return <div className="flex flex-wrap items-center gap-3">
    <p role="alert" className="text-sm text-destructive">Could not load analytics.</p>
    <Button variant="secondary" size="small" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>
  </div>;
  if (!result.data.distribution.length) return <div className="space-y-4">
    <AnalyticsReport data={result.data} />
    <Button asChild><a href={`${base}/applications`}>Go to applications</a></Button>
  </div>;
  return <AnalyticsReport data={result.data} />;
}
