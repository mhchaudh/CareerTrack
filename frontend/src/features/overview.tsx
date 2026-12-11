import { ArrowRight } from "lucide-react";

import { ApplicationsTable } from "./applications";
import { demoApplications, demoInterviews, demoTotals, type DemoApplication } from "./sample-data";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";

export function InterviewList() {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {demoInterviews.map((interview) => (
        <li key={interview.company} className="flex min-w-0 gap-3.5 py-3.5">
          <div className="flex w-9 shrink-0 flex-col text-primary">
            <span className="text-xs leading-tight font-semibold tracking-wide uppercase">{interview.month}</span>
            <span className="font-display text-[1.65rem] leading-tight tabular-nums">{interview.day}</span>
          </div>
          <div className="min-w-0 grow">
            <p className="text-[15px] leading-snug font-semibold">{interview.company}</p>
            <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{interview.round}</p>
            <time dateTime={interview.startsAt} className="mt-0.5 block text-sm leading-snug text-muted-foreground">
              {interview.time}
            </time>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Overview({ base, applications }: { base: string; applications?: DemoApplication[] }) {
  const rows = applications ?? demoApplications;
  const totals = applications ? {
    applications: rows.length,
    inProgress: rows.filter(({ status }) => status !== "Closed" && status !== "Offer").length,
    interviews: demoInterviews.length,
    offers: rows.filter(({ status }) => status === "Offer").length,
  } : demoTotals;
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
          <ApplicationsTable applications={rows.slice(0, 5)} label="Recent demo applications" />
        </section>

        <section aria-labelledby="interviews-title" className="min-w-0 min-[1100px]:border-l min-[1100px]:border-border min-[1100px]:pl-7 xl:pl-9">
          <header className="mb-2 flex min-h-9 items-center">
            <h2 id="interviews-title" className="font-display text-[1.35rem] leading-tight font-medium sm:text-2xl">Upcoming interviews</h2>
          </header>
          <InterviewList />
          <Button variant="ghost" size="small" className="mt-1.5 -ml-2.5 text-primary hover:text-primary" asChild>
            <a href={`${base}/interviews`}>View schedule <ArrowRight aria-hidden="true" /></a>
          </Button>
        </section>
      </div>
    </div>
  );
}
