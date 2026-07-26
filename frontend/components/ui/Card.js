import { cn } from '@/lib/utils';
export function Card({
  className,
  ...props
}) {
  return <div className={cn('rounded-xl border border-border/50 bg-surface/90 backdrop-blur-md shadow-soft transition-all duration-300 hover:shadow-md hover:border-border/80', className)} {...props} />;
}
export function CardHeader({
  className,
  ...props
}) {
  return <div className={cn('flex items-center justify-between gap-4 px-6 pt-6', className)} {...props} />;
}
export function CardTitle({
  className,
  ...props
}) {
  return <h3 className={cn('font-display text-sm font-semibold tracking-tight text-ink/90', className)} {...props} />;
}
export function CardDescription({
  className,
  ...props
}) {
  return <p className={cn('text-xs font-medium text-muted/80', className)} {...props} />;
}
export function CardContent({
  className,
  ...props
}) {
  return <div className={cn('p-6', className)} {...props} />;
}