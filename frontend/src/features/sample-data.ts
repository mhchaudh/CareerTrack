export const applicationStatuses = ["Applied", "Screening", "Interview", "Offer", "Closed"] as const;

export type ApplicationStatus = (typeof applicationStatuses)[number];

export type DemoApplication = {
  id?: string;
  company: string;
  initials: string;
  role: string;
  status: ApplicationStatus;
  appliedOn: string;
  dateLabel: string;
};

export const demoApplications: DemoApplication[] = [
  { company: "Fieldnote Studio", initials: "F", role: "Product Designer", status: "Interview", appliedOn: "2026-12-10", dateLabel: "Dec 10" },
  { company: "Vale Systems", initials: "V", role: "Frontend Engineer", status: "Screening", appliedOn: "2026-12-09", dateLabel: "Dec 9" },
  { company: "Paperwell", initials: "P", role: "Design Engineer", status: "Applied", appliedOn: "2026-12-07", dateLabel: "Dec 7" },
  { company: "Northline Digital", initials: "N", role: "UI Engineer", status: "Offer", appliedOn: "2026-12-05", dateLabel: "Dec 5" },
  { company: "Morrow Labs", initials: "M", role: "Frontend Engineer", status: "Interview", appliedOn: "2026-12-04", dateLabel: "Dec 4" },
  { company: "Juniper Works", initials: "J", role: "Product Engineer", status: "Applied", appliedOn: "2026-12-02", dateLabel: "Dec 2" },
  { company: "Orbit Foundry", initials: "O", role: "Design Technologist", status: "Closed", appliedOn: "2026-11-30", dateLabel: "Nov 30" },
  { company: "Cedar Signal", initials: "C", role: "Interface Designer", status: "Closed", appliedOn: "2026-11-27", dateLabel: "Nov 27" },
];

export const demoInterviews = [
  { company: "Fieldnote Studio", round: "Portfolio review", startsAt: "2026-12-16T10:00:00", month: "Dec", day: "16", time: "10:00 AM" },
  { company: "Morrow Labs", round: "Technical interview", startsAt: "2026-12-18T14:30:00", month: "Dec", day: "18", time: "2:30 PM" },
];

export const demoTotals = {
  applications: 8,
  inProgress: 5,
  interviews: 2,
  offers: 1,
};
