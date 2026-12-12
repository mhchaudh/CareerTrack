import {
  DndContext, DragOverlay, PointerSensor, pointerWithin,
  useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Dropdown } from "@/components/ui/dropdown";
import { cn } from "@/lib/utils";
import { applicationHref, formatDate, localDate, statusLabels, type Application } from "./application-data";
import type { ApplicationActions } from "./applications";

const columns = ["saved", "applied", "screening", "interview", "offer", "rejected"] as const;
type BoardStatus = (typeof columns)[number];

function CardDates({ application, today }: { application: Application; today: string }) {
  const followUp = application.follow_up_on;
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <p>{application.applied_on ? <>Applied <time dateTime={application.applied_on}>{formatDate(application.applied_on)}</time></> : "No application date"}</p>
      {followUp && (
        <p className={followUp < today ? "font-medium text-destructive" : followUp === today ? "font-medium text-primary" : undefined}>
          {followUp < today ? "Follow-up overdue" : followUp === today ? "Follow-up today" : "Follow-up"} ·{" "}
          <time dateTime={followUp}>{formatDate(followUp)}</time>
        </p>
      )}
    </div>
  );
}

function BoardCard({ application, status, pending, base, today, onMove }: {
  application: Application;
  status: BoardStatus;
  pending: boolean;
  base: string;
  today: string;
  onMove: (application: Application, status: BoardStatus, fromDropdown?: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: application.id, disabled: pending,
  });
  return (
    <li ref={setNodeRef} className={cn("min-w-0 rounded-md border border-border bg-surface p-3", isDragging && "opacity-35")}>
      <div className="mb-2 flex items-start justify-between gap-1">
        <div className="min-w-0">
          <a href={applicationHref(base, application.id)} className="block break-words text-sm font-semibold leading-snug hover:text-primary hover:underline">
            {application.company_name}
          </a>
          <p className="mt-0.5 break-words text-sm leading-snug text-muted-foreground">{application.role_title}</p>
        </div>
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} tabIndex={-1}
          disabled={pending} aria-label={`Drag ${application.company_name}, ${application.role_title}`}
          className="-mr-1 inline-flex size-7 shrink-0 touch-none cursor-grab items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing disabled:opacity-40">
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
      </div>
      <CardDates application={application} today={today} />
      <Dropdown id={`board-status-${application.id}`} className="mt-3 w-full" disabled={pending}
        aria-label={`Change status for ${application.company_name}, ${application.role_title}`}
        value={status} onChange={(event) => {
          const newStatus = columns.find((candidate) => candidate === event.currentTarget.value);
          if (newStatus) onMove(application, newStatus, true);
        }}>
        {columns.map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}
      </Dropdown>
    </li>
  );
}

function BoardColumn({ status, applications, ...cardProps }: {
  status: BoardStatus;
  applications: Application[];
  base: string;
  today: string;
  pending: Readonly<Record<string, BoardStatus>>;
  onMove: (application: Application, status: BoardStatus, fromDropdown?: boolean) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} aria-labelledby={`board-column-${status}`}
      className={cn("min-h-64 min-w-0 rounded-md border border-border bg-muted/35",
        isOver && "border-primary bg-primary/10")}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-3">
        <h2 id={`board-column-${status}`} className="text-sm font-semibold">{statusLabels[status]}</h2>
        <span className="text-xs tabular-nums text-muted-foreground" aria-label={`${applications.length} applications`}>{applications.length}</span>
      </header>
      {applications.length ? (
        <ul className="space-y-2 p-2">
          {applications.map((application) => (
            <BoardCard key={application.id} application={application} status={status} base={cardProps.base}
              today={cardProps.today} pending={Boolean(cardProps.pending[application.id])} onMove={cardProps.onMove} />
          ))}
        </ul>
      ) : <p className="p-3 text-sm text-muted-foreground">No applications</p>}
    </section>
  );
}

export function ApplicationBoard({ applications, actions, base }: {
  applications: Application[];
  actions: ApplicationActions;
  base: string;
}) {
  const [today] = useState(localDate);
  const [draggedId, setDraggedId] = useState<string>();
  const [pending, setPending] = useState<Record<string, BoardStatus>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(new Set<string>());
  const restoreFocus = useRef<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const dragged = applications.find(({ id }) => id === draggedId);

  useEffect(() => {
    const id = restoreFocus.current;
    if (!id || pending[id]) return;
    restoreFocus.current = null;
    if (document.activeElement === document.body) document.getElementById(`board-status-${id}`)?.focus();
  }, [pending]);

  async function move(application: Application, status: BoardStatus, fromDropdown = false) {
    const { id, company_name } = application;
    if (status === application.status || inFlight.current.has(id)) return;
    inFlight.current.add(id);
    if (fromDropdown) restoreFocus.current = id;
    setPending((current) => ({ ...current, [id]: status }));
    setError("");
    setMessage("");
    try {
      await actions.patch(id, "status", { status });
      setMessage(`${company_name} moved to ${statusLabels[status]}.`);
    } catch {
      setError(`Could not move ${company_name}. It is back in ${statusLabels[application.status]}. Try again.`);
    } finally {
      inFlight.current.delete(id);
      setPending((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  }

  function drop({ active, over }: DragEndEvent) {
    setDraggedId(undefined);
    const application = applications.find(({ id }) => id === active.id);
    const status = columns.find((candidate) => candidate === over?.id);
    if (application && status) void move(application, status);
  }

  return (
    <div className="min-w-0">
      <p className="mb-3 text-sm text-muted-foreground">
        Drag cards or use their status menus. Withdrawn applications are in{" "}
        <a className="text-primary underline underline-offset-2" href={`${base}/applications`}>Applications</a>.
      </p>
      <p role="status" className="sr-only">{message}</p>
      {error && <p role="alert" className="mb-3 break-words text-sm text-destructive">{error}</p>}
      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragEnd={drop}
        onDragStart={({ active }) => setDraggedId(String(active.id))}
        onDragCancel={() => setDraggedId(undefined)}
        accessibility={{ screenReaderInstructions: { draggable: "Use the status menu to move this application with the keyboard." } }}>
        <div role="region" aria-label="Application pipeline" tabIndex={0}
          className="overflow-x-auto rounded-sm pb-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <div className="grid min-w-[66rem] grid-cols-6 gap-3">
            {columns.map((status) => (
              <BoardColumn key={status} status={status} base={base} today={today} pending={pending}
                onMove={(application, next, fromDropdown) => { void move(application, next, fromDropdown); }}
                applications={applications.filter((application) => (pending[application.id] ?? application.status) === status)} />
            ))}
          </div>
        </div>
        {createPortal(
          <DragOverlay dropAnimation={null}>
            {dragged && (
              <div aria-hidden="true" className="rounded-md border border-primary bg-surface p-3 shadow-lg">
                <p className="break-words text-sm font-semibold">{dragged.company_name}</p>
                <p className="mb-2 break-words text-sm text-muted-foreground">{dragged.role_title}</p>
                <CardDates application={dragged} today={today} />
              </div>
            )}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
    </div>
  );
}
