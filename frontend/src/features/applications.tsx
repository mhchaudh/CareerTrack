import { useState } from "react";
import { Search } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusIndicator } from "@/components/ui/status-indicator";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { applicationHref, formatDate, statusLabels, type Application, type ApplicationInput } from "./application-data";
import { ApplicationForm } from "./application-form";

const statusTones = {
  saved: "neutral", applied: "neutral", screening: "warning", interview: "accent",
  offer: "positive", rejected: "neutral", withdrawn: "neutral",
} as const;

export type ApplicationActions = {
  save: (values: ApplicationInput, id?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  patch: (id: string, resource: "status" | "follow-up", changes: Partial<ApplicationInput>) => Promise<void>;
};

export function ApplicationsTable({ applications, label, base }: {
  applications: Application[];
  label: string;
  base: string;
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
            <TableCell>
              <a href={applicationHref(base, application.id)} aria-label={`View application for ${application.company_name}, ${application.role_title}`}
                className="group/application block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring">
                <span className="block break-words text-[15px] leading-snug font-semibold underline decoration-border underline-offset-3 group-hover/application:text-primary">
                  {application.company_name}
                </span>
                <span className="block break-words text-sm leading-snug text-muted-foreground">{application.role_title}</span>
              </a>
            </TableCell>
            <TableCell><StatusIndicator tone={statusTones[application.status]}>{statusLabels[application.status]}</StatusIndicator></TableCell>
            <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(application.applied_on)}</TableCell>
            <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(application.follow_up_on)}</TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

export function ApplicationsPage({ applications, actions, base }: { applications: Application[]; actions: ApplicationActions; base: string }) {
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
      {matches.length ? <ApplicationsTable applications={matches} label="Job applications" base={base} /> :
        <EmptyState title={applications.length ? "No matching applications" : "No applications yet"}
          description={applications.length ? "Try another search or status." : "Add an application to start tracking your job search."} />}
    </section>
  );
}
