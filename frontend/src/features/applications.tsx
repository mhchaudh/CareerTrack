import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusIndicator } from "@/components/ui/status-indicator";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { applicationStatuses, type ApplicationStatus, type DemoApplication } from "./sample-data";

const statusTones = {
  Applied: "neutral",
  Screening: "warning",
  Interview: "accent",
  Offer: "positive",
  Closed: "neutral",
} as const;

function ApplicationStatusIndicator({ status }: { status: ApplicationStatus }) {
  return <StatusIndicator tone={statusTones[status]}>{status}</StatusIndicator>;
}

function ApplicationDetails({ application }: { application: DemoApplication }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`View application for ${application.company}`}
          className="group/application w-full cursor-pointer rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring"
        >
          <span className="block text-[15px] leading-snug font-semibold group-hover/application:text-primary">
            <span className="underline decoration-border underline-offset-3 group-hover/application:decoration-primary">
              {application.company}
            </span>
          </span>
          <span className="block text-sm leading-snug text-muted-foreground">{application.role}</span>
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-9">{application.company}</DialogTitle>
        <DialogDescription>{application.role} · Demo application</DialogDescription>
        <dl className="mt-5 divide-y divide-border text-sm">
          <div className="flex items-center justify-between gap-3 py-3">
            <dt className="text-muted-foreground">Status</dt>
            <dd><ApplicationStatusIndicator status={application.status} /></dd>
          </div>
          <div className="flex justify-between gap-3 pt-3">
            <dt className="text-muted-foreground">Applied</dt>
            <dd><time dateTime={application.appliedOn}>{application.dateLabel}</time></dd>
          </div>
        </dl>
      </DialogContent>
    </Dialog>
  );
}

export function ApplicationsTable({ applications, label, onStatusChange }: {
  applications: DemoApplication[];
  label: string;
  onStatusChange?: (application: DemoApplication, status: ApplicationStatus) => void;
}) {
  if (applications.length === 0) {
    return (
      <EmptyState
        title="No matching applications"
        description="Try a different company, role, or status."
      />
    );
  }

  return (
    <Table aria-label={label} className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead>Application</TableHead>
          <TableHead className="w-24 sm:w-30 xl:w-44">Status</TableHead>
          <TableHead className="hidden w-19 sm:table-cell xl:w-25">Applied</TableHead>
        </TableRow>
      </TableHeader>
      <tbody>
        {applications.map((application) => (
          <TableRow key={application.id ?? application.company} className="hover:bg-muted/50">
            <TableCell><ApplicationDetails application={application} /></TableCell>
            <TableCell>{onStatusChange ? (
              <Dropdown aria-label={`Status for ${application.company}`} value={application.status}
                onChange={(event) => {
                  const status = applicationStatuses.find((option) => option === event.currentTarget.value);
                  if (status) onStatusChange(application, status);
                }}>
                {applicationStatuses.map((option) => <option key={option}>{option}</option>)}
              </Dropdown>
            ) : <ApplicationStatusIndicator status={application.status} />}</TableCell>
            <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
              <time dateTime={application.appliedOn}>{application.dateLabel}</time>
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

export function ApplicationsPage({ applications, onChange }: {
  applications: DemoApplication[];
  onChange?: (applications: DemoApplication[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [adding, setAdding] = useState(false);
  const search = query.trim().toLowerCase();
  const matches = applications.filter((application) => (
    (status === "all" || application.status === status) &&
    `${application.company} ${application.role}`.toLowerCase().includes(search)
  ));

  function addApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const company = String(form.get("company") ?? "").trim();
    const role = String(form.get("role") ?? "").trim();
    if (!company || !role || !onChange) return;

    const now = new Date();
    onChange([{
      id: String(applications.length),
      company,
      initials: company[0],
      role,
      status: "Applied",
      appliedOn: now.toISOString().slice(0, 10),
      dateLabel: new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).format(now),
    }, ...applications]);
    setQuery("");
    setStatus("all");
    setAdding(false);
  }

  return (
    <section aria-label="Filter and browse applications" className="min-w-0">
      <div className="flex flex-col items-stretch gap-2.5 pb-4 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-72 sm:flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search applications"
            placeholder="Search company or role"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            className="pl-9"
          />
        </div>
        <Dropdown
          aria-label="Filter by status"
          value={status}
          onChange={(event) => setStatus(event.currentTarget.value)}
        >
          <option value="all">All statuses</option>
          {applicationStatuses.map((option) => <option key={option}>{option}</option>)}
        </Dropdown>
        <span role="status" className="sm:ml-auto text-sm text-muted-foreground">
          {matches.length} of {applications.length} applications
        </span>
        {onChange && (
          <Dialog open={adding} onOpenChange={setAdding}>
            <DialogTrigger asChild><Button>Add application</Button></DialogTrigger>
            <DialogContent>
              <DialogTitle>Add application</DialogTitle>
              <DialogDescription>This application stays in the demo until you refresh or exit.</DialogDescription>
              <form className="mt-4 space-y-3" onSubmit={addApplication}>
                <label className="block text-sm">Company<Input name="company" required maxLength={200} className="mt-1" /></label>
                <label className="block text-sm">Role<Input name="role" required maxLength={200} className="mt-1" /></label>
                <Button type="submit">Add application</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <ApplicationsTable applications={matches} label="Demo applications"
        onStatusChange={onChange && ((application, nextStatus) =>
          onChange(applications.map((row) => row === application ? { ...row, status: nextStatus } : row)))} />
    </section>
  );
}
