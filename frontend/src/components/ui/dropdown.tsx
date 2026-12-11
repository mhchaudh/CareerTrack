import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export function Dropdown({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className={cn("relative inline-flex min-w-0", className)}>
      <select
        data-slot="dropdown"
        className="h-10 w-full min-w-0 appearance-none rounded-md border border-border bg-surface py-0 pr-9 pl-3 text-base font-medium text-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring/25 disabled:opacity-50 sm:text-sm"
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    </span>
  );
}
