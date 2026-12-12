import { cn } from "@/lib/utils";
import { applicationHref, followUpLabels, followUpState, formatDate, type Application } from "./application-data";

export function FollowUpIndicator({ application, today, className }: {
  application: Application;
  today: string;
  className?: string;
}) {
  const date = application.follow_up_on;
  if (!date) return null;
  const state = followUpState(application, today);
  return (
    <span className={cn("inline-block text-xs text-muted-foreground", className)}>
      <span className={cn("font-medium", state === "overdue" && "text-destructive",
        state === "today" && "text-primary", state === "completed" && "text-positive")}>
        {followUpLabels[state]}
      </span>{" · "}
      <time dateTime={date}>{formatDate(date)}</time>
    </span>
  );
}

export function UpcomingFollowUps({ applications, base, today }: {
  applications: Application[];
  base: string;
  today: string;
}) {
  const rows = applications.filter((application) =>
    application.follow_up_on && !application.follow_up_completed_at && application.follow_up_on >= today)
    .sort((a, b) => (a.follow_up_on ?? "").localeCompare(b.follow_up_on ?? "")).slice(0, 4);

  return (
    <section aria-labelledby="upcoming-follow-ups">
      <h2 id="upcoming-follow-ups" className="mb-2 border-b border-border pb-2 font-display text-[1.35rem] font-medium sm:text-2xl">
        Upcoming follow-ups
      </h2>
      {rows.length ? (
        <ul className="divide-y divide-border">
          {rows.map((application) => (
            <li key={application.id} className="min-w-0 break-words py-2.5">
              <a href={applicationHref(base, application.id)} className="block text-sm font-semibold text-primary hover:underline">
                {application.company_name}
              </a>
              <p className="text-sm text-muted-foreground">{application.role_title}</p>
              <FollowUpIndicator application={application} today={today} />
            </li>
          ))}
        </ul>
      ) : <p className="py-2 text-sm text-muted-foreground">No upcoming follow-ups.</p>}
    </section>
  );
}
