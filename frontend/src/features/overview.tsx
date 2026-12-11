import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";

import { ApplicationsTable } from "./applications";
import { applicationHref, careertrackRequest, dateTimeFormat, type Application, type ScheduleEntry } from "./application-data";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";

export function InterviewList({ base, demoSchedule, upcoming = false }: {
  base: string;
  demoSchedule?: ScheduleEntry[];
  upcoming?: boolean;
}) {
  const [schedule, setSchedule] = useState<ScheduleEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [openedAt] = useState(Date.now);
  const demo = demoSchedule !== undefined;
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    careertrackRequest<ScheduleEntry[]>("/api/interviews", "GET", { signal: controller.signal }).then((rows) => {
      if (!controller.signal.aborted) setSchedule(rows);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [demo]);

  if (error) return <p role="alert" className="text-sm text-destructive">Could not load the interview schedule.</p>;
  const entries = demoSchedule ?? schedule;
  if (!entries) return <p role="status" className="text-sm text-muted-foreground">Loading interviews…</p>;
  const rows = upcoming ? entries.filter((entry) => Date.parse(entry.starts_at) >= openedAt).slice(0, 4) : entries;
  if (!rows.length) return <EmptyState title={upcoming ? "No upcoming interviews" : "No interviews scheduled"}
    description="Schedule an interview from an application’s detail page." />;

  return (
    <ul className="divide-y divide-border border-y border-border">
      {rows.map((interview) => (
        <li key={interview.id} className="min-w-0 break-words py-3.5">
          <a href={applicationHref(base, interview.application_id)} className="font-semibold text-primary hover:underline">{interview.company_name}</a>
          <p className="mt-0.5 text-sm">{interview.title}</p>
          <time dateTime={interview.starts_at} className="mt-0.5 block text-sm text-muted-foreground">
            {dateTimeFormat.format(new Date(interview.starts_at))}
          </time>
          {interview.location && <p className="mt-0.5 text-sm text-muted-foreground">{interview.location}</p>}
        </li>
      ))}
    </ul>
  );
}

export function Overview({ base, applications, demoSchedule }: {
  base: string;
  applications: Application[];
  demoSchedule?: ScheduleEntry[];
}) {
  const totals = {
    applications: applications.length,
    inProgress: applications.filter(({ status }) => ["applied", "screening", "interview"].includes(status)).length,
    interviews: applications.filter(({ status }) => status === "interview").length,
    offers: applications.filter(({ status }) => status === "offer").length,
  };
  return (
    <div className="space-y-6 sm:space-y-9">
      <dl aria-label="Application summary" className="grid grid-cols-[1.18fr_1fr_1fr_.8fr] divide-x divide-border border-y border-border sm:grid-cols-[1.15fr_1fr_1fr_1fr]">
        <StatCard label="Applications" value={totals.applications} />
        <StatCard label="In progress" value={totals.inProgress} />
        <StatCard label="Interviews" value={totals.interviews} />
        <StatCard label="Offers" value={totals.offers} />
      </dl>

      <div className="grid items-start gap-8 min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(17.5rem,28%)] min-[1100px]:gap-7 xl:gap-10">
        <section aria-labelledby="recent-title" className="min-w-0">
          <header className="mb-2 flex min-h-9 items-center justify-between gap-2">
            <h2 id="recent-title" className="font-display text-[1.35rem] leading-tight font-medium sm:text-2xl">Recent applications</h2>
            <Button variant="ghost" size="small" className="-mr-2.5 text-primary hover:text-primary" asChild>
              <a href={`${base}/applications`}>View all <ArrowRight aria-hidden="true" /></a>
            </Button>
          </header>
          {applications.length ? <ApplicationsTable applications={applications.slice(0, 5)} label="Recent applications" base={base} />
            : <EmptyState title="No applications yet" description="Add your first application to see it here." />}
        </section>

        <section aria-labelledby="interviews-title" className="min-w-0 min-[1100px]:border-l min-[1100px]:border-border min-[1100px]:pl-7 xl:pl-9">
          <header className="mb-2 flex min-h-9 items-center">
            <h2 id="interviews-title" className="font-display text-[1.35rem] leading-tight font-medium sm:text-2xl">Upcoming interviews</h2>
          </header>
          <InterviewList base={base} demoSchedule={demoSchedule} upcoming />
          <Button variant="ghost" size="small" className="mt-1.5 -ml-2.5 text-primary hover:text-primary" asChild>
            <a href={`${base}/interviews`}>View schedule <ArrowRight aria-hidden="true" /></a>
          </Button>
        </section>
      </div>
    </div>
  );
}
