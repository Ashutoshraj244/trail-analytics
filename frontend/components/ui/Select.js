import { cn } from '@/lib/utils';
import { forwardRef } from 'react';
export const Select = forwardRef(({
  className,
  children,
  ...props
}, ref) => <select ref={ref} className={cn('h-9 rounded-md border border-border bg-elevated px-3 text-sm text-ink outline-none focus:border-amber/60', className)} {...props}>
      {children}
    </select>);
Select.displayName = 'Select';