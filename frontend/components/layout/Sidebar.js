'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, Github, Linkedin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { NAV, isActiveRoute } from './navItems';
export function Sidebar() {
  const pathname = usePathname();
  return <aside className="hidden w-60 shrink-0 flex-col border-r border-border/50 bg-surface/40 backdrop-blur-xl md:flex">
      <div className="flex h-14 items-center gap-2 px-6">
        <Compass size={18} className="text-amber" strokeWidth={2.5} />
        <span className="font-display text-[15px] font-semibold tracking-tight text-ink/90">Trail</span>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV.map(item => {
        const active = isActiveRoute(pathname, item.href);
        const Icon = item.icon;
        return <Link key={item.href} href={item.href} className={cn('group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200', active ? 'bg-elevated text-ink shadow-sm ring-1 ring-border/50' : 'text-muted/80 hover:bg-elevated/50 hover:text-ink')}>
              {active && <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-amber" />}
              <Icon size={16} strokeWidth={2} className={active ? 'text-amber' : ''} />
              {item.label}
            </Link>;
      })}
      </nav>

      <div className="border-t border-border px-5 py-4 flex flex-col gap-3">
        <p className="text-[11px] leading-relaxed text-faint">
          Visitor analytics, self-hosted. Built with Next.js, Express &amp; MongoDB.
        </p>
        <div className="flex flex-col gap-1.5">
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted">Developer Profile</p>
          <div className="flex items-center gap-2.5">
            <a href="https://github.com/Ashutoshraj244" target="_blank" rel="noopener noreferrer" className="text-muted hover:text-ink transition-colors" title="GitHub">
              <Github size={15} />
            </a>
            <a href="https://www.linkedin.com/in/ashutoshraj244" target="_blank" rel="noopener noreferrer" className="text-muted hover:text-[#0a66c2] transition-colors" title="LinkedIn">
              <Linkedin size={15} />
            </a>
            <span className="text-xs text-ink font-medium ml-0.5">Ashutoshraj244</span>
          </div>
        </div>
      </div>
    </aside>;
}