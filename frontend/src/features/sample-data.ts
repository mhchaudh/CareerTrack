import { blankActivity, blankApplication, blankInterview, localDate, type Application, type ApplicationActivity } from "./application-data";

export const demoApplications: Application[] = [
  { ...blankApplication, id: "demo-1", follow_up_on: localDate(), company_name: "Fieldnote Studio", role_title: "Product Designer", status: "interview", applied_on: "2026-12-10", created_at: "2026-12-10" },
  { ...blankApplication, id: "demo-2", follow_up_on: localDate(-2), company_name: "Vale Systems", role_title: "Frontend Engineer", status: "screening", applied_on: "2026-12-09", created_at: "2026-12-09" },
  { ...blankApplication, id: "demo-3", follow_up_on: localDate(3), company_name: "Paperwell", role_title: "Design Engineer", status: "applied", applied_on: "2026-12-07", created_at: "2026-12-07" },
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
    status_history: [
      { id: "demo-status-1", previous_status: "applied", new_status: "screening", changed_at: "2026-12-10T10:00:00Z" },
      { id: "demo-status-2", previous_status: "screening", new_status: "interview", changed_at: "2026-12-11T13:00:00Z" },
    ],
    interviews: [
      { ...blankInterview, id: "demo-phone-screen", title: "Phone screen", starts_at: "2026-12-11T10:00:00Z", ends_at: null,
        location: "Phone", interview_type: "hr", interviewer_name: "Robin Hale", created_at: "2026-12-10T10:05:00Z", outcome: "advanced", outcome_recorded_at: "2026-12-11T13:00:00Z" },
      { ...blankInterview, id: "demo-interview-1", title: "Portfolio review", starts_at: "2026-12-16T06:00:00Z", ends_at: null,
        location: "Video call", interview_type: "behavioral", preparation_notes: "Bring two portfolio examples and questions about the design team.", created_at: "2026-12-11T14:00:00Z", outcome: null, outcome_recorded_at: null },
    ],
  },
  "demo-5": {
    ...blankActivity,
    interviews: [{ ...blankInterview, id: "demo-interview-2", title: "Technical interview", starts_at: "2026-12-18T10:30:00Z", ends_at: null, location: null, created_at: "2026-12-10T10:00:00Z", outcome: null, outcome_recorded_at: null }],
  },
};
