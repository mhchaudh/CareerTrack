import {
  dateTimeFormat, formatDate, interviewOutcomeLabels, statusLabels,
  type Application, type ApplicationActivity,
} from "./application-data";

type TimelineEntry = { id: string; time: string; title: string; detail?: string };

const followUpTitles = {
  set: "Follow-up set", rescheduled: "Follow-up rescheduled", removed: "Follow-up removed",
  completed: "Follow-up completed", reopened: "Follow-up reopened",
} as const;

export function ApplicationTimeline({ application, history, followUps, interviews }: {
  application: Application;
  history: ApplicationActivity["status_history"];
  followUps: ApplicationActivity["follow_up_history"];
  interviews: ApplicationActivity["interviews"];
}) {
  const firstStatus = history[0];
  const initialStatus = firstStatus
    ? firstStatus.previous_status ?? firstStatus.new_status
    : application.status;
  const events: TimelineEntry[] = [{
    id: "created", time: application.created_at, title: "Application created", detail: statusLabels[initialStatus],
  }];

  for (const change of history) {
    if (change.previous_status) {
      events.push({
        id: change.id, time: change.changed_at, title: "Status changed",
        detail: `${statusLabels[change.previous_status]} → ${statusLabels[change.new_status]}`,
      });
    }
  }
  for (const change of followUps) {
    events.push({
      id: change.id, time: change.changed_at, title: followUpTitles[change.kind],
      detail: change.kind === "rescheduled"
        ? `${formatDate(change.previous_date)} → ${formatDate(change.follow_up_on)}`
        : formatDate(change.follow_up_on ?? change.previous_date),
    });
  }
  for (const interview of interviews) {
    events.push({
      id: `${interview.id}-scheduled`, time: interview.created_at, title: "Interview scheduled",
      detail: `${interview.title} · ${dateTimeFormat.format(new Date(interview.original_starts_at ?? interview.starts_at))}`,
    });
    if (interview.rescheduled_at) {
      events.push({
        id: `${interview.id}-rescheduled`, time: interview.rescheduled_at, title: "Interview rescheduled",
        detail: `${interview.title} · ${dateTimeFormat.format(new Date(interview.starts_at))}`,
      });
    }
    if (interview.outcome && interview.outcome_recorded_at) {
      events.push({
        id: `${interview.id}-outcome`, time: interview.outcome_recorded_at, title: "Interview outcome",
        detail: `${interview.title} · ${interviewOutcomeLabels[interview.outcome]}`,
      });
    }
  }

  events.sort((left, right) => Date.parse(left.time) - Date.parse(right.time));

  return (
    <ol className="mt-4 ml-1.5 border-l border-border">
      {events.map(({ id, time, title, detail }) => (
        <li key={id} className="relative pl-4 pb-4 last:pb-0">
          <span aria-hidden="true" className="absolute top-1.5 -left-1 size-2 rounded-full bg-primary" />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-sm font-semibold">{title}</p>
            <time dateTime={time} title={time} className="text-xs text-muted-foreground">
              {dateTimeFormat.format(new Date(time))}
            </time>
          </div>
          {detail && <p className="mt-0.5 break-words text-sm text-muted-foreground">{detail}</p>}
        </li>
      ))}
    </ol>
  );
}
