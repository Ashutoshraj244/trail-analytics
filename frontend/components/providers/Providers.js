'use client';

import { SessionProvider } from 'next-auth/react';
import { LoginGate } from '@/components/layout/LoginGate';
import { ThemeProvider } from './ThemeProvider';
import { QueryProvider } from './QueryProvider';
import { ProjectProvider } from './ProjectProvider';
export function Providers({
  children
}) {
  return <ThemeProvider>
      <QueryProvider>
        <SessionProvider>
          <ProjectProvider><LoginGate>{children}</LoginGate></ProjectProvider>
        </SessionProvider>
      </QueryProvider>
    </ThemeProvider>;
}