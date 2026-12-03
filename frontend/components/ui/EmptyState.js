export function EmptyState({
  icon: Icon,
  title,
  description,
  action
}) {
  return <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-elevated">
        <Icon size={18} className="text-faint" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="max-w-xs text-xs text-muted">{description}</p>
      </div>
      {action}
    </div>;
}