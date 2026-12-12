import { cn } from "@/lib/utils";
import { followUpLabels, followUpState, formatDate, type Application } from "./application-data";

export function FollowUpIndicator({ application, today, className }: {
  application: Application;
  today: string;
  className?: string;
}) {
  const date = application.follow_up_on;
  if (!date) return null;
  const state = followUpState(application, today);
  return (
    <span className={cn("inline-block text-xs text-muted-foreground", className)}>
      <span className={cn("font-medium", state === "overdue" && "text-destructive",
        state === "today" && "text-primary", state === "completed" && "text-positive")}>
        {followUpLabels[state]}
      </span>{" · "}
      <time dateTime={date}>{formatDate(date)}</time>
    </span>
  );
}
