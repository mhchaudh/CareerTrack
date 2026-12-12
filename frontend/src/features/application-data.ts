export const statusLabels = {
  saved: "Saved", applied: "Applied", screening: "Screening", interview: "Interview",
  offer: "Offer", rejected: "Rejected", withdrawn: "Withdrawn",
} as const;

export const employmentLabels = {
  "full-time": "Full-time", "part-time": "Part-time", contract: "Contract",
  temporary: "Temporary", internship: "Internship", other: "Other",
} as const;

export type ApplicationStatus = keyof typeof statusLabels;

export type ApplicationInput = {
  company_name: string;
  role_title: string;
  status: ApplicationStatus;
  location: string | null;
  employment_type: keyof typeof employmentLabels | null;
  job_url: string | null;
  applied_on: string | null;
  deadline: string | null;
  salary_min: string | null;
  salary_max: string | null;
  currency: string | null;
  source: string | null;
  follow_up_on: string | null;
  notes: string | null;
};

export type Application = ApplicationInput & { id: string; created_at: string; updated_at?: string; follow_up_completed_at?: string | null };

export const blankApplication: ApplicationInput = {
  company_name: "", role_title: "", status: "saved", location: null,
  employment_type: null, job_url: null, applied_on: null, deadline: null,
  salary_min: null, salary_max: null, currency: null, source: null,
  follow_up_on: null, notes: null,
};

export const detailFields = [
  ["job_description", "Job description", 30000],
  ["recruiter_name", "Recruiter or hiring manager", 200],
  ["recruiter_email", "Recruiter email", 254],
] as const;

export type ApplicationDetails = Record<(typeof detailFields)[number][0], string | null>;

export type Note = { id: string; body: string; created_at: string; updated_at: string | null };
export const interviewOutcomeLabels = {
  completed: "Completed", advanced: "Advanced", rejected: "Rejected", cancelled: "Cancelled", "no-show": "No show",
} as const;

export const interviewTypeLabels = {
  technical: "Technical", hr: "HR", behavioral: "Behavioral", "hiring-manager": "Hiring manager",
  panel: "Panel", other: "Other",
} as const;

export type InterviewOutcome = keyof typeof interviewOutcomeLabels;
export type InterviewInput = {
  title: string;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  interview_type: keyof typeof interviewTypeLabels | null;
  interviewer_name: string | null;
  preparation_notes: string | null;
  outcome: InterviewOutcome | null;
};
export type Interview = InterviewInput & {
  id: string;
  created_at: string;
  outcome_recorded_at: string | null;
  original_starts_at: string | null;
  rescheduled_at: string | null;
};
export type ScheduleEntry = Interview & { application_id: string; company_name: string };

export type StatusChange = {
  id: string;
  previous_status: ApplicationStatus | null;
  new_status: ApplicationStatus;
  changed_at: string;
};

export const documentKinds = { resume: "Résumé", "cover-letter": "Cover letter" } as const;
export type DocumentKind = keyof typeof documentKinds;
export type ApplicationDocument = { filename: string; size: number; uploaded_at: string; localFile?: File };

export type FollowUpChange = {
  id: string;
  kind: "set" | "rescheduled" | "removed" | "completed" | "reopened";
  previous_date: string | null;
  follow_up_on: string | null;
  changed_at: string;
};

export type ApplicationActivity = ApplicationDetails & {
  status_history: StatusChange[];
  follow_up_history: FollowUpChange[];
  note_entries: Note[];
  interviews: Interview[];
  documents: Partial<Record<DocumentKind, ApplicationDocument>>;
  cv_version?: string | null;
  cover_letter_reference?: string | null;
};

export const blankInterview = {
  interview_type: null, interviewer_name: null, preparation_notes: null, outcome: null,
  outcome_recorded_at: null, original_starts_at: null, rescheduled_at: null,
} as const;

export const blankActivity: ApplicationActivity = {
  job_description: null, recruiter_name: null, recruiter_email: null,
  status_history: [], follow_up_history: [], note_entries: [], interviews: [], documents: {},
};

export const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
export const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatDate(date: string | null) {
  return date ? dateFormat.format(new Date(date + "T00:00:00Z")) : "—";
}

export function applicationHref(base: string, id: string) {
  return `${base}/applications/${encodeURIComponent(id)}`;
}

export class ApplicationRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function careertrackRequest<T>(path: string, method: "GET" | "POST" | "PUT" | "DELETE", {
  input, signal,
}: { input?: object; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(path, {
    method, signal, cache: "no-store",
    headers: method === "GET" ? undefined : {
      "Content-Type": "application/json", "X-CareerTrack-CSRF": "1",
    },
    body: input ? JSON.stringify(input) : undefined,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApplicationRequestError(body?.error ?? "Could not reach your applications. Try again.", response.status);
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function applicationRequest<T>(method: "GET" | "POST" | "PUT" | "DELETE", {
  id, resource, input, signal,
}: { id?: string; resource?: string; input?: object; signal?: AbortSignal } = {}): Promise<T> {
  const path = id ? `/api/applications/${encodeURIComponent(id)}` : "/api/applications";
  return careertrackRequest<T>(resource ? `${path}/${resource}` : path, method, { input, signal });
}

export function documentPath(id: string, kind: DocumentKind) {
  return `/api/applications/${encodeURIComponent(id)}/documents/${kind}`;
}

export async function uploadDocument(id: string, kind: DocumentKind, file: File): Promise<ApplicationDocument> {
  const response = await fetch(documentPath(id, kind), {
    method: "PUT",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-CareerTrack-CSRF": "1",
      "X-CareerTrack-Filename": encodeURIComponent(file.name),
    },
    body: file,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "Could not upload the document. Try again.");
  }
  return response.json();
}

export const sortLabels = {
  newest: "Newest application", oldest: "Oldest application", company: "Company name",
  "job-title": "Job title", "last-updated": "Last updated",
} as const;

export const followUpLabels = {
  none: "No follow-up", overdue: "Overdue", today: "Due today", upcoming: "Upcoming", completed: "Completed",
} as const;

export const defaultFilters = {
  q: "", status: "", employment_type: "", applied_from: "", applied_to: "", source: "", follow_up: "",
  sort: "newest",
} satisfies Record<string, string>;

export type ApplicationFilters = typeof defaultFilters;

export function localDate(daysAhead = 0) {
  const now = new Date();
  if (daysAhead) now.setDate(now.getDate() + daysAhead);
  const parts = [now.getFullYear(), now.getMonth() + 1, now.getDate()];
  return parts.map((part) => String(part).padStart(2, "0")).join("-");
}

export function followUpState(application: Application, today: string): keyof typeof followUpLabels {
  const date = application.follow_up_on;
  if (!date) return "none";
  if (application.follow_up_completed_at) return "completed";
  if (date < today) return "overdue";
  return date === today ? "today" : "upcoming";
}

export function demoMatches(applications: Application[], filters: ApplicationFilters, today: string) {
  const query = filters.q.trim().toLowerCase();
  const source = filters.source.trim().toLowerCase();
  const matches = applications.filter((row) => {
    return (!query || `${row.company_name} ${row.role_title} ${row.location ?? ""}`.toLowerCase().includes(query)) &&
      (!filters.status || row.status === filters.status) &&
      (!filters.employment_type || row.employment_type === filters.employment_type) &&
      (!filters.applied_from || (row.applied_on && row.applied_on >= filters.applied_from)) &&
      (!filters.applied_to || (row.applied_on && row.applied_on <= filters.applied_to)) &&
      (!source || row.source?.toLowerCase() === source) &&
      (!filters.follow_up || followUpState(row, today) === filters.follow_up);
  });
  return matches.sort((left, right) => {
    const leftDate = left.applied_on ?? left.created_at.slice(0, 10);
    const rightDate = right.applied_on ?? right.created_at.slice(0, 10);
    switch (filters.sort) {
      case "oldest": return leftDate.localeCompare(rightDate) || left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id);
      case "company": return left.company_name.localeCompare(right.company_name) || left.id.localeCompare(right.id);
      case "job-title": return left.role_title.localeCompare(right.role_title) || left.id.localeCompare(right.id);
      case "last-updated": return Date.parse(right.updated_at ?? right.created_at) -
        Date.parse(left.updated_at ?? left.created_at) || left.id.localeCompare(right.id);
      default: return rightDate.localeCompare(leftDate) || right.created_at.localeCompare(left.created_at) || right.id.localeCompare(left.id);
    }
  });
}

export async function saveInterview(applicationId: string, input: InterviewInput, demo: boolean, existing?: Interview) {
  if (!demo) return applicationRequest<Interview>(existing ? "PUT" : "POST", {
    id: applicationId, resource: existing ? `interviews/${encodeURIComponent(existing.id)}` : "interviews", input,
  });

  const now = new Date().toISOString();
  const moved = existing && Date.parse(existing.starts_at) !== Date.parse(input.starts_at);
  return {
    ...input,
    id: existing?.id ?? crypto.randomUUID(),
    created_at: existing?.created_at ?? now,
    outcome_recorded_at: input.outcome
      ? (input.outcome === existing?.outcome ? existing.outcome_recorded_at : now) : null,
    original_starts_at: existing?.original_starts_at ?? (moved ? existing.starts_at : null),
    rescheduled_at: moved ? now : existing?.rescheduled_at ?? null,
  };
}

export function deleteInterview(applicationId: string, id: string, demo: boolean) {
  if (!demo) return applicationRequest<void>("DELETE", { id: applicationId, resource: `interviews/${encodeURIComponent(id)}` });
  return Promise.resolve();
}

export function upcomingInterview(interview: Interview, now: number) {
  return !interview.outcome && Date.parse(interview.ends_at ?? interview.starts_at) >= now;
}
