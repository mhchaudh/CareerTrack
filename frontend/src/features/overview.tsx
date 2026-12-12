import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard } from "@/components/ui/stat-card";
import {
  applicationHref, careertrackRequest, dateTimeFormat, formatDate, localDate, statusLabels,
  type Application, type ApplicationActivity, type ApplicationInput, type ApplicationStatus, type ScheduleEntry,
} from "./application-data";
import { AddApplication } from "./applications";
import { demoDashboard, type Dashboard, type RecentActivity } from "./dashboard-data";

const weekLabel = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

function SubmissionsChart({ weeks }: { weeks: Dashboard["weekly"] }) {
  const maximum = Math.max(0, ...weeks.map(({ submitted }) => submitted));
  return (
    <section aria-labelledby="submissions-chart">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
        <h2 id="submissions-chart" className="font-display text-xl sm:text-2xl">Applications submitted</h2>
        <span className="text-xs text-muted-foreground">Last six weeks</span>
      </div>
      {maximum ? (
        <ol aria-label="Submissions by week" className="grid grid-cols-6 gap-2 sm:gap-4">
          {weeks.map(({ week_start, submitted }, index) => (
            <li key={week_start} className="min-w-0 text-center" aria-label={`Week of ${formatDate(week_start)}: ${submitted} submitted`}>
              <div className="flex h-28 flex-col justify-end border-b border-border" aria-hidden="true">
                <span className="mb-1 text-xs font-medium tabular-nums">{submitted}</span>
                <div className={index === weeks.length - 1 ? "mx-auto w-3/4 bg-primary" : "mx-auto w-3/4 bg-primary/45"}
                  style={{ height: `${submitted / maximum * 76}%` }} />
              </div>
              <time dateTime={week_start} className="mt-2 block text-xs text-muted-foreground">{weekLabel.format(new Date(week_start + "T00:00:00Z"))}</time>
            </li>
          ))}
        </ol>
      ) : <p className="py-3 text-sm text-muted-foreground">Add an application date to see submissions by week.</p>}
    </section>
  );
}

function activityDescription(entry: RecentActivity) {
  if (entry.kind === "status") return `Moved to ${statusLabels[entry.detail as ApplicationStatus]}`;
  if (entry.kind === "interview") return `Interview scheduled · ${entry.detail}`;
  return "Application created";
}

function RecentApplications({ base, entries }: { base: string; entries: Dashboard["recent"] }) {
  return (
    <section aria-labelledby="recent-activity">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
        <h2 id="recent-activity" className="font-display text-xl sm:text-2xl">Recent activity</h2>
        <Button variant="ghost" size="small" asChild>
          <a href={`${base}/applications`}>View applications <ArrowRight aria-hidden="true" /></a>
        </Button>
      </div>
      {entries.length ? (
        <ul className="divide-y divide-border">
          {entries.map((entry) => (
            <li key={`${entry.kind}-${entry.id}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3">
              <div className="min-w-0 break-words">
                <a href={applicationHref(base, entry.application_id)} className="text-sm font-semibold text-primary hover:underline">
                  {entry.company_name} <span className="font-normal text-foreground">· {entry.role_title}</span>
                </a>
                <p className="text-sm text-muted-foreground">{activityDescription(entry)}</p>
              </div>
              <time dateTime={entry.occurred_at} className="text-xs text-muted-foreground">
                {dateTimeFormat.format(new Date(entry.occurred_at))}
              </time>
            </li>
          ))}
        </ul>
      ) : <p className="py-3 text-sm text-muted-foreground">Recent changes will appear here.</p>}
    </section>
  );
}

function DashboardSchedule({ base, data }: { base: string; data: Dashboard }) {
  return (
    <aside className="min-w-0 space-y-6 lg:border-l lg:border-border lg:pl-6">
      <section aria-labelledby="dashboard-follow-ups">
        <h2 id="dashboard-follow-ups" className="border-b border-border pb-2 font-display text-xl sm:text-2xl">Follow-ups</h2>
        {([{ label: "Overdue", overdue: true }, { label: "Upcoming", overdue: false }]).map(({ label, overdue }) => {
          const rows = data.follow_ups.filter((entry) => entry.overdue === overdue);
          return (
            <div key={label} className="mt-3">
              <h3 className={`text-sm font-semibold ${overdue && rows.length ? "text-destructive" : ""}`}>{label}</h3>
              {rows.length ? (
                <ul className="divide-y divide-border">
                  {rows.map((entry) => (
                    <li key={entry.application_id} className="min-w-0 break-words py-2 text-sm">
                      <a href={applicationHref(base, entry.application_id)} className="font-medium text-primary hover:underline">{entry.company_name}</a>
                      <p className="text-xs text-muted-foreground">{entry.role_title} ·{" "}
                        {entry.follow_up_on === data.as_of ? "Due today" : <time dateTime={entry.follow_up_on}>{formatDate(entry.follow_up_on)}</time>}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1 text-xs text-muted-foreground">No {label.toLowerCase()} follow-ups.</p>}
            </div>
          );
        })}
      </section>
      <section aria-labelledby="dashboard-interviews">
        <h2 id="dashboard-interviews" className="border-b border-border pb-2 font-display text-xl sm:text-2xl">Upcoming interviews</h2>
        {data.upcoming_interviews.length ? (
          <ul className="divide-y divide-border">
            {data.upcoming_interviews.map((entry) => (
              <li key={entry.id} className="min-w-0 break-words py-2.5 text-sm">
                <a href={applicationHref(base, entry.application_id)} className="font-medium text-primary hover:underline">{entry.company_name}</a>
                <p>{entry.title}</p>
                <time dateTime={entry.starts_at} className="text-xs text-muted-foreground">{dateTimeFormat.format(new Date(entry.starts_at))}</time>
              </li>
            ))}
          </ul>
        ) : <p className="py-3 text-sm text-muted-foreground">No upcoming interviews.</p>}
        <Button variant="ghost" size="small" className="-ml-2.5" asChild>
          <a href={`${base}/interviews`}>View schedule <ArrowRight aria-hidden="true" /></a>
        </Button>
      </section>
    </aside>
  );
}

export function Overview({ base, saveApplication, demoRows, demoSchedule, demoActivity }: {
  base: string;
  saveApplication: (input: ApplicationInput) => Promise<void>;
  demoRows?: Application[];
  demoSchedule?: ScheduleEntry[];
  demoActivity?: Record<string, ApplicationActivity>;
}) {
  const [today] = useState(localDate);
  const [now] = useState(Date.now);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; data?: Dashboard; error?: boolean }>();
  const demo = demoRows !== undefined;
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    careertrackRequest<Dashboard>(`/api/dashboard?as_of=${today}`, "GET", { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ attempt, data });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ attempt, error: true });
    });
    return () => controller.abort();
  }, [attempt, demo, today]);

  const active = result?.attempt === attempt ? result : undefined;
  const data = demoRows ? demoDashboard(today, now, demoRows, demoSchedule ?? [], demoActivity ?? {}) : active?.data;
  const summary = data?.summary;

  return (
    <div className="space-y-5 sm:space-y-7">
      <section aria-labelledby="dashboard-summary">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="dashboard-summary" className="font-display text-xl sm:text-2xl">Application summary</h2>
          <AddApplication onSave={async (input) => {
            await saveApplication(input);
            setAttempt((value) => value + 1);
          }} />
        </div>
        {summary && <dl aria-label="Dashboard statistics" className="grid grid-cols-2 gap-px border-y border-border bg-border sm:grid-cols-4">
          <StatCard label="Submitted" value={summary.submitted} note={`${summary.submitted_this_week} this week`} />
          <StatCard label="Active applications" value={summary.active} note={`${summary.awaiting_response} awaiting a response`} />
          <StatCard label="Interview rounds" value={summary.interviews} />
          <StatCard label="Offers" value={summary.offers} />
        </dl>}
      </section>
      {!data && (active?.error ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-destructive">Could not load your dashboard.</p>
          <Button variant="secondary" size="small" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>
        </div>
      ) : <p role="status" className="text-sm text-muted-foreground">Loading dashboard…</p>)}
      {data && !data.summary.application_count && <EmptyState title="No applications yet"
        description="Add an application to track its progress, schedule interviews, and plan follow-ups." />}
      {data && data.summary.application_count > 0 && (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,30%)]">
          <div className="min-w-0 space-y-7">
            <SubmissionsChart weeks={data.weekly} />
            <RecentApplications base={base} entries={data.recent} />
          </div>
          <DashboardSchedule base={base} data={data} />
        </div>
      )}
    </div>
  );
}
