import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { forwardRef } from 'react';
const buttonStyles = cva('inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap', {
  variants: {
    variant: {
      primary: 'bg-amber text-canvas hover:bg-amber/90',
      secondary: 'bg-elevated text-ink border border-border hover:bg-surface',
      ghost: 'text-muted hover:text-ink hover:bg-elevated',
      outline: 'border border-border text-ink hover:bg-elevated'
    },
    size: {
      sm: 'h-8 px-3 text-xs',
      md: 'h-9 px-4',
      icon: 'h-9 w-9'
    }
  },
  defaultVariants: {
    variant: 'secondary',
    size: 'md'
  }
});
export const Button = forwardRef(({
  className,
  variant,
  size,
  ...props
}, ref) => <button ref={ref} className={cn(buttonStyles({
  variant,
  size
}), className)} {...props} />);
Button.displayName = 'Button';