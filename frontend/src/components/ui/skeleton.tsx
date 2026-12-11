import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block rounded bg-muted motion-safe:animate-pulse", className)} />;
}
