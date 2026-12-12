import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import {
  applicationRequest, dateTimeFormat, detailFields, documentKinds, documentPath, employmentLabels, formatDate, interviewOutcomeLabels, statusLabels, uploadDocument,
  type Application, type ApplicationActivity, type ApplicationDetails, type ApplicationStatus,
  type Interview, type InterviewInput, type InterviewOutcome, type Note, type DocumentKind,
} from "./application-data";
import { ApplicationTimeline } from "./application-timeline";
import { ApplicationForm } from "./application-form";
import type { ApplicationActions } from "./applications";

const textareaClass = "mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-ring";

function value(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function ActionDialog({ label, title = label, description, submit = "Save", onSave, children, destructive = false }: {
  label: string;
  title?: string;
  description: string;
  submit?: string;
  onSave: (data: FormData) => Promise<void>;
  children?: ReactNode;
  destructive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await onSave(data);
      setOpen(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the changes.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (pending) return;
      setError("");
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button variant={destructive ? "ghost" : "secondary"} size="small" className={destructive ? "text-destructive" : undefined}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-9">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form className="mt-5 space-y-4" onSubmit={submitForm}>
          {children && <fieldset disabled={pending} className="space-y-3">{children}</fieldset>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending} className={destructive ? "bg-destructive text-white hover:bg-destructive/85" : undefined}>
              {pending ? "Working…" : submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0">
    <dt className="text-sm text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 break-words text-sm">{children ?? "—"}</dd>
  </div>;
}

function NoteDialog({ note, save }: { note?: Note; save: (body: string, note?: Note) => Promise<void> }) {
  return (
    <ActionDialog label={note ? "Edit note" : "Add note"}
      description={note ? "The original timestamp is kept when you edit a note." : "Add an update to this application."}
      onSave={async (form) => {
        const body = value(form, "body");
        if (!body) throw new Error("Enter a note before saving.");
        await save(body, note);
      }}>
      <label className="block text-sm">Note
        <textarea aria-label="Note" name="body" className={textareaClass} rows={5} required maxLength={10000} defaultValue={note?.body} />
      </label>
    </ActionDialog>
  );
}

function interviewTimestamp(form: FormData, name: string) {
  const entered = value(form, name);
  if (!entered) return null;
  const parsed = new Date(entered);
  if (!Number.isFinite(parsed.getTime())) throw new Error("Enter a valid interview date and time.");
  return parsed.toISOString().replace(".000Z", "Z");
}

function InterviewDialog({ save }: { save: (input: InterviewInput) => Promise<void> }) {
  return (
    <ActionDialog label="Schedule interview" description="Times are shown in your device’s time zone." submit="Schedule"
      onSave={async (form) => {
        const title = value(form, "title");
        const starts_at = interviewTimestamp(form, "starts_at");
        const ends_at = interviewTimestamp(form, "ends_at");
        if (!title || !starts_at) throw new Error("Enter an interview title and start time.");
        if (ends_at && ends_at <= starts_at) throw new Error("The interview must end after it starts.");
        await save({ title, starts_at, ends_at, location: value(form, "location") || null });
      }}>
      <label className="block text-sm">Interview title<Input className="mt-1" name="title" required maxLength={160} /></label>
      <label className="block text-sm">Starts at<Input className="mt-1" name="starts_at" type="datetime-local" required /></label>
      <label className="block text-sm">Ends at<Input className="mt-1" name="ends_at" type="datetime-local" /></label>
      <label className="block text-sm">Location or meeting link<Input className="mt-1" name="location" maxLength={300} /></label>
    </ActionDialog>
  );
}

export function ApplicationDetailPage({ application, base, actions, initialActivity, demoActivity, updateDemoActivity }: {
  application: Application;
  base: string;
  actions: ApplicationActions;
  initialActivity: ApplicationActivity;
  demoActivity?: ApplicationActivity;
  updateDemoActivity: (id: string, update: (current: ApplicationActivity) => ApplicationActivity) => void;
}) {
  const { id, company_name, role_title } = application;
  const demo = demoActivity !== undefined;
  const [liveActivity, setLiveActivity] = useState(initialActivity);
  const [editing, setEditing] = useState(false);
  const [activityError, setActivityError] = useState(false);
  const activity = demoActivity ?? liveActivity;

  function updateActivity(update: (current: ApplicationActivity) => ApplicationActivity) {
    if (demo) updateDemoActivity(id, update);
    else setLiveActivity(update);
  }

  async function refreshTimeline() {
    if (demo) return;
    try {
      const { status_history, interviews } = await applicationRequest<ApplicationActivity>("GET", { id });
      updateActivity((current) => ({ ...current, status_history, interviews }));
      setActivityError(false);
    } catch {
      setActivityError(true);
    }
  }

  async function saveDetails(form: FormData) {
    const input = Object.fromEntries(detailFields.map(([name]) => [name, value(form, name) || null])) as ApplicationDetails;
    if (!demo) await applicationRequest<void>("PUT", { id, resource: "details", input });
    updateActivity((current) => ({ ...current, ...input }));
  }

  async function saveNote(body: string, note?: Note) {
    const now = new Date().toISOString();
    if (note) {
      if (!demo) await applicationRequest<void>("PUT", { id, resource: `notes/${encodeURIComponent(note.id)}`, input: { body } });
      updateActivity((current) => ({
        ...current, note_entries: current.note_entries.map((entry) =>
          entry.id === note.id ? { ...entry, body, updated_at: now } : entry),
      }));
      return;
    }
    const created = demo ? { id: crypto.randomUUID() } :
      await applicationRequest<{ id: string }>("POST", { id, resource: "notes", input: { body } });
    updateActivity((current) => ({
      ...current, note_entries: [{ id: created.id, body, created_at: now, updated_at: null }, ...current.note_entries],
    }));
  }

  async function removeNote(noteId: string) {
    if (!demo) await applicationRequest<void>("DELETE", { id, resource: `notes/${encodeURIComponent(noteId)}` });
    updateActivity((current) => ({ ...current, note_entries: current.note_entries.filter((entry) => entry.id !== noteId) }));
  }

  async function scheduleInterview(input: InterviewInput) {
    const created = demo ? { id: crypto.randomUUID() } :
      await applicationRequest<{ id: string }>("POST", { id, resource: "interviews", input });
    const interview: Interview = {
      ...input, id: created.id, created_at: new Date().toISOString(), outcome: null, outcome_recorded_at: null,
    };
    updateActivity((current) => ({ ...current, interviews: [...current.interviews, interview] }));
    await refreshTimeline();
  }

  async function saveInterviewOutcome(interview: Interview, outcome: InterviewOutcome | null) {
    if (!demo) await applicationRequest<void>("PUT", {
      id, resource: `interviews/${encodeURIComponent(interview.id)}/outcome`, input: { outcome },
    });
    if (outcome !== interview.outcome) {
      const recordedAt = outcome ? new Date().toISOString() : null;
      updateActivity((current) => ({
        ...current, interviews: current.interviews.map((entry) =>
          entry.id === interview.id ? { ...entry, outcome, outcome_recorded_at: recordedAt } : entry),
      }));
    }
    await refreshTimeline();
  }

  async function saveDocument(kind: DocumentKind, form: FormData) {
    const file = form.get("document");
    if (!(file instanceof File) || !file.size || file.size > 2 * 1024 * 1024)
      throw new Error("Choose a document up to 2 MB.");
    if (!/\.(pdf|doc|docx)$/i.test(file.name))
      throw new Error("Choose a PDF, DOC, or DOCX document.");
    const document = demo
      ? { filename: file.name, size: file.size, uploaded_at: new Date().toISOString(), localFile: file }
      : await uploadDocument(id, kind, file);
    updateActivity((current) => ({
      ...current, documents: { ...current.documents, [kind]: document },
    }));
  }

  async function removeDocument(kind: DocumentKind) {
    if (!demo) await applicationRequest<void>("DELETE", { id, resource: `documents/${kind}` });
    updateActivity((current) => {
      const documents = { ...current.documents };
      delete documents[kind];
      return { ...current, documents };
    });
  }

  function downloadDemoDocument(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const safeUrl = application.job_url && /^https?:\/\//i.test(application.job_url) ? application.job_url : null;
  const salary = [application.salary_min, application.salary_max].filter((amount) => amount !== null).join(" – ");

  return (
    <article className="space-y-7">
      <a href={`${base}/applications`} className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to applications
      </a>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="min-w-0">
          <h2 className="break-words font-display text-3xl leading-tight tracking-tight sm:text-4xl">{company_name}</h2>
          <p className="mt-1 break-words text-lg text-muted-foreground">{role_title} <span aria-hidden="true">·</span> <span className="text-primary">{statusLabels[application.status]}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Dialog open={editing} onOpenChange={setEditing}>
            <DialogTrigger asChild><Button size="small">Edit application</Button></DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogTitle>Edit application</DialogTitle>
              <DialogDescription>{company_name} · {role_title}</DialogDescription>
              <ApplicationForm initial={application} submitLabel="Save changes" onCancel={() => setEditing(false)}
                onSave={async (input) => {
                  await actions.save(input, id);
                  await refreshTimeline();
                  setEditing(false);
                }} />
            </DialogContent>
          </Dialog>
          <ActionDialog label="Update status" description="Change the current stage of this application."
            onSave={async (form) => {
              await actions.patch(id, "status", { status: value(form, "status") as ApplicationStatus });
              await refreshTimeline();
            }}>
            <label className="block text-sm">Current status
              <Dropdown className="mt-1 w-full" name="status" defaultValue={application.status}>
                {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Dropdown>
            </label>
          </ActionDialog>
          <ActionDialog label="Set follow-up" description="Choose a date to follow up. Clear the date to remove the follow-up."
            onSave={(form) => actions.patch(id, "follow-up", { follow_up_on: value(form, "follow_up_on") || null })}>
            <label className="block text-sm">Follow-up date<Input className="mt-1" name="follow_up_on" type="date"
              min="0001-01-01" max="9999-12-31" defaultValue={application.follow_up_on ?? ""} /></label>
          </ActionDialog>
          <InterviewDialog save={scheduleInterview} />
        </div>
      </header>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1.55fr)_minmax(17rem,1fr)]">
        <div className="min-w-0 space-y-7">
          <section aria-labelledby="application-overview">
            <h3 id="application-overview" className="mb-3 font-display text-xl">Overview</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-border py-4 sm:grid-cols-3">
              <Fact label="Location">{application.location}</Fact>
              <Fact label="Employment type">{application.employment_type && employmentLabels[application.employment_type]}</Fact>
              <Fact label="Salary">{salary ? `${application.currency} ${salary}` : null}</Fact>
              <Fact label="Application source">{application.source}</Fact>
              <Fact label="Application date">{formatDate(application.applied_on)}</Fact>
              <Fact label="Deadline">{formatDate(application.deadline)}</Fact>
              <Fact label="Follow-up date">{formatDate(application.follow_up_on)}</Fact>
              <Fact label="Job listing">{safeUrl ? <a href={safeUrl} target="_blank" rel="noreferrer" className="text-primary underline">Open listing</a> : null}</Fact>
            </dl>
          </section>

          <section aria-labelledby="activity-timeline">
            <h3 id="activity-timeline" className="border-b border-border pb-2 font-display text-xl">Activity timeline</h3>
            {activityError && <div className="mt-3 flex flex-wrap items-center gap-2">
              <p role="alert" className="text-sm text-destructive">Could not refresh the timeline.</p>
              <Button variant="secondary" size="small" onClick={refreshTimeline}>Retry</Button>
            </div>}
            <ApplicationTimeline application={application} history={activity.status_history} interviews={activity.interviews} />
          </section>

            <section aria-labelledby="job-description">
              <h3 id="job-description" className="mb-3 font-display text-xl">Job description</h3>
              <p className="break-words whitespace-pre-wrap text-sm leading-relaxed">
                {activity.job_description ?? <span className="text-muted-foreground">No job description added.</span>}
              </p>
            </section>

            <section aria-labelledby="application-notes">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <h3 id="application-notes" className="font-display text-xl">Notes</h3>
                <NoteDialog save={saveNote} />
              </div>
              {application.notes && <div className="border-b border-border py-3">
                <p className="mb-1 text-sm font-semibold">Application summary</p>
                <p className="break-words whitespace-pre-wrap text-sm">{application.notes}</p>
              </div>}
              {activity.note_entries.length ? (
                <ul className="divide-y divide-border">
                  {activity.note_entries.map((note) => (
                    <li className="py-4" key={note.id}>
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <p className="text-xs text-muted-foreground">
                          <time dateTime={note.created_at}>{dateTimeFormat.format(new Date(note.created_at))}</time>
                          {note.updated_at && <> · Edited <time dateTime={note.updated_at}>{dateTimeFormat.format(new Date(note.updated_at))}</time></>}
                        </p>
                        <div className="flex gap-1">
                          <NoteDialog note={note} save={saveNote} />
                          <ActionDialog label="Delete note" title="Delete note?" description="This will permanently remove the note."
                            submit="Delete note" destructive onSave={() => removeNote(note.id)} />
                        </div>
                      </div>
                      <p className="mt-2 break-words whitespace-pre-wrap text-sm">{note.body}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="py-3 text-sm text-muted-foreground">No timestamped notes yet.</p>}
            </section>
        </div>

        <aside className="min-w-0 space-y-6 border-t border-border pt-5 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
            <section aria-labelledby="contact-materials">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <h3 id="contact-materials" className="font-display text-xl">Contact</h3>
                <ActionDialog label="Edit details" description="Paste the job description and add your recruiter’s contact details."
                  onSave={saveDetails}>
                  {detailFields.map(([name, label, limit]) => (
                    <label key={name} className="block text-sm">{label}
                      {name === "job_description" ?
                        <textarea aria-label={label} className={textareaClass} name={name} rows={5} maxLength={limit} defaultValue={activity[name] ?? ""} /> :
                        <Input className="mt-1" name={name} type={name === "recruiter_email" ? "email" : "text"}
                          maxLength={limit} defaultValue={activity[name] ?? ""} />}
                    </label>
                  ))}
                </ActionDialog>
              </div>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                {detailFields.slice(1).map(([name, label]) => <Fact key={name} label={label}>{activity[name]}</Fact>)}
              </dl>
            </section>
            <section aria-labelledby="application-documents">
              <h3 id="application-documents" className="border-b border-border pb-2 font-display text-xl">Documents</h3>
              <p className="mt-2 text-sm text-muted-foreground">Optional. PDF, DOC, or DOCX, up to 2 MB each.</p>
              <ul className="divide-y divide-border">
                {(Object.keys(documentKinds) as DocumentKind[]).map((kind) => {
                  const label = documentKinds[kind];
                  const attachment = activity.documents[kind];
                  const legacy = kind === "resume" ? activity.cv_version : activity.cover_letter_reference;
                  return (
                    <li key={kind} className="space-y-2 py-3 text-sm">
                      <p className="font-semibold">{label}</p>
                      {attachment ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {attachment.localFile ? (
                            <button type="button" className="min-w-0 break-all text-left text-primary underline"
                              onClick={() => { if (attachment.localFile) downloadDemoDocument(attachment.localFile); }}>
                              {attachment.filename}
                            </button>
                          ) : (
                            <a className="min-w-0 break-all text-primary underline" href={documentPath(id, kind)} download>
                              {attachment.filename}
                            </a>
                          )}
                          <span className="text-xs text-muted-foreground">{Math.max(1, Math.ceil(attachment.size / 1024))} KB</span>
                        </div>
                      ) : legacy && <p className="break-words text-muted-foreground">Previous reference · {legacy}</p>}
                      <div className="flex flex-wrap gap-2">
                        <ActionDialog label={attachment ? `Replace ${label.toLowerCase()}` : `Upload ${label.toLowerCase()}`}
                          description={attachment ? "The new document replaces the attachment for this application." : "Choose the document you submitted with this application."}
                          submit="Upload" onSave={(form) => saveDocument(kind, form)}>
                          <label className="block text-sm">{label} file
                            <Input
                              className="mt-1 h-11 cursor-pointer px-0 text-muted-foreground file:my-[5px] file:mr-3 file:ml-1 file:h-8 file:cursor-pointer file:rounded-sm file:border file:border-border file:bg-muted file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-primary/10"
                              type="file" name="document" required accept=".pdf,.doc,.docx"
                            />
                          </label>
                        </ActionDialog>
                        {attachment && <ActionDialog label={`Remove ${label.toLowerCase()}`} title={`Remove ${label.toLowerCase()}?`}
                          description="This removes the attachment from this application." submit="Remove" destructive
                          onSave={() => removeDocument(kind)} />}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section aria-labelledby="application-interviews">
              <h3 id="application-interviews" className="border-b border-border pb-2 font-display text-xl">Interviews</h3>
              {activity.interviews.length ? (
                <ul className="divide-y divide-border">
                  {[...activity.interviews].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).map((interview) => (
                    <li key={interview.id} className="break-words py-3 text-sm">
                      <p className="font-semibold">{interview.title}</p>
                      <time className="text-muted-foreground" dateTime={interview.starts_at}>{dateTimeFormat.format(new Date(interview.starts_at))}</time>
                      {interview.ends_at && <p className="text-muted-foreground">Ends <time dateTime={interview.ends_at}>{dateTimeFormat.format(new Date(interview.ends_at))}</time></p>}
                      {interview.location && <p>{interview.location}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {interview.outcome && <span className="font-medium">{interviewOutcomeLabels[interview.outcome]}</span>}
                        <ActionDialog label={interview.outcome ? "Edit outcome" : "Record outcome"} title="Interview outcome"
                          description={interview.title} onSave={(form) =>
                            saveInterviewOutcome(interview, (value(form, "outcome") || null) as InterviewOutcome | null)}>
                          <label className="block text-sm">Outcome
                            <Dropdown className="mt-1 w-full" aria-label="Outcome" name="outcome" defaultValue={interview.outcome ?? ""}>
                              <option value="">No outcome recorded</option>
                              {Object.entries(interviewOutcomeLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                            </Dropdown>
                          </label>
                        </ActionDialog>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-3 text-sm text-muted-foreground">No interviews scheduled.</p>}
            </section>
          <div className="border-t border-border pt-3">
            <ActionDialog label="Delete application" title="Delete application?"
              description={`This removes the ${role_title} application at ${company_name} and its notes and interviews.`}
              submit="Delete application" destructive onSave={async () => {
                await actions.remove(id);
                location.hash = `${base}/applications`;
              }} />
          </div>
        </aside>
      </div>
    </article>
  );
}
