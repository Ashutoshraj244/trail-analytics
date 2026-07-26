'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, Compass } from 'lucide-react';
import { cn } from '@/lib/utils';
import { NAV, isActiveRoute } from './navItems';
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // close on route change, so tapping a link actually navigates away
  useEffect(() => setOpen(false), [pathname]);

  // lock background scroll while the drawer is open
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = e => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return <div className="md:hidden">
      <button onClick={() => setOpen(true)} aria-label="Open navigation" className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-elevated hover:text-ink">
        <Menu size={18} />
      </button>

      {open && <div className="fixed inset-0 z-50">
          <button aria-label="Close navigation" onClick={() => setOpen(false)} className="absolute inset-0 bg-canvas/70 backdrop-blur-sm animate-fade-in" />

          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[80vw] flex-col border-r border-border bg-surface animate-slide-up">
            <div className="flex h-14 items-center justify-between px-5">
              <div className="flex items-center gap-2">
                <Compass size={18} className="text-amber" strokeWidth={2.5} />
                <span className="font-display text-[15px] font-semibold tracking-tight text-ink">Trail</span>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close navigation" className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-elevated hover:text-ink">
                <X size={16} />
              </button>
            </div>

            <nav className="flex-1 space-y-0.5 px-3 py-2">
              {NAV.map(item => {
            const active = isActiveRoute(pathname, item.href);
            const Icon = item.icon;
            return <Link key={item.href} href={item.href} className={cn('relative flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm transition-colors', active ? 'text-ink' : 'text-muted hover:bg-elevated hover:text-ink')}>
                    {active && <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-amber" />}
                    <Icon size={16} strokeWidth={2} className={active ? 'text-amber' : ''} />
                    {item.label}
                  </Link>;
          })}
            </nav>
          </div>
        </div>}
    </div>;
}