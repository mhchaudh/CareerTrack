import { useEffect, useRef, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Columns3,
  LayoutGrid,
  Menu,
  Moon,
  Settings,
  Sun,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ApplicationsPage, type ApplicationActions } from "@/features/applications";
import { InterviewList, Overview } from "@/features/overview";
import { SettingsPage } from "@/features/settings";
import { ApplicationDetailPage } from "@/features/application-detail";
import { demoApplications, demoActivities } from "@/features/sample-data";
import { applicationRequest, blankActivity, type Application, type ApplicationActivity } from "@/features/application-data";
import { AuthPage } from "@/features/auth";
import { authRequest, useSession } from "@/lib/session";
import { useApiHealth, type ApiHealth } from "@/lib/api-health";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const sections = [
  { id: "overview", title: "Overview", icon: LayoutGrid },
  { id: "applications", title: "Applications", icon: BriefcaseBusiness },
  { id: "board", title: "Board", icon: Columns3 },
  { id: "interviews", title: "Interviews", icon: CalendarDays },
  { id: "analytics", title: "Analytics", icon: ChartNoAxesColumnIncreasing },
  { id: "settings", title: "Settings", icon: Settings },
] as const;

type Section = (typeof sections)[number];

const apiLabels = {
  checking: { label: "Checking API", color: "bg-rail-muted" },
  online: { label: "API operational", color: "bg-rail-marker" },
  unavailable: { label: "API unavailable", color: "bg-[#e2bd83]" },
};

function Navigation({ section, health, base, onNavigate }: {
  section: Section;
  health: ApiHealth;
  base: string;
  onNavigate?: () => void;
}) {
  return (
    <>
      <nav aria-label="Workspace" className="flex-1 px-4 pt-6">
        <ul className="space-y-1">
          {sections.map(({ id, title, icon: Icon }) => (
            <li key={id}>
              <a
                href={`${base}/${id}`}
                aria-current={id === section.id ? "page" : undefined}
                className="flex min-h-10 items-center gap-3 border-l-2 border-transparent px-3 text-[15px] font-medium text-rail-muted transition-colors hover:bg-rail-hover hover:text-rail-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rail-marker aria-[current=page]:border-rail-marker aria-[current=page]:bg-rail-hover aria-[current=page]:text-rail-foreground"
                onClick={onNavigate}
              >
                <Icon className="size-4 shrink-0" strokeWidth={1.65} aria-hidden="true" />
                {title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="border-t border-rail-line px-6 py-4">
        <a
          href={`${base}/settings`}
          className="flex min-h-8 w-fit items-center gap-2.5 text-[13px] font-medium text-rail-muted hover:text-rail-foreground focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-rail-marker"
          onClick={onNavigate}
        >
          <span aria-hidden="true" className={cn("size-1.5 shrink-0", apiLabels[health].color)} />
          <span>{apiLabels[health].label}</span>
        </a>
      </div>
    </>
  );
}

function Brand({ base, onNavigate }: { base: string; onNavigate?: () => void }) {
  return (
    <a
      href={`${base}/overview`}
      className="flex w-fit items-center gap-2.5 text-xl leading-none font-semibold tracking-[-0.025em] text-rail-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rail-marker"
      onClick={onNavigate}
    >
      <img src="/favicon.png" width="24" height="24" alt="" />
      CareerTrack
    </a>
  );
}

function MobileNavigation({ section, health, base }: { section: Section; health: ApiHealth; base: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function closeMenu() {
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label="Open navigation" className="-ml-2 text-rail-foreground hover:bg-rail-hover hover:text-rail-foreground focus-visible:outline-rail-marker">
          <Menu aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent
        placement="left"
        className="border-rail-line bg-rail text-rail-foreground"
        closeClassName="text-rail-muted hover:bg-rail-hover hover:text-rail-foreground focus-visible:outline-rail-marker"
      >
        <DialogTitle className="sr-only">Workspace navigation</DialogTitle>
        <DialogDescription className="sr-only">Choose a CareerTrack section.</DialogDescription>
        <div className="flex h-17 shrink-0 items-center border-b border-rail-line px-6">
          <Brand base={base} onNavigate={closeMenu} />
        </div>
        <Navigation base={base} section={section} health={health} onNavigate={closeMenu} />
      </DialogContent>
    </Dialog>
  );
}

function Workspace({ hash, demo = false }: { hash: string; demo?: boolean }) {
  const base = demo ? "#/demo" : "#";
  const [applications, setApplications] = useState<Application[]>(demo ? demoApplications : []);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">(demo ? "ready" : "loading");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activities, setActivities] = useState(demoActivities);
  const [, sectionId, detailId] = hash.slice(base.length).split("/");
  const section = sections.find(({ id }) => id === sectionId) ?? sections[0];
  const selected = detailId && applications.find(({ id }) => id === detailId);
  const demoSchedule = demo ? applications.flatMap((application) =>
    (activities[application.id]?.interviews ?? []).map((interview) => ({
      ...interview, application_id: application.id, company_name: application.company_name,
    }))).sort((left, right) => Date.parse(left.starts_at) - Date.parse(right.starts_at)) : undefined;
  const pageTitle = section.id === "applications" && detailId ? "Application details" : section.title;

  function updateDemoActivity(id: string, update: (current: ApplicationActivity) => ApplicationActivity) {
    setActivities((current) => ({ ...current, [id]: update(current[id] ?? blankActivity) }));
  }

  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    applicationRequest<Application[]>("GET", { signal: controller.signal }).then((rows) => {
      if (controller.signal.aborted) return;
      setApplications(rows);
      setLoadState("ready");
    }).catch(() => {
      if (!controller.signal.aborted) setLoadState("error");
    });
    return () => controller.abort();
  }, [demo, loadAttempt]);

  const actions: ApplicationActions = {
    async save(input, id) {
      if (id) {
        if (!demo) await applicationRequest<void>("PUT", { id, input });
        setApplications((rows) => rows.map((row) => row.id === id ? { ...row, ...input } : row));
        return;
      }
      const created = demo ? { id: crypto.randomUUID() } : await applicationRequest<{ id: string }>("POST", { input });
      setApplications((rows) => [{ ...input, id: created.id, created_at: new Date().toISOString() }, ...rows]);
    },
    async patch(id, resource, changes) {
      if (!demo) await applicationRequest<void>("PUT", { id, resource, input: changes });
      setApplications((rows) => rows.map((row) => row.id === id ? { ...row, ...changes } : row));
    },
    async remove(id) {
      if (!demo) await applicationRequest<void>("DELETE", { id });
      setApplications((rows) => rows.filter((row) => row.id !== id));
    },
  };
  const [logoutError, setLogoutError] = useState(false);
  const health = useApiHealth();
  const { preference, isDark, setTheme } = useTheme();
  const main = useRef<HTMLElement>(null);
  const previousSection = useRef(hash);

  useEffect(() => {
    document.title = `${pageTitle} · CareerTrack`;
    if (previousSection.current !== hash) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
      previousSection.current = hash;
    }
  }, [hash, pageTitle]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)]">
      <a
        href="#workspace-content"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:p-3"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-rail lg:flex">
        <div className="flex h-23 shrink-0 items-center px-6">
          <Brand base={base} />
        </div>
        <Navigation base={base} section={section} health={health} />
      </aside>

      <div className="min-w-0">
        <header className="flex h-15 items-center bg-rail px-4 text-rail-foreground sm:px-8 lg:hidden">
          <MobileNavigation base={base} section={section} health={health} />
          <Brand base={base} />
        </header>

        <main
          id="workspace-content"
          ref={main}
          tabIndex={-1}
          aria-labelledby="page-title"
          className="mx-auto max-w-[83rem] px-4 pt-7 pb-14 focus:outline-none sm:px-8 sm:pt-10 xl:px-12 xl:pt-12"
        >
          <div className="mb-5 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 sm:mb-8">
            <h1 id="page-title" className="font-display text-[2.15rem] leading-none font-medium tracking-[-0.045em] sm:text-[2.875rem]">
              {pageTitle}
            </h1>
            <div className="flex items-center gap-2 sm:gap-3">
              {demo && <span className="text-[13px] text-muted-foreground">Demo · Changes reset on refresh</span>}
              {demo ? <Button variant="ghost" size="small" asChild><a href="#/login">Exit demo</a></Button> : <>
              <Button variant="ghost" size="small" asChild><a href="#/demo">Demo</a></Button>
              <Button variant="ghost" size="small" onClick={async () => {
                setLogoutError(false);
                try {
                  const response = await authRequest("logout");
                  if (!response.ok && response.status !== 401) throw Error("Logout failed");
                  location.replace("/#/login");
                  location.reload();
                } catch {
                  setLogoutError(true);
                }
              }}>Sign out</Button>
              </>}
              <Button
                size="icon"
                variant="ghost"
                className="size-8 rounded-sm"
                aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
                onClick={() => setTheme(isDark ? "light" : "dark")}
              >
                {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
              </Button>
            </div>
          </div>

          {logoutError && <p role="alert" className="mb-4 text-sm text-destructive">Could not sign out. Try again.</p>}
          {(section.id === "overview" || section.id === "applications") && loadState === "loading" &&
            <p role="status" className="text-sm text-muted-foreground">Loading applications…</p>}
          {(section.id === "overview" || section.id === "applications") && loadState === "error" &&
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-destructive">Could not load your applications.</p>
              <Button variant="secondary" size="small" onClick={() => {
                setLoadState("loading");
                setLoadAttempt((attempt) => attempt + 1);
              }}>Retry</Button>
            </div>}
          {loadState === "ready" && section.id === "overview" &&
            <Overview base={base} applications={applications} demoSchedule={demoSchedule} />}
          {loadState === "ready" && section.id === "applications" && (
            detailId ? (selected ?
              <ApplicationDetailPage key={selected.id} application={selected} base={base} actions={actions}
                demoActivity={demo ? activities[selected.id] ?? blankActivity : undefined}
                updateDemoActivity={updateDemoActivity} /> :
              <div className="space-y-4">
                <EmptyState title="Application not found" description="It may have been deleted or belong to another account." />
                <Button variant="secondary" asChild><a href={`${base}/applications`}>Back to applications</a></Button>
              </div>) :
              <ApplicationsPage applications={applications} actions={actions} base={base} />
          )}
          {section.id === "board" && (
            <EmptyState title="No stages yet" description="The application board is still a preview." />
          )}
          {section.id === "interviews" && (
            <section aria-label="Interview schedule" className="max-w-xl">
              <InterviewList base={base} demoSchedule={demoSchedule} />
            </section>
          )}
          {section.id === "analytics" && (
            <EmptyState title="No reports yet" description="Analytics is still a preview." />
          )}
          {section.id === "settings" && <SettingsPage preference={preference} setTheme={setTheme} health={health} />}
        </main>
      </div>
    </div>
  );
}

function AccountWorkspace({ hash }: { hash: string }) {
  const { session, unavailable, retry } = useSession();
  if (session?.user) return <Workspace hash={hash} key={session.user.email} />;
  return <AuthPage key={hash} registrationEnabled={session?.registrationEnabled ?? false}
    unavailable={unavailable} checking={!session && !unavailable} retry={retry} />;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const sync = () => setHash(location.hash);
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return /^#\/demo(?:\/|$)/.test(hash) ? <Workspace hash={hash} demo /> : <AccountWorkspace hash={hash} />;
}

export default App;
