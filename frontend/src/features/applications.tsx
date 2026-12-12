import { useEffect, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusIndicator } from "@/components/ui/status-indicator";
import { Table, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  applicationHref, careertrackRequest, defaultFilters, demoMatches, employmentLabels, followUpLabels,
  formatDate, localDate, sortLabels, statusLabels, type Application, type ApplicationFilters, type ApplicationInput,
} from "./application-data";
import { FollowUpIndicator } from "./follow-ups";
import { ApplicationForm } from "./application-form";

const statusTones = {
  saved: "neutral", applied: "neutral", screening: "warning", interview: "accent",
  offer: "positive", rejected: "neutral", withdrawn: "neutral",
} as const;

export type ApplicationActions = {
  save: (values: ApplicationInput, id?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  completeFollowUp: (id: string, date: string) => Promise<void>;
  patch: (id: string, resource: "status" | "follow-up", changes: Partial<ApplicationInput>) => Promise<void>;
};

export function ApplicationsTable({ applications, label, base, today }: {
  applications: Application[];
  label: string;
  base: string;
  today: string;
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
              <FollowUpIndicator application={application} today={today} className="mt-1 lg:hidden" />
            </TableCell>
            <TableCell><StatusIndicator tone={statusTones[application.status]}>{statusLabels[application.status]}</StatusIndicator></TableCell>
            <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(application.applied_on)}</TableCell>
            <TableCell className="hidden text-muted-foreground lg:table-cell">
              {application.follow_up_on ? <FollowUpIndicator application={application} today={today} /> : "—"}
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

const filterNames = {
  q: "Search", status: "Status", employment_type: "Employment", source: "Source",
  applied_from: "Applied from", applied_to: "Applied through", follow_up: "Follow-up",
} as const;

function filterValue(key: keyof typeof filterNames, value: string) {
  if (key === "status") return statusLabels[value as keyof typeof statusLabels];
  if (key === "employment_type") return employmentLabels[value as keyof typeof employmentLabels];
  if (key === "follow_up") return followUpLabels[value as keyof typeof followUpLabels];
  if (key === "applied_from" || key === "applied_to") return formatDate(value);
  return value;
}

export function AddApplication({ onSave }: { onSave: (values: ApplicationInput) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button>Add application</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Add application</DialogTitle>
        <DialogDescription>Company name and job title are required.</DialogDescription>
        <ApplicationForm submitLabel="Add application" onCancel={() => setOpen(false)}
          onSave={async (values) => {
            await onSave(values);
            setOpen(false);
          }} />
      </DialogContent>
    </Dialog>
  );
}

export function ApplicationsPage({ demoRows, actions, base, filters, onFiltersChange }: {
  demoRows?: Application[];
  actions: ApplicationActions;
  base: string;
  filters: ApplicationFilters;
  onFiltersChange: (filters: ApplicationFilters) => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [today] = useState(localDate);
  const [result, setResult] = useState<{ key: string; rows?: Application[]; error?: string }>();
  const demo = demoRows !== undefined;
  const invalidRange = Boolean(filters.applied_from && filters.applied_to && filters.applied_from > filters.applied_to);
  const params = new URLSearchParams(
    Object.entries(filters).flatMap(([key, value]) => value.trim() ? [[key, value.trim()]] : []),
  );
  if (filters.follow_up) params.set("as_of", today);
  const search = params.toString();
  const requestKey = `${search}:${attempt}`;

  useEffect(() => {
    if (demo || invalidRange) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      careertrackRequest<Application[]>(`/api/applications?${search}`, "GET", { signal: controller.signal }).then((rows) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, rows });
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({
          key: requestKey, error: error instanceof Error ? error.message : "Could not load applications.",
        });
      });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [demo, invalidRange, requestKey, search]);

  function change(key: keyof ApplicationFilters, value: string) {
    onFiltersChange({ ...filters, [key]: value });
  }

  const active = (Object.keys(filterNames) as (keyof typeof filterNames)[]).filter((key) => filters[key].trim());
  const current = result?.key === requestKey ? result : undefined;
  const rows = demoRows ? demoMatches(demoRows, filters, today) : current?.rows;

  return (
    <section aria-label="Job applications" className="min-w-0">
      <div className="flex flex-wrap items-center gap-2.5 pb-3">
        <div className="relative basis-full sm:min-w-52 sm:flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search company, job title or location" placeholder="Search company, job title or location"
            value={filters.q} maxLength={200} onChange={(event) => change("q", event.currentTarget.value)} className="pl-9" />
        </div>
        <Button variant="secondary" aria-expanded={filtersOpen} aria-controls="application-filters"
          onClick={() => setFiltersOpen((open) => !open)}>
          <SlidersHorizontal aria-hidden="true" /> Filters
        </Button>
        <Dropdown aria-label="Sort applications" value={filters.sort} onChange={(event) => change("sort", event.currentTarget.value)}>
          {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Dropdown>
        <AddApplication onSave={async (values) => {
          await actions.save(values);
          onFiltersChange(defaultFilters);
          setAttempt((attempt) => attempt + 1);
        }} />
      </div>

      {filtersOpen && (
        <div id="application-filters" className="grid min-w-0 grid-cols-2 gap-3 border-y border-border py-3 lg:grid-cols-3">
          <label className="min-w-0 text-sm">Status
            <Dropdown className="mt-1 w-full" aria-label="Status" value={filters.status} onChange={(event) => change("status", event.currentTarget.value)}>
              <option value="">All statuses</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Dropdown>
          </label>
          <label className="min-w-0 text-sm">Employment type
            <Dropdown className="mt-1 w-full" aria-label="Employment type" value={filters.employment_type} onChange={(event) => change("employment_type", event.currentTarget.value)}>
              <option value="">All types</option>
              {Object.entries(employmentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Dropdown>
          </label>
          <label className="min-w-0 text-sm">Application source
            <Input className="mt-1" placeholder="Exact source" value={filters.source} maxLength={200}
              onChange={(event) => change("source", event.currentTarget.value)} />
          </label>
          <label className="min-w-0 text-sm">Follow-ups
            <Dropdown className="mt-1 w-full" aria-label="Follow-ups" value={filters.follow_up} onChange={(event) => change("follow_up", event.currentTarget.value)}>
              <option value="">All follow-ups</option>
              {Object.entries(followUpLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Dropdown>
          </label>
          <label className="min-w-0 text-sm">Applied from
            <Input className="mt-1" type="date" min="0001-01-01" max="9999-12-31" value={filters.applied_from}
              onChange={(event) => change("applied_from", event.currentTarget.value)} />
          </label>
          <label className="min-w-0 text-sm">Applied through
            <Input className="mt-1" type="date" min="0001-01-01" max="9999-12-31" value={filters.applied_to}
              onChange={(event) => change("applied_to", event.currentTarget.value)} />
          </label>
        </div>
      )}

      <div className="flex min-h-10 flex-wrap items-center gap-2 pb-3 pt-1">
        <span role="status" className="mr-1 text-sm text-muted-foreground">
          {!invalidRange && rows && `${rows.length} matching ${rows.length === 1 ? "application" : "applications"}`}
          {!invalidRange && !rows && !current?.error && "Loading applications…"}
        </span>
        {active.map((key) => (
          <Button key={key} variant="secondary" size="small" className="max-w-full"
            aria-label={`Remove ${filterNames[key]} filter`} onClick={() => change(key, "")}>
            <span className="truncate">{filterNames[key]} · {filterValue(key, filters[key].trim())}</span>
            <span aria-hidden="true">×</span>
          </Button>
        ))}
        {active.length > 0 && <Button variant="ghost" size="small" onClick={() => onFiltersChange({ ...defaultFilters, sort: filters.sort })}>
          Clear filters
        </Button>}
      </div>
      {invalidRange ? <p role="alert" className="text-sm text-destructive">The start date must be on or before the end date.</p> :
        current?.error ? <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-destructive">{current.error}</p>
          <Button variant="secondary" size="small" onClick={() => setAttempt((value) => value + 1)}>Retry</Button>
        </div> : rows && (rows.length ? <ApplicationsTable applications={rows} label="Job applications" base={base} today={today} /> :
          <EmptyState title={active.length ? "No matching applications" : "No applications yet"}
            description={active.length ? "Try changing or clearing your filters." : "Add an application to start tracking your job search."} />)}
    </section>
  );
}
