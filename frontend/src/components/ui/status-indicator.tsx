import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const tones = {
  neutral: "text-muted-foreground",
  accent: "text-accent-foreground",
  positive: "text-positive",
  warning: "text-warning",
};

export function StatusIndicator({ tone = "neutral", children, className }: {
  tone?: keyof typeof tones;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-sm leading-tight font-medium", tones[tone], className)}>
      <span aria-hidden="true" className="size-1.5 shrink-0 bg-current" />
      {children}
    </span>
  );
}
