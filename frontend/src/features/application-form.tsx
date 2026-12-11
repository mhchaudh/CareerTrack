import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { blankApplication, employmentLabels, statusLabels, type ApplicationInput } from "./application-data";

const basicFields = [
  ["company_name", "Company name", "text", 200, true],
  ["role_title", "Job title", "text", 200, true],
  ["location", "Location", "text", 200, false],
  ["source", "Application source", "text", 200, false],
  ["job_url", "Job listing URL", "url", 2048, false],
  ["applied_on", "Application date", "date", undefined, false],
  ["deadline", "Application deadline", "date", undefined, false],
  ["follow_up_on", "Follow-up date", "date", undefined, false],
] as const;

export function ApplicationForm({ initial = blankApplication, onSave, onCancel, submitLabel }: {
  initial?: ApplicationInput;
  onSave: (values: ApplicationInput) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(Object.keys(blankApplication).map((key) => [
      key, String(form.get(key) ?? "").trim() || null,
    ])) as ApplicationInput;
    values.currency = values.currency?.toUpperCase() ?? null;

    if (!values.company_name || !values.role_title) {
      setError("Company name and job title are required.");
      return;
    }
    if (values.job_url && !/^https?:\/\//i.test(values.job_url)) {
      setError("Enter an HTTP or HTTPS job listing URL.");
      return;
    }
    if (Boolean(values.salary_min || values.salary_max) !== Boolean(values.currency)) {
      setError("Enter a three-letter currency code with the salary range.");
      return;
    }
    if (values.salary_min && values.salary_max && Number(values.salary_max) < Number(values.salary_min)) {
      setError("Maximum salary must be at least the minimum salary.");
      return;
    }

    setPending(true);
    setError("");
    try {
      await onSave(values);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the application.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-5 space-y-4" onSubmit={submit}>
      <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2">
        {basicFields.map(([name, label, type, maxLength, required]) => (
          <label key={name} className={`block min-w-0 text-sm ${name === "job_url" ? "sm:col-span-2" : ""}`}>
            {label}
            <Input className="mt-1" name={name} type={type} maxLength={maxLength} required={required}
              min={type === "date" ? "0001-01-01" : undefined}
              max={type === "date" ? "9999-12-31" : undefined} defaultValue={initial[name] ?? ""} />
          </label>
        ))}
        <label className="block text-sm">Employment type
          <Dropdown className="mt-1 w-full" name="employment_type" defaultValue={initial.employment_type ?? ""}>
            <option value="">Select type</option>
            {Object.entries(employmentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Dropdown>
        </label>
        <label className="block text-sm">Current status
          <Dropdown className="mt-1 w-full" name="status" defaultValue={initial.status}>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Dropdown>
        </label>
        <div className="grid grid-cols-[1fr_1fr_5rem] gap-3 sm:col-span-2">
          {(["salary_min", "salary_max"] as const).map((name) => (
            <label key={name} className="block min-w-0 text-sm">{name === "salary_min" ? "Min salary" : "Max salary"}
              <Input className="mt-1" name={name} inputMode="decimal" maxLength={13}
                pattern={"[0-9]{1,10}(\\.[0-9]{1,2})?"} defaultValue={initial[name] ?? ""} />
            </label>
          ))}
          <label className="block text-sm">Currency
            <Input className="mt-1" name="currency" placeholder="USD" maxLength={3}
              pattern="[A-Za-z]{3}" defaultValue={initial.currency ?? ""} />
          </label>
        </div>
        <label className="block text-sm sm:col-span-2">Notes
          <textarea className="mt-1 block min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-2 focus-visible:outline-ring"
            name="notes" maxLength={10000} defaultValue={initial.notes ?? ""} />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" disabled={pending} onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : submitLabel}</Button>
      </div>
    </form>
  );
}
