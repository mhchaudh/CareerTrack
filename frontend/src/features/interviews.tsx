import { useEffect, useState } from "react";

import { ActionDialog } from "@/components/ui/action-dialog";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  applicationHref, careertrackRequest, dateTimeFormat, deleteInterview, interviewOutcomeLabels, interviewTypeLabels, saveInterview, upcomingInterview,
  type Interview, type InterviewInput, type ScheduleEntry,
} from "./application-data";

const textArea = "mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-ring";

function formValue(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function localInput(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const [month, day, hours, minutes, seconds] = [
    date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(),
  ].map((part) => String(part).padStart(2, "0"));
  const local = `${year}-${month}-${day}T${hours}:${minutes}`;
  return seconds === "00" ? local : `${local}:${seconds}`;
}

function timestamp(form: FormData, name: string, original?: string | null) {
  const entered = formValue(form, name);
  if (!entered) return null;
  const normalized = entered.length > 16 ? entered.replace(/:00$/, "") : entered;
  const unchanged = original && localInput(new Date(original)) === normalized;
  const date = new Date(unchanged ? original : entered);
  if (!Number.isFinite(date.getTime()) || localInput(date) !== normalized)
    throw new Error("Choose a valid date and time in your local time zone.");
  const digits = unchanged && original.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/)?.[1];
  return date.toISOString().replace(/\.\d+Z$/, digits ? `.${digits}Z` : "Z");
}

export function InterviewEditor({ interview, onSave }: { interview?: Interview; onSave: (input: InterviewInput) => Promise<void> }) {
  const label = interview ? "Edit or reschedule" : "Schedule interview";
  return (
    <ActionDialog label={label} title={interview ? "Edit interview" : label}
      description={`Times use your local time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}).`}
      submit={interview ? "Save changes" : "Schedule"} onSave={async (form) => {
        const title = formValue(form, "title");
        const starts_at = timestamp(form, "starts_at", interview?.starts_at);
        const ends_at = timestamp(form, "ends_at", interview?.ends_at);
        if (!title || !starts_at) throw new Error("Enter the interview round and start time.");
        if (ends_at && Date.parse(ends_at) <= Date.parse(starts_at)) throw new Error("The interview must end after it starts.");
        await onSave({
          title, starts_at, ends_at, location: formValue(form, "location") || null,
          interview_type: (formValue(form, "interview_type") || null) as InterviewInput["interview_type"],
          interviewer_name: formValue(form, "interviewer_name") || null,
          preparation_notes: formValue(form, "preparation_notes") || null,
          outcome: (formValue(form, "outcome") || null) as InterviewInput["outcome"],
        });
      }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-sm">Interview round
          <Input className="mt-1" name="title" required maxLength={160} placeholder="Portfolio review" defaultValue={interview?.title} />
        </label>
        <label className="block min-w-0 text-sm">Interview type
          <Dropdown className="mt-1 w-full" aria-label="Interview type" name="interview_type" defaultValue={interview?.interview_type ?? ""}>
            <option value="">Select type</option>
            {Object.entries(interviewTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Dropdown>
        </label>
        <label className="block min-w-0 text-sm">Starts at
          <Input className="mt-1" name="starts_at" type="datetime-local" step={1} required
            defaultValue={interview && localInput(new Date(interview.starts_at))} />
        </label>
        <label className="block min-w-0 text-sm">Ends at
          <Input className="mt-1" name="ends_at" type="datetime-local" step={1}
            defaultValue={interview?.ends_at ? localInput(new Date(interview.ends_at)) : ""} />
        </label>
        <label className="block min-w-0 text-sm">Interviewer name
          <Input className="mt-1" name="interviewer_name" maxLength={200} defaultValue={interview?.interviewer_name ?? ""} />
        </label>
        <label className="block min-w-0 text-sm">Outcome
          <Dropdown className="mt-1 w-full" aria-label="Outcome" name="outcome" defaultValue={interview?.outcome ?? ""}>
            <option value="">No outcome recorded</option>
            {Object.entries(interviewOutcomeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Dropdown>
        </label>
      </div>
      <label className="block text-sm">Location or meeting URL
        <Input className="mt-1" name="location" maxLength={300} defaultValue={interview?.location ?? ""} />
      </label>
      <label className="block text-sm">Preparation notes
        <textarea aria-label="Preparation notes" name="preparation_notes" className={textArea} rows={4}
          maxLength={10000} defaultValue={interview?.preparation_notes ?? ""} />
      </label>
    </ActionDialog>
  );
}

export function InterviewCard({ interview, application, upcoming, onSave, onRemove }: {
  interview: Interview;
  application?: { company: string; href: string };
  upcoming: boolean;
  onSave: (input: InterviewInput) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  return (
    <li className={`min-w-0 break-words border-b border-border px-3 py-4 ${upcoming ? "border-l-2 border-l-primary bg-primary/5" : ""}`}>
      {application && <a href={application.href} className="text-sm text-primary underline underline-offset-2">{application.company}</a>}
      <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 className="font-semibold">{interview.title}</h4>
        {interview.outcome && <span className="text-sm text-muted-foreground">{interviewOutcomeLabels[interview.outcome]}</span>}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        <time dateTime={interview.starts_at}>{dateTimeFormat.format(new Date(interview.starts_at))}</time>
        {interview.ends_at && <> – <time dateTime={interview.ends_at}>{dateTimeFormat.format(new Date(interview.ends_at))}</time></>}
      </p>
      {(interview.interview_type || interview.interviewer_name) && (
        <p className="mt-1 text-sm">{[
          interview.interview_type && interviewTypeLabels[interview.interview_type], interview.interviewer_name,
        ].filter(Boolean).join(" · ")}</p>
      )}
      {interview.location && <p className="mt-1 text-sm">
        {/^https?:\/\//i.test(interview.location) ?
          <a href={interview.location} target="_blank" rel="noreferrer" className="text-primary underline">Open meeting link</a> :
          interview.location}
      </p>}
      {interview.preparation_notes && <div className="mt-3 border-t border-border pt-2 text-sm">
        <p className="font-medium">Preparation notes</p>
        <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">{interview.preparation_notes}</p>
      </div>}
      <div className="mt-3 flex flex-wrap gap-2">
        <InterviewEditor interview={interview} onSave={onSave} />
        <ActionDialog label="Delete interview" title="Delete interview?" description={`Remove ${interview.title} from this application?`}
          submit="Delete interview" destructive onSave={onRemove} />
      </div>
    </li>
  );
}

export function InterviewList({ base, demoSchedule, upcoming = false, onDemoUpdate }: {
  base: string;
  demoSchedule?: ScheduleEntry[];
  upcoming?: boolean;
  onDemoUpdate?: (id: string, update: (current: Interview[]) => Interview[]) => void;
}) {
  const [schedule, setSchedule] = useState<ScheduleEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
  }, [demo, attempt]);

  if (error) return <div className="flex flex-wrap items-center gap-3">
    <p role="alert" className="text-sm text-destructive">Could not load the interview schedule.</p>
    <Button variant="secondary" size="small" onClick={() => {
      setError(false);
      setAttempt((value) => value + 1);
    }}>Retry</Button>
  </div>;
  const entries = demoSchedule ?? schedule;
  if (!entries) return <p role="status" className="text-sm text-muted-foreground">Loading interviews…</p>;
  const byStart = (a: Interview, b: Interview) => Date.parse(a.starts_at) - Date.parse(b.starts_at);
  const next = entries.filter((entry) => upcomingInterview(entry, openedAt)).sort(byStart);
  const past = entries.filter((entry) => !upcomingInterview(entry, openedAt)).sort((a, b) => byStart(b, a));

  if (upcoming) return next.length ? (
    <ul className="divide-y divide-border border-y border-border">
      {next.slice(0, 4).map((entry) => (
        <li key={entry.id} className="min-w-0 break-words py-3.5">
          <a href={applicationHref(base, entry.application_id)} className="font-semibold text-primary hover:underline">{entry.company_name}</a>
          <p className="mt-0.5 text-sm">{entry.title}</p>
          <time dateTime={entry.starts_at} className="mt-0.5 block text-sm text-muted-foreground">
            {dateTimeFormat.format(new Date(entry.starts_at))}
          </time>
        </li>
      ))}
    </ul>
  ) : <EmptyState title="No upcoming interviews" description="Schedule an interview from an application’s detail page." />;

  function update(entry: ScheduleEntry, replacement?: Interview) {
    const updateRows = <T extends Interview>(rows: T[]) => replacement
      ? rows.map((row) => row.id === entry.id ? { ...row, ...replacement } : row)
      : rows.filter((row) => row.id !== entry.id);
    if (demo) onDemoUpdate?.(entry.application_id, updateRows);
    else setSchedule((current) => current && updateRows(current));
  }

  return (
    <div className="max-w-4xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground">Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}.</p>
        <Button variant="secondary" size="small" asChild><a href={`${base}/applications`}>Schedule from an application</a></Button>
      </div>
      <div className="grid items-start gap-8 md:grid-cols-2">
        {([{ name: "Upcoming", rows: next, upcoming: true },
          { name: "Past & completed", rows: past, upcoming: false }]).map((group) => (
          <section key={group.name} aria-label={group.name} className="min-w-0">
            <h2 className="flex items-center justify-between gap-2 border-b border-border pb-2 font-display text-xl">
              {group.name}<span className="font-sans text-sm tabular-nums text-muted-foreground">{group.rows.length}</span>
            </h2>
            {group.rows.length ? <ul>
              {group.rows.map((entry) => (
                <InterviewCard key={entry.id} interview={entry} upcoming={group.upcoming}
                  application={{ company: entry.company_name, href: applicationHref(base, entry.application_id) }}
                  onSave={async (input) => update(entry, await saveInterview(entry.application_id, input, demo, entry))}
                  onRemove={async () => { await deleteInterview(entry.application_id, entry.id, demo); update(entry); }} />
              ))}
            </ul> : <p className="py-4 text-sm text-muted-foreground">
              {group.upcoming ? "No upcoming interviews." : "No past or completed interviews."}
            </p>}
          </section>
        ))}
      </div>
    </div>
  );
}
