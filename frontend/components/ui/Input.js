import { cn } from '@/lib/utils';
import { forwardRef } from 'react';
export const Input = forwardRef(({
  className,
  ...props
}, ref) => <input ref={ref} className={cn('h-9 w-full rounded-md border border-border bg-elevated px-3 text-sm text-ink placeholder:text-faint outline-none focus:border-amber/60', className)} {...props} />);
Input.displayName = 'Input';