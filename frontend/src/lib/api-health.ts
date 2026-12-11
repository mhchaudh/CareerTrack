import { useEffect, useState } from "react";

export type ApiHealth = "checking" | "online" | "unavailable";

export function useApiHealth() {
  const [health, setHealth] = useState<ApiHealth>("checking");

  useEffect(() => {
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5000)]);

    async function checkHealth() {
      try {
        const response = await fetch("/api/health", { signal, cache: "no-store" });
        if (!response.ok) {
          setHealth("unavailable");
          return;
        }

        const payload: unknown = await response.json();
        const isHealthy =
          typeof payload === "object" &&
          payload !== null &&
          "status" in payload &&
          payload.status === "ok";
        setHealth(isHealthy ? "online" : "unavailable");
      } catch {
        if (!request.signal.aborted) {
          setHealth("unavailable");
        }
      }
    }

    void checkHealth();
    return () => request.abort();
  }, []);

  return health;
}
