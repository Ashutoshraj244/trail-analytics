import { DashboardGate } from './DashboardGate';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { Github, Linkedin } from 'lucide-react';
export function AppShell({
  children
}) {
  return <div className="flex min-h-screen bg-canvas relative">
      <Sidebar />
      <div className="flex min-h-screen flex-1 flex-col">
        <Topbar />
        <main className="flex-1 px-5 py-6 md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-6xl animate-fade-in"><DashboardGate>{children}</DashboardGate></div>
        </main>
      </div>
      <div className="fixed bottom-6 right-6 flex items-center gap-3 z-50">
        <a href="https://github.com/Ashutoshraj244" target="_blank" rel="noopener noreferrer" className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-muted shadow-sm ring-1 ring-border transition-colors hover:text-ink hover:bg-elevated" title="GitHub">
          <Github className="h-5 w-5" />
        </a>
        <a href="https://www.linkedin.com/in/ashutoshraj244" target="_blank" rel="noopener noreferrer" className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-muted shadow-sm ring-1 ring-border transition-colors hover:text-[#0a66c2] hover:bg-elevated" title="LinkedIn">
          <Linkedin className="h-5 w-5" />
        </a>
      </div>
    </div>;
}