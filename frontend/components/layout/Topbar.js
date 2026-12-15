'use client';

import { useState } from 'react';
import { useAccount } from '@/components/providers/AccountProvider';
import { Button } from '@/components/ui/Button';
import { usePathname } from 'next/navigation';
import { ProjectSwitcher } from './ProjectSwitcher';
import { DateRangeSelect } from './DateRangeSelect';
import { ThemeToggle } from './ThemeToggle';
import { MobileNav } from './MobileNav';
const TITLES = {
  '/': 'Overview',
  '/sessions': 'Sessions',
  '/projects': 'Projects',
  '/heatmaps': 'Heatmaps',
  '/funnels': 'Funnels',
  '/users': 'Users',
  '/pages-analytics': 'Page analytics',
  '/live': 'Live visitors'
};
function titleFor(pathname) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/sessions/')) return 'Session detail';
  return 'Trail';
}
const RANGE_SCOPED = new Set(['/', '/pages-analytics']);
export function Topbar() {
  const pathname = usePathname();
  const { account, logout } = useAccount();
  const [signOutError, setSignOutError] = useState(false);
  return <header className="relative z-40 flex h-14 items-center justify-between border-b border-border/50 bg-surface/60 px-6 backdrop-blur-xl transition-all">
      <div className="flex items-center gap-3">
        <MobileNav />
        <h1 className="font-display text-[15px] font-semibold tracking-tight text-ink/90">{titleFor(pathname)}</h1>
      </div>
      <div className="flex items-center gap-2">
        {RANGE_SCOPED.has(pathname) && <DateRangeSelect />}
        {account && <ProjectSwitcher />}
        <ThemeToggle />
        {account && <Button variant="ghost" size="sm" onClick={() => {
          setSignOutError(false);
          logout().catch(() => setSignOutError(true));
        }}>Sign out</Button>}
        {signOutError && <span role="alert" className="text-xs text-rose">Sign-out failed</span>}
      </div>
    </header>;
}