export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="border-t border-border py-8">
      <p className="font-display text-xl font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
