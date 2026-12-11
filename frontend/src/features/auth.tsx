import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { statusLabels } from "@/features/application-data";
import { demoApplications } from "@/features/sample-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { authRequest } from "@/lib/session";

export function AuthPage({ registrationEnabled, unavailable, checking, retry }: {
  registrationEnabled: boolean;
  unavailable: boolean;
  checking: boolean;
  retry: () => void;
}) {
  const registering = registrationEnabled && location.hash === "#/register";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || unavailable || checking) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError("");
    try {
      const response = await authRequest(registering ? "register" : "login", fields);
      if (response.ok) {
        location.replace("/#/overview");
        location.reload();
        return;
      }
      if (response.status === 429) {
        setError("Too many attempts. Try again in a few minutes.");
      } else if (response.status >= 500) {
        setError("Accounts are temporarily unavailable. Please try again.");
      } else {
        setError(registering ? "Could not create the account. Check your details and try again." : "Could not sign in. Check your email and password.");
      }
    } catch {
      setError("Authentication is temporarily unavailable.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col justify-center px-4 py-8 sm:px-8 sm:py-12">
      <div className="mb-6 flex items-center gap-2.5 text-lg font-semibold">
        <img src="/favicon.png" width="28" height="28" alt="" /> CareerTrack
      </div>
      <div className="grid overflow-hidden rounded-lg border border-border bg-surface lg:grid-cols-[1.15fr_1fr]">
        <section aria-labelledby="demo-title" className="bg-rail p-6 text-rail-foreground sm:p-10 lg:p-12">
          <h1 id="demo-title" className="max-w-md font-display text-[2.25rem] leading-tight tracking-tight sm:text-5xl">
            Track your job search in one place
          </h1>
          <p className="mt-3 max-w-sm text-rail-muted">
            Browse sample applications, add your own, and try changing a status. Changes reset when you refresh.
          </p>
          <Button asChild className="mt-6 bg-rail-foreground text-rail hover:bg-rail-marker focus-visible:outline-rail-marker">
            <a href="#/demo">Open demo <ArrowRight aria-hidden="true" /></a>
          </Button>
          <div className="mt-8 hidden border-t border-rail-line sm:block">
            {demoApplications.slice(0, 3).map(({ company_name, role_title, status }) => (
              <div key={company_name} className="flex items-center justify-between gap-4 border-b border-rail-line py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{company_name}</p>
                  <p className="text-sm text-rail-muted">{role_title}</p>
                </div>
                <span className="shrink-0 text-sm text-rail-muted">{statusLabels[status]}</span>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="account-title" className="p-6 sm:p-10 lg:p-12">
          <h2 id="account-title" className="font-display text-3xl font-medium tracking-tight">
            {registering ? "Create an account" : "Sign in"}
          </h2>
          <form className="mt-6" onSubmit={submit}>
            <fieldset disabled={unavailable || checking || pending} className="space-y-4">
              {registering && <label className="block text-sm">Name<Input name="displayName" autoComplete="name" required maxLength={120} className="mt-1" /></label>}
              <label className="block text-sm">Email<Input name="email" type="email" autoComplete="username" required maxLength={254} className="mt-1" /></label>
              <label className="block text-sm">Password<Input name="password" type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength={registering ? 12 : undefined} maxLength={128} className="mt-1" /></label>
              <Button type="submit" className="w-full">{pending ? "Please wait…" : registering ? "Create account" : "Sign in"}</Button>
            </fieldset>
          </form>
          {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
          <div className="mt-5 border-t border-border pt-4">
            {checking && <p role="status" className="text-sm text-muted-foreground">Checking account access…</p>}
            {unavailable && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p role="status" className="text-sm text-muted-foreground">Accounts are unavailable right now.</p>
                <Button variant="secondary" size="small" onClick={retry}>Retry</Button>
              </div>
            )}
            {registrationEnabled && <a className="text-sm text-primary underline underline-offset-4" href={registering ? "#/login" : "#/register"}>{registering ? "Back to sign in" : "Create an account"}</a>}
          </div>
        </section>
      </div>
    </main>
  );
}
