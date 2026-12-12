import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Dropdown } from "@/components/ui/dropdown";
import { authRequest, type Account } from "@/lib/session";
import type { ThemePreference } from "@/lib/theme";

type Action = "profile" | "password" | "delete" | "export";
type Feedback = { error?: string; success?: string };

function AccountSettings({ account, refreshSession }: { account: Account; refreshSession?: () => void }) {
  const [pending, setPending] = useState<Action>();
  const [feedback, setFeedback] = useState<Partial<Record<Action, Feedback>>>({});
  const [deleteOpen, setDeleteOpen] = useState(false);

  function report(action: Action, message: Feedback) {
    setFeedback((current) => ({ ...current, [action]: message }));
  }

  async function save(event: FormEvent<HTMLFormElement>, action: Exclude<Action, "export">) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = Object.fromEntries(fields);
    if (action === "password" && input.newPassword !== input.repeatPassword) {
      report(action, { error: "New passwords must match." });
      return;
    }
    delete input.repeatPassword;
    setPending(action);
    report(action, {});
    try {
      const response = await authRequest(`account/${action}`, input);
      if (!response.ok) {
        const message = response.status === 429 ? "Too many attempts. Try again in a few minutes."
          : response.status === 401 ? (action === "profile" ? "Your session has expired. Sign in again."
            : "Could not verify your current password or session.")
          : response.status === 400 ? (action === "profile" ? "Enter a display name of up to 120 bytes."
            : action === "password" ? "Use a new password between 12 and 128 bytes."
              : "Enter your password and type DELETE to confirm.")
          : "Could not save changes. Try again.";
        report(action, { error: message });
        return;
      }
      if (action === "delete") {
        location.replace("/#/login");
        location.reload();
      } else if (action === "profile") {
        refreshSession?.();
        report(action, { success: "Display name saved." });
      } else {
        form.reset();
        report(action, { success: "Password changed. Other sessions were signed out." });
      }
    } catch {
      report(action, { error: "Could not save changes. Try again." });
    } finally {
      setPending(undefined);
    }
  }

  async function download() {
    if (pending) return;
    setPending("export");
    report("export", {});
    try {
      const response = await fetch("/api/account/export", { cache: "no-store" });
      if (!response.ok) throw Error("Export failed");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "careertrack-applications.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      report("export", { error: "Could not download your data. Try again." });
    } finally {
      setPending(undefined);
    }
  }

  function status(action: Action) {
    const message = feedback[action];
    if (message?.error) return <p role="alert" className="text-sm text-destructive">{message.error}</p>;
    if (message?.success) return <p role="status" className="text-sm text-muted-foreground">{message.success}</p>;
  }

  return <>
    <section aria-labelledby="account-title">
      <h2 id="account-title" className="border-b border-border pb-2.5 font-display text-xl font-medium">Account</h2>
      <dl className="border-b border-border py-4 text-sm">
        <dt className="font-medium">Email</dt>
        <dd className="mt-1 break-all text-muted-foreground">{account.email}</dd>
      </dl>
      <form className="space-y-2 border-b border-border py-4" onSubmit={(event) => void save(event, "profile")}>
        <label htmlFor="display-name" className="text-sm font-medium">Display name</label>
        <div className="flex flex-wrap items-center gap-3">
          <Input id="display-name" name="displayName" autoComplete="nickname" defaultValue={account.displayName}
            required maxLength={120} className="max-w-xs" />
          <Button type="submit" disabled={!!pending}>Save name</Button>
        </div>
        {status("profile")}
      </form>
    </section>

    <section aria-labelledby="password-title">
      <h2 id="password-title" className="border-b border-border pb-2.5 font-display text-xl font-medium">Password</h2>
      <form className="space-y-3 border-b border-border py-4" onSubmit={(event) => void save(event, "password")}>
        <p className="text-sm text-muted-foreground">Changing your password signs out your other sessions.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["currentPassword", "Current password", "current-password"],
            ["newPassword", "New password", "new-password"],
            ["repeatPassword", "Confirm new password", "new-password"],
          ].map(([name, label, autocomplete]) => (
            <label key={name} className="grid gap-1 text-sm font-medium">{label}
              <Input type="password" name={name} autoComplete={autocomplete} required maxLength={128}
                minLength={name === "currentPassword" ? undefined : 12} />
            </label>
          ))}
        </div>
        <Button type="submit" disabled={!!pending}>Change password</Button>
        {status("password")}
      </form>
    </section>

    <section aria-labelledby="data-title">
      <h2 id="data-title" className="border-b border-border pb-2.5 font-display text-xl font-medium">Your data</h2>
      <div className="space-y-2 border-b border-border py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium">Export applications</h3>
            <p className="text-sm text-muted-foreground">Download a JSON file with applications, notes, interviews, and activity. Attachments are listed by filename.</p>
          </div>
          <Button variant="secondary" disabled={!!pending} onClick={() => void download()}>
            {pending === "export" ? "Exporting…" : "Export JSON"}
          </Button>
        </div>
        {status("export")}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
        <div>
          <h3 className="text-sm font-medium">Delete account</h3>
          <p className="text-sm text-muted-foreground">Permanently remove your account and all its data.</p>
        </div>
        <Dialog open={deleteOpen} onOpenChange={(open) => {
          if (pending === "delete") return;
          setDeleteOpen(open);
          report("delete", {});
        }}>
          <DialogTrigger asChild>
            <Button variant="secondary" className="text-destructive" disabled={!!pending}>Delete account</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>This permanently deletes your applications, attachments, interviews, notes, and history.</DialogDescription>
            <form className="mt-4 space-y-3" onSubmit={(event) => void save(event, "delete")}>
              <label className="grid gap-1 text-sm font-medium">Current password
                <Input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required />
              </label>
              <label className="grid gap-1 text-sm font-medium">Type DELETE to confirm
                <Input name="confirmation" autoComplete="off" pattern="DELETE" required />
              </label>
              {status("delete")}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={!!pending}>Cancel</Button>
                <Button variant="secondary" className="text-destructive" type="submit" disabled={!!pending}>
                  {pending === "delete" ? "Deleting…" : "Permanently delete account"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  </>;
}

export function SettingsPage({ preference, setTheme, account, refreshSession }: {
  preference: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  account?: Account;
  refreshSession?: () => void;
}) {
  return (
    <div className="max-w-3xl space-y-7">
      {account && <AccountSettings account={account} refreshSession={refreshSession} />}
      <section aria-labelledby="appearance-title">
        <header className="border-b border-border pb-2.5">
          <h2 id="appearance-title" className="font-display text-xl font-medium">Appearance</h2>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
          <div>
            <label htmlFor="color-theme" className="text-sm font-medium">Color theme</label>
            <p id="theme-description" className="text-sm text-muted-foreground">Saved in this browser.</p>
          </div>
          <Dropdown
            id="color-theme"
            aria-describedby="theme-description"
            value={preference}
            onChange={(event) => setTheme(event.currentTarget.value as ThemePreference)}
            className="min-w-32"
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Dropdown>
        </div>
      </section>
    </div>
  );
}
