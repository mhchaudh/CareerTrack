import { blankActivity, blankApplication, type Application, type ApplicationActivity } from "./application-data";

export const demoApplications: Application[] = [
  { ...blankApplication, id: "demo-1", company_name: "Fieldnote Studio", role_title: "Product Designer", status: "interview", applied_on: "2026-12-10", created_at: "2026-12-10" },
  { ...blankApplication, id: "demo-2", company_name: "Vale Systems", role_title: "Frontend Engineer", status: "screening", applied_on: "2026-12-09", created_at: "2026-12-09" },
  { ...blankApplication, id: "demo-3", company_name: "Paperwell", role_title: "Design Engineer", status: "applied", applied_on: "2026-12-07", created_at: "2026-12-07" },
  { ...blankApplication, id: "demo-4", company_name: "Northline Digital", role_title: "UI Engineer", status: "offer", applied_on: "2026-12-05", created_at: "2026-12-05" },
  { ...blankApplication, id: "demo-5", company_name: "Morrow Labs", role_title: "Frontend Engineer", status: "interview", applied_on: "2026-12-04", created_at: "2026-12-04" },
  { ...blankApplication, id: "demo-6", company_name: "Juniper Works", role_title: "Product Engineer", status: "applied", applied_on: "2026-12-02", created_at: "2026-12-02" },
  { ...blankApplication, id: "demo-7", company_name: "Orbit Foundry", role_title: "Design Technologist", status: "withdrawn", applied_on: "2026-11-30", created_at: "2026-11-30" },
  { ...blankApplication, id: "demo-8", company_name: "Cedar Signal", role_title: "Interface Designer", status: "withdrawn", applied_on: "2026-11-27", created_at: "2026-11-27" },
];

export const demoActivities: Record<string, ApplicationActivity> = {
  "demo-1": {
    ...blankActivity,
    job_description: "Design tools for independent publishers. Work with a small product team on research, prototypes, and accessible interfaces.",
    recruiter_name: "Robin Hale",
    recruiter_email: "robin@fieldnote.example.test",
    note_entries: [{ id: "demo-note-1", body: "Bring two projects for the portfolio review.", created_at: "2026-12-10T09:00:00Z", updated_at: null }],
    interviews: [{ id: "demo-interview-1", title: "Portfolio review", starts_at: "2026-12-16T10:00:00", ends_at: null, location: "Video call" }],
  },
  "demo-5": {
    ...blankActivity,
    interviews: [{ id: "demo-interview-2", title: "Technical interview", starts_at: "2026-12-18T14:30:00", ends_at: null, location: null }],
  },
};
