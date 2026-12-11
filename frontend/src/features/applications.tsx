import { useState } from "react";
import { Search } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusIndicator } from "@/components/ui/status-indicator";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { employmentLabels, statusLabels, type Application, type ApplicationInput } from "./application-data";
import { ApplicationForm } from "./application-form";

const statusTones = {
  saved: "neutral", applied: "neutral", screening: "warning", interview: "accent",
  offer: "positive", rejected: "neutral", withdrawn: "neutral",
} as const;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });

function formatDate(date: string | null) {
  return date ? dateFormat.format(new Date(date + "T00:00:00Z")) : "—";
}

export type ApplicationActions = {
  save: (values: ApplicationInput, id?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

function ApplicationDetails({ application, actions }: { application: Application; actions: ApplicationActions }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const safeUrl = application.job_url && /^https?:\/\//i.test(application.job_url) ? application.job_url : null;
  const salary = [application.salary_min, application.salary_max].filter((amount) => amount !== null).join(" – ");
  const fields = [
    ["Status", statusLabels[application.status]],
    ["Location", application.location],
    ["Employment type", application.employment_type ? employmentLabels[application.employment_type] : null],
    ["Source", application.source],
    ["Application date", formatDate(application.applied_on)],
    ["Deadline", formatDate(application.deadline)],
    ["Follow-up", formatDate(application.follow_up_on)],
    ["Salary", salary ? `${application.currency} ${salary}` : null],
  ];

  function changeOpen(next: boolean) {
    setOpen(next);
    setMode("view");
    setDeleteError("");
  }

  async function remove() {
    setDeleting(true);
    setDeleteError("");
    try {
      await actions.remove(application.id);
      changeOpen(false);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete the application.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <button type="button" aria-label={`View application for ${application.company_name}, ${application.role_title}`}
          className="group/application w-full cursor-pointer rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring">
          <span className="block break-words text-[15px] leading-snug font-semibold underline decoration-border underline-offset-3 group-hover/application:text-primary">
            {application.company_name}
          </span>
          <span className="block break-words text-sm leading-snug text-muted-foreground">{application.role_title}</span>
        </button>
      </DialogTrigger>
      <DialogContent className={mode === "edit" ? "max-w-2xl" : undefined}>
        <DialogTitle className="break-words pr-9">
          {mode === "delete" ? "Delete application?" : mode === "edit" ? "Edit application" : application.company_name}
        </DialogTitle>
        <DialogDescription className="break-words">
          {mode === "delete" ? `This will permanently remove the ${application.role_title} application at ${application.company_name}.` : application.role_title}
        </DialogDescription>

        {mode === "edit" && <ApplicationForm initial={application} submitLabel="Save changes"
          onCancel={() => setMode("view")}
          onSave={async (values) => { await actions.save(values, application.id); setMode("view"); }} />}

        {mode === "delete" && (
          <div className="mt-5">
            {deleteError && <p role="alert" className="mb-3 text-sm text-destructive">{deleteError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={deleting} onClick={() => setMode("view")}>Cancel</Button>
              <Button className="bg-destructive text-white hover:bg-destructive/85" disabled={deleting} onClick={remove}>
                {deleting ? "Deleting…" : "Delete application"}
              </Button>
            </div>
          </div>
        )}

        {mode === "view" && <>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-border py-4 text-sm">
            {fields.map(([label, value]) => (
              <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{value ?? "—"}</dd></div>
            ))}
            {safeUrl && <div className="col-span-2 min-w-0"><dt className="text-muted-foreground">Job listing</dt>
              <dd><a className="break-all text-primary underline" href={safeUrl} target="_blank" rel="noreferrer">{safeUrl}</a></dd>
            </div>}
            {application.notes && <div className="col-span-2 min-w-0"><dt className="text-muted-foreground">Notes</dt>
              <dd className="break-words whitespace-pre-wrap">{application.notes}</dd>
            </div>}
          </dl>
          <div className="mt-4 flex justify-between gap-2">
            <Button variant="ghost" className="text-destructive" onClick={() => setMode("delete")}>Delete</Button>
            <Button variant="secondary" onClick={() => setMode("edit")}>Edit application</Button>
          </div>
        </>}
      </DialogContent>
    </Dialog>
  );
}

export function ApplicationsTable({ applications, label, actions }: {
  applications: Application[];
  label: string;
  actions: ApplicationActions;
}) {
  return (
    <Table aria-label={label} className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead>Application</TableHead>
          <TableHead className="w-24 sm:w-32 xl:w-44">Status</TableHead>
          <TableHead className="hidden w-32 sm:table-cell">Applied</TableHead>
          <TableHead className="hidden w-32 lg:table-cell">Follow-up</TableHead>
        </TableRow>
      </TableHeader>
      <tbody>
        {applications.map((application) => (
          <TableRow key={application.id} className="hover:bg-muted/50">
            <TableCell><ApplicationDetails application={application} actions={actions} /></TableCell>
            <TableCell><StatusIndicator tone={statusTones[application.status]}>{statusLabels[application.status]}</StatusIndicator></TableCell>
            <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(application.applied_on)}</TableCell>
            <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(application.follow_up_on)}</TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

export function ApplicationsPage({ applications, actions }: { applications: Application[]; actions: ApplicationActions }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [adding, setAdding] = useState(false);
  const search = query.trim().toLowerCase();
  const matches = applications.filter((application) => (
    (!status || application.status === status) &&
    `${application.company_name} ${application.role_title} ${application.location ?? ""}`.toLowerCase().includes(search)
  ));

  return (
    <section aria-label="Job applications" className="min-w-0">
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="relative min-w-44 grow sm:max-w-72">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search applications" placeholder="Search applications"
            value={query} onChange={(event) => setQuery(event.currentTarget.value)} className="pl-9" />
        </div>
        <Dropdown aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.currentTarget.value)}>
          <option value="">All statuses</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Dropdown>
        <span role="status" className="mr-auto text-sm text-muted-foreground sm:ml-auto">
          {matches.length} of {applications.length} applications
        </span>
        <Dialog open={adding} onOpenChange={setAdding}>
          <DialogTrigger asChild><Button>Add application</Button></DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogTitle>Add application</DialogTitle>
            <DialogDescription>Company name and job title are required.</DialogDescription>
            <ApplicationForm submitLabel="Add application" onCancel={() => setAdding(false)}
              onSave={async (values) => {
                await actions.save(values);
                setQuery("");
                setStatus("");
                setAdding(false);
              }} />
          </DialogContent>
        </Dialog>
      </div>
      {matches.length ? <ApplicationsTable applications={matches} label="Job applications" actions={actions} /> :
        <EmptyState title={applications.length ? "No matching applications" : "No applications yet"}
          description={applications.length ? "Try another search or status." : "Add an application to start tracking your job search."} />}
    </section>
  );
}
