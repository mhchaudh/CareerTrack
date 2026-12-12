import { useEffect, useState } from "react";

export type Account = { email: string; displayName: string };

type Session = {
  registrationEnabled: boolean;
  invitationRequired: boolean;
  user?: Account;
};

export async function authRequest(action: "login" | "register" | "logout" | "account/profile" | "account/password" | "account/delete", fields = {}) {
  return fetch(`/api/auth/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CareerTrack-CSRF": "1" },
    body: JSON.stringify(fields),
  });
}

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let request: AbortController | undefined;
    async function refresh() {
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const response = await fetch("/api/auth/session", { signal: current.signal, cache: "no-store" });
        if (!response.ok && response.status !== 401) throw Error("Session unavailable");
        const data: Session = await response.json();
        if (active && !current.signal.aborted) {
          setSession(data);
          setUnavailable(false);
          if (/^#\/demo(?:\/|$)/.test(location.hash)) return;
          if (data.user && [ "#/login", "#/register" ].includes(location.hash)) {
            location.replace("#/overview");
          } else if (!data.user && location.hash !== "#/login" &&
            !(data.registrationEnabled && location.hash === "#/register")) {
            location.replace("#/login");
          }
        }
      } catch {
        if (active && !current.signal.aborted) {
          setSession(null);
          setUnavailable(true);
        }
      }
    }
    void refresh();
    window.addEventListener("hashchange", refresh);
    window.addEventListener("focus", refresh);
    const ticker = window.setInterval(refresh, 60_000);
    return () => {
      active = false;
      request?.abort();
      window.clearInterval(ticker);
      window.removeEventListener("hashchange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [attempt]);

  return { session, unavailable, retry: () => setAttempt((current) => current + 1) };
}
