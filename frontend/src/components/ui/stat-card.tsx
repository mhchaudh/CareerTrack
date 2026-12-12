export function StatCard({ label, value, note }: { label: string; value: number | string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-background px-3 py-3 sm:px-5 sm:py-4">
      <dt className="text-sm leading-tight text-muted-foreground">{label}</dt>
      <dd>
        <span className="block font-display text-3xl leading-none font-medium tabular-nums sm:text-4xl">{value}</span>
        {note && <span className="mt-1.5 block text-xs text-muted-foreground sm:text-sm">{note}</span>}
      </dd>
    </div>
  );
}
