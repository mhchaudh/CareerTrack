import { upcomingInterview, type Application, type ApplicationActivity, type ScheduleEntry } from "./application-data";

type ApplicationLink = { application_id: string; company_name: string; role_title: string };

export type RecentActivity = ApplicationLink & { id: string; occurred_at: string; kind: "created" | "status" | "interview"; detail: string | null };

export type Dashboard = {
  as_of: string;
  summary: {
    application_count: number; submitted: number; active: number; awaiting_response: number;
    interviews: number; offers: number; submitted_this_week: number;
  };
  weekly: { week_start: string; submitted: number }[];
  recent: RecentActivity[];
  upcoming_interviews: Pick<ScheduleEntry, "id" | "application_id" | "company_name" | "title" | "starts_at">[];
  follow_ups: (ApplicationLink & { follow_up_on: string; overdue: boolean })[];
};

export function demoDashboard(today: string, now: number, applications: Application[],
  interviews: ScheduleEntry[], activity: Record<string, ApplicationActivity>): Dashboard {
  const monday = new Date(today + "T00:00:00Z");
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const submittedStages = ["applied", "screening", "interview", "offer", "rejected"];
  const dated = applications.filter((row) => row.status !== "saved" && row.applied_on);
  const weekly = Array.from({ length: 6 }, (_, index) => {
    const start = new Date(monday);
    start.setUTCDate(start.getUTCDate() + (index - 5) * 7);
    const week_start = start.toISOString().slice(0, 10);
    start.setUTCDate(start.getUTCDate() + 7);
    const end = start.toISOString().slice(0, 10);
    return { week_start, submitted: dated.filter((row) =>
      row.applied_on && row.applied_on >= week_start && row.applied_on < end && row.applied_on <= today).length };
  });
  const recent = applications.flatMap((row): RecentActivity[] => {
    const app = { application_id: row.id, company_name: row.company_name, role_title: row.role_title };
    const events = activity[row.id];
    return [
      { ...app, id: row.id, occurred_at: row.created_at, kind: "created", detail: null },
      ...(events?.status_history ?? []).filter((entry) => entry.previous_status).map((entry): RecentActivity => ({
        ...app, id: entry.id, occurred_at: entry.changed_at, kind: "status", detail: entry.new_status,
      })),
      ...(events?.interviews ?? []).map((entry): RecentActivity => ({
        ...app, id: entry.id, occurred_at: entry.created_at, kind: "interview", detail: entry.title,
      })),
    ];
  }).sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at)).slice(0, 6);
  const followUps = applications.flatMap((row) =>
    row.follow_up_on && !row.follow_up_completed_at ? [{
      application_id: row.id, company_name: row.company_name, role_title: row.role_title,
      follow_up_on: row.follow_up_on, overdue: row.follow_up_on < today,
    }] : []).sort((a, b) => a.follow_up_on.localeCompare(b.follow_up_on));
  return {
    as_of: today,
    summary: {
      application_count: applications.length,
      submitted: dated.length + applications.filter((row) =>
        row.status !== "saved" && !row.applied_on && (submittedStages.includes(row.status) ||
          (activity[row.id]?.status_history ?? []).some((event) => submittedStages.includes(event.new_status) ||
            (event.previous_status !== null && submittedStages.includes(event.previous_status))))).length,
      active: applications.filter((row) => ["applied", "screening", "interview", "offer"].includes(row.status)).length,
      awaiting_response: applications.filter((row) => row.status === "applied").length,
      interviews: interviews.filter((entry) => entry.outcome !== "cancelled").length,
      offers: applications.filter((row) => row.status === "offer").length,
      submitted_this_week: weekly[5].submitted,
    },
    weekly, recent,
    upcoming_interviews: interviews.filter((entry) => upcomingInterview(entry, now)).slice(0, 4),
    follow_ups: [...followUps.filter((row) => row.overdue).slice(0, 4), ...followUps.filter((row) => !row.overdue).slice(0, 4)],
  };
}
