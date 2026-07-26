import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
const badgeStyles = cva('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', {
  variants: {
    tone: {
      neutral: 'bg-elevated text-muted border border-border',
      amber: 'bg-amber-soft text-amber',
      teal: 'bg-teal-soft text-teal',
      rose: 'bg-rose-soft text-rose'
    }
  },
  defaultVariants: {
    tone: 'neutral'
  }
});
export function Badge({
  className,
  tone,
  ...props
}) {
  return <span className={cn(badgeStyles({
    tone
  }), className)} {...props} />;
}