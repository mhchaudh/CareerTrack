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

export type Application = ApplicationInput & { id: string; created_at: string };

export const blankApplication: ApplicationInput = {
  company_name: "", role_title: "", status: "saved", location: null,
  employment_type: null, job_url: null, applied_on: null, deadline: null,
  salary_min: null, salary_max: null, currency: null, source: null,
  follow_up_on: null, notes: null,
};

export async function applicationRequest<T>(method: "GET" | "POST" | "PUT" | "DELETE", {
  id, input, signal,
}: { id?: string; input?: ApplicationInput; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(id ? `/api/applications/${encodeURIComponent(id)}` : "/api/applications", {
    method, signal, cache: "no-store",
    headers: method === "GET" ? undefined : {
      "Content-Type": "application/json", "X-CareerTrack-CSRF": "1",
    },
    body: input ? JSON.stringify(input) : undefined,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "Could not reach your applications. Try again.");
  }
  return response.status === 204 ? undefined as T : response.json();
}
