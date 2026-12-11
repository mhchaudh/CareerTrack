export function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex flex-col gap-0.5 px-3 py-3 first:pl-0 sm:px-5 sm:py-4">
      <dt className="order-last text-[13px] leading-tight text-muted-foreground sm:text-sm">{label}</dt>
      <dd className="font-display text-[1.75rem] leading-none font-medium tabular-nums sm:text-[2.125rem]">
        {value}
      </dd>
    </div>
  );
}
